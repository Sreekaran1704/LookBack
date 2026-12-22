/**
 * Usernames (2026-12-17, the user's model): each person picks one (`@sree`) so friends can add them by typing it.
 * 3–20 characters: lowercase letters, numbers, dot and underscore (like Instagram); at least one letter; no dot at
 * either end and no two dots in a row. Capitals don't make a different name ("Sree" is "sree"). The server checks the
 * same rule (supabase/migrations/202612170001_usernames.sql) and keeps them unique; this is the instant check on the
 * phone, before anything is asked. Pure (no React Native imports), tested in __tests__/username.test.ts.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

/** Names nobody can take: they'd look official. */
const RESERVED = new Set([
  'admin', 'administrator', 'lookback', 'yearbook', 'support', 'help', 'official', 'team', 'staff', 'system', 'root',
  'moderator', 'mod', 'null', 'undefined', 'me', 'you', 'everyone', 'anthropic', 'google', 'apple', 'settings',
]);

export type UsernameProblem = 'short' | 'long' | 'chars' | 'dot' | 'letter' | 'reserved';

/** What was typed, as a username: no "@" in front, no spaces round it, lowercase. */
export function normalizeUsername(typed: string): string {
  return typed.trim().replace(/^@+/, '').toLowerCase();
}

/** Why a (normalized) name can't be a username, or null when it can. The first problem only. */
export function usernameProblem(name: string): UsernameProblem | null {
  if (/[^a-z0-9._]/.test(name)) return 'chars';
  if (name.length < USERNAME_MIN) return 'short';
  if (name.length > USERNAME_MAX) return 'long';
  if (name.startsWith('.') || name.endsWith('.') || name.includes('..')) return 'dot';
  if (!/[a-z]/.test(name)) return 'letter';
  if (RESERVED.has(name.replace(/[._]/g, ''))) return 'reserved';
  return null;
}

/** The problem in a few words, for under the box. */
export function usernameProblemText(problem: UsernameProblem): string {
  switch (problem) {
    case 'short':
      return `At least ${USERNAME_MIN} characters`;
    case 'long':
      return `At most ${USERNAME_MAX} characters`;
    case 'chars':
      return 'Only letters, numbers, . and _';
    case 'dot':
      return 'No dot at the start or end, or two in a row';
    case 'letter':
      return 'Needs at least one letter';
    case 'reserved':
      return 'That one isn’t available';
  }
}

/** Keeps typing inside the rule as it's typed: lowercase, only allowed characters, no longer than the most. */
export function tidyTyping(typed: string): string {
  return normalizeUsername(typed).replace(/[^a-z0-9._]/g, '').slice(0, USERNAME_MAX);
}
