import { MAX_REQUEST_CHARS } from './constants.js';

/**
 * Validates the raw client request text before analysis.
 * Returns an error message string if invalid, or null when valid.
 */
export function validateClientRequest(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    return 'Please paste a client project request before analysing.';
  }
  if (text.length > MAX_REQUEST_CHARS) {
    return `Request exceeds the ${MAX_REQUEST_CHARS} character limit.`;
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
