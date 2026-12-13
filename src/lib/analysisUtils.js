import { ENGLISH_VAGUE_TERM_RULES } from './vagueTermsEnglish.js';
import { HINGLISH_VAGUE_TERM_RULES } from './vagueTermsHinglish.js';
import { DEVANAGARI_VAGUE_TERM_RULES } from './vagueTermsDevanagari.js';

const VALID_CATEGORIES = new Set(['confirmed', 'unclear', 'missing']);
const UNVERIFIED_QUOTE_NOTE = 'Quote could not be verified in the original text';

// Flatten all language rules and sort multi-word / longer phrases before shorter words
// so phrases like "simple si" or "सिंपल सा" always take precedence over single words.
const FLATTENED_VAGUE_TERMS = [
  ...ENGLISH_VAGUE_TERM_RULES,
  ...HINGLISH_VAGUE_TERM_RULES,
  ...DEVANAGARI_VAGUE_TERM_RULES,
]
  .flatMap((rule) =>
    rule.terms.map((rawTerm) => {
      const term = rawTerm.normalize('NFC').trim();
      const wordCount = term.split(/\s+/).filter(Boolean).length;
      return {
        term,
        wordCount,
        length: term.length,
        topic: rule.topic,
        reason: rule.reason,
      };
    })
  )
  .sort((a, b) => b.wordCount - a.wordCount || b.length - a.length);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a Unicode-aware word boundary pattern that includes `\p{M}` (combining marks
 * such as Devanagari matras, nukta, virama, and anusvara) so words are never split mid-syllable.
 */
function buildWordPattern(term, flags = 'iu') {
  const parts = term.normalize('NFC').trim().split(/\s+/).map(escapeRegExp);
  return new RegExp(
    `(?<![\\p{L}\\p{M}\\p{N}_])${parts.join('\\s+')}(?![\\p{L}\\p{M}\\p{N}_])`,
    flags
  );
}

/**
 * Normalizes `text` to Unicode NFC while maintaining a mapping from each NFC UTF-16
 * index back to its original `[start, end)` span in `text`.
 */
function normalizeWithIndexMap(text) {
  const normalizedFast = text.normalize('NFC');
  if (normalizedFast === text) {
    return {
      normalized: text,
      mapSpan: (start, end) => ({ start, end }),
    };
  }

  let normalized = '';
  const origStarts = [];
  const origEnds = [];
  const clusterRegex = /.\p{M}*/gu;
  let match;

  while ((match = clusterRegex.exec(text)) !== null) {
    const chunk = match[0];
    const origStart = match.index;
    const origEnd = origStart + chunk.length;
    const normChunk = chunk.normalize('NFC');

    for (let i = 0; i < normChunk.length; i += 1) {
      origStarts.push(origStart);
      origEnds.push(origEnd);
    }
    normalized += normChunk;
  }

  return {
    normalized,
    mapSpan: (start, end) => ({
      start: origStarts[start] ?? 0,
      end: origEnds[end - 1] ?? text.length,
    }),
  };
}

/**
 * Finds the start/end index range of `quote` inside `originalText`
 * (Unicode NFC-normalized, case-insensitive, ignoring extra whitespace),
 * returning exact indices in `originalText` or null if not found.
 */
export function findQuoteRangeInText(originalText, quote) {
  if (typeof originalText !== 'string' || typeof quote !== 'string') {
    return null;
  }

  const trimmed = quote.normalize('NFC').trim();
  if (!trimmed) {
    return null;
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return null;
  }

  const { normalized, mapSpan } = normalizeWithIndexMap(originalText);
  const pattern = new RegExp(tokens.map(escapeRegExp).join('\\s+'), 'iu');
  const match = pattern.exec(normalized);
  if (!match) {
    return null;
  }

  return mapSpan(match.index, match.index + match[0].length);
}

/**
 * Splits `text` into non-overlapping segments for safe React text rendering
 * (never injecting raw HTML), preserving both vague-word highlights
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
 * Finds `quote` inside `originalText` ignoring case, NFC/NFD differences, and
 * extra whitespace, returning the exact matched substring from `originalText` or null.
 */
function findMatchingQuoteInText(originalText, quote) {
  const range = findQuoteRangeInText(originalText, quote);
  return range ? originalText.slice(range.start, range.end) : null;
}

/**
 * Reliability Layer 1:
 * Verifies every quoted phrase against `originalText` (case-insensitive,
 * Unicode NFC-normalized, ignoring extra whitespace). Unverified quotes are
 * removed and confirmed items with fake quotes are downgraded to "unclear".
 * Missing items always have quote = null.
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
 * Scans `originalText` for vague English, Roman-script Hinglish, and Devanagari Hindi terms.
 * Avoids partial-word false matches (including Devanagari matras) and never flags the
 * same word twice. Returns each match with `{ term, start, end, topic, reason }`.
 */
export function detectVagueTerms(originalText) {
  if (typeof originalText !== 'string' || !originalText.trim()) {
    return [];
  }

  const { normalized, mapSpan } = normalizeWithIndexMap(originalText);
  const matches = [];
  const occupiedRanges = [];
  const seenNormalizedTerms = new Set();

  const overlapsOccupied = (start, end) =>
    occupiedRanges.some((range) => start < range.end && end > range.start);

  for (const entry of FLATTENED_VAGUE_TERMS) {
    const canonical = entry.term.toLowerCase().replace(/\s+/g, ' ');
    if (seenNormalizedTerms.has(canonical)) {
      continue;
    }

    const regex = buildWordPattern(entry.term, 'giu');
    let match;
    while ((match = regex.exec(normalized)) !== null) {
      const mapped = mapSpan(match.index, match.index + match[0].length);
      if (overlapsOccupied(mapped.start, mapped.end)) {
        continue;
      }
      occupiedRanges.push({ start: mapped.start, end: mapped.end });
      seenNormalizedTerms.add(canonical);
      matches.push({
        term: originalText.slice(mapped.start, mapped.end),
        start: mapped.start,
        end: mapped.end,
        topic: entry.topic,
        reason: entry.reason,
      });
      break;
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

    const trimmedQuote = (item.quote || '').normalize('NFC').trim();
    const exactQuoteVague = detectedMatches.find(
      (m) => m.term.normalize('NFC').trim().toLowerCase() === trimmedQuote.toLowerCase()
    );
    const summaryVague = detectedMatches.find((m) =>
      buildWordPattern(m.term, 'iu').test((item.summary || '').normalize('NFC'))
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
    const normalizedTerm = match.term
      .normalize('NFC')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    if (seenTerms.has(normalizedTerm)) {
      continue;
    }

    const pattern = buildWordPattern(match.term, 'iu');
    const alreadyCovered = updatedItems.some(
      (item) =>
        item.category === 'unclear' &&
        ((item.quote && pattern.test(item.quote.normalize('NFC'))) ||
          (item.summary && pattern.test(item.summary.normalize('NFC'))))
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
