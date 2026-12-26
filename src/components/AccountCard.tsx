import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useAccount } from '../hooks/useAccount';
import { deleteAccountWords } from '../lib/farewells';
import { useTheme } from '../theme';
import { AppleSignInButton } from './AppleSignIn';
import { BackupCard } from './BackupCard';
import { PillButton } from './Buttons';
import { ConfirmSheet } from './ConfirmSheet';
import { FarewellSheet } from './FarewellSheet';
import { ListGroup, ListRow } from './ListParts';
import { ProblemLine } from './ProblemLine';
import { useAccountUsername } from './UsernameField';

/**
 * Your account, in the order it matters: how safe your letters are, who you are signed in as (and only if it's so, that friends can't reach you), and last,
 * the two ways out.
 */
export function AccountCard() {
  const { colors, spacing, typography, sizes } = useTheme();
  const me = useAccount();
  const { account, doing, signedIn } = me;
  const { name: username } = useAccountUsername();
  const [asking, setAsking] = useState<'leave' | 'delete' | null>(null);
  if (!account || !me.words) return null;
  const apple = account.provider === 'apple';
  const lost = signedIn && !account.findable;
  if (!signedIn) {
    return account.available ? (
      <View style={{ gap: spacing.lg }}>
        {account.googleAvailable ? <BackupCard me={me} /> : null}
        {account.appleAvailable ? (
          <View style={{ gap: spacing.md }}>
            <Text style={[typography.caption, { color: colors.onDeskMuted }]}>Apple lets friends write to you. It keeps no copy of your letters.</Text>
            <AppleSignInButton onPress={() => void me.connectApple()} disabled={!!doing} />
          </View>
        ) : null}
      </View>
    ) : <Text style={[typography.caption, { color: colors.onDeskMuted }]}>Signing in isn’t switched on in this build yet.</Text>;
  }
  return (
    <View style={{ gap: spacing.xxl }}>
      {account.googleAvailable ? <BackupCard me={me} quiet={lost} /> : null}
      <View style={{ gap: spacing.md }}>
        <ListGroup plain title={apple ? 'Signed in with Apple' : 'Signed in with Google'}>
          <ListRow label={account.email ?? (username ? `@${username}` : 'Your account')} />
        </ListGroup>
        {/* Said only when it's so: a yes nobody asked about is noise. */}
        {lost ? (
          <>
            <ProblemLine>Friends can’t reach you right now.</ProblemLine>
            {account.appleAvailable && apple
              ? <AppleSignInButton onPress={() => void me.connectApple()} disabled={!!doing} />
              : <PillButton large tone="dark" icon="logo-google" label={doing === 'google' ? 'Signing in…' : 'Sign in again'} busy={doing === 'google'} disabled={!!doing} onPress={() => void me.connectGoogle()} />}
          </>
        ) : null}
      </View>
      <ListGroup plain>
        <ListRow label={apple ? 'Sign out' : 'Disconnect Google'} onPress={doing ? undefined : () => setAsking('leave')} />
        <ListRow danger label="Delete my sharing account" onPress={doing ? undefined : () => setAsking('delete')}
          right={<Ionicons name="trash-outline" size={sizes.iconSmall + 2} color={colors.warn} />} />
      </ListGroup>
      <ConfirmSheet
        visible={asking === 'leave'}
        title={apple ? 'Sign out?' : 'Disconnect Google?'}
        message="Backups stop and friends can’t reach you until you’re back. Everything on this phone and in your Drive stays."
        confirmLabel={apple ? 'Sign out' : 'Disconnect'}
        confirmIcon="unlink-outline"
        onCancel={() => setAsking(null)}
        onConfirm={() => { setAsking(null); void me.disconnect(); }}
      />
      <FarewellSheet visible={asking === 'delete'} words={deleteAccountWords(username)} onCancel={() => setAsking(null)}
        onConfirm={() => { setAsking(null); void me.deleteAccount(); }} />
    </View>
  );
}
