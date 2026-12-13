# BriefReady Roadmap

BriefReady is currently a stateless, privacy-first MVP designed to help individual freelancers turn raw client requests into grounded, editable briefs. Below is the planned progression and what remains intentionally out of scope today.

---

## Short-Term (Next 2–4 Weeks)

- **Saved brief templates per discipline:**
  - *Why:* A web developer's default checklist differs from a video editor's or copywriter's. Discipline-specific section templates (e.g. aspect ratio & raw footage for video; word count & SEO keywords for writing) will make generated drafts and questions sharper with zero extra AI calls.
- **Selective PDF text layer / server-optional headless PDF option:**
  - *Why:* Today's browser PDF uses `html2canvas` so Devanagari shapes cleanly without OS font assumptions, making PDF text rasterized. Adding an optional print-stylesheet view (`@media print`) gives desktop users a crisp, selectable-text PDF via browser Print → Save as PDF alongside one-click `Download PDF`.
- **Keyboard shortcut & quick-copy toast polish:**
  - *Why:* `Ctrl+Enter` to analyse and a non-intrusive status summary help heavy users process multiple client inquiries quickly.

---

## Mid-Term (1–3 Months)

- **Additional Indian & global languages:**
  - *Why:* Freelancers across India and globally receive requests in Marathi, Tamil, Telugu, Bengali, Gujarati, and Spanish. Adding per-language `vagueTerms*.js` dictionaries and language-matched client message templates extends the deterministic reliability layer cleanly.
- **Label & vague-term feedback loop:**
  - *Why:* Letting users mark a flagged vague word as `"False positive"` or `"Missed vague word"` (exportable as anonymized JSON rules) helps refine the deterministic dictionaries and prompt examples based on real freelance workflows.
- **Optional encrypted local-only draft history (opt-in):**
  - *Why:* Some freelancers juggle 3–5 concurrent client threads over a week. An explicitly opt-in, client-side-only encrypted workspace (leaving the default stateless `"never stored"` mode intact) would preserve follow-up context without adding a server database.

---

## Long-Term (3+ Months)

- **Integrations with chat and project tools:**
  - *Why:* Once a brief is confirmed, freelancers want to push the Deliverables checklist and Draft brief straight into **Notion**, **Linear**, **Trello**, or **Google Docs**, or draft replies in **Gmail** / **WhatsApp Business** without manual copy-paste.
- **Team / agency sharing:**
  - *Why:* Small studios often have an account manager clarify scope and hand the confirmed brief to a designer or developer. Shareable read-only/commentable brief snapshots (opt-in) would streamline handoffs.
- **Privacy-first client-side PII pre-redaction & local LLM support:**
  - *Why:* Many client emails include phone numbers, addresses, or tax IDs. Adding client-side regex/NER masking before sending text to `/api/analyse` (and restoring masked tokens locally) plus documented local Ollama/LM Studio profiles via `LLM_API_URL` lets privacy-sensitive freelancers run BriefReady with zero third-party data sharing.

---

## Explicitly Out of Scope Today

- **User accounts, authentication, and server-side databases:** Keeping BriefReady stateless avoids storing client requests or personal data on servers.
- **Automated pricing, hours estimation, or contract generation:** BriefReady only structures what the client actually stated and flags gaps; pricing and legal terms remain the freelancer's judgment.
- **Autonomous sending of emails or WhatsApp messages:** BriefReady prepares editable drafts and opens user-controlled `wa.me` / `mailto:` links so the freelancer always reviews before sending.
