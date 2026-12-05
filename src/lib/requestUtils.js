import { MAX_REQUEST_CHARS, MIN_REQUEST_CHARS } from './constants.js';

/**
 * Validates the raw client request text before calling /api/analyse.
 * Returns a friendly error message string if invalid, or null when valid.
 */
export function validateClientRequest(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    return 'Please paste a client project request before analysing.';
  }
  if (trimmed.length < MIN_REQUEST_CHARS) {
    return `Please enter at least ${MIN_REQUEST_CHARS} characters so there is enough detail to analyse.`;
  }
  if (text.length > MAX_REQUEST_CHARS) {
    return `Request exceeds the ${MAX_REQUEST_CHARS} character limit.`;
  }
  return null;
}

/**
 * Validates the client's follow-up reply before merging.
 * Replies can be short (e.g. "Friday, ₹25k"), so only non-empty and max length apply.
 */
export function validateClientReply(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    return "Please paste the client's reply before updating the brief.";
  }
  if (text.length > MAX_REQUEST_CHARS) {
    return `Reply exceeds the ${MAX_REQUEST_CHARS} character limit.`;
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
