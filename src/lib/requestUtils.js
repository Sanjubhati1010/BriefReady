import { MAX_REQUEST_CHARS, MIN_REQUEST_CHARS } from './constants.js';

const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const HAS_HTML_OR_SCRIPT = /<\/?[a-zA-Z][^>]*>/;

/**
 * Normalizes pasted line breaks (\r\n, \r, Unicode line/paragraph separators)
 * and collapses runs of 3+ blank lines to 2 newlines.
 */
export function normalizePastedText(text) {
  if (typeof text !== 'string') {
    return '';
  }

  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2028\u2029]/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
}

/**
 * Strips script/style blocks and HTML tags strictly for checking whether
 * any meaningful plain-text content remains (never renders raw HTML).
 */
export function stripHtmlAndScripts(text) {
  if (typeof text !== 'string') {
    return '';
  }

  return text
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Validates the raw client request text before calling /api/analyse.
 * Rejects empty/whitespace, < 10 chars, > 4000 chars, emoji/symbol-only text,
 * and script/HTML-only payloads. Returns a friendly error message or null.
 */
export function validateClientRequest(text) {
  const normalized = normalizePastedText(text);
  const trimmed = normalized.trim();

  if (!trimmed) {
    return 'Please paste a client project request before analysing.';
  }

  if (normalized.length > MAX_REQUEST_CHARS) {
    return `Request exceeds the ${MAX_REQUEST_CHARS} character limit.`;
  }

  if (!HAS_LETTER_OR_DIGIT.test(trimmed)) {
    return 'Please include words or numbers describing the project (not only emojis or symbols).';
  }

  if (HAS_HTML_OR_SCRIPT.test(trimmed)) {
    const plainContent = stripHtmlAndScripts(trimmed);
    if (!plainContent || !HAS_LETTER_OR_DIGIT.test(plainContent)) {
      return 'Please paste plain project details rather than only HTML or script code.';
    }
    if (plainContent.length < MIN_REQUEST_CHARS) {
      return `Please include at least ${MIN_REQUEST_CHARS} characters of readable project text (excluding HTML tags).`;
    }
  }

  if (trimmed.length < MIN_REQUEST_CHARS) {
    return `Please enter at least ${MIN_REQUEST_CHARS} characters so there is enough detail to analyse.`;
  }

  return null;
}

/**
 * Validates the client's follow-up reply before merging.
 * Replies can be short (e.g. "Friday, ₹25k"), so only non-empty, max length,
 * meaningful words/numbers, and HTML-only safety checks apply.
 */
export function validateClientReply(text) {
  const normalized = normalizePastedText(text);
  const trimmed = normalized.trim();

  if (!trimmed) {
    return "Please paste the client's reply before updating the brief.";
  }

  if (normalized.length > MAX_REQUEST_CHARS) {
    return `Reply exceeds the ${MAX_REQUEST_CHARS} character limit.`;
  }

  if (!HAS_LETTER_OR_DIGIT.test(trimmed)) {
    return 'Please paste a reply with words or numbers (not only emojis or symbols).';
  }

  if (HAS_HTML_OR_SCRIPT.test(trimmed)) {
    const plainContent = stripHtmlAndScripts(trimmed);
    if (!plainContent || !HAS_LETTER_OR_DIGIT.test(plainContent)) {
      return 'Please paste plain reply text rather than only HTML or script code.';
    }
  }

  return null;
}

/**
 * Computes character usage metadata for the counter display.
 */
export function getCharacterCountInfo(text) {
  const count = text.length;
  const remaining = MAX_REQUEST_CHARS - count;
  const isNearLimit = remaining <= 200 && remaining > 0;
  const isAtLimit = remaining <= 0;

  return {
    count,
    max: MAX_REQUEST_CHARS,
    remaining,
    isNearLimit,
    isAtLimit,
  };
}

/**
 * Copies plain text to the clipboard using the Clipboard API, with a fallback
 * textarea copy for browsers/contexts where navigator.clipboard is unavailable.
 */
export async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }

  if (typeof document !== 'undefined') {
    const temp = document.createElement('textarea');
    temp.value = text;
    temp.setAttribute('readonly', '');
    temp.style.position = 'absolute';
    temp.style.left = '-9999px';
    document.body.appendChild(temp);
    temp.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(temp);
    return ok;
  }

  return false;
}
