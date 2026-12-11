const SAFE_ERROR_NAMES = new Set([
  'AbortError', 'Error', 'NetworkError', 'NotFoundError', 'RangeError',
  'ReferenceError', 'SyntaxError', 'TimeoutError', 'TypeError', 'URIError',
]);

/** A log-safe summary: never includes messages, stack traces, URLs, or user data. */
export function safeErrorSummary(error: unknown): { name: string } {
  const name = error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
    ? error.name
    : 'Error';
  return { name: SAFE_ERROR_NAMES.has(name) ? name : 'Error' };
}
