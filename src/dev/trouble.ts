import { useSyncExternalStore } from 'react';
import type { AccountStatus, BackupStatus } from '../data';

/**
 * Pretend trouble for looking at Settings, You and Account when things aren't fine. Only what the pages are told changes; nothing on the account or in Drive
 * does, and a restart forgets it.
 */
const TROUBLES = [
  { say: 'Nothing is wrong' },
  { say: 'Pretending: the phone holds notifications', held: true },
  { say: 'Pretending: never signed in', account: { driveAccount: null, email: null, provider: null, findable: false } },
  { say: 'Pretending: the last copy is 12 days old', copied: 12 },
  { say: 'Pretending: friends can’t reach you', account: { findable: false } },
] as const satisfies readonly { say: string; account?: Partial<AccountStatus>; copied?: number; held?: boolean }[];
type Trouble = { say: string; account?: Partial<AccountStatus>; copied?: number; held?: boolean };

let at = 0;
const listeners = new Set<() => void>();
export function nextTrouble(): string {
  at = (at + 1) % TROUBLES.length;
  listeners.forEach((tell) => tell());
  return TROUBLES[at]!.say;
}
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
};
export function useTrouble(): Trouble { return useSyncExternalStore(subscribe, () => TROUBLES[at] as Trouble); }

export const troubledAccount = (real: AccountStatus | null, { account }: Trouble) => (real && account ? { ...real, ...account } : real);
export const troubledBackup = (real: BackupStatus | null, { copied }: Trouble) =>
  (real && copied ? { ...real, lastBackupAt: new Date(Date.now() - copied * 86_400_000).toISOString() } : real);
