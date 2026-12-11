import { describe, expect, it } from 'vitest';
import { accountDeletionAllowed } from './account-deletion-policy';

describe('account deletion policy', () => {
  it('allows individual accounts', () => {
    expect(accountDeletionAllowed({ isFamily: false, isGuardian: false })).toBe(true);
  });

  it('blocks family and guardian accounts until linked child data can be handled safely', () => {
    expect(accountDeletionAllowed({ isFamily: true, isGuardian: false })).toBe(false);
    expect(accountDeletionAllowed({ isFamily: false, isGuardian: true })).toBe(false);
    expect(accountDeletionAllowed({ isFamily: true, isGuardian: true })).toBe(false);
  });
});
