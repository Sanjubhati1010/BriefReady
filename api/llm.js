const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
export const DEFAULT_TIMEOUT_MS = 45_000;

export class LlmServiceError extends Error {
  constructor(message, status = 502, code = 'LLM_ERROR') {
    super(message);
    this.name = 'LlmServiceError';
    this.status = status;
    this.code = code;
  }
}

function sanitizeErrorMessage(message, apiKey) {
  if (typeof message !== 'string') {
    return '';
  }

  let sanitized = message.trim();
  if (apiKey) {
    sanitized = sanitized.split(apiKey).join('[REDACTED]');
  }

  sanitized = sanitized
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\bAIza[A-Za-z0-9_-]{10,}\b/g, '[REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{10,}\b/g, '[REDACTED]');

  return sanitized.slice(0, 300);
}

async function readUpstreamErrorMessage(response, apiKey) {
  let rawBody = '';
  try {
    rawBody = await response.text();
  } catch {
    return '';
  }

  if (!rawBody) {
    return '';
  }

  try {
    const parsed = JSON.parse(rawBody);
    const candidate =
      parsed?.error?.message ??
      (typeof parsed?.error === 'string' ? parsed.error : '') ??
      parsed?.message ??
      '';
    if (typeof candidate === 'string' && candidate.trim()) {
      return sanitizeErrorMessage(candidate, apiKey);
    }
  } catch {
    // Non-JSON upstream error body; fall back to sanitized text.
  }

  return sanitizeErrorMessage(rawBody.replace(/\s+/g, ' '), apiKey);
}

function buildGeminiThinkingConfig(model) {
  if (/^gemini-2\.5-pro/i.test(model)) {
    return { thinkingBudget: 128 };
  }
  if (/^gemini-2\.5/i.test(model)) {
    return { thinkingBudget: 0 };
  }
  if (/^gemini-(?:[3-9]|omni|flash-latest|pro-latest)/i.test(model)) {
    return { thinkingLevel: 'LOW' };
  }
  return undefined;
}

function buildProviderRequest(model, apiKey, systemPrompt, userPrompt) {
  const customUrl = process.env.LLM_API_URL?.trim();
  const isGemini = !customUrl && model.toLowerCase().startsWith('gemini');

  if (isGemini) {
    const thinkingConfig = buildGeminiThinkingConfig(model);
    const generationConfig = {
      temperature: 0,
      responseMimeType: 'application/json',
    };
    if (thinkingConfig) {
      generationConfig.thinkingConfig = thinkingConfig;
    }

    return {
      provider: 'gemini',
      url: `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: {
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig,
      },
    };
  }

  return {
    provider: 'openai',
    url: customUrl || OPENAI_CHAT_URL,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: {
      model,
      temperature: 0,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    },
  };
}

function extractMessageText(data, provider) {
  if (provider === 'gemini') {
    const parts = data?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      return parts
        .map((part) => (typeof part?.text === 'string' ? part.text : ''))
        .join('');
    }
    return '';
  }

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
  const model = (typeof options.model === 'string' && options.model.trim())
    ? options.model.trim()
    : process.env.LLM_MODEL?.trim();

  if (!apiKey || !model) {
    console.error('[llm] Missing server configuration for LLM_API_KEY or LLM_MODEL.');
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

  const requestConfig = buildProviderRequest(model, apiKey, systemPrompt, userPrompt);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(requestConfig.url, {
      method: 'POST',
      headers: requestConfig.headers,
      body: JSON.stringify(requestConfig.body),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      console.error('[llm] Model API request timed out', {
        provider: requestConfig.provider,
        model,
        timeoutMs,
      });
      throw new LlmServiceError(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s waiting for the AI service. Please try again.`,
        504,
        'LLM_TIMEOUT'
      );
    }

    console.error('[llm] Model API network failure', {
      provider: requestConfig.provider,
      model,
      message: sanitizeErrorMessage(error?.message || 'Network failure', apiKey),
    });
    throw new LlmServiceError(
      'Unable to reach the AI service due to a network error. Please try again shortly.',
      503,
      'LLM_UNAVAILABLE'
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const upstreamMessage = await readUpstreamErrorMessage(response, apiKey);

    console.error('[llm] Model API HTTP error', {
      provider: requestConfig.provider,
      model,
      status: response.status,
      message: upstreamMessage || '(no error message returned)',
    });

    if (response.status === 429) {
      throw new LlmServiceError(
        'Rate limit reached (HTTP 429) from the AI service. Please wait a moment and try again.',
        429,
        'LLM_RATE_LIMITED'
      );
    }

    if (response.status >= 400 && response.status < 500) {
      if (response.status === 401 || response.status === 403) {
        throw new LlmServiceError(
          `AI service 4xx key/permission error (HTTP ${response.status}). Check LLM_API_KEY and model access on the server.`,
          502,
          'LLM_4XX_ERROR'
        );
      }

      throw new LlmServiceError(
        `AI service 4xx key/model error (HTTP ${response.status})${
          upstreamMessage ? `: ${upstreamMessage}` : '. Check LLM_MODEL and request settings.'
        }`,
        502,
        'LLM_4XX_ERROR'
      );
    }

    throw new LlmServiceError(
      `The AI service is temporarily unavailable (HTTP ${response.status}). Please try again shortly.`,
      503,
      'LLM_UNAVAILABLE'
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    console.error('[llm] Model API returned non-JSON HTTP body', {
      provider: requestConfig.provider,
      model,
      status: response.status,
    });
    throw new LlmServiceError(
      'The AI service returned an unreadable response.',
      502,
      'LLM_INVALID_HTTP_BODY'
    );
  }

  const text = extractMessageText(data, requestConfig.provider).trim();
  if (!text) {
    console.error('[llm] Model API returned empty completion content', {
      provider: requestConfig.provider,
      model,
    });
    throw new LlmServiceError(
      'The AI service returned an empty response. Please try again.',
      502,
      'LLM_EMPTY_RESPONSE'
    );
  }

  return text;
}
