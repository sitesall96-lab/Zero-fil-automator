/**
 * ZeroFill-Automator — popup.js
 * Handles CSV ingestion, session storage, row navigation, and
 * message-passing to the content script.
 */

'use strict';

// ─── DOM Refs ────────────────────────────────────────────────────────────────
const dropZone       = document.getElementById('drop-zone');
const fileInput      = document.getElementById('file-input');
const statusDot      = document.getElementById('status-dot');
const statusText     = document.getElementById('status-text');
const rowNav         = document.getElementById('row-nav');
const actionSection  = document.getElementById('action-section');
const btnPrev        = document.getElementById('btn-prev');
const btnNext        = document.getElementById('btn-next');
const rowCurrent     = document.getElementById('row-current');
const rowTotal       = document.getElementById('row-total');
const previewWrap    = document.getElementById('preview-wrap');
const previewTable   = document.getElementById('preview-table');
const btnAutofill    = document.getElementById('btn-autofill');
const btnClear       = document.getElementById('btn-clear');
const btnReloadCsv   = document.getElementById('btn-reload-csv');
const resultPanel    = document.getElementById('result-panel');
const resFilled      = document.getElementById('res-filled');
const resSkipped     = document.getElementById('res-skipped');
const logWrap        = document.getElementById('log-wrap');
const logEl          = document.getElementById('log');
const thresholdSlider = document.getElementById('threshold-slider');
const thresholdVal   = document.getElementById('threshold-val');

// ─── State ───────────────────────────────────────────────────────────────────
let currentRowIndex = 0;

// ─── CSV Parser ──────────────────────────────────────────────────────────────
/**
 * Parses a raw CSV string into an array of objects.
 * Handles quoted fields (including those containing commas and newlines),
 * escaped double-quotes, and trims surrounding whitespace from values.
 *
 * @param {string} raw - Raw CSV text
 * @returns {{ headers: string[], rows: Object[] }}
 */
function parseCSV(raw) {
  const text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return { headers: [], rows: [] };

  const records = [];
  let cur = '';
  let inQuotes = false;
  let fields = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        fields.push(cur.trim());
        cur = '';
      } else if (ch === '\n') {
        fields.push(cur.trim());
        records.push(fields);
        fields = [];
        cur = '';
      } else {
        cur += ch;
      }
    }
  }

  fields.push(cur.trim());
  if (fields.some(f => f !== '')) records.push(fields);

  if (records.length < 2) return { headers: [], rows: [] };

  const headers = records[0].map(h => h.replace(/^["']|["']$/g, '').trim());
  const rows = records.slice(1).map(record => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = record[i] !== undefined ? record[i] : '';
    });
    return obj;
  });

  return { headers, rows };
}

// ─── Status Helpers ───────────────────────────────────────────────────────────
function setStatus(message, type = 'idle') {
  statusDot.className = 'status-dot';
  if (type === 'ready') statusDot.classList.add('ready');
  else if (type === 'warn') statusDot.classList.add('warn');
  else if (type === 'error') statusDot.classList.add('error');
  statusText.innerHTML = message;
}

// ─── Preview Table ────────────────────────────────────────────────────────────
function renderPreview(rowObj) {
  const entries = Object.entries(rowObj);
  if (!entries.length) {
    previewWrap.style.display = 'none';
    return;
  }

  const rows = entries.map(([k, v]) => {
    const safK = escapeHtml(k);
    const safV = escapeHtml(String(v));
    return `<tr><td title="${safK}">${truncate(safK, 22)}</td><td title="${safV}">${truncate(safV, 30)}</td></tr>`;
  }).join('');

  previewTable.innerHTML = rows;
  previewWrap.style.display = 'block';
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max) + '\u2026' : str;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── Row Navigation ───────────────────────────────────────────────────────────
function updateRowUI(rows) {
  const total = rows.length;
  rowCurrent.textContent = currentRowIndex + 1;
  rowTotal.textContent   = total;
  btnPrev.disabled = currentRowIndex === 0;
  btnNext.disabled = currentRowIndex === total - 1;
  renderPreview(rows[currentRowIndex]);
  chrome.storage.session.set({ zf_currentRowIndex: currentRowIndex });
}

// ─── File Processing ──────────────────────────────────────────────────────────
function processFile(file) {
  if (!file || !file.name.toLowerCase().endsWith('.csv')) {
    setStatus('<strong>Error:</strong> Please provide a valid .csv file', 'error');
    return;
  }

  setStatus('Parsing CSV\u2026', 'idle');

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const { headers, rows } = parseCSV(e.target.result);

      if (!headers.length || !rows.length) {
        setStatus('<strong>Error:</strong> CSV is empty or malformed', 'error');
        return;
      }

      chrome.storage.session.set({
        zf_headers:         headers,
        zf_rows:            rows,
        zf_currentRowIndex: 0,
        zf_fileName:        file.name
      }, () => {
        if (chrome.runtime.lastError) {
          setStatus(`<strong>Storage Error:</strong> ${chrome.runtime.lastError.message}`, 'error');
          return;
        }

        currentRowIndex = 0;
        setStatus(
          `<strong>${escapeHtml(file.name)}</strong> &mdash; ${rows.length} row${rows.length !== 1 ? 's' : ''}, ${headers.length} fields`,
          'ready'
        );

        rowNav.style.display        = 'block';
        actionSection.style.display = 'block';
        btnAutofill.disabled        = false;

        updateRowUI(rows);
        clearResults();
      });
    } catch (err) {
      setStatus(`<strong>Parse Error:</strong> ${escapeHtml(err.message)}`, 'error');
    }
  };

  reader.onerror = () => setStatus('<strong>Error:</strong> Could not read file', 'error');
  reader.readAsText(file, 'UTF-8');
}

// ─── Results & Log ────────────────────────────────────────────────────────────
function clearResults() {
  resultPanel.style.display = 'none';
  logWrap.style.display     = 'none';
  logEl.innerHTML           = '';
}

function showResults(data) {
  const { filled, skipped, log } = data;

  resFilled.textContent  = filled;
  resSkipped.textContent = skipped;
  resultPanel.style.display = 'block';

  if (log && log.length) {
    logEl.innerHTML = log.map(entry => {
      const cls   = entry.status === 'ok' ? 'log-ok' : entry.status === 'err' ? 'log-err' : 'log-skip';
      const icon  = entry.status === 'ok' ? '\u2713' : entry.status === 'err' ? '\u2717' : '\u2013';
      const field = `<span class="log-field">${escapeHtml(entry.field || '')}</span>`;
      const score = entry.score != null ? `<span style="color:var(--text-dim)">[${entry.score}]</span>` : '';
      return `<div class="log-line"><span class="${cls}">${icon}</span>${field}${score}</div>`;
    }).join('');
    logWrap.style.display = 'block';
    logEl.scrollTop = logEl.scrollHeight;
  }
}

// ─── Clear All ────────────────────────────────────────────────────────────────
function clearAll() {
  chrome.storage.session.remove(['zf_headers', 'zf_rows', 'zf_currentRowIndex', 'zf_fileName'], () => {
    currentRowIndex = 0;
    setStatus('No file loaded', 'idle');
    rowNav.style.display        = 'none';
    actionSection.style.display = 'none';
    previewWrap.style.display   = 'none';
    btnAutofill.disabled        = true;
    clearResults();
    fileInput.value             = '';
  });
}

// ─── Auto-Fill Trigger ────────────────────────────────────────────────────────
async function triggerAutofill() {
  btnAutofill.disabled = true;
  btnAutofill.innerHTML = '<span>&#9203;</span> Injecting\u2026';
  clearResults();

  try {
    const threshold = parseInt(thresholdSlider.value, 10) / 100;

    const stored = await new Promise((res) =>
      chrome.storage.session.get(['zf_rows', 'zf_currentRowIndex'], res)
    );

    if (!stored.zf_rows || !stored.zf_rows.length) {
      setStatus('<strong>Error:</strong> No row data found. Reload your CSV.', 'error');
      return;
    }

    const rowData = stored.zf_rows[stored.zf_currentRowIndex ?? 0];
    const [tab]   = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id) {
      setStatus('<strong>Error:</strong> Could not detect active tab', 'error');
      return;
    }

    // Inject content script dynamically in case it hasn't loaded yet
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files:  ['content.js']
    }).catch(() => {
      // content.js may already be injected — ignore duplicate error
    });

    chrome.tabs.sendMessage(tab.id, {
      type:      'ZF_AUTOFILL',
      rowData:   rowData,
      threshold: threshold
    }, (response) => {
      if (chrome.runtime.lastError) {
        setStatus(
          `<strong>Injection failed:</strong> ${chrome.runtime.lastError.message}. Try refreshing the page.`,
          'error'
        );
      } else if (response?.error) {
        setStatus(`<strong>Error:</strong> ${escapeHtml(response.error)}`, 'error');
      } else if (response) {
        showResults(response);
        setStatus(
          `Filled <strong>${response.filled}</strong> field${response.filled !== 1 ? 's' : ''} \u00b7 ${response.skipped} unmatched`,
          response.filled > 0 ? 'ready' : 'warn'
        );
      }
    });

  } catch (err) {
    setStatus(`<strong>Error:</strong> ${escapeHtml(err.message)}`, 'error');
  } finally {
    btnAutofill.disabled = false;
    btnAutofill.innerHTML = '<span>&#9654;</span> Auto-Fill Current Row';
  }
}

// ─── Restore State on Popup Open ─────────────────────────────────────────────
chrome.storage.session.get(['zf_headers', 'zf_rows', 'zf_currentRowIndex', 'zf_fileName'], (stored) => {
  if (stored.zf_rows && stored.zf_rows.length) {
    currentRowIndex = stored.zf_currentRowIndex ?? 0;
    const { zf_rows, zf_fileName } = stored;

    setStatus(
      `<strong>${escapeHtml(zf_fileName || 'file.csv')}</strong> &mdash; ${zf_rows.length} row${zf_rows.length !== 1 ? 's' : ''}`,
      'ready'
    );
    rowNav.style.display        = 'block';
    actionSection.style.display = 'block';
    btnAutofill.disabled        = false;
    updateRowUI(zf_rows);
  }
});

// ─── Event Listeners ──────────────────────────────────────────────────────────

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') fileInput.click();
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) processFile(file);
});

fileInput.addEventListener('change', () => {
  if (fileInput.files?.[0]) processFile(fileInput.files[0]);
});

btnPrev.addEventListener('click', () => {
  chrome.storage.session.get('zf_rows', ({ zf_rows }) => {
    if (!zf_rows) return;
    currentRowIndex = Math.max(0, currentRowIndex - 1);
    updateRowUI(zf_rows);
  });
});

btnNext.addEventListener('click', () => {
  chrome.storage.session.get('zf_rows', ({ zf_rows }) => {
    if (!zf_rows) return;
    currentRowIndex = Math.min(zf_rows.length - 1, currentRowIndex + 1);
    updateRowUI(zf_rows);
  });
});

btnAutofill.addEventListener('click', triggerAutofill);
btnClear.addEventListener('click', clearAll);
btnReloadCsv.addEventListener('click', () => fileInput.click());

thresholdSlider.addEventListener('input', () => {
  thresholdVal.textContent = (parseInt(thresholdSlider.value, 10) / 100).toFixed(2);
});
