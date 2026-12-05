const DEFAULT_API_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_TIMEOUT_MS = 25_000;

export class LlmServiceError extends Error {
  constructor(message, status = 502, code = 'LLM_ERROR') {
    super(message);
    this.name = 'LlmServiceError';
    this.status = status;
    this.code = code;
  }
}

function extractMessageText(data) {
  const content = data?.choices?.[0]?.message?.content;

  if (typeof content === 'string') {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('');
  }

  return '';
}

/**
 * Isolated provider call for language-model completions.
 * Swap the endpoint/payload mapping here to change LLM providers.
 * Reads LLM_API_KEY and LLM_MODEL exclusively from server environment variables.
 */
export async function callModel(systemPrompt, userPrompt, options = {}) {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim();

  if (!apiKey || !model) {
    throw new LlmServiceError(
      'AI service is not configured. Set LLM_API_KEY and LLM_MODEL on the server.',
      503,
      'LLM_NOT_CONFIGURED'
    );
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(DEFAULT_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new LlmServiceError(
        'The AI service timed out before responding. Please try again.',
        504,
        'LLM_TIMEOUT'
      );
    }

    throw new LlmServiceError(
      'Unable to reach the AI service. Please try again shortly.',
      503,
      'LLM_UNAVAILABLE'
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new LlmServiceError(
        'The AI service is rate-limited right now. Please wait a moment and try again.',
        429,
        'LLM_RATE_LIMITED'
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new LlmServiceError(
        'The AI service rejected the server credentials or model access.',
        502,
        'LLM_AUTH_ERROR'
      );
    }

    if (response.status >= 500) {
      throw new LlmServiceError(
        'The AI service is temporarily unavailable. Please try again shortly.',
        503,
        'LLM_UNAVAILABLE'
      );
    }

    throw new LlmServiceError(
      `The AI service returned an error (status ${response.status}). Please try again.`,
      502,
      'LLM_BAD_RESPONSE'
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new LlmServiceError(
      'The AI service returned an unreadable response.',
      502,
      'LLM_INVALID_HTTP_BODY'
    );
  }

  const text = extractMessageText(data).trim();
  if (!text) {
    throw new LlmServiceError(
      'The AI service returned an empty response. Please try again.',
      502,
      'LLM_EMPTY_RESPONSE'
    );
  }

  return text;
}
