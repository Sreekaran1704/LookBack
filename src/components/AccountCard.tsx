import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { accountRepository, backupRepository, type AccountStatus, type BackupStatus } from '../data';
import { formatDisplayDate, toLocalDate } from '../lib/dates';
import { useTheme } from '../theme';
import { AppleSignInButton } from './AppleSignIn';
import { CardTitle, Help, Row } from './CardParts';
import { ConfirmSheet } from './ConfirmSheet';
import { HardwareButton } from './Hardware';
import { Panel } from './Screen';
import { useStatusPill } from './StatusPill';

/**
 * Your account: connect Google once for the Drive backup and for being findable; on iPhone, or sign in with Apple to be
 * findable and add Drive on its own. Back up now; disconnect; delete the sharing account.
 */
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
  const connectApple = () =>
    run(async () => {
      if (await accountRepository.connectApple()) statusPill.show('Signed in · your friends can find you');
    });
  const connectDrive = () =>
    run(async () => {
      if (!(await accountRepository.connectDrive())) return;
      const result = await backupRepository.syncNow();
      statusPill.show(`Drive connected · ${result.total} memories safe`);
    });
  const apple = account?.provider === 'apple';
  const last = backup?.lastBackupAt ? formatDisplayDate(toLocalDate(new Date(backup.lastBackupAt))) : 'not yet';
  return (
    <Panel seed="account">
      <CardTitle icon={apple ? 'logo-apple' : account?.appleAvailable ? 'person-circle-outline' : 'logo-google'} title={account?.appleAvailable ? 'Your account' : 'Google account'} />
      {!account ? null : account.email || account.findable ? (
        <>
          {/* The address goes under its label: beside it, a long one squeezed the label onto two lines. */}
          <View style={{ minHeight: sizes.rowHeight, justifyContent: 'center' }}>
            <Text style={[typography.print, { color: colors.ink }]}>{apple ? 'Signed in with Apple' : 'Connected'}</Text>
            {account.email ? (
              <Text numberOfLines={1} style={[typography.handSmall, { color: colors.inkMuted }]}>
                {account.email}
              </Text>
            ) : null}
          </View>
          <Row label="Last backup" divider>
            <Text style={[typography.printItalic, { color: colors.ink }]}>{busy ? 'working…' : account.driveAccount ? last : 'Drive not connected'}</Text>
          </Row>
          <Row label="People can give you pages" divider>
            <Text style={[typography.printItalic, { color: colors.ink }]}>{account.findable ? 'yes' : 'reconnect'}</Text>
          </Row>
          <View style={[styles.row, { gap: spacing.sm, paddingTop: spacing.md }]}>
            {account.driveAccount ? (
              <HardwareButton label={busy ? 'Saving…' : 'Back up'} icon="cloud-upload-outline" tone="primary" grow onPress={backUp} disabled={busy} />
            ) : account.googleAvailable ? (
              <HardwareButton label={busy ? 'Connecting…' : 'Add Drive'} icon="logo-google" tone="primary" grow onPress={connectDrive} disabled={busy} />
            ) : null}
            <HardwareButton label="Disconnect" icon="unlink-outline" tone="danger" grow onPress={() => setAskDisconnect(true)} disabled={busy} />
          </View>
          {account.findable ? null : (
            <>
              <View style={{ height: spacing.sm }} />
              {account.googleAvailable ? <HardwareButton label={busy ? 'Connecting…' : 'Connect again'} icon="logo-google" tone="primary" onPress={connect} disabled={busy} /> : null}
              {account.appleAvailable ? (
                <>
                  <View style={{ height: spacing.sm }} />
                  <AppleSignInButton onPress={connectApple} disabled={busy} />
                </>
              ) : null}
            </>
          )}
          <Help>
            {account.driveAccount
              ? `Backed up daily to “${backup?.folder ?? 'LookBack'}” in your Drive.`
              : `Add Drive for a private backup of your diary.`}
          </Help>
          <View style={{ height: spacing.sm }} />
          <HardwareButton label="Delete sharing account" icon="trash-outline" tone="danger" onPress={() => setAskDelete(true)} disabled={busy} />
        </>
      ) : account.available ? (
        <>
          <Help>
            {account.appleAvailable
              ? `Google backs up your diary to your Drive and lets friends send you pages. Apple is for friends only; add Drive later.`
              : `Backs up your diary to your own Drive and lets friends send you pages.`}
          </Help>
          {account.googleAvailable ? <HardwareButton label={busy ? 'Connecting…' : 'Connect Google'} icon="logo-google" tone="primary" onPress={connect} disabled={busy} /> : null}
          {account.appleAvailable ? (
            <>
              <View style={{ height: spacing.sm }} />
              <AppleSignInButton onPress={connectApple} disabled={busy} />
            </>
          ) : null}
          <View style={{ height: spacing.sm }} />
        </>
      ) : (
        <Help>Signing in isn&apos;t switched on in this build yet.</Help>
      )}
      <ConfirmSheet
        visible={askDisconnect}
        title={apple ? 'Sign out?' : 'Disconnect Google?'}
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
        message="Your diary and backup stay. Friends will need to add you again."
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
