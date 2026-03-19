/**
 * ZeroFill-Automator — content.js
 *
 * Injected into the active tab. Listens for ZF_AUTOFILL messages from
 * the popup, indexes all visible form fields, fuzzy-matches them to CSV
 * headers using Jaro-Winkler, and fills matched fields using a synthetic
 * event sequence that bypasses React/Angular/Vue state management.
 *
 * Runs entirely client-side. No network requests. No external dependencies.
 */

'use strict';

// ─── Guard: prevent duplicate listener registration ───────────────────────────
if (!window.__zeroFillListenerRegistered) {
  window.__zeroFillListenerRegistered = true;

  // ─── Jaro-Winkler Implementation ───────────────────────────────────────────

  function jaro(s1, s2) {
    if (s1 === s2) return 1.0;

    const len1 = s1.length;
    const len2 = s2.length;

    if (len1 === 0 || len2 === 0) return 0.0;

    const matchDist = Math.max(Math.floor(Math.max(len1, len2) / 2) - 1, 0);

    const s1Matches = new Uint8Array(len1);
    const s2Matches = new Uint8Array(len2);

    let matches = 0;
    let transpositions = 0;

    for (let i = 0; i < len1; i++) {
      const start = Math.max(0, i - matchDist);
      const end   = Math.min(i + matchDist + 1, len2);

      for (let j = start; j < end; j++) {
        if (s2Matches[j] || s1[i] !== s2[j]) continue;
        s1Matches[i] = 1;
        s2Matches[j] = 1;
        matches++;
        break;
      }
    }

    if (matches === 0) return 0.0;

    let k = 0;
    for (let i = 0; i < len1; i++) {
      if (!s1Matches[i]) continue;
      while (!s2Matches[k]) k++;
      if (s1[i] !== s2[k]) transpositions++;
      k++;
    }

    return (
      matches / len1 +
      matches / len2 +
      (matches - transpositions / 2) / matches
    ) / 3;
  }

  function jaroWinkler(s1, s2, p = 0.1) {
    const jaroScore = jaro(s1, s2);

    let prefix = 0;
    for (let i = 0; i < Math.min(4, Math.min(s1.length, s2.length)); i++) {
      if (s1[i] === s2[i]) prefix++;
      else break;
    }

    return jaroScore + prefix * p * (1 - jaroScore);
  }

  function normalize(str) {
    return str
      .toLowerCase()
      .replace(/[_\-\.]/g, ' ')
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\b(the|a|an|for|of|in|on|at|to|by|with|your|my|our|the)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function bestScore(header, candidates) {
    const hNorm  = normalize(header);
    const hCamel = normalize(header.replace(/([A-Z])/g, ' $1'));

    let best = 0;
    for (const cand of candidates) {
      if (!cand) continue;
      const cNorm = normalize(cand);
      if (!cNorm) continue;

      const score = Math.max(
        jaroWinkler(hNorm,  cNorm),
        jaroWinkler(hCamel, cNorm)
      );

      if (score > best) best = score;
    }
    return best;
  }

  // ─── Element Indexer ──────────────────────────────────────────────────────

  function isVisible(el) {
    if (el.type === 'hidden') return false;
    if (el.disabled || el.readOnly) return false;

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;

    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }

    return true;
  }

  function getNearestLabel(el) {
    // 1. Explicit for="id" association
    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (label) return label.innerText.trim();
    }

    // 2. aria-label
    if (el.getAttribute('aria-label')) {
      return el.getAttribute('aria-label').trim();
    }

    // 3. aria-labelledby
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const ref = document.getElementById(labelledBy);
      if (ref) return ref.innerText.trim();
    }

    // 4. Wrapping <label>
    let ancestor = el.parentElement;
    for (let depth = 0; depth < 5 && ancestor; depth++) {
      if (ancestor.tagName === 'LABEL') return ancestor.innerText.trim();
      ancestor = ancestor.parentElement;
    }

    // 5. Preceding sibling labels / text in same parent
    let sibling = el.previousElementSibling;
    for (let i = 0; i < 3 && sibling; i++) {
      if (sibling.tagName === 'LABEL') return sibling.innerText.trim();
      if (sibling.innerText?.trim()) return sibling.innerText.trim();
      sibling = sibling.previousElementSibling;
    }

    // 6. data-label or title as last resort
    return el.getAttribute('data-label') || el.title || '';
  }

  function indexFields() {
    const selector = [
      'input:not([type="submit"])',
      'input:not([type="button"])',
      'input:not([type="reset"])',
      'input:not([type="image"])',
      'input:not([type="file"])',
      'input:not([type="checkbox"])',
      'input:not([type="radio"])',
      'select',
      'textarea'
    ].join(', ');

    const safeSelector = 'input:not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), select, textarea';

    const elements = Array.from(document.querySelectorAll(safeSelector));

    return elements
      .filter(isVisible)
      .map(el => {
        const labelText = getNearestLabel(el);
        const candidates = [
          el.id,
          el.name,
          el.placeholder,
          labelText,
          el.getAttribute('data-field'),
          el.getAttribute('data-name'),
          el.getAttribute('data-key'),
          el.closest('[class*="field"]')?.querySelector('label, span, p')?.innerText?.trim(),
          el.closest('[class*="form"]')?.querySelector('label')?.innerText?.trim()
        ].filter(Boolean);

        return { el, candidates };
      });
  }

  // ─── SPA-Safe Value Injector ──────────────────────────────────────────────

  function injectValue(el, value) {
    try {
      el.focus();

      if (el.tagName === 'SELECT') {
        return injectSelectValue(el, value);
      }

      // Use native prototype setter to bypass React's synthetic value tracking
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        el.tagName === 'TEXTAREA'
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype,
        'value'
      )?.set;

      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(el, value);
      } else {
        el.value = value;
      }

      // Full synthetic event sequence for React / Angular / Vue
      el.dispatchEvent(new Event('input',  { bubbles: true, cancelable: true }));
      el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', {
        bubbles:    true,
        cancelable: true,
        key:        'Enter',
        code:       'Enter',
        keyCode:    13,
        which:      13
      }));
      // Angular-specific: ngModel listens on blur
      el.dispatchEvent(new Event('blur', { bubbles: true }));

      return true;
    } catch (err) {
      console.warn('[ZeroFill] Injection failed for', el, err);
      return false;
    }
  }

  function injectSelectValue(el, value) {
    const options = Array.from(el.options);
    if (!options.length) return false;

    const normalValue = normalize(value);

    let bestOpt      = null;
    let bestOptScore = 0;

    for (const opt of options) {
      const score = Math.max(
        jaroWinkler(normalValue, normalize(opt.text)),
        jaroWinkler(normalValue, normalize(opt.value))
      );
      if (score > bestOptScore) {
        bestOptScore = score;
        bestOpt      = opt;
      }
    }

    if (bestOpt && bestOptScore > 0.70) {
      el.value = bestOpt.value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('input',  { bubbles: true }));
      return true;
    }

    // Fallback: exact match
    for (const opt of options) {
      if (opt.value === value || opt.text === value) {
        el.value = opt.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
    }

    return false;
  }

  // ─── Main Autofill Routine ────────────────────────────────────────────────

  function autofill(rowData, threshold) {
    const fields  = indexFields();
    const log     = [];
    let   filled  = 0;
    let   skipped = 0;

    const filledElements = new WeakSet();

    // Process longer/more-specific headers first to reduce ambiguity
    const headers = Object.keys(rowData).sort((a, b) => b.length - a.length);

    for (const header of headers) {
      const value = rowData[header];

      if (value === undefined || value === null || String(value).trim() === '') {
        log.push({ status: 'skip', field: header, score: null });
        continue;
      }

      let bestEl      = null;
      let bestElScore = 0;

      for (const { el, candidates } of fields) {
        if (filledElements.has(el)) continue;
        const score = bestScore(header, candidates);
        if (score > bestElScore) {
          bestElScore = score;
          bestEl      = el;
        }
      }

      const scoreRounded = Math.round(bestElScore * 100) / 100;

      if (bestEl && bestElScore >= threshold) {
        const success = injectValue(bestEl, String(value));
        if (success) {
          filledElements.add(bestEl);
          filled++;
          log.push({ status: 'ok', field: header, score: scoreRounded });
        } else {
          log.push({ status: 'err', field: header, score: scoreRounded });
        }
      } else {
        skipped++;
        log.push({ status: 'skip', field: header, score: scoreRounded });
      }
    }

    return { filled, skipped, log };
  }

  // ─── Message Listener ─────────────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'ZF_AUTOFILL') return false;

    try {
      const { rowData, threshold } = message;

      if (!rowData || typeof rowData !== 'object') {
        sendResponse({ error: 'Invalid row data received' });
        return true;
      }

      const result = autofill(rowData, threshold ?? 0.85);
      sendResponse(result);
    } catch (err) {
      sendResponse({ error: err.message || 'Unknown error in content script' });
    }

    return true;
  });
}
