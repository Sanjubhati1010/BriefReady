# Changelog

All notable changes to **BriefReady** are documented by development round below.

---

## Round 3 — Client Messages, Devanagari Hindi, PDF/Word Export, Hardening & E2E

### Added
- **Improvement 1 — Client-ready messages ([src/lib/messageUtils.js](file:///c:/Users/sanja/Desktop/BriefReady/src/lib/messageUtils.js), [src/components/CreateMessageSection.jsx](file:///c:/Users/sanja/Desktop/BriefReady/src/components/CreateMessageSection.jsx)):**
  - Added **Create message** under **Questions for the client** with **Channel** (`WhatsApp` / `Email`), **Tone** (`Friendly` / `Professional`), and **Language** (`Hinglish` / `Switch to English`) toggles, editable message textarea, **Copy message**, **Open in WhatsApp** (`wa.me/?text=...` with no preset number), and **Open in email** (`mailto:?subject=...&body=...`).
  - Added an explicit "everything is confirmed" message when zero open questions remain, and safe URI encoding + truncation for special characters, emojis, and long messages.
  - Added post-merge **Scope confirmation message** listing only confirmed items and remaining open items, ending with `"Please reply OK to confirm"`.
- **Improvement 2 — Devanagari Hindi support & expanded vague terms ([src/lib/vagueTermsEnglish.js](file:///c:/Users/sanja/Desktop/BriefReady/src/lib/vagueTermsEnglish.js), [src/lib/vagueTermsHinglish.js](file:///c:/Users/sanja/Desktop/BriefReady/src/lib/vagueTermsHinglish.js), [src/lib/vagueTermsDevanagari.js](file:///c:/Users/sanja/Desktop/BriefReady/src/lib/vagueTermsDevanagari.js)):**
  - Split vague-term dictionaries into separate English, Hinglish, and Devanagari Hindi files with reasons for every entry.
  - Updated `findQuoteRangeInText`, `validateItems`, and `detectVagueTerms` in `src/lib/analysisUtils.js` with Unicode NFC/NFD index mapping and `\p{M}` combining-mark word boundaries so Devanagari matras and nuktas match accurately without partial-word false positives or duplicate flags.
  - Bundled `@fontsource/noto-sans-devanagari` in `src/main.jsx` and `src/index.css` and updated `SYSTEM_PROMPT` / `MERGE_SYSTEM_PROMPT` to preserve exact original script.
  - Added 6 Devanagari requests across web, poster, article, video, app, and marketing to `tests/samples.json`.
- **Improvement 3 — Browser PDF & Word export ([src/lib/documentExporters.js](file:///c:/Users/sanja/Desktop/BriefReady/src/lib/documentExporters.js), [src/components/ExportSection.jsx](file:///c:/Users/sanja/Desktop/BriefReady/src/components/ExportSection.jsx)):**
  - Added **Download PDF** (`jspdf@4.2.1` + `html2canvas@1.4.1` + `@fontsource/noto-sans-devanagari@5.3.2`) and **Download Word** (`docx@9.16.2`) using user-edited text, empty checkboxes (`☐`), priority questions, date, original request, merged reply, keep-with-next heading protection, and `briefready-brief-YYYY-MM-DD.*` filenames.
  - Added explicit empty states in **Export** (`"Nothing to download yet..."`).
- **Production hardening, polish & testing:**
  - Added `normalizePastedText`, `stripHtmlAndScripts`, emoji/symbol-only checks, and `< 10` char checks across frontend and server (`src/lib/requestUtils.js`, `api/analyse.js`, `api/merge.js`).
  - Added double-submit `useRef` locks, stale-request cancellation via `AbortController`, visible 60s timeout notices, **Try again** buttons, automatic up-to-2x retries (`2s`, `5s`) within 56s budget, and `LLM_FALLBACK_MODEL` support (`.env.example`, `api/llm.js`, `api/analyse.js`).
  - Added CSS loading spinners, `240ms` section fade-ins (`prefers-reduced-motion` aware), smooth highlight transitions, 375px mobile overflow fixes, and a 3-sample **Try an example** control (`English web`, `Hinglish poster`, `Writing`).
  - Added `tests/MANUAL_TESTS.md`, `npm run test:e2e` (`tests/e2e.js`), `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, and `CHANGELOG.md`.

### Fixed
- Tolerant model item normalization (`normalizeModelItem`) so missing/null/wrong-type optional fields never crash the whole response, retrying once when zero usable items remain.
- Reordered `validateInputBody` in `api/analyse.js` so short emoji-only payloads return the emoji/symbol message rather than the `< 10` characters message.
- Updated `briefGenerators.js` so `Project overview` populates from confirmed `Deliverable` items and every `"To be confirmed"` brief section (including **Features** and **Definition of done**) receives a prioritised question (`Priority 1`–`6`).

---

## Round 2 — Reliability Layers, Deterministic Outputs & Core Improvements

### Added
- **Frontend-to-API integration (`src/App.jsx`):** Connected **Analyse request** to `POST /api/analyse` with loading/error states and removed the placeholder `"not connected"` notice.
- **Reliability layers (`src/lib/analysisUtils.js`):** Implemented `validateItems(originalText, items)` (downgrading unverified quotes to `"unclear"`) and `detectVagueTerms(originalText)` / `mergeVagueTerms` (English/Hindi/Hinglish), plus unit tests in `src/lib/analysisUtils.test.js`.
- **Deterministic outputs (`src/lib/briefGenerators.js`):** Generated editable **Draft brief**, **Deliverables checklist** with checkboxes, and prioritised **Questions for the client**, with **Copy brief** and **Copy questions** buttons (`src/lib/briefGenerators.test.js`).
- **Core improvements:**
  - **Click-to-highlight** in side-by-side **Original request** and **Review** panels using safe segment rendering (`buildHighlightedSegments`).
  - **Merge client's reply** via `POST /api/merge` (`api/merge.js`, `src/components/ClientReplyForm.jsx`) with change count banner (`summarizeMergeChanges`).
  - **Text/Markdown export** (`src/lib/exportUtils.js`) with **Download as .txt**, **Download as .md**, and **Copy as Markdown**.
- **Sample evaluation suite:** Created `tests/samples.json`, `tests/runSamples.js` (`npm run test:samples`), and `tests/results.md`.

### Fixed
- Added explicit `Deliverable` rule to `SYSTEM_PROMPT` and protected confirmed `Deliverable` items in `mergeVagueTerms` so `"Build a modern website quickly."`, `"Ek mast sa gym ka poster bana do."`, and `"Tech pe 3 articles likh do."` always produce confirmed Deliverables.

---

## Round 1 — Project Scaffold & `/api/analyse`

### Added
- Initialized React 19 + Vite 8 JavaScript app with plain, accessible, high-contrast CSS (`src/index.css`), `RequestForm`, and `PlaceholderSections`.
- Added Vercel-style `POST /api/analyse` handler (`api/analyse.js`), isolated `callModel` provider client (`api/llm.js`) supporting Gemini (`responseMimeType`, `thinkingConfig`) and OpenAI-compatible endpoints, 45s model timeout, sanitized error logging, and Vite dev middleware (`vite.config.js`) for local development without Vercel CLI.
- Added `.gitignore`, `.env.example`, and initial `README.md`.
