const VALID_CATEGORIES = new Set(['confirmed', 'unclear', 'missing']);

const VAGUE_TERM_RULES = [
  {
    terms: ['modern', 'clean', 'nice', 'good', 'great', 'best', 'cool', 'awesome', 'attractive', 'catchy', 'mast', 'achha', 'accha', 'acha', 'badhiya', 'badiya', 'sundar', 'shaandaar', 'shandaar', 'zabardast'],
    topic: 'Style',
    note: 'Subjective style or quality word — ask for reference examples or concrete criteria.',
  },
  {
    terms: ['fast', 'quick', 'quickly', 'asap', 'soon', 'urgent', 'urgently', 'immediately', 'jaldi', 'fatafat', 'turant'],
    topic: 'Timeline',
    note: 'Ambiguous timeframe — ask for a specific target date or milestone deadline.',
  },
  {
    terms: ['simple', 'basic', 'easy', 'etc', 'wagaira', 'wagerah', 'vagerah', 'vagera'],
    topic: 'Scope',
    note: 'Open-ended scope term — list exact deliverables or features to avoid scope creep.',
  },
  {
    terms: ['viral', 'trending', 'engaging'],
    topic: 'Goals',
    note: 'Outcome-based buzzword — clarify measurable deliverables rather than guaranteed results.',
  },
  {
    terms: ['cheap', 'cheapest', 'affordable', 'reasonable', 'sasta'],
    topic: 'Budget',
    note: 'Unspecified price expectation — confirm an actual budget range before quoting.',
  },
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWordPattern(term) {
  const parts = term.trim().split(/\s+/).map(escapeRegExp);
  return new RegExp(`(?<![\\p{L}\\p{N}_])${parts.join('\\s+')}(?![\\p{L}\\p{N}_])`, 'iu');
}

function findExactSliceInText(requestText, quote) {
  if (typeof requestText !== 'string' || typeof quote !== 'string') {
    return null;
  }

  if (!quote.trim()) {
    return null;
  }

  if (requestText.includes(quote)) {
    return quote;
  }

  const trimmed = quote.trim();
  if (requestText.includes(trimmed)) {
    return trimmed;
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return null;
  }

  const flexibleWhitespaceRegex = new RegExp(
    tokens.map(escapeRegExp).join('\\s+'),
    'u'
  );
  const match = requestText.match(flexibleWhitespaceRegex);
  return match ? match[0] : null;
}

function findVagueMatchInString(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return null;
  }

  for (const rule of VAGUE_TERM_RULES) {
    for (const term of rule.terms) {
      const regex = buildWordPattern(term);
      const match = regex.exec(text);
      if (match) {
        return { term, matchedText: match[0], rule };
      }
    }
  }

  return null;
}

/**
 * Validates and grounds raw analysis items returned by /api/analyse against the
 * original client request text so unverified or invented details are never shown as Confirmed.
 */
export function validateItems(rawItems, originalRequestText = '') {
  if (!Array.isArray(rawItems)) {
    return [];
  }

  const validated = [];
  const seenKeys = new Set();

  rawItems.forEach((rawItem, index) => {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return;
    }

    const rawCategory =
      typeof rawItem.category === 'string' ? rawItem.category.trim().toLowerCase() : '';
    if (!VALID_CATEGORIES.has(rawCategory)) {
      return;
    }

    const topic =
      typeof rawItem.topic === 'string' && rawItem.topic.trim()
        ? rawItem.topic.trim()
        : 'General';
    const summary =
      typeof rawItem.summary === 'string' ? rawItem.summary.trim() : '';
    if (!summary) {
      return;
    }

    let category = rawCategory;
    let note = typeof rawItem.note === 'string' ? rawItem.note.trim() : '';
    let quote = null;

    if (category !== 'missing') {
      const verifiedQuote = findExactSliceInText(originalRequestText, rawItem.quote);
      if (verifiedQuote) {
        quote = verifiedQuote;
      } else if (category === 'confirmed') {
        category = 'unclear';
        quote = null;
        const warning =
          'Could not verify a matching quote verbatim in the original request; confirm with the client.';
        note = note ? `${note} (${warning})` : warning;
      } else {
        quote = null;
      }
    }

    if (!note) {
      note =
        category === 'confirmed'
          ? 'Explicitly stated in the client request.'
          : category === 'unclear'
            ? 'Needs clarification with the client.'
            : 'Important detail not mentioned in the request.';
    }

    const dedupeKey = `${category}::${topic.toLowerCase()}::${(quote || summary).toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) {
      return;
    }
    seenKeys.add(dedupeKey);

    const id =
      typeof rawItem.id === 'string' && rawItem.id.trim()
        ? rawItem.id.trim()
        : typeof rawItem.id === 'number'
          ? String(rawItem.id)
          : String(index + 1);

    validated.push({
      id,
      category,
      topic,
      summary,
      quote,
      note,
    });
  });

  return validated;
}

/**
 * Checks validated items for vague English/Hindi/Hinglish terms (downgrading any
 * falsely Confirmed items to Unclear) and surfaces any unflagged vague terms found
 * verbatim in the client request.
 */
export function detectVagueTerms(items, originalRequestText = '') {
  const safeItems = Array.isArray(items) ? items : [];

  const updatedItems = safeItems.map((item) => {
    if (item.category !== 'confirmed') {
      return item;
    }

    const vagueInSummary = findVagueMatchInString(item.summary);
    const quoteWordCount = (item.quote || '').trim().split(/\s+/).filter(Boolean).length;
    const vagueInShortQuote =
      quoteWordCount > 0 && quoteWordCount <= 3
        ? findVagueMatchInString(item.quote)
        : null;
    const vagueFound = vagueInSummary || vagueInShortQuote;

    if (!vagueFound) {
      return item;
    }

    const extraNote = `Contains vague term "${vagueFound.matchedText}" — ${vagueFound.rule.note}`;
    return {
      ...item,
      category: 'unclear',
      note: item.note.includes(vagueFound.matchedText)
        ? item.note
        : `${item.note} ${extraNote}`,
    };
  });

  if (typeof originalRequestText !== 'string' || !originalRequestText.trim()) {
    return updatedItems;
  }

  const flaggedTerms = new Set();
  for (const item of updatedItems) {
    if (item.category !== 'unclear') {
      continue;
    }
    for (const rule of VAGUE_TERM_RULES) {
      for (const term of rule.terms) {
        const regex = buildWordPattern(term);
        if (
          (item.quote && regex.test(item.quote)) ||
          (item.summary && regex.test(item.summary))
        ) {
          flaggedTerms.add(term.toLowerCase());
        }
      }
    }
  }

  let extraIndex = 1;
  for (const rule of VAGUE_TERM_RULES) {
    for (const term of rule.terms) {
      if (flaggedTerms.has(term.toLowerCase())) {
        continue;
      }

      const regex = buildWordPattern(term);
      const match = regex.exec(originalRequestText);
      if (match) {
        flaggedTerms.add(term.toLowerCase());
        updatedItems.push({
          id: `vague-${extraIndex}`,
          category: 'unclear',
          topic: rule.topic,
          summary: `The word "${match[0]}" is ambiguous and needs concrete definition.`,
          quote: match[0],
          note: rule.note,
        });
        extraIndex += 1;
      }
    }
  }

  return updatedItems;
}
