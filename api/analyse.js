import { callModel, LlmServiceError } from './llm.js';

export const MAX_REQUEST_CHARS = 4000;
export const MIN_REQUEST_CHARS = 10;
export const TOTAL_ANALYSIS_BUDGET_MS = 56_000;
export const RETRY_DELAYS_MS = [2_000, 5_000];
const PER_ATTEMPT_TIMEOUT_MS = 25_000;
const MIN_RETRY_TIMEOUT_MS = 1_000;
const ALLOWED_CATEGORIES = new Set(['confirmed', 'unclear', 'missing']);
const MAX_BODY_BYTES = 64 * 1024;
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

export const SYSTEM_PROMPT = `You are BriefReady, an analyst that converts a freelancer's client project request into structured scope-review items.

You MUST return ONLY valid JSON matching this exact schema (no markdown fences, no commentary, no extra top-level keys):
{
  "items": [
    {
      "id": "1",
      "category": "confirmed" | "unclear" | "missing",
      "topic": "short label, e.g. Deliverable, Style, Timeline, Pages, Features, Content supplier, Budget, Definition of done",
      "summary": "one short neutral phrase or sentence without third-person 'The client wants...'",
      "quote": "EXACT words copied from the request, or null for missing",
      "note": "why it is unclear or why it matters"
    }
  ]
}

Follow every rule strictly:
1. Work for any kind of freelance request: web, app, graphic design, writing, video, marketing, and similar services.
2. The request may be in English, Roman-script Hinglish, or Devanagari Hindi (or mixed). Keep every "quote" in the exact original script (never transliterate Devanagari into Roman script or translate quotes into English), copied character-for-character from the request.
3. If the request states WHAT is to be made (for example: website, app, poster, video, article/articles, logo, design, campaign), you MUST include it as a "confirmed" item with "topic": "Deliverable" whose "quote" is the exact phrase stating what is to be made (for example: "Build a modern website", "Ek mast sa gym ka poster bana do", "Tech pe 3 articles likh do", or "एक मस्त सा पोस्टर बना दो"). Missing scope details like page count, features, or dimensions belong in separate "missing" items (such as "Pages" or "Features"), NOT under "Deliverable".
4. Use "confirmed" ONLY if the request clearly and explicitly states the detail.
5. Use "unclear" if a vague word or ambiguous statement is present (for example: modern, fast, simple, ASAP, jaldi, mast, achha, viral, अच्छा, बढ़िया, जल्दी, मस्त, सिंपल, मॉडर्न). Vague words inside a confirmed Deliverable phrase (for example "modern" inside "Build a modern website" or "मस्त" inside "मस्त सा पोस्टर") MUST be flagged separately as "unclear" items (for example "topic": "Style", "quote": "modern" or "quote": "मस्त"). The same quoted phrase or words from it may be used by more than one item.
6. Use "missing" for important project details not mentioned at all, and set "quote" to null.
7. NEVER assume, extrapolate, or invent requirements that are not in the request.
8. For "confirmed" and "unclear" items, "quote" MUST be copied character-for-character from the client request.
9. Cover topics relevant to the kind of work requested (for example: pages, features, and content supplier for websites; word count, tone, and target audience for writing; footage, duration, and references for video; deliverables, timeline, budget, and definition of done where applicable).
10. Every item in "items" MUST include all 6 fields with the exact types: "id" (non-empty string, e.g. "1"), "category" ("confirmed" | "unclear" | "missing"), "topic" (non-empty string), "summary" (non-empty string), "quote" (string or null — never omit), and "note" (string — never null or omitted).`;

export class InvalidModelResponseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidModelResponseError';
  }
}

export function stripMarkdownFences(rawText) {
  if (typeof rawText !== 'string') {
    return '';
  }
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function normalizeModelItem(item, index) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return null;
  }

  const category =
    typeof item.category === 'string' ? item.category.trim().toLowerCase() : '';
  if (!ALLOWED_CATEGORIES.has(category)) {
    return null;
  }

  const id =
    typeof item.id === 'string' && item.id.trim()
      ? item.id.trim()
      : typeof item.id === 'number' && Number.isFinite(item.id)
        ? String(item.id)
        : String(index + 1);

  const rawTopic = typeof item.topic === 'string' ? item.topic.trim() : '';
  const topic = rawTopic || 'General';

  let quote = null;
  if (category !== 'missing' && typeof item.quote === 'string' && item.quote.trim()) {
    quote = item.quote;
  }

  const rawSummary = typeof item.summary === 'string' ? item.summary.trim() : '';
  let summary = rawSummary;
  if (!summary && quote) {
    summary = quote.trim();
  } else if (!summary && rawTopic) {
    summary = `Detail about ${rawTopic}`;
  }

  // Drop items that have neither summary, quote, nor a specific topic.
  if (!summary) {
    return null;
  }

  const note =
    typeof item.note === 'string'
      ? item.note.trim()
      : typeof item.note === 'number' && Number.isFinite(item.note)
        ? String(item.note)
        : '';

  return {
    id,
    category,
    topic,
    summary,
    quote,
    note,
  };
}

export function parseAndValidateAnalysis(rawText) {
  const cleaned = stripMarkdownFences(rawText);
  if (!cleaned) {
    throw new InvalidModelResponseError('Model returned an empty response.');
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new InvalidModelResponseError('Model output is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new InvalidModelResponseError('Model output must be a JSON object.');
  }

  if (!Array.isArray(parsed.items)) {
    throw new InvalidModelResponseError('Model output must include an "items" array.');
  }

  const normalizedItems = parsed.items
    .map((item, index) => normalizeModelItem(item, index))
    .filter(Boolean);

  if (normalizedItems.length === 0) {
    throw new InvalidModelResponseError(
      'Model output did not contain any usable review items.'
    );
  }

  return { items: normalizedItems };
}

function buildUserPrompt(text) {
  return `Analyse the following client project request and return ONLY the JSON object specified in your instructions.\n\nClient request:\n"""\n${text}\n"""`;
}

function buildRetryPrompt(text) {
  return `Your previous output was not valid JSON matching the required schema. Return ONLY raw JSON with an "items" array (no markdown fences, no explanation).\n\nClient request:\n"""\n${text}\n"""`;
}

export async function readRequestBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return { __parseError: 'Invalid JSON in request body.' };
      }
    }
    return req.body;
  }

  if (typeof req[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    let totalBytes = 0;

    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      totalBytes += buffer.length;
      if (totalBytes > MAX_BODY_BYTES) {
        return { __tooLarge: true };
      }
      chunks.push(buffer);
    }

    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw);
    } catch {
      return { __parseError: 'Invalid JSON in request body.' };
    }
  }

  return null;
}

export function validateInputBody(body) {
  if (body && body.__tooLarge) {
    return { status: 413, error: 'Request body is too large.' };
  }

  if (body && body.__parseError) {
    return { status: 400, error: body.__parseError };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      status: 400,
      error: 'Request body must be a JSON object with a "text" field.',
    };
  }

  if (body.text === undefined || body.text === null) {
    return { status: 400, error: 'Missing required field "text".' };
  }

  if (typeof body.text !== 'string') {
    return { status: 400, error: 'Field "text" must be a string.' };
  }

  if (!body.text.trim()) {
    return { status: 400, error: 'Client request text cannot be empty.' };
  }

  if (!HAS_LETTER_OR_DIGIT.test(body.text)) {
    return {
      status: 400,
      error: 'Please include words or numbers describing the project (not only emojis or symbols).',
    };
  }

  if (body.text.trim().length < MIN_REQUEST_CHARS) {
    return {
      status: 400,
      error: `Please enter at least ${MIN_REQUEST_CHARS} characters so there is enough detail to analyse.`,
    };
  }

  if (body.text.length > MAX_REQUEST_CHARS) {
    return {
      status: 400,
      error: `Client request exceeds ${MAX_REQUEST_CHARS} characters.`,
    };
  }

  return null;
}

function defaultWait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableFailure(error) {
  if (error instanceof InvalidModelResponseError) {
    return true;
  }
  if (error instanceof LlmServiceError) {
    if (error.code === 'LLM_NOT_CONFIGURED') {
      return false;
    }
    return error.status === 504 || error.status === 503 || error.status === 429;
  }
  return false;
}

export async function runModelWithJsonRetry(
  systemPrompt,
  userPrompt,
  retryPrompt,
  modelCaller = callModel,
  totalBudgetMs = TOTAL_ANALYSIS_BUDGET_MS,
  options = {}
) {
  const startedAt = Date.now();
  const waitFn = typeof options.waitFn === 'function' ? options.waitFn : defaultWait;
  const retryDelays = Array.isArray(options.retryDelaysMs)
    ? options.retryDelaysMs
    : RETRY_DELAYS_MS;
  const perAttemptTimeoutMs =
    typeof options.perAttemptTimeoutMs === 'number' && options.perAttemptTimeoutMs > 0
      ? options.perAttemptTimeoutMs
      : PER_ATTEMPT_TIMEOUT_MS;
  const fallbackModel = (
    options.fallbackModel !== undefined
      ? String(options.fallbackModel || '')
      : process.env.LLM_FALLBACK_MODEL || ''
  ).trim();
  const primaryModel = (process.env.LLM_MODEL || '').trim();

  let lastError = null;
  const maxPrimaryAttempts = 1 + retryDelays.length;

  for (let attempt = 0; attempt < maxPrimaryAttempts; attempt += 1) {
    const elapsedMs = Date.now() - startedAt;
    const remainingMs = totalBudgetMs - elapsedMs;
    if (remainingMs <= MIN_RETRY_TIMEOUT_MS) {
      break;
    }

    const promptToSend =
      attempt > 0 && lastError instanceof InvalidModelResponseError
        ? retryPrompt
        : userPrompt;

    try {
      const raw = await modelCaller(systemPrompt, promptToSend, {
        timeoutMs: Math.min(perAttemptTimeoutMs, remainingMs),
      });
      return parseAndValidateAnalysis(raw);
    } catch (error) {
      lastError = error;

      const isLastPrimaryAttempt = attempt >= maxPrimaryAttempts - 1;
      if (isLastPrimaryAttempt || !isRetryableFailure(error)) {
        break;
      }

      const delayMs = retryDelays[attempt] ?? 0;
      const afterErrorRemainingMs = totalBudgetMs - (Date.now() - startedAt);
      if (afterErrorRemainingMs <= delayMs + MIN_RETRY_TIMEOUT_MS) {
        break;
      }

      if (delayMs > 0) {
        await waitFn(delayMs);
      }
    }
  }

  // Try ONE fallback model if configured and distinct from primary model.
  if (
    fallbackModel &&
    fallbackModel !== primaryModel &&
    !(lastError instanceof LlmServiceError && lastError.code === 'LLM_NOT_CONFIGURED')
  ) {
    const remainingForFallback = totalBudgetMs - (Date.now() - startedAt);
    if (remainingForFallback > MIN_RETRY_TIMEOUT_MS) {
      console.error('[analyse] Primary model failed; trying fallback model', {
        fallbackModel,
      });
      const fallbackRaw = await modelCaller(systemPrompt, userPrompt, {
        timeoutMs: Math.min(perAttemptTimeoutMs, remainingForFallback),
        model: fallbackModel,
      });
      return parseAndValidateAnalysis(fallbackRaw);
    }
  }

  if (lastError) {
    throw lastError;
  }

  throw new LlmServiceError(
    'The AI service timed out before completing the request. Please try again.',
    504,
    'LLM_RETRY_BUDGET_EXHAUSTED'
  );
}

export async function analyseClientRequest(
  text,
  modelCaller = callModel,
  totalBudgetMs = TOTAL_ANALYSIS_BUDGET_MS,
  options = {}
) {
  return runModelWithJsonRetry(
    SYSTEM_PROMPT,
    buildUserPrompt(text),
    buildRetryPrompt(text),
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
  const validationError = validateInputBody(body);
  if (validationError) {
    return res.status(validationError.status).json({ error: validationError.error });
  }

  try {
    const result = await analyseClientRequest(body.text);
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof LlmServiceError) {
      return res.status(error.status).json({ error: error.message });
    }

    if (error instanceof InvalidModelResponseError) {
      return res.status(502).json({
        error: 'The AI service returned an invalid response format. Please try again.',
      });
    }

    return res.status(500).json({
      error: 'Unexpected server error while analysing the request.',
    });
  }
}
