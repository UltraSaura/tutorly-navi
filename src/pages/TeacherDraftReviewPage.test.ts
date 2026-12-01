import { describe, expect, it } from 'vitest';
import { getTeacherReviewShareKey } from './TeacherDraftReviewPage';

describe('TeacherDraftReviewPage share-key transport', () => {
  it('reads the bearer key from the URL fragment without putting it in the request URL', () => {
    expect(getTeacherReviewShareKey('#key=abc123')).toBe('abc123');
    expect(getTeacherReviewShareKey('#key=abc%2F123')).toBe('abc/123');
    expect(getTeacherReviewShareKey('')).toBe('');
  });
});
