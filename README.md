# BriefReady

**BriefReady** helps freelancers turn messy client project requests (in English, Roman-script Hinglish, or Devanagari Hindi across web, app, design, writing, video, and marketing work) into an editable project brief separating what is **Confirmed**, **Unclear**, and **Missing**—without ever inventing requirements.

> Built for solo freelancers, agencies, and student/independent contractors who want clear scope boundaries before quoting or starting work.

---

## Screenshots (Placeholders)

Add captures under `docs/screenshots/` before final submission if desired:

- `docs/screenshots/01-input-and-examples.png` — Request input box, character counter, privacy notice, and 3-sample **Try an example** bar
- `docs/screenshots/02-review-click-to-highlight.png` — Side-by-side **Original request** and **Review** groups (**Confirmed**, **Unclear**, **Missing**) with click-to-highlight and vague-word markers
- `docs/screenshots/03-reply-merge-and-confirmation.png` — **Merge the client's reply** panel, `"N points confirmed"` banner, and **Scope confirmation message**
- `docs/screenshots/04-brief-checklist-questions.png` — Editable **Draft brief**, **Deliverables checklist**, and prioritised **Questions for the client**
- `docs/screenshots/05-create-message-and-export.png` — **Create message** (WhatsApp / Email + Friendly / Professional + language toggle) and **Export** (`Download PDF`, `Download Word`, `.txt`, `.md`)
- `docs/screenshots/06-mobile-375px.png` — Stacked mobile layout at `375px` width with zero horizontal overflow

---

## Features

### Core Analysis & Reliability
- **Three-way evidence-backed Review:** Separates every detail into **Confirmed** (`✓`), **Unclear** (`?`), and **Missing** (`!`) using icons, text labels, and distinct border styles (never color alone).
- **Zero-hallucination guardrails:**
  - `validateItems` verifies every quote against the source text (case-insensitive, Unicode NFC/NFD-normalized, whitespace-tolerant), strips unverified quotes, and downgrades ungrounded claims to **Unclear**.
  - `detectVagueTerms` scans separate English, Hinglish, and Devanagari Hindi word lists so ambiguous words (such as `modern`, `ASAP`, `jaldi`, `mast`, `simple si`, `अच्छा`, `मॉडर्न`, `जल्दी`, `ज़्यादा`) are always flagged with reasons.
- **Resilient execution:** Automatic up-to-2x retry with `2s` / `5s` backoff on timeouts, `429`, `503`, or invalid JSON; optional `LLM_FALLBACK_MODEL` fallback; double-click locks; stale-request cancellation when editing mid-request; and **Try again** recovery.
- **Hardened inputs & empty states:** Rejects empty/whitespace, `< 10` chars, `> 4000` chars, emoji/symbol-only text, and HTML/script-only payloads before calling the API; normalizes pasted line breaks; renders everything safely as plain React text nodes; and provides 3 one-click **Try an example** requests.

### Deterministic Editable Outputs (Built in Code)
- **Draft brief:** 8 structured sections (`Project overview`, `Deliverables`, `Features`, `Style`, `Timeline`, `Content provided by`, `Budget`, `Definition of done`). `Project overview` fills strictly from confirmed deliverables, and any unconfirmed section stays `"To be confirmed"`.
- **Deliverables checklist:** Editable checklist with checkboxes, `"To be confirmed"` tags for unresolved items, and **+ Add item** / **Remove** controls.
- **Questions for the client:** One polite, simple-English question for every unclear/missing item and every `"To be confirmed"` brief section, sorted by priority (`1` Scope & features → `6` Definition of done).

### Key Improvements
1. **Click-to-highlight & Client-ready messages:**
   - Click any quoted point in **Review** to highlight and scroll its exact phrase inside the original request (or merged reply); click again to clear.
   - Under **Questions for the client**, **Create message** generates editable **WhatsApp** or **Email** follow-ups in **Friendly** or **Professional** tone, matching English or Hinglish with a **Switch to English** toggle, plus **Copy message**, **Open in WhatsApp** (`wa.me/?text=...`), and **Open in email** (`mailto:...`) buttons.
2. **Merge the client's reply & Devanagari Hindi support:**
   - Paste a follow-up reply and click **Update brief** to call `/api/merge`, move answered items to **Confirmed** with exact quotes from the reply, show what changed (e.g., `"3 points confirmed"`), and generate a **Scope confirmation message** ending with `"Please reply OK to confirm"`.
   - Full Devanagari Hindi support across model prompts, Unicode NFC/NFD quote matching, combining-mark-aware word boundaries (`\p{M}`), bundled `Noto Sans Devanagari` webfont, and separate per-language vague-term lists.
3. **PDF, Word (`.docx`), Markdown, and Text Export:**
   - Export your **edited** Draft brief, Deliverables checklist (with empty `☐` checkboxes), prioritised Questions, date, and Original request (plus merged reply) via **Download PDF**, **Download Word**, **Download as .txt**, **Download as .md**, or **Copy as Markdown**.

---

## Quick Start

### Prerequisites
- **Node.js** `20+` (tested on `v24.19.0`) and **npm**
- An API key for Google Gemini (recommended) or an OpenAI-compatible LLM provider

### 1. Clone and install
```bash
git clone https://github.com/<your-username>/BriefReady.git
cd BriefReady
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Open `.env` and fill in your values (never commit `.env` or share keys):
- `LLM_API_KEY` — your server-side API key
- `LLM_MODEL` — primary model (e.g. `gemini-3.5-flash-lite` for fast responses)
- `LLM_FALLBACK_MODEL` — optional backup model tried once if the primary model fails

### 3. Run locally
```bash
npm run dev
```
Open **`http://localhost:5173/`** in your browser. Vite serves both the React frontend and `/api/*` Vercel-style handlers on the same origin via `vite.config.js` (no Vercel CLI or login required locally).

---

## Running Tests

| Command | Purpose |
| --- | --- |
| `npm test` | Runs all 58 offline unit tests across `src/lib/*.test.js` and `tests/*.test.js` |
| `npm run test:e2e` | Runs the live automated E2E smoke suite (`tests/e2e.js`) against `/api/analyse` and `/api/merge` (requires `.env`) |
| `npm run test:samples` | Evaluates all 17 English, Hinglish, and Devanagari requests in `tests/samples.json` and updates `tests/results.md` (requires `.env`) |
| `npm run build` | Builds the production frontend bundle into `dist/` |

See [tests/MANUAL_TESTS.md](file:///c:/Users/sanja/Desktop/BriefReady/tests/MANUAL_TESTS.md) for the full manual browser journey checklist and [tests/results.md](file:///c:/Users/sanja/Desktop/BriefReady/tests/results.md) for recorded test outputs.

---

## Deploying on Vercel (Free Tier)

1. Push the repository to a **public GitHub repository** (verify `.env` is ignored by `.gitignore` and not committed).
2. Import the repository at [vercel.com/new](https://vercel.com/new) (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
3. Under **Project Settings → Environment Variables**, add:
   - `LLM_API_KEY`
   - `LLM_MODEL` (recommended on Vercel Hobby free tier: `gemini-3.5-flash-lite`, which typically completes in ~1–3 seconds within the 10s free-tier function limit)
   - `LLM_FALLBACK_MODEL` (optional)
4. Click **Deploy**. Verify the Production URL opens in an incognito window without Vercel login (check **Deployment Protection** if prompted).

---

## Environment Variables

Variable names only (never commit or hard-code values):

- `LLM_API_KEY`
- `LLM_MODEL`
- `LLM_FALLBACK_MODEL`
- `LLM_API_URL` *(optional override for custom OpenAI-compatible endpoints)*

---

## Troubleshooting

- **HTTP `503` ("AI service is not configured" or "temporarily unavailable"):**
  - If running locally, ensure `.env` exists in the project root with non-empty `LLM_API_KEY` and `LLM_MODEL`.
  - If the upstream model is experiencing high demand (`503`), wait a few seconds and click **Try again**, or configure `LLM_FALLBACK_MODEL` in `.env` / Vercel.
- **Port `5173` already in use:**
  - Stop any existing Vite process or run `npm run dev -- --port 5174` and open `http://localhost:5174/`.
- **Missing or invalid API key (`401` / `403`):**
  - Confirm `LLM_API_KEY` is set on the server (`.env` locally or Vercel Environment Variables) and matches the provider for `LLM_MODEL` (models starting with `gemini` route to Google's Gemini API; others use OpenAI-compatible `Bearer` auth or `LLM_API_URL`).
- **Rate limit (`429`) or timeout (`504`):**
  - BriefReady automatically retries twice (`2s`, then `5s`) and tries `LLM_FALLBACK_MODEL`. Switching `LLM_MODEL` to a faster model such as `gemini-3.5-flash-lite` avoids slow thinking timeouts.

---

## Privacy & AI Assistance Disclosure

- **Privacy:** BriefReady stores **nothing** in `localStorage`, `sessionStorage`, cookies, or any database. Every page refresh starts in a clean empty state, and requests are forwarded only to the configured model API at the moment you click **Analyse request** or **Update brief**. Avoid pasting sensitive personal data.
- **AI assistance disclosure:**
  - **Development:** AI coding tools (**Antigravity**) were used during development for scaffolding, implementation, refactoring, and test authoring.
  - **Runtime:** BriefReady calls the configured **Google Gemini API** (or OpenAI-compatible language-model API via `api/llm.js`) to extract structured review items (`confirmed`, `unclear`, `missing`). All brief sections, checklists, follow-up questions, client messages, and exports are generated deterministically in code with quote validation so unverified details are never presented as confirmed.

---

## Known Limitations

- **Rasterized PDF text:** To render Devanagari Hindi vowel signs and conjuncts accurately in browsers without relying on OS fonts, **Download PDF** renders blocks using `Noto Sans Devanagari` + `html2canvas` into `jsPDF`. Text inside `.pdf` exports is therefore high-DPI image-based (not selectable text), whereas `.docx`, `.md`, and `.txt` exports contain native selectable UTF-8 text.
- **Rule-based vague-term dictionary:** Vague-word detection uses curated English, Hinglish, and Devanagari lists (`src/lib/vagueTerms*.js`) and may not catch every uncommon regional slang phrase.
- **Stateless session:** Refreshing the browser clears the current brief and analysis (by design for privacy).
- **Free-tier quotas:** Heavy consecutive runs can hit upstream Gemini free-tier RPM/quota limits (`429`/`503`).

---

## Further Documentation

- [docs/ARCHITECTURE.md](file:///c:/Users/sanja/Desktop/BriefReady/docs/ARCHITECTURE.md) — Components, data flow, validation layers, prompts, error handling, and technical decisions
- [docs/ROADMAP.md](file:///c:/Users/sanja/Desktop/BriefReady/docs/ROADMAP.md) — Short-term, mid-term, and long-term plans and current non-goals
- [CHANGELOG.md](file:///c:/Users/sanja/Desktop/BriefReady/CHANGELOG.md) — Round-by-round changelog
- [tests/MANUAL_TESTS.md](file:///c:/Users/sanja/Desktop/BriefReady/tests/MANUAL_TESTS.md) — Manual QA checklist
- [tests/results.md](file:///c:/Users/sanja/Desktop/BriefReady/tests/results.md) — Automated test and sample evaluation report

---

## Contributions

Solo participant — **Sanjay Bhati** — performed all roles (product design, prompt engineering, frontend development, serverless API implementation, validation & reliability engineering, testing, and documentation).
