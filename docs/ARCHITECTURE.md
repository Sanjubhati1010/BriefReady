# BriefReady Architecture

BriefReady is a single-page React + Vite application backed by two stateless Vercel-style Node.js serverless endpoints (`/api/analyse` and `/api/merge`). Its core invariant is **strict evidence grounding**: every confirmed requirement must trace to a verified quote in the user's input, and every unconfirmed section remains `"To be confirmed"`.

---

## 1. Components & Module Map

### Frontend (`src/`)
- **[src/main.jsx](file:///c:/Users/sanja/Desktop/BriefReady/src/main.jsx):** Mounts `App`, imports `@fontsource/noto-sans-devanagari` (`400` and `700` weights) and [src/index.css](file:///c:/Users/sanja/Desktop/BriefReady/src/index.css).
- **[src/App.jsx](file:///c:/Users/sanja/Desktop/BriefReady/src/App.jsx):** Root state coordinator. Holds request/reply text, in-flight `useRef` locks, `AbortController` instances, request IDs for stale-response cancellation, reviewed items, and user-edited outputs.
- **UI Components (`src/components/`):**
  - `RequestForm.jsx` — Large textarea (max 4,000 chars), live counter, privacy notice, **Try an example** 3-sample picker, loading spinner with 60s timeout notice, error banner with **Try again** button.
  - `ReviewSection.jsx` — Side-by-side **Original request** (+ merged reply) and **Review** groups (**Confirmed**, **Unclear**, **Missing**). Renders range-based highlighted `<mark>` segments and supports click-to-highlight with `scrollIntoView`.
  - `ClientReplyForm.jsx` — Follow-up reply input, validation, **Update brief** button, and change summary banner (e.g. `"3 points confirmed"`).
  - `DraftBriefSection.jsx` — Editable 8-section `<textarea>` + **Copy brief**.
  - `DeliverablesChecklistSection.jsx` — Editable rows with checkboxes, status tags, **+ Add item**, and **Remove**.
  - `QuestionsSection.jsx` — Prioritised editable questions (`Priority 1`–`6`) + **Copy questions**.
  - `CreateMessageSection.jsx` — **WhatsApp** / **Email** + **Friendly** / **Professional** + **Hinglish** / **Switch to English** toggles, editable draft message, **Copy message**, **Open in WhatsApp**, **Open in email**, and post-merge **Scope confirmation message**.
  - `ExportSection.jsx` — **Download PDF**, **Download Word**, **Download as .txt**, **Download as .md**, **Copy as Markdown**, and empty/loading states.
  - `PlaceholderSections.jsx` — Composes all output sections with consistent empty, loading, and error states.
- **Pure Logic (`src/lib/`):**
  - `constants.js` — `MIN_REQUEST_CHARS` (`10`), `MAX_REQUEST_CHARS` (`4000`), `EXAMPLE_REQUESTS`, `REQUEST_STATUSES`.
  - `requestUtils.js` — `normalizePastedText`, `stripHtmlAndScripts`, `validateClientRequest`, `validateClientReply`, `getCharacterCountInfo`, `copyTextToClipboard`.
  - `analysisUtils.js` + `vagueTermsEnglish.js` + `vagueTermsHinglish.js` + `vagueTermsDevanagari.js` — `validateItems`, `findQuoteRangeInText`, `buildHighlightedSegments`, `detectVagueTerms`, `mergeVagueTerms`, `summarizeMergeChanges`.
  - `briefGenerators.js` — `buildDraftBrief`, `buildDeliverablesChecklist`, `buildClientQuestions`, `formatQuestionsForCopy`.
  - `messageUtils.js` — `detectRequestLanguage`, `buildClientMessage`, `buildScopeConfirmationMessage`, `splitEmailSubjectAndBody`, `buildWhatsAppLink`, `buildMailtoLink`.
  - `exportUtils.js` & `documentExporters.js` — `buildExportDocumentData`, `parseDraftBriefSections`, `buildExportMarkdown`, `buildExportPlainText`, `exportBriefAsDocx`, `exportBriefAsPdf`.

### Serverless Backend (`api/`) & Local Dev Middleware
- **[api/llm.js](file:///c:/Users/sanja/Desktop/BriefReady/api/llm.js):** Single isolated provider function `callModel(systemPrompt, userPrompt, options)` reading `LLM_API_KEY`, `LLM_MODEL`, and optional `LLM_API_URL` from `process.env`.
- **[api/analyse.js](file:///c:/Users/sanja/Desktop/BriefReady/api/analyse.js):** `POST /api/analyse` handler, `validateInputBody`, `SYSTEM_PROMPT`, tolerant `normalizeModelItem` / `parseAndValidateAnalysis`, and `runModelWithJsonRetry`.
- **[api/merge.js](file:///c:/Users/sanja/Desktop/BriefReady/api/merge.js):** `POST /api/merge` handler, `validateMergeBody`, `MERGE_SYSTEM_PROMPT`, and `mergeClientReply` reusing `runModelWithJsonRetry`.
- **[vite.config.js](file:///c:/Users/sanja/Desktop/BriefReady/vite.config.js):** Dev-only `apiDevMiddleware` plugin (`configureServer`) that loads `.env` into server `process.env` and dynamically routes `/api/<name>` to `api/<name>.js` via `server.ssrLoadModule` so `npm run dev` runs frontend + API together without Vercel CLI.

---

## 2. Data Flow

```mermaid
flowchart TD
  User["Freelancer pastes request or reply"] --> ClientVal["Client validation & normalization (requestUtils.js)"]
  ClientVal -->|"Invalid (<10 chars, >4000, emojis/HTML only)"| UIError["Inline alert (no API call)"]
  ClientVal -->|Valid| Fetch["POST /api/analyse or /api/merge (62s AbortController)"]
  Fetch --> ServerVal["Server input validation"]
  ServerVal --> RetryLoop["runModelWithJsonRetry (2 retries: 2s, 5s; <56s budget + LLM_FALLBACK_MODEL)"]
  RetryLoop --> CallModel["api/llm.js: callModel() -> Gemini or OpenAI-compatible API"]
  CallModel --> Parser["stripMarkdownFences + normalizeModelItem (drops only unusable items)"]
  Parser -->|"JSON { items }"| Layer1["Layer 1: validateItems(sourceText, items)"]
  Layer1 --> Layer2["Layer 2: detectVagueTerms + mergeVagueTerms"]
  Layer2 --> Generators["Code-only generators: Draft brief, Checklist, Questions, Messages"]
  Generators --> Exports["Editable UI + Clipboard + wa.me / mailto + .txt / .md / .docx / .pdf"]
```

---

## 3. Validation Layer

BriefReady enforces defense-in-depth across three boundaries:

1. **Pre-flight Input Validation (`src/lib/requestUtils.js` + `api/analyse.js` + `api/merge.js`):**
   - Rejects empty/whitespace strings, `< 10` characters (`validateClientRequest` / `validateInputBody`), `> 4000` characters, emoji/symbol-only text (`!/[\p{L}\p{N}]/u`), and script/HTML-only inputs (`stripHtmlAndScripts`).
   - Normalizes `\r\n`, `\r`, `\u2028`, `\u2029`, and excessive blank lines (`normalizePastedText`).
   - Never injects raw HTML anywhere (`dangerouslySetInnerHTML` is absent across `src/`).

2. **Tolerant Model Response Normalization (`api/analyse.js`):**
   - `stripMarkdownFences` strips optional ```` ```json ```` wrappers.
   - `normalizeModelItem` coerces numeric `id`s, defaults missing `topic` to `"General"`, defaults missing/wrong-type `note` to `""`, forces `missing` quotes to `null`, falls back `summary` to `quote` or `"Detail about <topic>"`, and drops only truly unusable entries so a single imperfect item never crashes the analysis. If `0` usable items remain, `InvalidModelResponseError` triggers a retry.

3. **Client-Side Evidence Grounding & Vague-Term Detection (`src/lib/analysisUtils.js`):**
   - **`validateItems(originalText, items)`:** Checks every non-missing item's quote against `originalText` via `findQuoteRangeInText` (NFC/NFD-normalized via `normalizeWithIndexMap`, case-insensitive, whitespace-tolerant). Unverified quotes are cleared (`quote: null`), confirmed items without a verified quote are downgraded to `"unclear"` with `"Quote could not be verified in the original text"`, and `{ items, correctedCount }` is returned. Multiple items are allowed to share the same quoted phrase.
   - **`detectVagueTerms(originalText)` & `mergeVagueTerms(items, originalText)`:** Flattens curated lists from `vagueTermsEnglish.js`, `vagueTermsHinglish.js`, and `vagueTermsDevanagari.js` ordered by multi-word length first, matches using Unicode letter+mark boundaries `(?<![\p{L}\p{M}\p{N}_])` / `(?![\p{L}\p{M}\p{N}_])` so Devanagari matras and nuktas never break words or trigger false positives, prevents overlapping or duplicate flags, and merges any missed vague terms into `items` as `"unclear"` (without downgrading confirmed `Deliverable` phrases).

---

## 4. Model Prompts

- **`SYSTEM_PROMPT` ([api/analyse.js](file:///c:/Users/sanja/Desktop/BriefReady/api/analyse.js)):** Instructs the model to act as a multi-discipline freelance analyst supporting English, Roman-script Hinglish, and Devanagari Hindi; requires exact character-for-character quotes in the original script; mandates emitting a `"confirmed"` `Deliverable` item whenever the request states what is to be made (putting missing page/feature specifics under separate `"missing"` items); requires flagging vague words separately as `"unclear"` `Style`/`Timeline`/`Scope` items; forbids inventing details; and enforces all 6 fields on every item (`id`, `category`, `topic`, `summary`, `quote`, `note`).
- **`MERGE_SYSTEM_PROMPT` ([api/merge.js](file:///c:/Users/sanja/Desktop/BriefReady/api/merge.js)):** Takes the original request, current items, and the client's follow-up reply. Keeps existing `"confirmed"` items unless overridden, promotes `"unclear"`/`"missing"` items to `"confirmed"` only when specifically answered (with exact quotes from the reply), preserves `"unclear"` for vague replies, leaves unanswered `"missing"` items as `quote: null`, and enforces the same 6-field JSON schema.

---

## 5. Error Handling & Resiliency

- **Server (`api/llm.js` & `api/analyse.js`):**
  - `sanitizeErrorMessage` redacts `LLM_API_KEY`, `Bearer` tokens, `AIza...`, and `sk-...` strings before logging or returning messages.
  - Maps `429` → `429` rate limit, `4xx` → `502` key/model error, `5xx`/network failure → `503` service unavailable, and `AbortError` (`45s` timeout) → `504` timeout.
  - `runModelWithJsonRetry` catches timeout (`504`), `503`, `429`, and `InvalidModelResponseError`, automatically retrying up to 2 times with `[2000, 5000]` ms waits inside a `56s` total budget (`TOTAL_ANALYSIS_BUDGET_MS`), then attempts **one** call to `LLM_FALLBACK_MODEL` if configured.
- **Client (`src/App.jsx`):**
  - `useRef` in-flight locks + disabled submit buttons prevent double submissions.
  - `AbortController` + monotonic request IDs cancel and ignore stale responses if the user edits input or picks an example mid-request.
  - `62s` fetch timeout prevents indefinite UI hangs; failed calls show a clear alert with a **Try again** button.

---

## 6. Key Technical Decisions & Why

| Decision | Why |
| --- | --- |
| **Deterministic code-built Brief, Checklist, Questions, and Messages** | Guarantees `"To be confirmed"` appears wherever items are unresolved, avoids extra LLM latency/cost, and prevents prose-generation hallucinations. |
| **Isolated `callModel` in `api/llm.js`** | Keeps credentials strictly server-side, simplifies switching providers, and centralizes timeout/error redaction. |
| **Vite `configureServer` dev middleware for `/api/*`** | Runs frontend + Vercel-style handlers together via `npm run dev` on Windows without `vercel dev` CLI issues or account login. |
| **Unicode NFC/NFD index map + `\p{M}` word boundaries** | Standard `\b` and `\p{L}` boundaries split Devanagari matras and nuktas; mapping normalized offsets preserves exact click-to-highlight slices in raw text. |
| **`docx` (`9.16.2`) for Word + `html2canvas`/`jsPDF` with `Noto Sans Devanagari` for PDF** | `docx` produces native UTF-8 Word files; `jsPDF` lacks Indic OpenType shaping, so rendering atomic DOM blocks through the browser's shaper avoids broken Devanagari matras and orphaned headings across page breaks. |
| **Plain CSS & zero client persistence** | Keeps the bundle lightweight, ensures WCAG-friendly non-color-only labels, and guarantees zero stored client data across refreshes. |
