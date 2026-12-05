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

test('buildDraftBrief fills only confirmed sections and sets all others to To be confirmed', () => {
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
  assert.ok(brief.includes('Deliverables\n- A 5-page business website.'));
  assert.ok(brief.includes('Style\nTo be confirmed'));
  assert.ok(brief.includes('Budget\nTo be confirmed'));
  assert.ok(brief.includes('Timeline\nTo be confirmed'));
  assert.equal(brief.includes('Modern design requested'), false);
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

test('buildClientQuestions creates one polite question per unclear/missing item sorted by priority 1..5', () => {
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
  assert.equal(questions.length, 5);
  assert.deepEqual(
    questions.map((q) => q.priority),
    [1, 2, 3, 4, 5]
  );
  assert.match(questions[1].text, /jaldi/);
  assert.match(questions[4].text, /modern/);

  const copiedText = formatQuestionsForCopy(questions);
  assert.match(copiedText, /^1\. \[Priority 1 - Scope and deliverables\]/m);
  assert.match(copiedText, /^5\. \[Priority 5 - Style and references\]/m);
});
