# BriefReady

BriefReady helps freelancers turn a client's project request into an editable draft brief separating what is **Confirmed**, **Unclear**, and **Missing** without inventing requirements.

## Project structure

- `src/components` — UI components (`RequestForm`, `PlaceholderSections`)
- `src/lib` — Shared constants and validation utilities
- `api` — Vercel-style serverless endpoint (`api/analyse.js`) and isolated LLM client (`api/llm.js`)

## Environment variables

Copy `.env.example` to `.env` when you are ready to connect an LLM provider:

```bash
cp .env.example .env
```

- `LLM_API_KEY` — API key for your chosen LLM provider
- `LLM_MODEL` — Model identifier to use

> Do not commit `.env` or hard-code API keys in source files.

## Running locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the development server (serves both the React frontend and `/api/*` endpoints at `http://localhost:5173`, with no Vercel CLI or login needed):

   ```bash
   npm run dev
   ```

3. Build for production:

   ```bash
   npm run build
   ```
