/**
 * Blocking (2026-12-17, the user's model). Pure (no React Native imports), tested in __tests__/blocking.test.ts.
 *
 * Blocking someone takes them off your friends and puts them on You → Blocked. For `BLOCK_KEEP_DAYS` your chats and the
 * pages between you are kept (on the phone and in your Drive), so Unblock brings everything back. After that, unless
 * you've unblocked them, all of it is deleted from this phone and your Drive.
 */

export const BLOCK_KEEP_DAYS = 7;
const DAY_MS = 86_400_000;

/** When what you shared with someone blocked at `blockedAt` is deleted (ISO). */
export function forgetAt(blockedAt: string): string {
  return new Date(new Date(blockedAt).getTime() + BLOCK_KEEP_DAYS * DAY_MS).toISOString();
}

/** Whether it's time to delete what you shared (and it hasn't been yet). */
export function dueToForget(b: { blockedAt: string; forgottenAt: string | null }, now: Date): boolean {
  return !b.forgottenAt && new Date(forgetAt(b.blockedAt)).getTime() <= now.getTime();
}

/** The line under a blocked person on You → Blocked. */
export function blockedLine(b: { blockedAt: string; forgottenAt: string | null }, now: Date): string {
  if (b.forgottenAt || dueToForget(b, now)) return 'Chats and pages deleted';
  const ms = new Date(forgetAt(b.blockedAt)).getTime() - now.getTime();
  const days = Math.ceil(ms / DAY_MS);
  if (days > 1) return `Chats and pages deleted in ${days} days`;
  const hours = Math.ceil(ms / 3_600_000);
  return hours > 1 ? `Chats and pages deleted in ${hours} hours` : 'Chats and pages deleted within the hour';
}
