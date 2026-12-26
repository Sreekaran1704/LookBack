import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAfterTransition } from '../hooks/useAfterTransition';
import { selectHaptic } from '../lib/haptics';
import { CASSETTE_STYLES, makeTheme, mixHex, PAPER_CHOICES, PAPERS, useTheme, withAlpha, type CassetteStyleId, type PaperTone } from '../theme';
import { paperEnvelopeFit } from '../theme/fit';
import { PressableScale } from './PressableScale';
import { Cassette } from './scrapbook/Cassette';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';
import { WaxSeal } from './scrapbook/WaxSeal';

/**
 * The papers as sealed envelopes side by side, all of them in sight: each is made of its paper as the app will wear it, by day or lamplight, with the flap, the
 * metal rule and the wax of the letters everywhere else, and its name under it, as the cassettes have theirs. The chosen one has their ring. Whoever still has a
 * paper that is no longer offered finds it in the row too, for as long as they are here.
 */
export function PaperPicker({ value, tone, onChange }: { value: string; tone: PaperTone; onChange: (paper: string) => void }) {
  const [width, setWidth] = useState(0);
  const [came] = useState(value);
  const papers = [...PAPER_CHOICES, ...PAPERS.filter((p) => p.name === came && !PAPER_CHOICES.includes(p))];
  const fit = paperEnvelopeFit(width, papers.length);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Paper" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: fit.height }}>
      {width > 0 ? papers.map((p) => (
        <PaperEnvelope key={p.name} paper={p.name} label={p.label} tone={tone} fit={fit} selected={p.name === value} onPress={() => { if (p.name !== value) onChange(p.name); }} />
      )) : null}
    </View>
  );
}

function PaperEnvelope({ paper, label, tone, fit, selected, onPress }: { paper: string; label: string; tone: PaperTone; fit: ReturnType<typeof paperEnvelopeFit>; selected: boolean; onPress: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const { width: w, height: h, corner } = fit;
  return (
    <PressableScale onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${label} paper`} hitSlop={{ top: spacing.sm }}
      style={{ width: w, gap: spacing.sm }}>
      <PaperStationery paper={paper} tone={tone} fit={fit} />
      {selected ? <View pointerEvents="none" style={{ position: 'absolute', left: -RING_ROOM, top: -RING_ROOM, width: w + RING_ROOM * 2, height: h + RING_ROOM * 2, borderRadius: corner + RING_ROOM, borderWidth: 2, borderColor: colors.primary }} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[typography.small, { textAlign: 'center', color: selected ? colors.onDesk : colors.onDeskMuted }]}>{label}</Text>
    </PressableScale>
  );
}

/** One paper as a sealed envelope, still: made of the real theme it gives, never of a swatch mixed by hand. */
export function PaperStationery({ paper, tone, fit }: { paper: string; tone: PaperTone; fit: ReturnType<typeof paperEnvelopeFit> }) {
  const { cassette, couple } = useTheme();
  const its = makeTheme({ paper, tone, cassette: cassette.id }, 1, !!couple);
  const { colors: theirs, dark } = its;
  const { width: w, height: h, foil: r, tip, seal, corner } = fit;
  const flap = `M0 0H${w}L${w * 0.54} ${tip - h * 0.05}Q${w / 2} ${tip} ${w * 0.46} ${tip - h * 0.05}Z`;
  const wash = (color: string, alpha: number) => withAlpha(color, alpha);
  return (
    <Raster>
      <View style={{ width: w, height: h, borderRadius: corner, backgroundColor: theirs.desk, boxShadow: its.shadow(undefined, 1.2) }}>
        <Texture kind="paper" opacity={dark ? 0.35 : 0.6} radius={corner} />
        <View style={[StyleSheet.absoluteFill, { borderRadius: corner, overflow: 'hidden' }]}>
          <Svg width={w} height={h}>
            {/* The shadow the flap throws, and the flap, a shade nearer the light. No folds at the foot (the user, twice). */}
            <Path d={flap} fill={wash(theirs.shadowBase, dark ? 0.5 : 0.16)} transform={`translate(0 ${h * 0.045})`} />
            <Path d={flap} fill={mixHex(theirs.desk, '#FFFFFF', dark ? 0.07 : 0.4)} />
            <Path d={`M${r} 0L${w / 2} ${tip - r * 1.3}L${w - r} 0`} stroke={theirs.gilt} strokeWidth={1} opacity={0.85} fill="none" strokeLinejoin="round" />
            <Rect x={r} y={-2} width={w - r * 2} height={h - r + 2} stroke={theirs.gilt} strokeWidth={0.8} opacity={0.7} fill="none" />
          </Svg>
        </View>
        <View style={[StyleSheet.absoluteFill, { borderRadius: corner, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: wash(theirs.onDesk, dark ? 0.3 : 0.2) }]} />
        <View style={{ position: 'absolute', left: (w - seal) / 2, top: tip - seal * 0.62 }}><WaxSeal size={seal} color={dark ? theirs.primary : theirs.wax} /></View>
      </View>
    </Raster>
  );
}

/** A cassette that waits its turn: an empty space of its size until `shown`, then the drawing. */
export function StagedCassette({ shown, width, ...props }: { shown: boolean; width: number } & ComponentProps<typeof Cassette>) {
  if (!shown) return <View style={{ width, height: width * 0.63 }} />;
  return <Cassette width={width} {...props} />;
}

/**
 * How many of a page's cassettes may be drawn yet. Seven at once held its slide back for ~1 s, so the page slides in with only their places kept, and once it
 * has landed they are drawn one a frame.
 */
export function useCassettesInTurn(count: number): number {
  const { motion } = useTheme();
  const landed = useAfterTransition(motion.screenFallbackMs);
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    if (!landed || drawn >= count) return;
    const frame = requestAnimationFrame(() => setDrawn((n) => n + 1));
    return () => cancelAnimationFrame(frame);
  }, [landed, drawn, count]);
  return drawn;
}

/** The six cassettes, each itself with its name under it. `drawn`: how many may be drawn yet. */
export function CassettePicker({ value, onChange, drawn }: { value: CassetteStyleId; onChange: (id: CassetteStyleId) => void; drawn: number }) {
  const { colors, spacing, radii, typography } = useTheme();
  const [width, setWidth] = useState(0);
  const place = Math.floor((width - spacing.sm * 2) / 3);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="radiogroup" accessibilityLabel="Cassette"
      style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.sm }}>
      {width > 0 ? CASSETTE_STYLES.map((style, i) => {
        const on = style.id === value;
        return (
          <PressableScale key={style.id} haptic={false} onPress={() => { selectHaptic(); onChange(style.id); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
            accessibilityLabel={`${style.name}, ${style.note}`} style={{ width: place, alignItems: 'center', gap: spacing.xs }}>
            <View style={{ padding: RING_ROOM, borderRadius: radii.paper + RING_ROOM, borderWidth: 2, borderColor: on ? colors.primary : 'transparent' }}>
              <StagedCassette shown={drawn > i} width={place - (RING_ROOM + 2) * 2} title="Lettersplus" played={0.3} style={style} />
            </View>
            <Text numberOfLines={1} style={[typography.small, { alignSelf: 'stretch', textAlign: 'center', color: on ? colors.onDesk : colors.onDeskMuted }]}>{style.name}</Text>
          </PressableScale>
        );
      }) : null}
    </View>
  );
}
/** Between a chosen thing and the ring round it. */
const RING_ROOM = 4;
