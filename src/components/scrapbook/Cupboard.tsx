import { shelfFit } from '../../theme/fit';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../../theme';
import { Raster } from './Raster';
import { Texture } from './Texture';
import { useSvgId } from './shared';
import { WindowCase } from './WindowCase';
import type { Standing, WindowState } from '../../lib/windowLight';

interface Props {
  /** What stands on each shelf, top shelf first: book spines, left to right. */
  shelves: ReactNode[][];
  /** Laid over the shelves, from the inside's top left corner (the charms, which can be carried from one to another). */
  over?: ReactNode;
  width: number;
  /** Each shelf's least room above its board, top shelf first (an empty shelf for years to come keeps some height). */
  rowMins?: readonly number[];
  /** The sky behind the case: its back is then a window, and the shelves are lit from it (needs `rowMins`). */
  outside?: WindowState;
  /** The sky's light, once painted (for what stands on the shelves). */
  onSky?: (sky: [number, number, number]) => void;
  /** Where the diaries stand, for their shadows. */
  standing?: readonly Standing[];
}

const NOBODY: readonly Standing[] = [];

/**
 * The case the year diaries stand in, spines out (2026-12-23; it was a brown plank bookcase on every paper, and outweighed the diaries).
 * Made of what the rest of the app is made of (`theme.shelf`): a frame of the theme's card paper with one fine metal rule, a quiet lining,
 * and boards of that lining (no metal of their own: the frame's rule is the one metal line). The case only holds; the diaries are the strongest thing in it, day and lamplight.
 */
export const Cupboard = memo(function Cupboard({ shelves, over, width, rowMins, outside, onSky, standing = NOBODY }: Props) {
  const theme = useTheme();
  const { spacing, radii, shelf, sizes } = theme;
  const fit = useMemo(() => shelfFit(sizes.spineMax), [sizes.spineMax]);
  const rule = fit.frame * 0.45;
  const inner = width - fit.frame * 2;
  const rows = useMemo(() => shelves.map((_, r) => {
    const top = (rowMins ?? []).slice(0, r).reduce((sum, h) => sum + h + fit.board, 0);
    return [top, top + (rowMins?.[r] ?? 0)] as const;
  }), [shelves, rowMins, fit]);
  const inside = (rows[rows.length - 1]?.[1] ?? 0) + fit.board;

  return (
    <View style={{ width, padding: fit.frame }}>
      {/* The case itself, behind the diaries: still, so it is one texture. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Raster style={{ flex: 1 }}>
          <View style={{ flex: 1, borderRadius: radii.card, backgroundColor: shelf.frame, boxShadow: theme.shadow(undefined, 1.4) }}>
            <Texture kind="paper" opacity={theme.dark ? 0.1 : 0.35} radius={radii.card} />
            <View style={{ position: 'absolute', left: rule, right: rule, top: rule, bottom: rule, borderRadius: radii.card - rule, borderWidth: 1, borderColor: shelf.rule }} />
          </View>
        </Raster>
      </View>
      {outside && rowMins ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: fit.frame, top: fit.frame, width: inner, height: inside }}>
          <WindowCase width={inner} height={inside} shelves={rows} diaries={standing} light={outside} onSky={onSky} />
        </View>
      ) : null}
      {shelves.map((row, r) => (
        <View key={r}>
          <View style={[styles.row, { paddingTop: spacing.xl, paddingBottom: fit.stand, paddingHorizontal: fit.inset, gap: fit.gap, minHeight: rowMins?.[r] }]}>
            {outside && rowMins ? null : <Compartment width={inner} height={rowMins?.[r] ?? 0} />}
            {row}
          </View>
          {/* The front of the board: the same material as the inside, lit along its top, turning into shade below. */}
          <View pointerEvents="none" style={{ height: fit.board, backgroundColor: shelf.board, borderTopWidth: 1, borderTopColor: shelf.lit,
            backgroundImage: `linear-gradient(180deg, ${shelf.clear} 35%, ${shelf.under} 100%)` }} />
        </View>
      ))}
      {over ? <View pointerEvents="box-none" style={{ position: 'absolute', left: fit.frame, top: fit.frame, width: inner, height: inside }}>{over}</View> : null}
    </View>
  );
});

/** A shadow easing out, with no visible line where it ends (share of the way, share of its strength). */
const EASED = [[0, 1], [0.15, 0.72], [0.32, 0.42], [0.5, 0.2], [0.72, 0.06], [1, 0]] as const;
const eased = (color: string, to: number) => EASED.map(([at, k]) => { const s = stop(color); return <Stop key={at} offset={at * to} stopColor={s.stopColor} stopOpacity={s.stopOpacity * k} />; });

/** react-native-svg drops a gradient stop's own transparency (#RRGGBBAA paints solid), so it is handed over apart. */
const stop = (color: string) => ({ stopColor: color.slice(0, 7), stopOpacity: color.length > 7 ? parseInt(color.slice(7), 16) / 255 : 1 });

/**
 * The inside of one compartment, seen from the front and a little above, lit from the top left like everything else: the underside of the
 * board above is darkest, the left wall is in shade, the right wall catches the light, and the board you look down on is the lightest.
 */
function Compartment({ width: w, height }: { width: number; height: number }) {
  const { shelf, dark } = useTheme();
  const [h, setH] = useState(height);
  const back = useSvgId('back');
  const cast = useSvgId('cast');
  const side = useSvgId('side');
  const floorId = useSvgId('floor');
  // How far in the back of a compartment looks: its side walls, the underside of the board above, the board you look down on.
  const { frame } = shelfFit(useTheme().sizes.spineMax);
  const [wall, ceiling, floor] = [frame * 1.36, frame * 1.18, frame * 1.73];
  const { shade, clear } = shelf;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => { const next = Math.round(e.nativeEvent.layout.height); if (Math.abs(next - h) > 1) setH(next); }}>
      <Raster>
        <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: shelf.lining }}>
          <Texture kind="paper" opacity={dark ? 0.08 : 0.3} />
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            <Defs>
              {/* The back: in the shadow of the board above, easing into the light lower down. */}
              <LinearGradient id={back} x1="0" y1="0" x2="0" y2="1">{eased(shade, 0.8)}</LinearGradient>
              {/* The left wall's shadow, falling across the back. */}
              <LinearGradient id={cast} x1="0" y1="0" x2="1" y2="0">{eased(shade, 0.34)}</LinearGradient>
              {/* A wall is lighter towards you. */}
              <LinearGradient id={side} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" {...stop(clear)} />
                <Stop offset="1" {...stop(shade)} />
              </LinearGradient>
              <LinearGradient id={floorId} x1="0" y1="0" x2="0" y2="1">{eased(shade, 0.9)}</LinearGradient>
            </Defs>
            <Rect x={wall} y={ceiling} width={w - wall * 2} height={h - ceiling - floor} fill={`url(#${back})`} />
            <Rect x={wall} y={ceiling} width={w - wall * 2} height={h - ceiling - floor} fill={`url(#${cast})`} />
            <Path d={`M 0 0 L ${wall} ${ceiling} V ${h - floor} L 0 ${h} Z`} fill={shelf.wallShade} />
            <Path d={`M 0 0 L ${wall} ${ceiling} V ${h - floor} L 0 ${h} Z`} fill={`url(#${side})`} />
            <Path d={`M ${w} 0 L ${w - wall} ${ceiling} V ${h - floor} L ${w} ${h} Z`} fill={shelf.wallLit} />
            <Path d={`M 0 ${h} L ${wall} ${h - floor} H ${w - wall} L ${w} ${h} Z`} fill={shelf.floor} />
            <Path d={`M 0 ${h} L ${wall} ${h - floor} H ${w - wall} L ${w} ${h} Z`} fill={`url(#${floorId})`} />
            <Path d={`M 0 0 H ${w} L ${w - wall} ${ceiling} H ${wall} Z`} fill={shelf.ceiling} />
          </Svg>
        </View>
      </Raster>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
});
