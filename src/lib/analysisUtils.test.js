import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHighlightedSegments,
  detectVagueTerms,
  findQuoteRangeInText,
  mergeVagueTerms,
  summarizeMergeChanges,
  validateItems,
} from './analysisUtils.js';

test('1. validateItems keeps confirmed item when quote matches case-insensitively and ignores extra whitespace', () => {
  const originalText = 'Please build   a\n5-Page   Portfolio Website for our studio.';
  const items = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'Build a 5-page portfolio website.',
      quote: '  5-page portfolio website  ',
      note: 'Explicitly requested deliverable.',
    },
  ];

  const result = validateItems(originalText, items);
  assert.equal(result.correctedCount, 0);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].category, 'confirmed');
  assert.equal(result.items[0].quote, '5-Page   Portfolio Website');
});

test('2. validateItems downgrades confirmed item with a fake quote to unclear and removes the fake quote', () => {
  const originalText = 'Need a landing page for my bakery.';
  const items = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Features',
      summary: 'Include online Stripe checkout.',
      quote: 'add Stripe checkout',
      note: 'Requested by client.',
    },
  ];

  const result = validateItems(originalText, items);
  assert.equal(result.correctedCount, 1);
  assert.equal(result.items[0].category, 'unclear');
  assert.equal(result.items[0].quote, null);
  assert.equal(result.items[0].note, 'Quote could not be verified in the original text');
});

test('3. validateItems clears fake quote on unclear item and counts correction', () => {
  const originalText = 'Make a logo for my cafe.';
  const items = [
    {
      id: '1',
      category: 'unclear',
      topic: 'Timeline',
      summary: 'Delivery deadline is vague.',
      quote: 'next Friday maybe',
      note: 'Model guessed quote.',
    },
  ];

  const result = validateItems(originalText, items);
  assert.equal(result.correctedCount, 1);
  assert.equal(result.items[0].category, 'unclear');
  assert.equal(result.items[0].quote, null);
  assert.equal(result.items[0].note, 'Quote could not be verified in the original text');
});

test('4. validateItems forces missing items to have quote = null and counts correction if non-null', () => {
  const originalText = 'Need a short promo video.';
  const items = [
    {
      id: '1',
      category: 'missing',
      topic: 'Budget',
      summary: 'No budget provided.',
      quote: 'not mentioned',
      note: 'Budget is needed.',
    },
    {
      id: '2',
      category: 'missing',
      topic: 'Duration',
      summary: 'Video length is missing.',
      quote: null,
      note: 'Length affects pricing.',
    },
  ];

  const result = validateItems(originalText, items);
  assert.equal(result.correctedCount, 1);
  assert.equal(result.items[0].quote, null);
  assert.equal(result.items[1].quote, null);
});

test('5. validateItems downgrades confirmed item when quote is missing/empty', () => {
  const originalText = 'Need a poster design.';
  const items = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'A3 print poster.',
      quote: null,
      note: 'Confirmed size.',
    },
  ];

  const result = validateItems(originalText, items);
  assert.equal(result.correctedCount, 1);
  assert.equal(result.items[0].category, 'unclear');
  assert.equal(result.items[0].quote, null);
  assert.equal(result.items[0].note, 'Quote could not be verified in the original text');
});

test('6. validateItems handles empty or invalid inputs safely', () => {
  assert.deepEqual(validateItems('', null), { items: [], correctedCount: 0 });
  assert.deepEqual(validateItems('Hello', [null, { category: 'invalid' }]), {
    items: [],
    correctedCount: 0,
  });
});

test('7. detectVagueTerms finds English vague words with exact start/end indices and reasons', () => {
  const text = 'Build a modern, user-friendly website quickly ASAP.';
  const matches = detectVagueTerms(text);

  assert.equal(matches.length, 4);
  assert.deepEqual(
    matches.map((m) => [m.term, m.start, m.end, text.slice(m.start, m.end)]),
    [
      ['modern', 8, 14, 'modern'],
      ['user-friendly', 16, 29, 'user-friendly'],
      ['quickly', 38, 45, 'quickly'],
      ['ASAP', 46, 50, 'ASAP'],
    ]
  );
  matches.forEach((m) => {
    assert.ok(typeof m.reason === 'string' && m.reason.length > 0);
  });
});

test('8. detectVagueTerms finds Hindi and Hinglish vague phrases without overlapping duplicates', () => {
  const text =
    'Ek simple si website bana do, thoda mast aur achhi dikhni chahiye, jaldi chahiye, tum dekh lo aur zyada nahi lagna chahiye.';
  const matches = detectVagueTerms(text);

  const terms = matches.map((m) => m.term);
  assert.deepEqual(terms, [
    'simple si',
    'thoda',
    'mast',
    'achhi',
    'jaldi',
    'tum dekh lo',
    'zyada nahi',
  ]);

  matches.forEach((m) => {
    assert.equal(text.slice(m.start, m.end), m.term);
    assert.ok(m.reason.length > 0);
  });
});

test('9. detectVagueTerms avoids partial-word false positives', () => {
  const text = 'We serve breakfast orders and need an urgent clean design.';
  const matches = detectVagueTerms(text);

  assert.deepEqual(
    matches.map((m) => m.term),
    ['urgent', 'clean']
  );
});

test('10. detectVagueTerms covers viral, apne hisab se, badhiya, attractive, beautiful, and professional', () => {
  const text =
    'Make an attractive, beautiful, professional reel that goes viral; badhiya hona chahiye, apne hisab se edit kar dena.';
  const matches = detectVagueTerms(text);

  assert.deepEqual(
    matches.map((m) => m.term),
    ['attractive', 'beautiful', 'professional', 'viral', 'badhiya', 'apne hisab se']
  );
});

test('11. mergeVagueTerms adds missed vague words as unclear without duplicating already-covered ones', () => {
  const text = 'Build a modern website jaldi with clean layout.';
  const initialItems = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'Client wants a website built.',
      quote: 'Build a modern website jaldi with clean layout.',
      note: 'Website deliverable is confirmed.',
    },
    {
      id: '2',
      category: 'unclear',
      topic: 'Style',
      summary: 'Modern look is subjective.',
      quote: 'modern',
      note: 'Needs design references.',
    },
  ];

  const merged = mergeVagueTerms(initialItems, text);
  assert.equal(merged[0].category, 'confirmed');
  const unclearQuotes = merged
    .filter((item) => item.category === 'unclear')
    .map((item) => item.quote);

  assert.deepEqual(unclearQuotes, ['modern', 'jaldi', 'clean']);
});

test('12. validateItems allows multiple items to reuse the exact same quoted phrase without downgrading', () => {
  const text = 'Build a modern website quickly.';
  const items = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'The client wants a website built.',
      quote: 'Build a modern website',
      note: 'Core deliverable is explicitly stated.',
    },
    {
      id: '2',
      category: 'unclear',
      topic: 'Style',
      summary: 'The requested style "modern" is subjective.',
      quote: 'Build a modern website',
      note: 'Needs concrete design references.',
    },
  ];

  const result = validateItems(text, items);
  assert.equal(result.correctedCount, 0);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].category, 'confirmed');
  assert.equal(result.items[0].quote, 'Build a modern website');
  assert.equal(result.items[1].category, 'unclear');
  assert.equal(result.items[1].quote, 'Build a modern website');
});

test('13. "Build a modern website quickly." keeps a confirmed Deliverable and flags modern/quickly as unclear', () => {
  const text = 'Build a modern website quickly.';
  const modelItems = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'The client wants a website built.',
      quote: 'a modern website',
      note: 'Core deliverable is explicitly stated.',
    },
    {
      id: '2',
      category: 'missing',
      topic: 'Budget',
      summary: 'No budget mentioned.',
      quote: null,
      note: 'Needed for scoping.',
    },
  ];

  const { items, correctedCount } = validateItems(text, modelItems);
  assert.equal(correctedCount, 0);

  const merged = mergeVagueTerms(items, text);
  const confirmedDeliverable = merged.find(
    (item) => item.category === 'confirmed' && item.topic === 'Deliverable'
  );
  assert.ok(confirmedDeliverable);
  assert.equal(confirmedDeliverable.quote, 'a modern website');

  const unclearQuotes = merged
    .filter((item) => item.category === 'unclear')
    .map((item) => item.quote);
  assert.deepEqual(unclearQuotes, ['modern', 'quickly']);
});

test('14. "Ek mast sa gym ka poster bana do." keeps a confirmed Deliverable and flags mast as unclear', () => {
  const text = 'Ek mast sa gym ka poster bana do.';
  const modelItems = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'The client wants a gym poster designed.',
      quote: 'Ek mast sa gym ka poster bana do',
      note: 'Explicitly asks for a gym poster.',
    },
  ];

  const { items, correctedCount } = validateItems(text, modelItems);
  assert.equal(correctedCount, 0);

  const merged = mergeVagueTerms(items, text);
  const confirmedDeliverable = merged.find(
    (item) => item.category === 'confirmed' && item.topic === 'Deliverable'
  );
  assert.ok(confirmedDeliverable);
  assert.equal(confirmedDeliverable.quote, 'Ek mast sa gym ka poster bana do');

  const mastItem = merged.find(
    (item) => item.category === 'unclear' && item.quote === 'mast'
  );
  assert.ok(mastItem);
});

test('15. "Tech pe 3 articles likh do." keeps a confirmed Deliverable', () => {
  const text = 'Tech pe 3 articles likh do.';
  const modelItems = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'The client wants 3 articles written on technology.',
      quote: 'Tech pe 3 articles likh do.',
      note: 'Deliverable and quantity are explicitly stated.',
    },
    {
      id: '2',
      category: 'missing',
      topic: 'Word count',
      summary: 'Word count per article is not stated.',
      quote: null,
      note: 'Needed for effort estimate.',
    },
  ];

  const { items, correctedCount } = validateItems(text, modelItems);
  assert.equal(correctedCount, 0);

  const merged = mergeVagueTerms(items, text);
  const confirmedDeliverable = merged.find(
    (item) => item.category === 'confirmed' && item.topic === 'Deliverable'
  );
  assert.ok(confirmedDeliverable);
  assert.equal(confirmedDeliverable.quote, 'Tech pe 3 articles likh do.');
});

test('16. buildHighlightedSegments handles overlapping vague terms and clicked quote safely without HTML', () => {
  const text = 'Build a modern <script>website</script> quickly.';
  const vagueMatches = detectVagueTerms(text);
  const activeRange = findQuoteRangeInText(text, 'Build a modern <script>website</script>');

  const segments = buildHighlightedSegments(text, vagueMatches, activeRange);
  assert.equal(segments.map((s) => s.text).join(''), text);
  assert.equal(segments.filter((s) => s.isFirstSelected).length, 1);

  const modernSegment = segments.find((s) => s.text === 'modern');
  assert.equal(modernSegment.isVague, true);
  assert.equal(modernSegment.isSelected, true);

  const quicklySegment = segments.find((s) => s.text === 'quickly');
  assert.equal(quicklySegment.isVague, true);
  assert.equal(quicklySegment.isSelected, false);
});

test('17. summarizeMergeChanges counts newly confirmed items after client reply merge', () => {
  const before = [
    { id: '1', category: 'confirmed', topic: 'Deliverable' },
    { id: '2', category: 'unclear', topic: 'Timeline' },
    { id: '3', category: 'missing', topic: 'Budget' },
    { id: '4', category: 'missing', topic: 'Pages' },
  ];
  const after = [
    { id: '1', category: 'confirmed', topic: 'Deliverable' },
    { id: '2', category: 'confirmed', topic: 'Timeline' },
    { id: '3', category: 'confirmed', topic: 'Budget' },
    { id: '4', category: 'confirmed', topic: 'Pages' },
  ];

  assert.deepEqual(summarizeMergeChanges(before, after), {
    newlyConfirmedCount: 3,
    summaryText: '3 points confirmed',
  });
});

test('18. detectVagueTerms flags zyada, followers aur sales badha, badha do, type, and sa/si softeners', () => {
  assert.deepEqual(
    detectVagueTerms('Ek app ka design chahiye, zyada screens nahi hain.').map((m) => m.term),
    ['zyada']
  );

  assert.deepEqual(
    detectVagueTerms('Instagram pe hamare followers aur sales badha do.').map((m) => m.term),
    ['followers aur sales badha']
  );

  assert.deepEqual(
    detectVagueTerms('Hamari website ki traffic badha do.').map((m) => m.term),
    ['badha do']
  );

  assert.deepEqual(
    detectVagueTerms('Jaldi se viral type edit kar de.').map((m) => m.term),
    ['Jaldi se', 'viral', 'type']
  );

  assert.deepEqual(
    detectVagueTerms('Ek mast sa poster aur chhoti si video bana do.').map((m) => m.term),
    ['mast', 'sa', 'si']
  );
});

test('19. mergeVagueTerms adds followers aur sales badha and zyada as unclear items when missed by model', () => {
  const text = 'Instagram pe hamare followers aur sales badha do.';
  const confirmedOnly = [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'Instagram growth marketing.',
      quote: 'Instagram pe hamare followers aur sales badha do.',
      note: 'Platform stated.',
    },
  ];

  const merged = mergeVagueTerms(confirmedOnly, text);
  const unclear = merged.filter((item) => item.category === 'unclear');
  assert.equal(unclear.length, 1);
  assert.equal(unclear[0].quote, 'followers aur sales badha');
});

test('20. validateItems and findQuoteRangeInText handle Devanagari NFC/NFD normalization and fake Devanagari quotes', () => {
  // NFD decomposed nukta in ज़ (ज + ़) vs NFC precomposed ज़
  const nfdText = 'मुझे अपने बिजनेस के लिए ज\u093C्यादा स्क्रीन वाली वेबसाइट नहीं चाहिए।';
  const nfcQuote = 'ज़्यादा स्क्रीन वाली वेबसाइट';

  const range = findQuoteRangeInText(nfdText, nfcQuote);
  assert.ok(range);
  assert.equal(nfdText.slice(range.start, range.end), 'ज\u093C्यादा स्क्रीन वाली वेबसाइट');

  const validated = validateItems(nfdText, [
    {
      id: '1',
      category: 'confirmed',
      topic: 'Deliverable',
      summary: 'Business website needed.',
      quote: nfcQuote,
      note: 'Explicitly stated.',
    },
    {
      id: '2',
      category: 'confirmed',
      topic: 'Budget',
      summary: 'Budget is 50000.',
      quote: 'पचास हजार बजट',
      note: 'Not in request.',
    },
  ]);

  assert.equal(validated.correctedCount, 1);
  assert.equal(validated.items[0].category, 'confirmed');
  assert.equal(validated.items[0].quote, 'ज\u093C्यादा स्क्रीन वाली वेबसाइट');
  assert.equal(validated.items[1].category, 'unclear');
  assert.equal(validated.items[1].quote, null);
});

test('21. detectVagueTerms flags Devanagari vague phrases with exact spans and avoids partial-word false matches', () => {
  const devanagariText =
    'मुझे मॉडर्न, अच्छा और बढ़िया लोगो जल्दी चाहिए, थोड़ा सिंपल सा हो, ज़्यादा खर्च न हो, तुम देख लो अपने हिसाब से।';
  const matches = detectVagueTerms(devanagariText);

  assert.deepEqual(
    matches.map((m) => m.term),
    [
      'मॉडर्न',
      'अच्छा',
      'बढ़िया',
      'जल्दी',
      'थोड़ा',
      'सिंपल सा',
      'ज़्यादा',
      'तुम देख लो',
      'अपने हिसाब से',
    ]
  );

  for (const m of matches) {
    assert.equal(devanagariText.slice(m.start, m.end), m.term);
    assert.ok(m.reason.length > 0);
  }

  // Ensure Devanagari combining marks / matras prevent matching inside longer words (e.g. सिंपल inside सिंपली, सा inside ऐसा)
  const unrelatedText = 'मेरी वेबसाइट पर ऐसा लॉगिन और सिंपली पेज चाहिए।';
  assert.deepEqual(detectVagueTerms(unrelatedText), []);
});

test('22. detectVagueTerms never flags the same word twice across repeated words or NFD/NFC variants', () => {
  const repeated = 'Build a modern site with modern colors and मॉडर्न और मॉडर्न लोगो।';
  const matches = detectVagueTerms(repeated);
  assert.deepEqual(
    matches.map((m) => m.term),
    ['modern', 'मॉडर्न']
  );

  // NFD decomposed ज़्यादा should map back to the exact NFD slice in the input
  const nfdDevanagari = 'ज\u093C्यादा स्क्रीन नहीं हैं।';
  const nfdMatches = detectVagueTerms(nfdDevanagari);
  assert.equal(nfdMatches.length, 1);
  assert.equal(nfdMatches[0].term, 'ज\u093C्यादा');
  assert.equal(nfdDevanagari.slice(nfdMatches[0].start, nfdMatches[0].end), 'ज\u093C्यादा');
});

test('23. detectVagueTerms flags Hinglish tez without breaking partial matches', () => {
  const matches = detectVagueTerms('Website tez honi chahiye.');
  assert.deepEqual(
    matches.map((m) => m.term),
    ['tez']
  );
});
