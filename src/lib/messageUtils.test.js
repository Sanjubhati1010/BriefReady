import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientMessage,
  buildMailtoLink,
  buildScopeConfirmationMessage,
  buildWhatsAppLink,
  detectRequestLanguage,
  formatSummaryForClient,
  splitEmailSubjectAndBody,
} from './messageUtils.js';
import { buildClientQuestions } from './briefGenerators.js';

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
    summary: 'The requested mast style is subjective.',
    quote: 'mast',
    note: 'Needs references.',
  },
  {
    id: '3',
    category: 'missing',
    topic: 'Budget',
    summary: 'It is not clear what the budget is.',
    quote: null,
    note: 'Needed for quote.',
  },
];

const SAMPLE_QUESTIONS = buildClientQuestions(SAMPLE_ITEMS).filter((q) =>
  ['Budget', 'Style'].includes(q.topic)
);

function assertNoForbiddenAnalysisWords(text) {
  assert.equal(/subjective/i.test(text), false, `Found "subjective" in:\n${text}`);
  assert.equal(/not clear/i.test(text), false, `Found "not clear" in:\n${text}`);
  assert.equal(/\bthe client\b/i.test(text), false, `Found "The client" in:\n${text}`);
  assert.equal(/\bunclear\b/i.test(text), false, `Found "unclear" in:\n${text}`);
}

test('detectRequestLanguage distinguishes Devanagari Hindi, Hinglish, and English', () => {
  assert.equal(detectRequestLanguage('Ek mast sa gym ka poster bana do.'), 'hinglish');
  assert.equal(detectRequestLanguage('मुझे एक वेबसाइट चाहिए'), 'hindi');
  assert.equal(detectRequestLanguage('Build a 5-page website for our clinic.'), 'english');
});

test('buildClientMessage formats WhatsApp message cleanly in English and Hinglish with one language per message', () => {
  const hinglishWa = buildClientMessage({
    items: SAMPLE_ITEMS,
    questions: SAMPLE_QUESTIONS,
    channel: 'whatsapp',
    tone: 'friendly',
    language: 'hinglish',
  });

  assert.equal(hinglishWa.hasOpenQuestions, true);
  assert.equal(hinglishWa.fullText.startsWith('Subject:'), false);
  assertNoForbiddenAnalysisWords(hinglishWa.fullText);
  assert.match(hinglishWa.fullText, /Abhi tak confirm:\n- Deliverable: gym ka poster/);
  assert.match(hinglishWa.fullText, /1\. Kripya is project ke liye apna budget range batayein\./);
  assert.match(hinglishWa.fullText, /2\. Aapne "mast" likha hai/);
  assert.equal(/Could you please|You mentioned/i.test(hinglishWa.fullText), false);

  const englishWa = buildClientMessage({
    items: SAMPLE_ITEMS,
    questions: SAMPLE_QUESTIONS,
    channel: 'whatsapp',
    tone: 'professional',
    language: 'english',
  });

  assertNoForbiddenAnalysisWords(englishWa.fullText);
  assert.match(englishWa.fullText, /Confirmed so far:\n- Deliverable: gym ka poster/);
  assert.match(englishWa.fullText, /Please clarify the following details/);
  assert.match(englishWa.fullText, /1\. Could you please share your budget range/);
  assert.match(englishWa.fullText, /2\. You mentioned "mast" — could you please share 2 or 3 examples/);
});

test('buildClientMessage formats Email message with matching language subject, greeting, questions, and sign-off', () => {
  const enEmail = buildClientMessage({
    items: SAMPLE_ITEMS,
    questions: SAMPLE_QUESTIONS,
    channel: 'email',
    tone: 'professional',
    language: 'english',
  });

  assertNoForbiddenAnalysisWords(enEmail.fullText);
  assert.match(enEmail.fullText, /^Subject: Quick questions: gym ka poster/m);
  assert.match(enEmail.fullText, /^Hello,/m);
  assert.match(enEmail.fullText, /Best regards,\n\[Your Name\]$/);

  const hiEmail = buildClientMessage({
    items: SAMPLE_ITEMS,
    questions: SAMPLE_QUESTIONS,
    channel: 'email',
    tone: 'friendly',
    language: 'hinglish',
  });

  assertNoForbiddenAnalysisWords(hiEmail.fullText);
  assert.match(hiEmail.fullText, /^Subject: Project ke baare mein kuch sawaal: gym ka poster/m);
  assert.match(hiEmail.fullText, /^Namaste,/m);
  assert.match(hiEmail.fullText, /Shukriya,\n\[Aapka Naam\]$/);
  assert.equal(/Best regards|Best,|Could you please/i.test(hiEmail.fullText), false);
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
  assertNoForbiddenAnalysisWords(wa.fullText);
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
  assertNoForbiddenAnalysisWords(hinglishEmail.fullText);
  assert.match(hinglishEmail.fullText, /^Subject: Project scope confirm: gym ka poster/m);
  assert.match(hinglishEmail.fullText, /confirm ho gaye hain/i);
  assert.match(hinglishEmail.fullText, /Shukriya,\n\[Aapka Naam\]$/);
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

test('confirmed lines and still-open list work across English, Hinglish, and Hindi without internal AI analysis words', () => {
  const realisticItems = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Pages',
      summary: 'The client wants 5 pages including Home, Courses, Contact, About, Results.',
      quote: 'Home, Courses, Contact, About, Results',
    },
    {
      id: '2',
      category: 'confirmed',
      topic: 'Timeline',
      summary: 'The client expects launch by 15 January.',
      quote: '15 January',
    },
    {
      id: '3',
      category: 'unclear',
      topic: 'Style',
      summary: 'The requested modern design style is subjective.',
      quote: 'modern',
    },
    {
      id: '4',
      category: 'missing',
      topic: 'Content supplier',
      summary: 'It is not clear who will provide text and images.',
      quote: null,
    },
    {
      id: '5',
      category: 'missing',
      topic: 'Budget',
      summary: 'The client did not mention a budget range.',
      quote: null,
    },
  ];
  const questions = buildClientQuestions(realisticItems);

  // 1) English: WhatsApp, Email, and Scope confirmation
  const enWa = buildClientMessage({ items: realisticItems, questions, channel: 'whatsapp', language: 'english' });
  const enEmail = buildClientMessage({ items: realisticItems, questions, channel: 'email', tone: 'professional', language: 'english' });
  const enScope = buildScopeConfirmationMessage({ items: realisticItems, questions, language: 'english' });

  for (const msg of [enWa.fullText, enEmail.fullText, enScope]) {
    assertNoForbiddenAnalysisWords(msg);
    assert.match(msg, /- Pages: Home, Courses, Contact, About, Results/);
    assert.match(msg, /- Deadline: 15 January/);
  }
  assert.match(enEmail.fullText, /Best regards,\n\[Your Name\]$/);
  assert.match(enScope, /Confirmed:\n- Pages: Home, Courses, Contact, About, Results\n- Deadline: 15 January/);
  assert.match(enScope, /Still open:/);
  assert.match(enScope, /- Style: 2 or 3 examples you like/);
  assert.match(enScope, /- Content: who will provide text and images/);
  assert.match(enScope, /- Budget: budget range/);
  assert.ok(enScope.endsWith('Please reply OK to confirm'));

  // 2) Hinglish: WhatsApp, Email, and Scope confirmation
  const hgWa = buildClientMessage({ items: realisticItems, questions, channel: 'whatsapp', language: 'hinglish' });
  const hgEmail = buildClientMessage({ items: realisticItems, questions, channel: 'email', tone: 'professional', language: 'hinglish' });
  const hgScope = buildScopeConfirmationMessage({ items: realisticItems, questions, language: 'hinglish' });

  for (const msg of [hgWa.fullText, hgEmail.fullText, hgScope]) {
    assertNoForbiddenAnalysisWords(msg);
    assert.match(msg, /- Pages: Home, Courses, Contact, About, Results/);
    assert.match(msg, /- Deadline: 15 January/);
    assert.equal(/Please reply OK|Best regards|Still open:|Confirmed so far:/i.test(msg), false);
  }
  assert.match(hgWa.fullText, /Aapne "modern" likha hai/);
  assert.match(hgEmail.fullText, /Saadar,\n\[Aapka Naam\]$/);
  assert.match(hgScope, /Abhi tak confirm:/);
  assert.match(hgScope, /Abhi baaki hai:/);
  assert.match(hgScope, /- Style: pasand ke 2 ya 3 examples/);
  assert.match(hgScope, /- Content: text aur images kaun dega/);
  assert.match(hgScope, /- Budget: budget range/);
  assert.match(hgScope, /Confirm karne ke liye kripya OK reply karein$/);

  // 3) Hindi: WhatsApp, Email, and Scope confirmation (translated labels + exact client values)
  const hiWa = buildClientMessage({ items: realisticItems, questions, channel: 'whatsapp', language: 'hindi' });
  const hiEmail = buildClientMessage({ items: realisticItems, questions, channel: 'email', tone: 'professional', language: 'hindi' });
  const hiScope = buildScopeConfirmationMessage({ items: realisticItems, questions, language: 'hindi' });

  for (const msg of [hiWa.fullText, hiEmail.fullText, hiScope]) {
    assertNoForbiddenAnalysisWords(msg);
    assert.match(msg, /- पेज: Home, Courses, Contact, About, Results/);
    assert.match(msg, /- डेडलाइन: 15 January/);
    assert.equal(/Please reply OK|Best regards|Best,|Confirmed so far:|Still open:|You mentioned|Could you please/i.test(msg), false);
  }
  assert.match(hiWa.fullText, /आपने "modern" लिखा है/);
  assert.match(hiEmail.fullText, /^Subject: आपके प्रोजेक्ट के बारे में कुछ सवाल/m);
  assert.match(hiEmail.fullText, /^नमस्कार,/m);
  assert.match(hiEmail.fullText, /भवदीय,\n\[आपका नाम\]$/);
  assert.match(hiScope, /कन्फर्म बिंदु:/);
  assert.match(hiScope, /अभी तय करना बाकी:/);
  assert.match(hiScope, /- स्टाइल: पसंद के 2 या 3 उदाहरण/);
  assert.match(hiScope, /- कंटेंट: टेक्स्ट और फ़ोटो कौन देगा/);
  assert.match(hiScope, /- बजट: अनुमानित बजट रेंज/);
  assert.match(hiScope, /कृपया कन्फर्म करने के लिए OK लिखकर जवाब दें।$/);
});

test('buildScopeConfirmationMessage never lists unconfirmed items under Confirmed', () => {
  const noneConfirmed = buildScopeConfirmationMessage({
    items: [{ id: '1', category: 'missing', topic: 'Budget', summary: 'No budget provided.' }],
    questions: [],
    language: 'english',
  });
  assertNoForbiddenAnalysisWords(noneConfirmed);
  assert.match(noneConfirmed, /Confirmed:\n- Nothing confirmed yet\./);
  assert.match(noneConfirmed, /Still open:\n- Budget: budget range/);
  assert.ok(noneConfirmed.endsWith('Please reply OK to confirm'));

  assert.equal(
    formatSummaryForClient('The client wants a website.', { language: 'english', style: 'second-person' }),
    'You asked for a website'
  );
  assert.equal(
    formatSummaryForClient('The client wants a website.', { language: 'english', style: 'neutral' }),
    'Website'
  );
});
