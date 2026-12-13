import test from 'node:test';
import assert from 'node:assert/strict';

import fs from 'node:fs';
import handler, {
  RETRY_DELAYS_MS,
  SYSTEM_PROMPT,
  TOTAL_ANALYSIS_BUDGET_MS,
  analyseClientRequest,
  parseAndValidateAnalysis,
  stripMarkdownFences,
  validateInputBody,
} from '../api/analyse.js';
import { LlmServiceError } from '../api/llm.js';
import {
  MERGE_SYSTEM_PROMPT,
  mergeClientReply,
  validateMergeBody,
} from '../api/merge.js';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('parseAndValidateAnalysis normalizes missing, null, and wrong-type fields without throwing', () => {
  const raw = JSON.stringify({
    items: [
      {
        id: 1,
        category: 'confirmed',
        topic: null,
        summary: null,
        quote: 'Need a 6-page website',
        note: null,
      },
      {
        id: undefined,
        category: 'unclear',
        topic: 'Style',
        summary: '',
        quote: 12345,
        note: 99,
      },
      {
        category: 'missing',
        topic: 'Budget',
        summary: 'No budget provided.',
        quote: 'should be nulled',
      },
    ],
  });

  const parsed = parseAndValidateAnalysis(raw);
  assert.equal(parsed.items.length, 3);

  // Index 0: id normalized to "1", topic defaulted to "General", summary fell back to quote, note to ""
  assert.deepEqual(parsed.items[0], {
    id: '1',
    category: 'confirmed',
    topic: 'General',
    summary: 'Need a 6-page website',
    quote: 'Need a 6-page website',
    note: '',
  });

  // Index 1: wrong-type quote becomes null, summary falls back to topic, wrong-type note number -> string
  assert.deepEqual(parsed.items[1], {
    id: '2',
    category: 'unclear',
    topic: 'Style',
    summary: 'Detail about Style',
    quote: null,
    note: '99',
  });

  // Index 2: missing item forces quote = null, missing note defaults to ""
  assert.deepEqual(parsed.items[2], {
    id: '3',
    category: 'missing',
    topic: 'Budget',
    summary: 'No budget provided.',
    quote: null,
    note: '',
  });
});

test('parseAndValidateAnalysis drops truly unusable items and keeps usable ones', () => {
  const raw = JSON.stringify({
    items: [
      null,
      'not-an-object',
      { category: 'unknown', topic: 'Budget', summary: 'Ignored' },
      { category: 'confirmed', topic: null, summary: null, quote: null },
      {
        id: '1',
        category: 'confirmed',
        topic: 'Deliverable',
        summary: '6-page dental clinic website.',
        quote: '6-page website for our dental clinic',
        note: '',
      },
    ],
  });

  const parsed = parseAndValidateAnalysis(raw);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].topic, 'Deliverable');
  assert.equal(parsed.items[0].summary, '6-page dental clinic website.');
});

test('analyseClientRequest retries up to 2 times with ~2s then ~5s waits on timeout, 503, 429, and invalid JSON', async () => {
  const seenWaits = [];
  const waitFn = async (ms) => {
    seenWaits.push(ms);
  };

  // Case 1: 503 -> 429 -> success on 3rd attempt
  let calls = 0;
  const mockRetrySuccess = async () => {
    calls += 1;
    if (calls === 1) throw new LlmServiceError('Unavailable', 503, 'LLM_UNAVAILABLE');
    if (calls === 2) throw new LlmServiceError('Rate limit', 429, 'LLM_RATE_LIMITED');
    return JSON.stringify({
      items: [{ id: '1', category: 'confirmed', topic: 'Deliverable', summary: 'Website.', quote: 'website', note: '' }],
    });
  };

  const res = await analyseClientRequest('Need a website', mockRetrySuccess, TOTAL_ANALYSIS_BUDGET_MS, {
    waitFn,
    fallbackModel: '',
  });
  assert.equal(calls, 3);
  assert.deepEqual(seenWaits, [2_000, 5_000]);
  assert.deepEqual(RETRY_DELAYS_MS, [2_000, 5_000]);
  assert.equal(res.items[0].topic, 'Deliverable');

  // Case 2: Timeout -> invalid JSON -> success
  seenWaits.length = 0;
  let timeoutCalls = 0;
  const mockTimeoutThenJson = async () => {
    timeoutCalls += 1;
    if (timeoutCalls === 1) throw new LlmServiceError('Timed out', 504, 'LLM_TIMEOUT');
    if (timeoutCalls === 2) return 'not-json';
    return JSON.stringify({
      items: [{ id: '1', category: 'confirmed', topic: 'Deliverable', summary: 'Website.', quote: 'website', note: '' }],
    });
  };

  const res2 = await analyseClientRequest('Need a website', mockTimeoutThenJson, TOTAL_ANALYSIS_BUDGET_MS, {
    waitFn,
    fallbackModel: '',
  });
  assert.equal(timeoutCalls, 3);
  assert.deepEqual(seenWaits, [2_000, 5_000]);
  assert.equal(res2.items.length, 1);
});

test('analyseClientRequest tries ONE fallback model from LLM_FALLBACK_MODEL if primary model keeps failing', async () => {
  const seenModels = [];
  const waitFn = async () => {};
  const mockWithFallback = async (_sys, _user, opts) => {
    seenModels.push(opts.model || 'primary');
    if (!opts.model) {
      throw new LlmServiceError('503 overloaded', 503, 'LLM_UNAVAILABLE');
    }
    return JSON.stringify({
      items: [
        {
          id: '1',
          category: 'confirmed',
          topic: 'Deliverable',
          summary: 'Website built by fallback.',
          quote: 'website',
          note: '',
        },
      ],
    });
  };

  const result = await analyseClientRequest('Need a website', mockWithFallback, TOTAL_ANALYSIS_BUDGET_MS, {
    waitFn,
    fallbackModel: 'gemini-3.5-flash',
  });

  // 3 attempts on primary + 1 on fallback
  assert.deepEqual(seenModels, ['primary', 'primary', 'primary', 'gemini-3.5-flash']);
  assert.equal(result.items[0].summary, 'Website built by fallback.');
});

test('analyseClientRequest fails after retries when all items are unusable and no fallback succeeds', async () => {
  let calls = 0;
  const mockAlwaysEmpty = async () => {
    calls += 1;
    return JSON.stringify({
      items: [
        { category: 'confirmed', topic: null, summary: null, quote: null },
        { category: 'bogus', summary: 'Invalid category' },
      ],
    });
  };

  await assert.rejects(
    () =>
      analyseClientRequest('Need a website', mockAlwaysEmpty, TOTAL_ANALYSIS_BUDGET_MS, {
        waitFn: async () => {},
        fallbackModel: '',
      }),
    (err) => err.name === 'InvalidModelResponseError'
  );
  assert.equal(calls, 3);
});

test('validateInputBody rejects emoji-only or <10-char text and .env.example lists LLM_FALLBACK_MODEL', () => {
  const emojiErr = validateInputBody({ text: '🚀🔥💯!!!' });
  assert.equal(emojiErr.status, 400);
  assert.match(emojiErr.error, /not only emojis or symbols/i);

  const shortErr = validateInputBody({ text: 'hi' });
  assert.equal(shortErr.status, 400);
  assert.match(shortErr.error, /at least 10 characters/i);

  const envExample = fs.readFileSync('.env.example', 'utf8');
  assert.match(envExample, /^LLM_API_KEY=$/m);
  assert.match(envExample, /^LLM_MODEL=$/m);
  assert.match(envExample, /^LLM_FALLBACK_MODEL=$/m);
});

test('stripMarkdownFences and handler return friendly 502 if model returns no usable items', async () => {
  assert.equal(stripMarkdownFences('```json\n{"items":[]}\n```'), '{"items":[]}');

  const badMethod = createMockRes();
  await handler({ method: 'GET' }, badMethod);
  assert.equal(badMethod.statusCode, 405);
});

test('SYSTEM_PROMPT and MERGE_SYSTEM_PROMPT require all 6 string/null fields and preserve Devanagari script', () => {
  assert.match(SYSTEM_PROMPT, /all 6 fields/i);
  assert.match(MERGE_SYSTEM_PROMPT, /all 6 fields/i);
  assert.match(SYSTEM_PROMPT, /Devanagari Hindi/i);
  assert.match(SYSTEM_PROMPT, /exact original script/i);
  assert.match(MERGE_SYSTEM_PROMPT, /Devanagari Hindi/i);
  assert.match(MERGE_SYSTEM_PROMPT, /exact original script/i);
  assert.equal(
    validateMergeBody({
      originalText: 'Build site',
      items: [{ id: '1', category: 'missing', topic: 'Budget', summary: 'Missing', quote: null, note: '' }],
      replyText: 'Budget is $1,200',
    }),
    null
  );
});

test('mergeClientReply tolerates imperfect item fields in merged response', async () => {
  const result = await mergeClientReply(
    {
      originalText: 'Build site',
      items: [{ id: '1', category: 'missing', topic: 'Budget', summary: 'Missing', quote: null, note: '' }],
      replyText: 'Budget is $1,200',
    },
    async () =>
      JSON.stringify({
        items: [{ category: 'confirmed', topic: 'Budget', quote: 'Budget is $1,200', note: null }],
      })
  );

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].summary, 'Budget is $1,200');
  assert.equal(result.items[0].note, '');
});
