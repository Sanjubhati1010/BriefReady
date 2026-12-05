# BriefReady

BriefReady helps freelancers turn messy client project requests (in English, Hindi, or mixed Hinglish across web, app, design, writing, video, and marketing work) into an editable project brief that separates what is **Confirmed**, **Unclear**, and **Missing**—without inventing requirements.

## What the product does

1. **Analyse a client request:** Paste up to 4,000 characters of an email or chat message and click **Analyse request**.
2. **Review with evidence:** Separates points into **Confirmed**, **Unclear**, and **Missing**, with exact verbatim quotes and a side-by-side view of the original request (click any quoted point to highlight and scroll to it).
3. **Merge a follow-up reply:** Paste the client's reply and click **Update brief** to move answered items to **Confirmed** using exact quotes from the reply and see a summary of what changed.
4. **Edit & export:** Generates an editable **Draft brief** (unconfirmed sections stay `"To be confirmed"`), an editable **Deliverables checklist** with checkboxes, and prioritised **Questions for the client**, all exportable as `.txt`, `.md`, or copied Markdown.

## How to run it

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:** Copy `.env.example` to `.env` and fill in your server credentials (never commit `.env` or hard-code keys):

   ```bash
   cp .env.example .env
   ```

3. **Start the local development server** (serves both the React frontend and `/api/*` serverless handlers at `http://localhost:5173`, with no Vercel CLI or login needed):

   ```bash
   npm run dev
   ```

4. **Run unit tests:**

   ```bash
   npm test
   ```

5. **Run the sample evaluation suite** (runs `tests/samples.json` against your configured model and writes `tests/results.md`):

   ```bash
   npm run test:samples
   ```

6. **Build for production:**

   ```bash
   npm run build
   ```

## Environment variables

Only variable names are listed below; set their values in `.env` locally or in your hosting provider's server environment:

- `LLM_API_KEY`
- `LLM_MODEL`
- `LLM_API_URL` *(optional override for custom OpenAI-compatible endpoints)*

## Architecture

- **Frontend (`src/App.jsx`, `src/components/`, `src/index.css`):** Single-page React UI styled with plain CSS, accessible keyboard controls, and non-color-only indicators (icons, text labels, and distinct border styles).
- **Serverless functions (`api/analyse.js`, `api/merge.js`):** Vercel-compatible `POST` handlers that validate inputs (`<= 4000` chars), enforce strict JSON-only prompts, strip markdown fences, and cap retries within a 60-second total budget. During local development, `vite.config.js` mounts `/api/*` directly through a dev-only Vite middleware (`configureServer`) so `LLM_API_KEY` stays strictly on the server.
- **Isolated model call (`api/llm.js`):** Single `callModel(systemPrompt, userPrompt, options)` function reading `LLM_API_KEY` and `LLM_MODEL` from `process.env`, enforcing a 45-second timeout, configuring Gemini `responseMimeType` and low `thinkingConfig`, and logging sanitized errors without exposing keys.
- **Reliability & validation layer (`src/lib/analysisUtils.js`):**
  - `validateItems(originalText, items)` verifies quotes exist in the source text (case-insensitive, whitespace-normalized), removes fake/unverified quotes, downgrades ungrounded confirmed items to `unclear`, and enforces `quote = null` on `missing` items.
  - `detectVagueTerms(originalText)` and `mergeVagueTerms(items, originalText)` catch ambiguous English, Hindi, and Hinglish words with character positions and reasons so vague terms are always flagged even if missed by the model.
- **Code-built brief & export (`src/lib/briefGenerators.js`, `src/lib/exportUtils.js`):** Deterministically builds the Draft brief, Deliverables checklist, and prioritised client questions (Priority 1–5) from validated items with zero extra model calls, and formats `.txt` / `.md` exports including the date and original request.

## Key technical decisions and why

- **Code-generated brief, checklist, and questions instead of a second LLM call:** Generating outputs deterministically in `src/lib/briefGenerators.js` guarantees unconfirmed sections always say `"To be confirmed"`, eliminates extra API latency/cost, and prevents the model from hallucinating details when writing prose.
- **Client-side quote verification (`validateItems`) + rule-based `detectVagueTerms`:** LLMs can occasionally fabricate quotes or overlook subjective Hindi/Hinglish terms (`jaldi`, `mast`, `simple si`). Pairing prompt rules with deterministic quote verification and phrase scanning enforces the core rule: never invent requirements.
- **Single isolated `callModel` module (`api/llm.js`):** Keeping provider-specific headers, timeouts, and error redaction in one server-only file makes switching LLM providers trivial and guarantees API keys are never bundled for the browser.
- **Vite dev middleware for `/api/*` alongside Vercel-style handlers:** Avoids Windows `vercel dev` CLI issues and requires no login locally while keeping `api/*.js` ready for Vercel deployment unchanged.
- **Plain CSS with non-color-only indicators:** Avoids heavy UI dependencies, keeps bundle size small, and uses icons, labels, and distinct borders (`solid`, `dashed`, `dotted`) for accessibility.

## Tools, APIs, and libraries used

- **Frontend:** React 19, Vite 8, plain CSS
- **Backend / Runtime:** Node.js (`fetch`, `AbortController`, `node:test`), Vercel-style Node serverless functions (`api/analyse.js`, `api/merge.js`)
- **AI API:** Google Gemini API (`generateContent` with `responseMimeType: application/json` and `thinkingConfig`) and OpenAI-compatible chat completions support

## What's new

- **Click-to-highlight:** Click any quoted point in **Review** to highlight and scroll its phrase in the original request (or merged reply); click again to clear. Ambiguous words from `detectVagueTerms` stay highlighted alongside selected quotes using safe range-based rendering.
- **Merge the client's reply:** Paste a follow-up reply and click **Update brief** to call `/api/merge`, move answered items to **Confirmed** with exact quotes from the reply, re-validate quotes, and rebuild the brief, checklist, and remaining questions with a change summary.
- **Export:** Download the combined brief, deliverables checklist, and client questions as `.txt` or `.md`, or copy the full Markdown (including the date and original request).

## AI assistance disclosure

AI coding tools (**Antigravity**) were used during development for scaffolding, code authoring, refactoring, and test writing. At runtime, the application calls a configured **language-model API** (`LLM_MODEL` via `api/llm.js`) to extract structured scope items from client requests and follow-up replies, backed by deterministic code-side validation and brief generation.

## CONTRIBUTIONS

Solo participant — **Sanjay Bhati** — performed all roles (product design, prompt engineering, frontend development, serverless API implementation, reliability validation, testing, and documentation).
