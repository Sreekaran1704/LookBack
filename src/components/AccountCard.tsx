import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { accountRepository, backupRepository, type AccountStatus, type BackupStatus } from '../data';
import { formatDisplayDate, toLocalDate } from '../lib/dates';
import { useTheme } from '../theme';
import { CardTitle, Help, Row } from './CardParts';
import { ConfirmSheet } from './ConfirmSheet';
import { HardwareButton } from './Hardware';
import { Panel } from './Screen';
import { useStatusPill } from './StatusPill';

/** Your Google account: connect once for the Drive backup and for being findable; back up now; disconnect. */
export function AccountCard() {
  const { colors, spacing, typography, sizes } = useTheme();
  const statusPill = useStatusPill();
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [backup, setBackup] = useState<BackupStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [askDisconnect, setAskDisconnect] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  useEffect(() => {
    const load = () => {
      accountRepository.getStatus().then(setAccount, () => undefined);
      backupRepository.getStatus().then(setBackup, () => undefined);
    };
    load();
    return accountRepository.subscribe(load);
  }, []);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      Alert.alert("That didn't finish", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }
  const backUp = () =>
    run(async () => {
      const result = await backupRepository.syncNow();
      statusPill.show(result.restored > 0 ? `Brought back ${result.restored}, ${result.total} safe in Drive` : `${result.total} memories safe in Drive`);
    });
  const connect = () =>
    run(async () => {
      if (!(await accountRepository.connect())) return;
      const result = await backupRepository.syncNow();
      statusPill.show(`Connected · ${result.total} memories safe in Drive`);
    });
  const last = backup?.lastBackupAt ? formatDisplayDate(toLocalDate(new Date(backup.lastBackupAt))) : 'not yet';
  return (
    <Panel seed="account">
      <CardTitle icon="logo-google" title="Google account" />
      {!account ? null : account.email ? (
        <>
          {/* The address goes under its label: beside it, a long one squeezed the label onto two lines. */}
          <View style={{ minHeight: sizes.rowHeight, justifyContent: 'center' }}>
            <Text style={[typography.print, { color: colors.ink }]}>Connected</Text>
            <Text numberOfLines={1} style={[typography.handSmall, { color: colors.inkMuted }]}>
              {account.email}
            </Text>
          </View>
          <Row label="Last backup" divider>
            <Text style={[typography.printItalic, { color: colors.ink }]}>{busy ? 'working…' : last}</Text>
          </Row>
          <Row label="People can give you pages" divider>
            <Text style={[typography.printItalic, { color: colors.ink }]}>{account.findable ? 'yes' : 'reconnect'}</Text>
          </Row>
          <View style={[styles.row, { gap: spacing.sm, paddingTop: spacing.md }]}>
            <HardwareButton label={busy ? 'Saving…' : 'Back up'} icon="cloud-upload-outline" tone="primary" grow onPress={backUp} disabled={busy} />
            <HardwareButton label="Disconnect" icon="unlink-outline" tone="danger" grow onPress={() => setAskDisconnect(true)} disabled={busy} />
          </View>
          {account.findable ? null : (
            <>
              <View style={{ height: spacing.sm }} />
              <HardwareButton label={busy ? 'Connecting…' : 'Connect again'} icon="logo-google" tone="primary" onPress={connect} disabled={busy} />
            </>
          )}
          <Help>{`Your diary is backed up to a "${backup?.folder ?? 'LookBack'}" folder in your Drive once a day. Pages you give go straight from your phone to theirs, or wait sealed so only their phone can open them.`}</Help>
          <View style={{ height: spacing.sm }} />
          <HardwareButton label="Delete sharing account" icon="trash-outline" tone="danger" onPress={() => setAskDelete(true)} disabled={busy} />
        </>
      ) : account.available ? (
        <>
          <Help>{`One connection for two things: a private copy of your diary in your own Drive (a "${backup?.folder ?? 'LookBack'}" folder only you can see), and letting the people you trust give you pages.`}</Help>
          <HardwareButton label={busy ? 'Connecting…' : 'Connect Google'} icon="logo-google" tone="primary" onPress={connect} disabled={busy} />
          <View style={{ height: spacing.sm }} />
        </>
      ) : (
        <Help>Google isn&apos;t switched on in this build yet.</Help>
      )}
      <ConfirmSheet
        visible={askDisconnect}
        title="Disconnect Google?"
        message="Backups stop and people can't give you pages. Your diary, your Drive folder and the pages you were given all stay."
        confirmLabel="Disconnect"
        confirmIcon="unlink-outline"
        onCancel={() => setAskDisconnect(false)}
        onConfirm={() => {
          setAskDisconnect(false);
          void run(() => accountRepository.disconnect());
        }}
      />
      <ConfirmSheet
        visible={askDelete}
        title="Delete your sharing account?"
        message="LookBack's server forgets you: your sign-in, your name and where to reach your phone. Your diary, your Drive folder and the pages you were given all stay. People will need to add you again."
        confirmLabel="Delete"
        confirmIcon="trash-outline"
        onCancel={() => setAskDelete(false)}
        onConfirm={() => {
          setAskDelete(false);
          void run(() => accountRepository.deleteAccount());
        }}
      />
    </Panel>
  );
}


const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
