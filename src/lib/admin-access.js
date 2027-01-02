// Daftar UID admin Arjuna Coffee
export const ADMIN_UIDS = new Set(['H02jkAb3yfQ0ubCSze1PaRO8lSo1', 'X3tocKq23sdLFssLpgsh5BGJoOs1']);

export function isAdmin(user) {
  return Boolean(user && ADMIN_UIDS.has(user.uid));
}
