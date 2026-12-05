import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIEF_SECTIONS,
  buildClientQuestions,
  buildDeliverablesChecklist,
  buildDraftBrief,
  formatQuestionsForCopy,
} from './briefGenerators.js';
import { validateClientRequest } from './requestUtils.js';

test('validateClientRequest rejects requests shorter than 10 characters', () => {
  assert.match(validateClientRequest('hi'), /at least 10 characters/i);
  assert.match(validateClientRequest('   logo   '), /at least 10 characters/i);
  assert.equal(validateClientRequest('Build a website'), null);
});

test('buildDraftBrief fills Project overview and Deliverables from confirmed Deliverable and sets others to To be confirmed', () => {
  const items = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'A 5-page business website.',
      quote: '5-page business website',
      note: 'Explicit.',
    },
    {
      id: '2',
      category: 'unclear',
      topic: 'Style',
      summary: 'Modern design requested.',
      quote: 'modern',
      note: 'Vague.',
    },
    {
      id: '3',
      category: 'missing',
      topic: 'Budget',
      summary: 'No budget mentioned.',
      quote: null,
      note: 'Missing.',
    },
  ];

  const brief = buildDraftBrief(items);

  for (const section of BRIEF_SECTIONS) {
    assert.ok(brief.includes(section), `Expected section "${section}"`);
  }
  assert.ok(brief.includes('Project overview\n- A 5-page business website.'));
  assert.ok(brief.includes('Deliverables\n- A 5-page business website.'));
  assert.ok(brief.includes('Style\nTo be confirmed'));
  assert.ok(brief.includes('Budget\nTo be confirmed'));
  assert.ok(brief.includes('Timeline\nTo be confirmed'));
  assert.equal(brief.includes('Modern design requested'), false);
});

test('buildDraftBrief keeps Project overview as To be confirmed when there is no confirmed Deliverable', () => {
  const items = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Budget',
      summary: 'Budget is $1,000.',
      quote: '$1,000',
      note: 'Confirmed.',
    },
    {
      id: '2',
      category: 'missing',
      topic: 'Deliverable',
      summary: 'Deliverable not stated.',
      quote: null,
      note: 'Missing.',
    },
  ];

  const brief = buildDraftBrief(items);
  assert.ok(brief.includes('Project overview\nTo be confirmed'));
  assert.ok(brief.includes('Deliverables\nTo be confirmed'));
  assert.ok(brief.includes('Budget\n- Budget is $1,000.'));
});

test('buildDeliverablesChecklist lists confirmed deliverables and marks unresolved ones To be confirmed', () => {
  const items = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'Build a landing page.',
      quote: 'landing page',
      note: 'Confirmed.',
    },
    {
      id: '2',
      category: 'missing',
      topic: 'Features',
      summary: 'Contact form or integrations not specified.',
      quote: null,
      note: 'Missing.',
    },
    {
      id: '3',
      category: 'missing',
      topic: 'Budget',
      summary: 'No budget provided.',
      quote: null,
      note: 'Missing.',
    },
  ];

  const checklist = buildDeliverablesChecklist(items);
  assert.equal(checklist.length, 2);
  assert.equal(checklist[0].text, 'Build a landing page.');
  assert.equal(checklist[0].status, 'confirmed');
  assert.equal(checklist[1].text, 'Features: To be confirmed');
  assert.equal(checklist[1].status, 'tbc');
});

test('buildClientQuestions covers every To be confirmed section including Features and Definition of done in priority order 1..6', () => {
  const items = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'Build a website.',
      quote: 'website',
      note: 'Confirmed.',
    },
    {
      id: '2',
      category: 'unclear',
      topic: 'Style',
      summary: 'Style is vague.',
      quote: 'modern',
      note: 'Vague.',
    },
    {
      id: '3',
      category: 'missing',
      topic: 'Budget',
      summary: 'Budget missing.',
      quote: null,
      note: 'Missing.',
    },
    {
      id: '4',
      category: 'missing',
      topic: 'Content supplier',
      summary: 'Content provider missing.',
      quote: null,
      note: 'Missing.',
    },
    {
      id: '5',
      category: 'unclear',
      topic: 'Timeline',
      summary: 'Deadline vague.',
      quote: 'jaldi',
      note: 'Vague.',
    },
    {
      id: '6',
      category: 'missing',
      topic: 'Pages',
      summary: 'Pages missing.',
      quote: null,
      note: 'Missing.',
    },
  ];

  const questions = buildClientQuestions(items);

  // Pages (1), Features (1 - added because Features is To be confirmed),
  // Timeline (2), Content (3), Budget (4), Style (5), Definition of done (6 - added after Style)
  assert.equal(questions.length, 7);
  assert.deepEqual(
    questions.map((q) => q.priority),
    [1, 1, 2, 3, 4, 5, 6]
  );
  assert.equal(questions[1].topic, 'Features');
  assert.match(questions[1].text, /features/i);
  assert.match(questions[2].text, /jaldi/);
  assert.match(questions[5].text, /modern/);
  assert.equal(questions[6].topic, 'Definition of done');
  assert.match(questions[6].text, /finished|agree/i);

  const copiedText = formatQuestionsForCopy(questions);
  assert.match(copiedText, /^1\. \[Priority 1 - Scope and deliverables\]/m);
  assert.match(copiedText, /^7\. \[Priority 6 - Definition of done\]/m);
});

test('buildClientQuestions returns empty array when all brief sections are confirmed', () => {
  const items = [
    { id: '1', category: 'confirmed', topic: 'Deliverable', summary: 'Website.', quote: 'Website', note: 'Ok' },
    { id: '2', category: 'confirmed', topic: 'Features', summary: 'Contact form.', quote: 'form', note: 'Ok' },
    { id: '3', category: 'confirmed', topic: 'Style', summary: 'Brand guide.', quote: 'Brand guide', note: 'Ok' },
    { id: '4', category: 'confirmed', topic: 'Timeline', summary: 'May 15.', quote: 'May 15', note: 'Ok' },
    { id: '5', category: 'confirmed', topic: 'Content supplier', summary: 'Client provides copy.', quote: 'copy', note: 'Ok' },
    { id: '6', category: 'confirmed', topic: 'Budget', summary: '$1500.', quote: '$1500', note: 'Ok' },
    { id: '7', category: 'confirmed', topic: 'Definition of done', summary: 'Deployed to Vercel.', quote: 'Vercel', note: 'Ok' },
  ];

  assert.deepEqual(buildClientQuestions(items), []);
});
