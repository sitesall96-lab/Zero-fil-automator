# Contributing to ZeroFill-Automator

Thanks for your interest in contributing! This is a zero-dependency, no-build-step project — contributions should stay that way.

---

## Ground Rules

- **No external dependencies.** The extension must run fully offline. Do not add npm packages, CDN imports, or any network calls.
- **No build step.** Plain HTML, CSS, and JavaScript only. What you see in the repo is what gets loaded by Chrome.
- **Manifest V3 only.** Do not use MV2 APIs (`background.js` persistent pages, `webRequest` blocking, etc.).

---

## Getting Started

1. Fork and clone the repo:
   ```bash
   git clone https://github.com/YOUR_USERNAME/ZeroFill-Automator.git
   cd ZeroFill-Automator
   ```

2. Load the extension unpacked in Chrome:
   - Go to `chrome://extensions`
   - Enable Developer Mode
   - Click **Load Unpacked** → select the project folder

3. After any code change, click the **↺ refresh** button on the extension card in `chrome://extensions`.

---

## What to Work On

Check the [Issues](../../issues) tab for open bugs and feature requests. Good first issues are labelled `good first issue`.

Ideas for contributions:
- Support for `checkbox` and `radio` inputs
- Batch fill mode (fill all rows sequentially)
- Field mapping override UI (manual drag-and-drop assignment)
- Export matched field map as JSON for reuse
- Firefox MV3 compatibility

---

## Pull Request Process

1. Create a branch: `git checkout -b feature/your-feature-name`
2. Make your changes
3. Test manually against at least one plain HTML form and one React/Angular/Vue form
4. Update `CHANGELOG.md` under an `[Unreleased]` section
5. Open a PR with a clear description of what changed and why

---

## Code Style

- `'use strict'` at the top of every JS file
- 2-space indentation
- Single quotes for strings
- Descriptive variable names — no single-letter variables outside loop counters
- JSDoc comments on all exported/public functions
- No `console.log` in production paths — use `console.warn` for recoverable errors only
