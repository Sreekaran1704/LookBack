import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';
import { useTheme } from '../theme';

/**
 * Something wrong, said right where it happened. The sign in front says so before the words do, and the red only helps: about one
 * man in twelve can't rely on it. Every inline problem is this, never bare red text.
 */
export function ProblemLine({ children }: { children: string }) {
  const { colors, spacing, typography, sizes } = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: spacing.sm }}>
      <View style={{ height: typography.small.lineHeight, justifyContent: 'center' }}><Ionicons name="alert-circle" size={sizes.iconSmall} color={colors.warn} /></View>
      <Text style={[typography.small, { color: colors.warn, flex: 1 }]}>{children}</Text>
    </View>
  );
}
