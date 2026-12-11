export function accountDeletionAllowed(account: { isFamily: boolean; isGuardian: boolean }): boolean {
  // Deleting an adult family account before linked child-data handling is
  // defined can orphan child identities and records.
  return !account.isFamily && !account.isGuardian;
}
