import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '../theme';
import { ActionRow } from './Screen';
import { sheetIn, sheetOut } from './transitions';

/** Where a photo comes from, on the same slip as Add's own choices: today's letter and one for later. With one on the page already (a tap on it opens this) it can be swapped or taken out. */
export function PhotoChoices({ has, onPick, onRemove }: { has: boolean; onPick: (from: 'library' | 'camera') => void; onRemove: () => void }) {
  const { colors, spacing } = useTheme();
  const reduced = useReducedMotion();
  const says = has ? 'Swap the photo' : 'Add a photo';
  return (
    <Animated.View entering={sheetIn(reduced)} exiting={sheetOut(reduced)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
      <ActionRow actions={[
        { key: 'library', icon: 'images-outline', label: 'Library', accessibilityLabel: `${says} from your library`, onPress: () => onPick('library') },
        { key: 'camera', icon: 'camera-outline', label: 'Camera', accessibilityLabel: `${says} with the camera`, onPress: () => onPick('camera') },
        ...(has ? [{ key: 'remove', icon: 'trash-outline' as const, label: 'Remove', tint: colors.warn, accessibilityLabel: 'Take the photo out', onPress: onRemove }] : []),
      ]} />
    </Animated.View>
  );
}
