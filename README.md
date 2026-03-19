# ZeroFill-Automator

> Eliminate the "human middleware" problem. Map CSV data to legacy web forms automatically — no copy-paste, no APIs, no cost.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-brightgreen?style=flat-square)
![Offline](https://img.shields.io/badge/Runs-100%25%20Offline-blue?style=flat-square)
![Cost](https://img.shields.io/badge/Cost-%240-success?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)

---

## The Problem

Your team has data in a spreadsheet. Your legacy web app has a form. Every day, someone manually copies values from one into the other — field by field, row by row. This extension eliminates that entirely.

---

## How It Works

1. **Drop a `.csv` file** onto the extension popup
2. **Select a row** using the Prev / Next navigator
3. **Click Auto-Fill** — the extension fuzzy-matches your CSV column headers to form fields on the active page and fills them automatically

No servers. No LLMs. No telemetry. Runs entirely in your browser.

---

## Features

| Feature | Detail |
|---|---|
| **Fuzzy field matching** | Jaro-Winkler string similarity — handles `firstName` → `First Name`, `email_addr` → `Email Address`, etc. |
| **SPA framework bypass** | Dispatches `input`, `change`, `keyup`, and `blur` events to trick React / Angular / Vue state management |
| **Adjustable threshold** | Slider to tune match sensitivity (0.70 → 0.99) |
| **Row navigator** | Prev / Next through all CSV rows with a live data preview |
| **Match log** | Per-field score breakdown after every fill run |
| **Session-only storage** | CSV data lives in `chrome.storage.session` — wiped when the browser closes, never written to disk |
| **100% offline** | Zero network requests, zero external dependencies |

---

## Installation

### Option A — Load Unpacked (Development)

1. Clone or download this repository
   ```bash
   git clone https://github.com/YOUR_USERNAME/ZeroFill-Automator.git
   ```
2. Open Chrome and navigate to `chrome://extensions`
3. Enable **Developer mode** (top-right toggle)
4. Click **Load unpacked**
5. Select the `ZeroFill-Automator/` folder

### Option B — Chrome Web Store

> Coming soon. Track progress in [Issues](../../issues).

---

## Usage

### Preparing Your CSV

Your CSV headers are matched against form field attributes (`id`, `name`, `placeholder`, label text). Name your headers to resemble the form fields as closely as possible.

**Example CSV:**

```csv
firstName,lastName,email,phone,company
Jane,Doe,jane@example.com,555-0100,Acme Corp
John,Smith,john@example.com,555-0101,Globex
```

**Tips:**
- Headers like `first_name`, `firstName`, and `First Name` all match a field labelled "First Name"
- The fuzzy matcher handles abbreviations, underscores, camelCase, and minor typos
- Lower the match threshold slider if fields are being missed; raise it if wrong fields are being filled

### Step-by-Step

1. Navigate to the web form you want to fill
2. Click the **ZeroFill** icon in the Chrome toolbar
3. Drag and drop your `.csv` file onto the drop zone (or click to browse)
4. Use **← Prev** and **Next →** to select the correct data row
5. Adjust the **Match** slider if needed (default: `0.85`)
6. Click **▶ Auto-Fill Current Row**
7. Review the match log — green `✓` = filled, grey `–` = no match found

---

## File Structure

```
ZeroFill-Automator/
├── manifest.json       # Chrome Extension Manifest V3 declaration
├── popup.html          # Extension popup UI
├── popup.js            # CSV parser, storage, row navigation, message passing
├── content.js          # Jaro-Winkler matcher, field indexer, SPA-safe injector
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── .gitignore
├── CHANGELOG.md
├── LICENSE
└── README.md
```

---

## Technical Deep Dive

### Jaro-Winkler Matching

The extension implements Jaro-Winkler from scratch with no dependencies. For each CSV header, it:

1. Normalizes both strings (lowercase, strip punctuation, expand camelCase)
2. Computes Jaro similarity based on character matches within a sliding window
3. Applies the Winkler prefix bonus (up to 4 shared prefix characters boost the score)
4. Selects the DOM element with the highest score above the threshold

### SPA Framework Bypass

Simply setting `element.value = "..."` does not work on React/Angular/Vue apps because those frameworks track state through synthetic event listeners, not DOM values directly.

The injector:
1. Calls the **native** `HTMLInputElement.prototype` value setter (bypassing React's wrapper)
2. Fires `input` → `change` → `keyup(Enter)` → `blur` in sequence
3. For `<select>` elements, fuzzy-matches the option text/value and triggers `change`

### Label Detection

For each field, the extension extracts candidate strings from:
- `id`, `name`, `placeholder` attributes
- `for="..."` linked `<label>` elements
- `aria-label` / `aria-labelledby`
- Wrapping `<label>` ancestors (up to 5 levels)
- Preceding sibling elements
- `data-label`, `title` attributes
- Nearest label within a `[class*="field"]` or `[class*="form"]` wrapper

---

## Permissions

| Permission | Why |
|---|---|
| `activeTab` | Read the current tab to target injection |
| `scripting` | Inject `content.js` into the active page |
| `storage` | Store CSV data in `chrome.storage.session` (ephemeral) |
| `<all_urls>` | Allow injection on any domain (legacy forms live everywhere) |

No browsing history. No persistent storage. No external requests.

---

## Browser Compatibility

| Browser | Status |
|---|---|
| Chrome 109+ | ✅ Fully supported |
| Edge 109+ | ✅ Fully supported (Chromium-based) |
| Firefox | ⚠️ Not supported (uses Chrome extension APIs) |
| Safari | ❌ Not supported |

---

## Contributing

Contributions are welcome. Please open an issue first to discuss what you would like to change.

```bash
# Fork the repo, then:
git checkout -b feature/your-feature-name
# Make your changes
git commit -m "feat: describe your change"
git push origin feature/your-feature-name
# Open a Pull Request
```

### Ideas for Contribution

- [ ] Chrome Web Store packaging and submission
- [ ] Support for `checkbox` and `radio` inputs
- [ ] Batch mode — fill all rows sequentially with a configurable delay
- [ ] Field mapping override UI (manually pin a header to a specific field)
- [ ] Export match map as JSON for reuse across sessions
- [ ] Firefox / WebExtensions API port

---

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

---

## License

MIT — see [LICENSE](LICENSE).
