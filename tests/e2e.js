import assert from 'node:assert/strict';
import analyseHandler from '../api/analyse.js';
import mergeHandler from '../api/merge.js';
import {
  detectVagueTerms,
  findQuoteRangeInText,
  mergeVagueTerms,
  summarizeMergeChanges,
  validateItems,
} from '../src/lib/analysisUtils.js';
import {
  BRIEF_SECTIONS,
  buildClientQuestions,
  buildDeliverablesChecklist,
  buildDraftBrief,
} from '../src/lib/briefGenerators.js';
import { buildExportDocumentData } from '../src/lib/exportUtils.js';
import {
  buildClientMessage,
  buildScopeConfirmationMessage,
  detectRequestLanguage,
} from '../src/lib/messageUtils.js';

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

async function callHandler(handler, method, body) {
  const req = { method, body };
  const res = createMockRes();
  await handler(req, res);
  return res;
}

function assertValidItemShapes(items) {
  assert.ok(Array.isArray(items) && items.length > 0, 'Expected non-empty items array');
  for (const item of items) {
    assert.equal(typeof item.id, 'string');
    assert.ok(['confirmed', 'unclear', 'missing'].includes(item.category));
    assert.equal(typeof item.topic, 'string');
    assert.equal(typeof item.summary, 'string');
    assert.ok(item.quote === null || typeof item.quote === 'string');
    assert.equal(typeof item.note, 'string');
  }
}

function assertNoInventedQuotesOrBriefLines(sourceText, mergedItems, draftBrief) {
  for (const item of mergedItems) {
    if (item.category === 'missing') {
      assert.equal(item.quote, null, `Missing item "${item.topic}" must have quote = null`);
    } else if (item.quote !== null) {
      const range = findQuoteRangeInText(sourceText, item.quote);
      assert.ok(range, `Quote "${item.quote}" was not found in source text`);
    }
    if (item.category === 'confirmed') {
      assert.ok(item.quote, `Confirmed item "${item.topic}" must have a grounded quote`);
    }
  }

  const confirmedBullets = new Set(
    mergedItems
      .filter((item) => item.category === 'confirmed')
      .map((item) => `- ${item.summary}`)
  );
  const headings = new Set(BRIEF_SECTIONS);
  const lines = draftBrief
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (headings.has(line) || line === 'To be confirmed') {
      continue;
    }
    assert.ok(
      confirmedBullets.has(line),
      `Untraceable line appeared in Draft brief: "${line}"`
    );
  }
}

const LONG_REQUEST = [
  'We are launching a boutique fitness and nutrition studio in Pune and need a 7-page responsive website.',
  'Pages required: Home, Programs, Trainers, Membership Pricing, Testimonials, Blog, and Contact/Book Trial.',
  'The site must include an online class booking form, trainer profile cards, and a newsletter signup form.',
  'Launch target is 30 November and our total budget is INR 65,000.',
  'We will provide all trainer photos, studio logos, and program descriptions in a shared Google Drive folder next Monday.',
  'Definition of done: responsive desktop and mobile pages deployed to our Vercel account with source code in GitHub.',
  'Additional context and notes for the studio pages: ',
  'Each program page should list class timings, beginner vs intermediate levels, and studio address details. '.repeat(26),
]
  .join(' ')
  .slice(0, 3800);

const LIVE_CASES = [
  {
    name: 'English request',
    text: 'Need a 6-page website for our dental clinic with an appointment booking form. Launch target is May 15, budget around $1,200.',
    expectConfirmedDeliverable: true,
  },
  {
    name: 'Hinglish request',
    text: 'Ek mast sa gym ka poster bana do.',
    expectConfirmedDeliverable: true,
  },
  {
    name: 'Devanagari request',
    text: 'मुझे अपने कोचिंग सेंटर के लिए एक मॉडर्न और तेज़ वेबसाइट चाहिए जो अच्छी दिखे।',
    expectConfirmedDeliverable: true,
  },
  {
    name: 'Long request (~3800 chars)',
    text: LONG_REQUEST,
    expectConfirmedDeliverable: true,
  },
  {
    name: 'Very short valid request (15 chars)',
    text: 'Need a website.',
    expectConfirmedDeliverable: true,
  },
];

async function run() {
  if (!process.env.LLM_API_KEY || !process.env.LLM_MODEL) {
    console.error('Missing LLM_API_KEY or LLM_MODEL in .env. Cannot run test:e2e.');
    process.exit(1);
  }

  console.log(`Running E2E smoke tests with model "${process.env.LLM_MODEL}"...\n`);

  // 1. Negative / validation checks (zero API calls)
  const invalidCases = [
    { label: 'Empty text', body: { text: '' }, expectedStatus: 400 },
    { label: 'Very short (<10 chars)', body: { text: 'hi' }, expectedStatus: 400 },
    { label: 'Emoji-only text', body: { text: '🚀🔥💯' }, expectedStatus: 400 },
    { label: 'Over 4000 chars', body: { text: 'a'.repeat(4001) }, expectedStatus: 400 },
  ];

  for (const check of invalidCases) {
    const res = await callHandler(analyseHandler, 'POST', check.body);
    assert.equal(
      res.statusCode,
      check.expectedStatus,
      `${check.label}: expected ${check.expectedStatus}, got ${res.statusCode}`
    );
    assert.equal(typeof res.body?.error, 'string');
    console.log(`✔ Validation check passed: ${check.label} -> ${res.statusCode}`);
  }

  // 2. Live E2E analysis cases
  let shortCaseResult = null;

  for (let i = 0; i < LIVE_CASES.length; i += 1) {
    const testCase = LIVE_CASES[i];
    if (i > 0) {
      await new Promise((resolve) => setTimeout(resolve, 4200));
    }

    const res = await callHandler(analyseHandler, 'POST', { text: testCase.text });
    assert.equal(
      res.statusCode,
      200,
      `${testCase.name}: expected 200, got ${res.statusCode} (${res.body?.error || 'no error'})`
    );
    assertValidItemShapes(res.body.items);

    const { items: validatedItems } = validateItems(testCase.text, res.body.items);
    const vague = detectVagueTerms(testCase.text);
    const mergedItems = mergeVagueTerms(validatedItems, testCase.text);
    const brief = buildDraftBrief(mergedItems);
    const checklist = buildDeliverablesChecklist(mergedItems);
    const questions = buildClientQuestions(mergedItems);
    const language = detectRequestLanguage(testCase.text);
    const msg = buildClientMessage({
      items: mergedItems,
      questions,
      channel: 'whatsapp',
      tone: 'friendly',
      language,
    });
    const exportDoc = buildExportDocumentData({
      draftBriefText: brief,
      checklistItems: checklist,
      clientQuestions: questions,
      originalRequest: testCase.text,
    });

    assertNoInventedQuotesOrBriefLines(testCase.text, mergedItems, brief);
    assert.ok(checklist.length >= 1);
    assert.ok(msg.fullText.length > 0);
    assert.equal(exportDoc.isEmpty, false);

    if (testCase.expectConfirmedDeliverable) {
      const hasConfirmedDeliverable = mergedItems.some(
        (item) =>
          item.category === 'confirmed' &&
          item.topic.toLowerCase().includes('deliverable')
      );
      assert.ok(
        hasConfirmedDeliverable,
        `${testCase.name}: expected at least one confirmed Deliverable item`
      );
    }

    if (testCase.text === 'Need a website.') {
      shortCaseResult = { text: testCase.text, items: mergedItems };
    }

    const confirmedCount = mergedItems.filter((x) => x.category === 'confirmed').length;
    console.log(
      `✔ E2E passed: ${testCase.name} (items=${mergedItems.length}, confirmed=${confirmedCount}, vague=${vague.length})`
    );
  }

  // 3. Live E2E merge flow using the short website request + reply
  await new Promise((resolve) => setTimeout(resolve, 4200));
  const replyText = 'We need 5 pages with a contact form. Launch by May 20 and budget is ₹40,000.';
  const mergeRes = await callHandler(mergeHandler, 'POST', {
    originalText: shortCaseResult.text,
    items: shortCaseResult.items,
    replyText,
  });
  assert.equal(
    mergeRes.statusCode,
    200,
    `Merge E2E: expected 200, got ${mergeRes.statusCode} (${mergeRes.body?.error || 'no error'})`
  );
  assertValidItemShapes(mergeRes.body.items);

  const combinedText = `${shortCaseResult.text}\n\n${replyText}`;
  const { items: mergedValidated } = validateItems(combinedText, mergeRes.body.items);
  const mergedFinal = mergeVagueTerms(mergedValidated, replyText);
  const updatedBrief = buildDraftBrief(mergedFinal);
  const updatedQuestions = buildClientQuestions(mergedFinal);
  const changeSummary = summarizeMergeChanges(shortCaseResult.items, mergedFinal);
  const confirmationMsg = buildScopeConfirmationMessage({
    items: mergedFinal,
    questions: updatedQuestions,
    language: 'english',
    tone: 'friendly',
  });

  assertNoInventedQuotesOrBriefLines(combinedText, mergedFinal, updatedBrief);
  assert.ok(
    changeSummary.newlyConfirmedCount >= 1,
    `Expected merge to confirm new items, got ${changeSummary.newlyConfirmedCount}`
  );
  assert.ok(confirmationMsg.endsWith('Please reply OK to confirm'));

  console.log(
    `✔ E2E passed: /api/merge (${changeSummary.summaryText}, remainingQuestions=${updatedQuestions.length})`
  );
  console.log('\nAll E2E smoke tests passed.');
}

run().catch((err) => {
  console.error('\n✖ E2E smoke test failed:', err.message);
  process.exit(1);
});
