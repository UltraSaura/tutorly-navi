import { describe, expect, it } from 'vitest';
import { safeErrorSummary } from './safeErrorTelemetry';

describe('safeErrorSummary', () => {
  it('keeps only an allowlisted error type', () => {
    expect(safeErrorSummary(new TypeError('email person@example.com'))).toEqual({ name: 'TypeError' });
  });

  it('drops messages, URLs, and arbitrary error names', () => {
    expect(safeErrorSummary({ name: 'token=secret', message: 'private value', stack: 'https://app.test/user/123' })).toEqual({ name: 'Error' });
    expect(safeErrorSummary('sensitive error')).toEqual({ name: 'Error' });
  });
});
