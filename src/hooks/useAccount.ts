import { useEffect, useState } from 'react';
import { tellProblem } from '../components/Notice';
import { useStatusPill } from '../components/StatusPill';
import { accountRepository, backupRepository, type AccountStatus, type BackupStatus } from '../data';
import { troubledAccount, troubledBackup, useTrouble } from '../dev/trouble';
import { toLocalDate } from '../lib/dates';
import { backupWords } from '../lib/settingsWords';
import { useToday } from './useData';

type Doing = 'copy' | 'google' | 'apple' | 'leave' | 'delete';

/** Your account and backup, and everything you can do about them: one place for Settings and the Account page. `words` is null until it is known. */
export function useAccount() {
  const statusPill = useStatusPill();
  const today = useToday();
  const trouble = useTrouble();
  const [realAccount, setAccount] = useState<AccountStatus | null>(null);
  const [realBackup, setBackup] = useState<BackupStatus | null>(null);
  const [doing, setDoing] = useState<Doing | null>(null);
  useEffect(() => {
    const load = () => {
      accountRepository.getStatus().then(setAccount, () => undefined);
      backupRepository.getStatus().then(setBackup, () => undefined);
    };
    load();
    return accountRepository.subscribe(load);
  }, []);
  const run = async (what: Doing, task: () => Promise<void>) => {
    if (doing) return;
    setDoing(what);
    try {
      await task();
    } catch (error) {
      tellProblem('account', error);
    } finally {
      setDoing(null);
    }
  };
  const letters = (n: number) => `${n} ${n === 1 ? 'letter' : 'letters'}`;
  const copy = async () => {
    const { restored, total } = await backupRepository.syncNow();
    statusPill.show(restored > 0 ? `${restored} came back · ${letters(total)} in your Drive` : `${letters(total)} in your Drive`);
  };
  const account = troubledAccount(realAccount, trouble);
  const backup = troubledBackup(realBackup, trouble);
  const signedIn = !!account && (!!account.email || account.findable);
  const words = account && backup ? backupWords({
    available: account.googleAvailable, drive: !!account.driveAccount,
    last: backup.lastBackupAt ? toLocalDate(new Date(backup.lastBackupAt)) : null,
  }, today, backup.folder) : null;
  return {
    account, words, doing, signedIn,
    backUp: () => run('copy', copy),
    /** Google for the backup (and for friends); someone in with Apple only adds a Drive. */
    connectGoogle: () => run('google', async () => {
      if (await (account?.provider === 'apple' ? accountRepository.connectDrive() : accountRepository.connect())) await copy();
    }),
    connectApple: () => run('apple', async () => {
      if (await accountRepository.connectApple()) statusPill.show('Signed in · your friends can find you');
    }),
    disconnect: () => run('leave', () => accountRepository.disconnect()),
    deleteAccount: () => run('delete', () => accountRepository.deleteAccount()),
  };
}
export type Account = ReturnType<typeof useAccount>;
