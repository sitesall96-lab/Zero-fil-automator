# Changelog

All notable changes to ZeroFill-Automator will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] — 2026-03-19

### Added
- Initial release
- CSV drag-and-drop ingestion via native `FileReader` API
- Ephemeral session storage via `chrome.storage.session`
- Row navigator (Prev / Next) with live data preview table
- Standalone Jaro-Winkler string similarity algorithm (zero dependencies)
- Multi-attribute field indexer: `id`, `name`, `placeholder`, label text, `aria-label`, `aria-labelledby`, `data-label`, sibling text
- SPA-safe value injection: native prototype setter + `input` / `change` / `keyup` / `blur` event sequence
- `<select>` element support with fuzzy option matching
- Adjustable match threshold slider (0.70 – 0.99)
- Per-run match log with field name and similarity score
- Duplicate listener guard to prevent re-injection issues
- 100% offline — no network requests, no external dependencies
