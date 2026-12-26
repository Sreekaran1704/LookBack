import { Text } from 'react-native';
import type { Account } from '../hooks/useAccount';
import { useTheme } from '../theme';
import { PillButton } from './Buttons';
import { PaperCard } from './ListParts';

/** How safe your letters are, and the one button that makes them safer. It leads Settings only while they could be lost, and always leads Account. */
export function BackupCard({ me, quiet = false }: { me: Account; quiet?: boolean }) {
  const { colors, spacing, typography } = useTheme();
  const { words, doing } = me;
  if (!words) return null;
  const connect = words.action === 'connect';
  const working = doing === (connect ? 'google' : 'copy');
  return (
    <PaperCard raster={!working} style={{ padding: spacing.lg, gap: spacing.sm }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.cardInk }]}>{words.title}</Text>
      <Text style={[typography.caption, { color: colors.cardMuted, marginBottom: spacing.sm }]}>{words.message}</Text>
      <PillButton large tone={quiet ? 'paper' : 'dark'} icon={connect ? 'logo-google' : 'cloud-upload-outline'} busy={working} disabled={!!doing}
        label={working ? (connect ? 'Connecting…' : 'Backing up…') : connect ? 'Connect Google Drive' : 'Back up now'}
        onPress={() => void (connect ? me.connectGoogle() : me.backUp())} />
    </PaperCard>
  );
}
