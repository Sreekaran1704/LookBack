import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageProps } from 'expo-image';
import { memo, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useTheme } from '../../theme';

type Props = Pick<ImageProps, 'source' | 'cachePolicy' | 'transition' | 'recyclingKey'> & { size: number };

/** A missing original should read as a missing print in both the index and the reader. */
export const MemoryPhoto = memo(function MemoryPhoto({ size, onFail, ...image }: Props & { onFail?: () => void }) {
  const { colors, typography } = useTheme();
  const [failed, setFailed] = useState(false);
  return failed ? (
    <Pressable onPress={() => setFailed(false)} accessibilityRole="button" accessibilityLabel="Photo unavailable. Retry loading photo" style={{ width: size, height: size, backgroundColor: colors.paper,
      alignItems: 'center', justifyContent: 'center', gap: 5 }}>
      <Ionicons name="image-outline" size={Math.max(18, size * 0.12)} color={colors.inkMuted} />
      <Text numberOfLines={1} style={[typography.caption, { color: colors.inkMuted, paddingHorizontal: 4 }]}>{size >= 128 ? 'Tap to retry photo' : 'Retry'}</Text>
    </Pressable>
  ) : (
    <Image {...image} onError={() => (onFail ? onFail() : setFailed(true))} contentFit="cover" style={{ width: size, height: size, backgroundColor: colors.kraft }} />
  );
});
