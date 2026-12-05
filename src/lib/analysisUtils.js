const VALID_CATEGORIES = new Set(['confirmed', 'unclear', 'missing']);
const UNVERIFIED_QUOTE_NOTE = 'Quote could not be verified in the original text';

// Ordered with multi-word phrases before single words so e.g. "simple si"
// matches as a single phrase rather than double-matching "simple".
const VAGUE_TERM_RULES = [
  {
    terms: ['tum dekh lo', 'apne hisab se', 'apne hisaab se'],
    topic: 'Decision criteria',
    reason: 'delegates creative or technical decisions without clear criteria',
  },
  {
    terms: ['followers aur sales badha', 'badha do'],
    topic: 'Goals',
    reason: 'vague growth outcome with no measurable target, channel plan, or deliverables',
  },
  {
    terms: ['zyada nahi', 'zyada nhi'],
    topic: 'Scope',
    reason: 'no measurable upper limit on work or budget',
  },
  {
    terms: ['simple si'],
    topic: 'Style & Scope',
    reason: 'subjective Hinglish phrase with no concrete scope or reference',
  },
  {
    terms: ['user-friendly', 'user friendly'],
    topic: 'Usability',
    reason: 'broad usability goal with no measurable acceptance criteria',
  },
  {
    terms: [
      'modern',
      'nice',
      'good',
      'beautiful',
      'professional',
      'clean',
      'attractive',
      'mast',
      'achha',
      'achhi',
      'acchi',
      'accha',
      'acha',
      'badhiya',
      'badiya',
    ],
    topic: 'Style',
    reason: 'no measurable meaning; needs concrete examples or guidelines',
  },
  {
    terms: ['fast', 'quickly', 'asap', 'urgent', 'jaldi'],
    topic: 'Timeline',
    reason: 'no measurable deadline or target delivery date',
  },
  {
    terms: ['simple', 'thoda', 'zyada'],
    topic: 'Scope',
    reason: 'vague scope qualifier with no defined boundaries',
  },
  {
    terms: ['type', 'sa', 'si'],
    topic: 'Style',
    reason: 'vague style softener or qualifier with no concrete reference',
  },
  {
    terms: ['viral'],
    topic: 'Goals',
    reason: 'unmeasurable outcome buzzword',
  },
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWordPattern(term, flags = 'iu') {
  const parts = term.trim().split(/\s+/).map(escapeRegExp);
  return new RegExp(
    `(?<![\\p{L}\\p{N}_])${parts.join('\\s+')}(?![\\p{L}\\p{N}_])`,
    flags
  );
}

/**
 * Finds the start/end index range of `quote` inside `originalText`
 * (case-insensitive, ignoring extra whitespace), or null if not found.
 */
export function findQuoteRangeInText(originalText, quote) {
  if (typeof originalText !== 'string' || typeof quote !== 'string') {
    return null;
  }

  const trimmed = quote.trim();
  if (!trimmed) {
    return null;
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return null;
  }

  const pattern = new RegExp(tokens.map(escapeRegExp).join('\\s+'), 'iu');
  const match = pattern.exec(originalText);
  if (!match) {
    return null;
  }

  return {
    start: match.index,
    end: match.index + match[0].length,
  };
}

/**
 * Splits `text` into non-overlapping segments for safe React rendering
 * (no dangerouslySetInnerHTML), preserving both vague-word highlights
 * and the currently clicked review quote highlight.
 */
export function buildHighlightedSegments(text, vagueMatches = [], activeRange = null) {
  if (typeof text !== 'string' || !text) {
    return [];
  }

  const boundaries = new Set([0, text.length]);
  const safeVague = Array.isArray(vagueMatches) ? vagueMatches : [];

  for (const match of safeVague) {
    if (
      typeof match?.start === 'number' &&
      typeof match?.end === 'number' &&
      match.start >= 0 &&
      match.end <= text.length &&
      match.start < match.end
    ) {
      boundaries.add(match.start);
      boundaries.add(match.end);
    }
  }

  const hasValidActive =
    activeRange &&
    typeof activeRange.start === 'number' &&
    typeof activeRange.end === 'number' &&
    activeRange.start >= 0 &&
    activeRange.end <= text.length &&
    activeRange.start < activeRange.end;

  if (hasValidActive) {
    boundaries.add(activeRange.start);
    boundaries.add(activeRange.end);
  }

  const sortedPoints = Array.from(boundaries).sort((a, b) => a - b);
  const segments = [];
  let sawSelectedStart = false;

  for (let i = 0; i < sortedPoints.length - 1; i += 1) {
    const start = sortedPoints[i];
    const end = sortedPoints[i + 1];
    if (start >= end) continue;

    const vagueMatch = safeVague.find((m) => start >= m.start && end <= m.end) || null;
    const isSelected = Boolean(
      hasValidActive && start >= activeRange.start && end <= activeRange.end
    );
    const isFirstSelected = isSelected && !sawSelectedStart;
    if (isFirstSelected) {
      sawSelectedStart = true;
    }

    segments.push({
      start,
      end,
      text: text.slice(start, end),
      isVague: Boolean(vagueMatch),
      vagueReason: vagueMatch ? vagueMatch.reason : '',
      isSelected,
      isFirstSelected,
    });
  }

  return segments;
}

/**
 * Computes a short change summary after merging a client's reply
 * (e.g. "3 points confirmed").
 */
export function summarizeMergeChanges(previousItems = [], nextItems = []) {
  const prevConfirmedCount = Array.isArray(previousItems)
    ? previousItems.filter((item) => item?.category === 'confirmed').length
    : 0;
  const nextConfirmedCount = Array.isArray(nextItems)
    ? nextItems.filter((item) => item?.category === 'confirmed').length
    : 0;

  const newlyConfirmed = Math.max(0, nextConfirmedCount - prevConfirmedCount);

  if (newlyConfirmed === 0) {
    return {
      newlyConfirmedCount: 0,
      summaryText: 'Brief updated (no new points confirmed).',
    };
  }

  return {
    newlyConfirmedCount: newlyConfirmed,
    summaryText: `${newlyConfirmed} ${newlyConfirmed === 1 ? 'point' : 'points'} confirmed`,
  };
}

/**
 * Finds `quote` inside `originalText` ignoring case and extra whitespace,
 * returning the exact matched substring from `originalText` or null.
 */
function findMatchingQuoteInText(originalText, quote) {
  const range = findQuoteRangeInText(originalText, quote);
  return range ? originalText.slice(range.start, range.end) : null;
}

/**
 * Reliability Layer 1:
 * Verifies every quoted phrase against `originalText` (case-insensitive,
 * ignoring extra whitespace). Unverified quotes are removed and confirmed
 * items with fake quotes are downgraded to "unclear". Missing items always
 * have quote = null.
 *
 * Returns `{ items, correctedCount }`.
 */
export function validateItems(originalText, items) {
  const safeText = typeof originalText === 'string' ? originalText : '';
  if (!Array.isArray(items)) {
    return { items: [], correctedCount: 0 };
  }

  const cleanedItems = [];
  let correctedCount = 0;

  items.forEach((rawItem, index) => {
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
    let wasCorrected = false;

    if (category === 'missing') {
      if (rawItem.quote !== null && rawItem.quote !== undefined && String(rawItem.quote).trim() !== '') {
        wasCorrected = true;
      }
      quote = null;
    } else {
      const hasRawQuote = typeof rawItem.quote === 'string' && rawItem.quote.trim() !== '';

      if (hasRawQuote) {
        const verifiedQuote = findMatchingQuoteInText(safeText, rawItem.quote);
        if (verifiedQuote) {
          quote = verifiedQuote;
        } else {
          category = 'unclear';
          quote = null;
          note = UNVERIFIED_QUOTE_NOTE;
          wasCorrected = true;
        }
      } else if (category === 'confirmed') {
        category = 'unclear';
        quote = null;
        note = UNVERIFIED_QUOTE_NOTE;
        wasCorrected = true;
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

    if (wasCorrected) {
      correctedCount += 1;
    }

    const id =
      typeof rawItem.id === 'string' && rawItem.id.trim()
        ? rawItem.id.trim()
        : typeof rawItem.id === 'number'
          ? String(rawItem.id)
          : String(index + 1);

    cleanedItems.push({
      id,
      category,
      topic,
      summary,
      quote,
      note,
    });
  });

  return { items: cleanedItems, correctedCount };
}

/**
 * Reliability Layer 2:
 * Scans `originalText` for vague English, Hindi, and Hinglish terms.
 * Returns each match with `{ term, start, end, topic, reason }`.
 */
export function detectVagueTerms(originalText) {
  if (typeof originalText !== 'string' || !originalText.trim()) {
    return [];
  }

  const matches = [];
  const occupiedRanges = [];

  const overlapsOccupied = (start, end) =>
    occupiedRanges.some((range) => start < range.end && end > range.start);

  for (const rule of VAGUE_TERM_RULES) {
    for (const term of rule.terms) {
      const regex = buildWordPattern(term, 'giu');
      let match;
      while ((match = regex.exec(originalText)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        if (overlapsOccupied(start, end)) {
          continue;
        }
        occupiedRanges.push({ start, end });
        matches.push({
          term: match[0],
          start,
          end,
          topic: rule.topic,
          reason: rule.reason,
        });
      }
    }
  }

  matches.sort((a, b) => a.start - b.start);
  return matches;
}

/**
 * Ensures every vague term detected in `originalText` is flagged as an
 * "unclear" item in the review list even if the model missed it.
 */
export function mergeVagueTerms(items, originalText) {
  const safeItems = Array.isArray(items) ? items : [];
  const detectedMatches = detectVagueTerms(originalText);

  const updatedItems = safeItems.map((item) => {
    if (item.category !== 'confirmed') {
      return item;
    }

    // Never downgrade a confirmed Deliverable just because the phrase also contains
    // a descriptive adjective (e.g. "modern" in "Build a modern website"); the vague
    // word is flagged separately as an Unclear item below.
    if ((item.topic || '').trim().toLowerCase() === 'deliverable') {
      return item;
    }

    const trimmedQuote = (item.quote || '').trim();
    const exactQuoteVague = detectedMatches.find(
      (m) => m.term.trim().toLowerCase() === trimmedQuote.toLowerCase()
    );
    const summaryVague = detectedMatches.find((m) =>
      buildWordPattern(m.term, 'iu').test(item.summary)
    );

    const match = exactQuoteVague || summaryVague;
    if (!match) {
      return item;
    }

    return {
      ...item,
      category: 'unclear',
      note: item.note.includes(match.reason)
        ? item.note
        : `${item.note} Vague phrase "${match.term}": ${match.reason}.`,
    };
  });

  const seenTerms = new Set();
  let extraIndex = 1;

  for (const match of detectedMatches) {
    const normalizedTerm = match.term.trim().toLowerCase().replace(/\s+/g, ' ');
    if (seenTerms.has(normalizedTerm)) {
      continue;
    }

    const pattern = buildWordPattern(match.term, 'iu');
    const alreadyCovered = updatedItems.some(
      (item) =>
        item.category === 'unclear' &&
        ((item.quote && pattern.test(item.quote)) ||
          (item.summary && pattern.test(item.summary)))
    );

    if (alreadyCovered) {
      seenTerms.add(normalizedTerm);
      continue;
    }

    seenTerms.add(normalizedTerm);
    updatedItems.push({
      id: `vague-${extraIndex}`,
      category: 'unclear',
      topic: match.topic,
      summary: `The phrase "${match.term}" needs concrete definition.`,
      quote: match.term,
      note: match.reason,
    });
    extraIndex += 1;
  }

  return updatedItems;
}
