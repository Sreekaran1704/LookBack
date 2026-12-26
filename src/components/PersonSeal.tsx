import { PressableScale } from './PressableScale';
import { CharmLayer, dressedFor } from './CharmArt';
import { useCharms } from '../hooks/useCharms';
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { tapHaptic } from '../lib/haptics';
import { portraitFor } from '../lib/portrait';
import { grain, control, useTheme } from '../theme';
import { BIG_STAMP, FilmPortrait } from './scrapbook/FilmPortrait';
import { Stitches, WashIn } from './PaperTabs';
import { Texture } from './scrapbook/Texture';

/** A person's portrait in the lists (its height; the film frame is 64:78). */
const LIST_PORTRAIT = 52;

/**
 * A person's picture wherever they appear: their portrait (the one they made, which came with their pages, or the one
 * their name gives them until then) in its film frame. `hole` is what shows through the sprocket holes: the card it
 * sits on.
 */
export function PersonSeal({ name, caption = name, portrait, size = LIST_PORTRAIT, hole, personal, birthday, frame, painted }: { id?: string; name: string; /** What a big stamp has printed at its foot, when their name already stands beside it. */ caption?: string; portrait?: string | null; size?: number; birthday?: string; hole?: string; personal?: boolean; frame?: string; /** The face as one painted picture (FilmPortrait `paintedArt`). */ painted?: boolean }) {
  const { colors } = useTheme();
  const { placed } = useCharms();
  // The same objects until something about them changes: a stamp is ~25 ms to draw, and it was drawn again with every change around it.
  const face = useMemo(() => portraitFor(portrait, name), [portrait, name]);
  const worn = useMemo(() => (personal ? dressedFor(face, placed) : face), [personal, face, placed]);
  return (
    // Only a picture: its SVG shapes would otherwise catch a tap on the face and keep it from the button around it.
    <View accessible={false} pointerEvents="none">
      <FilmPortrait name={caption} birthday={birthday} portrait={worn} size={size} hole={hole ?? colors.panel} frame={size < BIG_STAMP ? undefined : frame} paintedArt={painted} />
      {personal && <CharmLayer category={2} width={(size * 64) / 72} height={size} person={face} />}
    </View>
  );
}

/**
 * A person as a button (give to them, add them): their seal and the words, on the same stitched paper as every button,
 * washed when it's the page's main action.
 */
export function PersonButton({ id, name, portrait, label, onPress, disabled, main = true }: { id: string; name: string; portrait?: string | null; label: string; onPress: () => void; disabled?: boolean; main?: boolean }) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  return (
    <PressableScale
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        minHeight: control.height + 8,
        borderRadius: control.radius,
        backgroundColor: colors.panel,
        boxShadow: theme.shadow(undefined, 1),
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.md,
      }}
    >
      <Texture kind="paper" opacity={grain(0.5, theme.dark)} radius={control.radius} />
      <Stitches />
      {main ? <WashIn color={theme.states.accent.rest} solid pressed={theme.states.accent.pressed} /> : null}
      <PersonSeal id={id} name={name} portrait={portrait} size={44} />
      <Text numberOfLines={1} style={[typography.print, { color: main ? colors.onFill : colors.cardInk, flex: 1, fontWeight: '700' }]}>
        {label}
      </Text>
    </PressableScale>
  );
}
