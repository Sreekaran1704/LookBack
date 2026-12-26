import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OPENING } from '../lib/letterWords';
import { useTheme, withAlpha } from '../theme';
import { lookFit } from '../theme/fit';
import { StagedCassette } from './Pickers';
import { PressableScale } from './PressableScale';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';

/** How long a tap plays the cassette. */
const PLAY_MS = 2400;

/**
 * Everything the page sets, in one place and as it will be: a letter with your cassette on it, in the light you chose. By day the window's bars fall across it,
 * by lamplight a lamp stands at its corner. A tap on the cassette turns its reels for a moment; `turn` does the same when another one is picked.
 */
export function LookPreview({ width, turn, drawn }: { width: number; turn: number; drawn: boolean }) {
  const theme = useTheme();
  const { colors, dark, radii, typography } = theme;
  const fit = lookFit(width);
  const [taps, setTaps] = useState(0);
  const asked = turn + taps;
  const [done, setDone] = useState(0);
  useEffect(() => {
    if (asked === done) return undefined;
    const t = setTimeout(() => setDone(asked), PLAY_MS);
    return () => clearTimeout(t);
  }, [asked, done]);
  const hand = [typography.hand, { fontSize: fit.hand, lineHeight: fit.line }];
  return (
    <View style={{ width, height: fit.height }}>
      <Raster fill>
        <View style={{ width, height: fit.height, borderRadius: radii.paper, backgroundColor: colors.paperWhite, boxShadow: theme.shadow(undefined, 2), overflow: 'hidden' }}>
          <Texture kind="paper" opacity={0.5} radius={radii.paper} />
          {Array.from({ length: fit.lines }, (_, i) => (
            <View key={i} style={{ position: 'absolute', left: fit.margin, right: fit.margin, top: fit.top + fit.line * (i + 1), height: StyleSheet.hairlineWidth * 2, backgroundColor: withAlpha(colors.ink, 0.2) }} />
          ))}
          {/* The light lies on the paper, under the ink, so it never washes the words out. */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: dark ? lamp(colors.fill, colors.shadowBase) : windowBars(colors.ink) }]} />
          <View style={{ position: 'absolute', left: fit.margin, right: fit.margin, top: fit.top }}>
            <Text allowFontScaling={false} numberOfLines={1} style={[...hand, { color: colors.inkBlue }]}>{`${OPENING.hello} `}</Text>
            <Text allowFontScaling={false} numberOfLines={1} style={[...hand, { color: colors.inkMuted }]}>{`${OPENING.line} `}</Text>
          </View>
        </View>
      </Raster>
      <PressableScale onPress={() => setTaps((n) => n + 1)} accessibilityRole="button" accessibilityLabel={`Play your ${theme.cassette.name} cassette`}
        style={{ position: 'absolute', right: fit.margin, bottom: fit.margin, transform: [{ rotate: '-3deg' }] }}>
        <StagedCassette shown={drawn} width={fit.cassette} title="Lettersplus" detail="C·365" played={0.3} style={theme.cassette} spinning={asked !== done} />
      </PressableScale>
    </View>
  );
}

/** A window's bars, laid across the page by a low sun: two soft shadows with light between. */
const windowBars = (ink: string) => {
  const [none, bar] = [withAlpha(ink, 0), withAlpha(ink, 0.07)];
  return `linear-gradient(112deg, ${bar} 0%, ${bar} 16%, ${none} 20%, ${none} 44%, ${bar} 47%, ${bar} 51%, ${none} 54%, ${none} 78%, ${bar} 83%, ${bar} 100%)`;
};
/** A lamp at the top left: its own warm light near it, the dark of the room at the far corner. */
const lamp = (light: string, shade: string) => `linear-gradient(135deg, ${withAlpha(light, 0.6)} 0%, ${withAlpha(light, 0.12)} 42%, ${withAlpha(shade, 0.42)} 100%)`;
