import { View } from 'react-native';

/**
 * Speak to type's icon: a little waveform drawn as five rounded bars (Ionicons has none; no "Aa": the user's call).
 * Used by the chat's message box and the writing page's Speak.
 */
const BARS = [0.35, 0.75, 1, 0.6, 0.3];

export function WaveformIcon({ color, size = 20 }: { color: string; size?: number }) {
  const bar = size * 0.15;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: bar * 0.83, height: size }}>
      {BARS.map((h, i) => <View key={i} style={{ width: bar, height: size * h, borderRadius: bar / 2, backgroundColor: color }} />)}
    </View>
  );
}
