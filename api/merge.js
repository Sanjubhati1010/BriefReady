import {
  InvalidModelResponseError,
  MAX_REQUEST_CHARS,
  readRequestBody,
  runModelWithJsonRetry,
  TOTAL_ANALYSIS_BUDGET_MS,
} from './analyse.js';
import { callModel, LlmServiceError } from './llm.js';

export const MERGE_SYSTEM_PROMPT = `You are BriefReady, an analyst merging a client's follow-up reply into an existing project scope review.

You MUST return ONLY valid JSON matching this exact schema (no markdown fences, no commentary, no extra top-level keys):
{
  "items": [
    {
      "id": "1",
      "category": "confirmed" | "unclear" | "missing",
      "topic": "short label, e.g. Deliverable, Style, Timeline, Pages, Features, Content supplier, Budget, Definition of done",
      "summary": "one short neutral phrase or sentence without third-person 'The client wants...'",
      "quote": "EXACT words copied from the client's reply or original request, or null for missing",
      "note": "why it is confirmed, unclear, or missing"
    }
  ]
}

Follow every rule strictly:
1. Work for any kind of freelance request and support English, Roman-script Hinglish, or Devanagari Hindi (or mixed). Keep every "quote" in the exact original script (never transliterate Devanagari into Roman script or translate quotes into English), copied character-for-character.
2. NEVER assume, extrapolate, or invent requirements not stated in the original request or the client's reply.
3. Keep existing "confirmed" items confirmed unless the client's reply explicitly changes or overrides them.
4. Move an "unclear" or "missing" item to "confirmed" ONLY if the client's reply clearly and specifically answers it. When moving an item to "confirmed", update "summary", copy the exact answering phrase from the client's reply into "quote" character-for-character, and note what was clarified.
5. If the client's reply partially answers an item or uses vague words (e.g. modern, jaldi, mast, ASAP, simple), keep it "unclear" with the exact quote from the reply explaining what still needs clarification.
6. If the client's reply introduces new concrete requirements, add them as "confirmed" items with exact quotes from the reply (or "unclear" if vague).
7. Any "missing" item not answered in the reply stays "missing" with "quote": null.
8. For "confirmed" and "unclear" items, "quote" MUST appear character-for-character in either the client's reply or the original request.
9. Every item in "items" MUST include all 6 fields with the exact types: "id" (non-empty string, e.g. "1"), "category" ("confirmed" | "unclear" | "missing"), "topic" (non-empty string), "summary" (non-empty string), "quote" (string or null — never omit), and "note" (string — never null or omitted).`;

export function validateMergeBody(body) {
  if (body && body.__tooLarge) {
    return { status: 413, error: 'Request body is too large.' };
  }

  if (body && body.__parseError) {
    return { status: 400, error: body.__parseError };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      status: 400,
      error: 'Request body must be a JSON object with originalText, items, and replyText.',
    };
  }

  if (typeof body.originalText !== 'string' || !body.originalText.trim()) {
    return { status: 400, error: 'Field "originalText" is required and must be a non-empty string.' };
  }

  if (body.originalText.length > MAX_REQUEST_CHARS) {
    return {
      status: 400,
      error: `Original request exceeds ${MAX_REQUEST_CHARS} characters.`,
    };
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return { status: 400, error: 'Field "items" must be a non-empty array of review items.' };
  }

  if (typeof body.replyText !== 'string' || !body.replyText.trim()) {
    return { status: 400, error: 'Field "replyText" is required and cannot be empty.' };
  }

  if (!/[\p{L}\p{N}]/u.test(body.replyText)) {
    return {
      status: 400,
      error: 'Please paste a reply with words or numbers (not only emojis or symbols).',
    };
  }

  if (body.replyText.length > MAX_REQUEST_CHARS) {
    return {
      status: 400,
      error: `Client reply exceeds ${MAX_REQUEST_CHARS} characters.`,
    };
  }

  return null;
}

function buildMergeUserPrompt(originalText, items, replyText) {
  return [
    'Merge the client reply into the current review items and return ONLY the updated JSON object.',
    '',
    'Original request:',
    `"""\n${originalText}\n"""`,
    '',
    'Current review items JSON:',
    JSON.stringify({ items }, null, 2),
    '',
    "Client's reply:",
    `"""\n${replyText}\n"""`,
  ].join('\n');
}

function buildMergeRetryPrompt(originalText, items, replyText) {
  return [
    'Your previous output was not valid JSON matching the required schema. Return ONLY raw JSON with an "items" array.',
    '',
    'Original request:',
    `"""\n${originalText}\n"""`,
    '',
    'Current review items JSON:',
    JSON.stringify({ items }, null, 2),
    '',
    "Client's reply:",
    `"""\n${replyText}\n"""`,
  ].join('\n');
}

export async function mergeClientReply(
  { originalText, items, replyText },
  modelCaller = callModel,
  totalBudgetMs = TOTAL_ANALYSIS_BUDGET_MS,
  options = {}
) {
  return runModelWithJsonRetry(
    MERGE_SYSTEM_PROMPT,
    buildMergeUserPrompt(originalText, items, replyText),
    buildMergeRetryPrompt(originalText, items, replyText),
    modelCaller,
    totalBudgetMs,
    options
  );
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const body = await readRequestBody(req);
  const validationError = validateMergeBody(body);
  if (validationError) {
    return res.status(validationError.status).json({ error: validationError.error });
  }

  try {
    const result = await mergeClientReply({
      originalText: body.originalText,
      items: body.items,
      replyText: body.replyText,
    });
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof LlmServiceError) {
      return res.status(error.status).json({ error: error.message });
    }

    if (error instanceof InvalidModelResponseError) {
      return res.status(502).json({
        error: 'The AI service returned an invalid response format while merging the reply. Please try again.',
      });
    }

    return res.status(500).json({
      error: 'Unexpected server error while merging the client reply.',
    });
  }
}
