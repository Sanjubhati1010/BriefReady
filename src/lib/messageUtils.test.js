import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientMessage,
  buildMailtoLink,
  buildScopeConfirmationMessage,
  buildWhatsAppLink,
  detectRequestLanguage,
  splitEmailSubjectAndBody,
} from './messageUtils.js';

const SAMPLE_ITEMS = [
  {
    id: '1',
    category: 'confirmed',
    topic: 'Deliverable',
    summary: 'Design a gym poster.',
    quote: 'gym ka poster',
    note: 'Confirmed deliverable.',
  },
  {
    id: '2',
    category: 'unclear',
    topic: 'Style',
    summary: 'Style preference "mast" is subjective.',
    quote: 'mast',
    note: 'Needs references.',
  },
  {
    id: '3',
    category: 'missing',
    topic: 'Budget',
    summary: 'No budget stated.',
    quote: null,
    note: 'Needed for quote.',
  },
];

const SAMPLE_QUESTIONS = [
  {
    id: 'q1',
    priority: 4,
    priorityLabel: 'Budget',
    topic: 'Budget',
    text: 'Could you please share your budget range for this project?',
  },
  {
    id: 'q2',
    priority: 5,
    priorityLabel: 'Style and references',
    topic: 'Style',
    text: 'You mentioned "mast" — could you please share 2 or 3 style examples or references you like?',
  },
];

test('detectRequestLanguage distinguishes Hinglish/Hindi from English', () => {
  assert.equal(detectRequestLanguage('Ek mast sa gym ka poster bana do.'), 'hinglish');
  assert.equal(detectRequestLanguage('मुझे एक वेबसाइट चाहिए'), 'hinglish');
  assert.equal(detectRequestLanguage('Build a 5-page website for our clinic.'), 'english');
});

test('buildClientMessage formats WhatsApp message with numbered questions in Hinglish and English', () => {
  const hinglishWa = buildClientMessage({
    items: SAMPLE_ITEMS,
    questions: SAMPLE_QUESTIONS,
    channel: 'whatsapp',
    tone: 'friendly',
    language: 'hinglish',
  });

  assert.equal(hinglishWa.hasOpenQuestions, true);
  assert.equal(hinglishWa.fullText.startsWith('Subject:'), false);
  assert.match(hinglishWa.fullText, /Abhi tak confirmed: Design a gym poster\./);
  assert.match(hinglishWa.fullText, /1\. Could you please share your budget range/);
  assert.match(hinglishWa.fullText, /2\. You mentioned "mast"/);

  const englishWa = buildClientMessage({
    items: SAMPLE_ITEMS,
    questions: SAMPLE_QUESTIONS,
    channel: 'whatsapp',
    tone: 'professional',
    language: 'english',
  });

  assert.match(englishWa.fullText, /Confirmed so far: Design a gym poster\./);
  assert.match(englishWa.fullText, /Please clarify the following details/);
  assert.match(englishWa.fullText, /1\. Could you please share your budget range/);
});

test('buildClientMessage formats Email message with subject, greeting, numbered questions, and closing', () => {
  const email = buildClientMessage({
    items: SAMPLE_ITEMS,
    questions: SAMPLE_QUESTIONS,
    channel: 'email',
    tone: 'professional',
    language: 'english',
  });

  assert.match(email.fullText, /^Subject: Quick questions about Design a gym poster/m);
  assert.match(email.fullText, /^Hello,/m);
  assert.match(email.fullText, /1\. Could you please share your budget range/);
  assert.match(email.fullText, /Best regards,\n\[Your Name\]$/);
});

test('buildClientMessage shows an everything-confirmed message when there are no open questions', () => {
  const confirmedOnly = [SAMPLE_ITEMS[0]];

  const wa = buildClientMessage({
    items: confirmedOnly,
    questions: [],
    channel: 'whatsapp',
    tone: 'friendly',
    language: 'english',
  });
  assert.equal(wa.hasOpenQuestions, false);
  assert.ok(wa.fullText.length > 0);
  assert.match(wa.fullText, /Everything needed for the project scope is confirmed/i);
  assert.match(wa.fullText, /no open questions/i);

  const hinglishEmail = buildClientMessage({
    items: confirmedOnly,
    questions: [],
    channel: 'email',
    tone: 'friendly',
    language: 'hinglish',
  });
  assert.equal(hinglishEmail.hasOpenQuestions, false);
  assert.match(hinglishEmail.fullText, /^Subject: Scope confirmed:/m);
  assert.match(hinglishEmail.fullText, /confirm/i);
});

test('buildWhatsAppLink encodes special characters with no phone number and safely truncates long text', () => {
  const special = 'Budget & scope? 100% clear #brief + notes\nLine 2: "mast" 👋';
  const shortLink = buildWhatsAppLink(special);

  assert.equal(shortLink.isTruncated, false);
  assert.ok(shortLink.url.startsWith('https://wa.me/?text='));
  assert.equal(shortLink.url.includes('&scope'), false);
  assert.equal(shortLink.url.includes('#brief'), false);
  assert.equal(
    decodeURIComponent(shortLink.url.slice('https://wa.me/?text='.length)),
    special
  );

  // Very long text with surrogate-pair emojis should truncate cleanly without URIError
  const longText = 'Hello client & team! 🚀 '.repeat(180);
  const longLink = buildWhatsAppLink(longText, 900);
  assert.equal(longLink.isTruncated, true);
  assert.ok(longLink.url.length <= 900);
  assert.doesNotThrow(() => decodeURIComponent(longLink.url.slice('https://wa.me/?text='.length)));
});

test('buildMailtoLink encodes subject and body safely and handles edited Email subject lines', () => {
  const edited = 'Subject: Scope & Quote #1\n\nHi there,\nLine 1 & Line 2?';
  const parts = splitEmailSubjectAndBody(edited);
  assert.equal(parts.subject, 'Scope & Quote #1');
  assert.equal(parts.body, 'Hi there,\nLine 1 & Line 2?');

  const mailto = buildMailtoLink(parts.subject, parts.body);
  assert.equal(mailto.isTruncated, false);
  assert.ok(mailto.url.startsWith('mailto:?subject=Scope%20%26%20Quote%20%231&body='));
  assert.equal(mailto.url.includes('+'), false);
});

test('buildScopeConfirmationMessage lists only confirmed items, open items, and ends with Please reply OK to confirm', () => {
  const confirmation = buildScopeConfirmationMessage({
    items: [
      {
        id: '1',
        category: 'confirmed',
        topic: 'Deliverable',
        summary: '6-page dental clinic website.',
      },
      {
        id: '2',
        category: 'confirmed',
        topic: 'Timeline',
        summary: 'Launch target is May 15.',
      },
      {
        id: '3',
        category: 'missing',
        topic: 'Budget',
        summary: 'No budget provided yet.',
      },
    ],
    questions: [
      {
        id: 'q1',
        priority: 4,
        topic: 'Budget',
        text: 'Could you please share your budget range?',
      },
    ],
    language: 'english',
    tone: 'friendly',
  });

  assert.match(confirmation, /Confirmed:\n- Deliverable: 6-page dental clinic website\.\n- Timeline: Launch target is May 15\./);
  assert.match(confirmation, /Still open:\n- Budget: No budget provided yet\./);
  assert.ok(confirmation.endsWith('Please reply OK to confirm'));

  // When nothing is confirmed yet, must NOT list missing/unclear items under Confirmed
  const noneConfirmed = buildScopeConfirmationMessage({
    items: [{ id: '1', category: 'missing', topic: 'Budget', summary: 'No budget provided.' }],
    questions: [],
    language: 'english',
  });
  assert.match(noneConfirmed, /Confirmed:\n- No items are confirmed yet\./);
  assert.ok(noneConfirmed.endsWith('Please reply OK to confirm'));
});
