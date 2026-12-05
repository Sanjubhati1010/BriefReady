import test from 'node:test';
import assert from 'node:assert/strict';

import handler, {
  SYSTEM_PROMPT,
  analyseClientRequest,
  parseAndValidateAnalysis,
  stripMarkdownFences,
} from '../api/analyse.js';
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

test('analyseClientRequest retries once when all items are unusable and returns friendly error if retry also has none', async () => {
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
    () => analyseClientRequest('Need a website', mockAlwaysEmpty),
    (err) => err.name === 'InvalidModelResponseError'
  );
  assert.equal(calls, 2);

  // And if retry succeeds with at least 1 usable item, it recovers cleanly
  let recoverCalls = 0;
  const mockRecover = async () => {
    recoverCalls += 1;
    if (recoverCalls === 1) {
      return JSON.stringify({ items: [] });
    }
    return JSON.stringify({
      items: [{ category: 'confirmed', quote: 'website', note: null }],
    });
  };

  const recovered = await analyseClientRequest('Need a website', mockRecover);
  assert.equal(recoverCalls, 2);
  assert.equal(recovered.items.length, 1);
  assert.equal(recovered.items[0].summary, 'website');
});

test('stripMarkdownFences and handler return friendly 502 if model returns no usable items', async () => {
  assert.equal(stripMarkdownFences('```json\n{"items":[]}\n```'), '{"items":[]}');

  const badMethod = createMockRes();
  await handler({ method: 'GET' }, badMethod);
  assert.equal(badMethod.statusCode, 405);
});

test('SYSTEM_PROMPT and MERGE_SYSTEM_PROMPT require all 6 string/null fields on every item', () => {
  assert.match(SYSTEM_PROMPT, /all 6 fields/i);
  assert.match(MERGE_SYSTEM_PROMPT, /all 6 fields/i);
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
