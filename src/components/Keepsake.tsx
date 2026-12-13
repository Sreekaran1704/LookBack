import { monthlyKeepsakes } from '../lib/memoryKeepsakes';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { Keyframe, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { CHARMS, type Keepsake, type PieceState } from '../lib/keepsake';
import { monthName } from '../lib/yearSpread';
import { useShowKeepsakes } from '../hooks/useData';
import { ENAMELS, GOLD, GOLD_DARK, GOLD_LIGHT, SPARE_BEAD } from '../theme/keepsake';
import { mixHex, useTheme, withAlpha } from '../theme';
import type { IconName } from './Buttons';
import { Texture } from './scrapbook/Texture';
import { EASE_OUT } from './transitions';

const KINETIC = EASE_OUT;
/** A diary is this wide for its height. */
const DIARY_RATIO = 0.78;
/** How deep the year colour is taken for the leather (the same as the diaries in the cupboard). */
const LEATHER_DEPTH = 0.55;

/** A new charm arriving: it drops in from above, big, and settles onto the chain. */
const arrive = (delay: number) => new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -140 }, { scale: 2.4 }, { rotate: '-25deg' }] },
  40: { opacity: 1 },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }, { rotate: '0deg' }], easing: KINETIC },
}).delay(delay).duration(900);

/** A ring of light where the new charm lands, a beat after it arrives. */
const flash = (delay: number) => new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.4 }] },
  30: { opacity: 0.9, transform: [{ scale: 1 }] },
  100: { opacity: 0, transform: [{ scale: 2.4 }], easing: EASE_OUT },
}).delay(delay).duration(800);

/** How wide a charm diary is when drawn `height` tall. */
export const charmDiaryWidth = (height: number) => Math.round(height * DIARY_RATIO);

/**
 * A month's charms, on its diary: a little leather diary in the year's colour (the cupboard's diaries in miniature:
 * leather grain, a tooled gold border, the month on a paper label), a gold chain draped across its cover, and a charm
 * hanging from the chain for every day written (lib/keepsake.ts). A missed day leaves a plain pearl; days to come are
 * small gold links. `mini` draws the same diary shrunk (the streak card, the year diary's month headings). `pop` (a day, 1-based)
 * makes that day's charm fly in, for the reveal after you save.
 */
export function CharmDiary({ keepsake: k, width, pop, popDelay = 350, mini = false, swing }: { keepsake: Keepsake; width: number; pop?: number; popDelay?: number; mini?: boolean; swing?: SharedValue<number> }) {
  if (!mini) return <CharmDiaryDrawing keepsake={k} width={width} pop={pop} popDelay={popDelay} swing={swing} />;
  // Tiny: the very same diary drawn at a readable size and shrunk, so it looks just like the big one.
  const scale = width / MINI_BASE_W;
  const baseH = MINI_BASE_W / DIARY_RATIO;
  return (
    <View style={{ width, height: width / DIARY_RATIO }}>
      <View style={{ position: 'absolute', left: (width - MINI_BASE_W) / 2, top: (width / DIARY_RATIO - baseH) / 2, width: MINI_BASE_W, height: baseH, transform: [{ scale }] }}>
        <CharmDiaryDrawing keepsake={k} width={MINI_BASE_W} />
      </View>
    </View>
  );
}

/** The width the tiny diaries are drawn at before they are shrunk. */
const MINI_BASE_W = 120;

function CharmDiaryDrawing({ keepsake: k, width, pop, popDelay = 350, swing }: { keepsake: Keepsake; width: number; pop?: number; popDelay?: number; swing?: SharedValue<number> }) {
  const theme = useTheme();
  const { typography } = theme;
  const height = width / DIARY_RATIO;
  const leather = mixHex(theme.year(k.year).primary, '#000000', LEATHER_DEPTH);
  const spineW = width * 0.12;
  const radius = Math.max(2, width * 0.05);
  // The chain hangs from the spine to the fore-edge, dipping low across the cover (a quadratic curve).
  const a = { x: spineW + width * 0.02, y: height * 0.4 };
  const b = { x: width * 0.97, y: height * 0.4 };
  const c = { x: (a.x + b.x) / 2, y: height * 0.92 };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y,
  });
  const n = k.pieces.length;
  const charm = Math.min(width * 0.12, 26);
  const showIcons = charm >= 12;
  return (
    <View style={{ width, height }}>
      {/* The cover: year-coloured leather, its spine, the gold tooling. */}
      <View style={[StyleSheet.absoluteFill, {
        borderRadius: radius, borderTopLeftRadius: radius / 2, borderBottomLeftRadius: radius / 2, backgroundColor: leather, overflow: 'hidden',
        borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha('#000000', 0.6),
        boxShadow: `0px ${width * 0.03}px ${width * 0.08}px ${withAlpha('#000000', 0.45)}`,
      }]}>
        <Texture kind="leather" opacity={0.55} radius={radius} />
        <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(150deg, ${withAlpha('#FFFFFF', 0.16)} 0%, ${withAlpha('#FFFFFF', 0)} 45%, ${withAlpha('#000000', 0.25)} 100%)` }]} />
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: spineW, backgroundColor: withAlpha('#000000', 0.28), borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: withAlpha(GOLD_LIGHT, 0.4) }} />
        <View style={{ position: 'absolute', left: spineW + width * 0.06, right: width * 0.06, top: width * 0.06, bottom: width * 0.06, borderRadius: radius * 0.6, borderWidth: 1, borderColor: withAlpha(GOLD, 0.7) }} />
      </View>
      {/* The month on a small paper label, top of the cover. */}
      <View style={{ position: 'absolute', top: height * 0.12, left: spineW + width * 0.24, right: width * 0.2, paddingVertical: 2, borderRadius: 2, backgroundColor: '#F3EAD6', alignItems: 'center', boxShadow: `0px 1px 2px ${withAlpha('#000000', 0.4)}` }}>
        <Text numberOfLines={1} style={[typography.stamp, { color: '#3A2A1A', fontSize: Math.max(9, width * 0.07), lineHeight: Math.max(12, width * 0.09), alignSelf: 'stretch', textAlign: 'center' }]}>
          {monthName(k.month).slice(0, 3).toUpperCase()}
        </Text>
      </View>
      {/* The chain. */}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Path d={`M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`} stroke={GOLD_DARK} strokeWidth={Math.max(1.4, width * 0.008)} fill="none" />
        <Path d={`M${a.x} ${a.y - 0.4} Q${c.x} ${c.y - 0.4} ${b.x} ${b.y - 0.4}`} stroke={GOLD_LIGHT} strokeWidth={Math.max(0.8, width * 0.004)} fill="none" />
      </Svg>
      {/* A charm for each day of the month, hanging from the chain (every other one a little lower, so they don't crowd). */}
      {k.pieces.map((state, i) => {
        const def = CHARMS[i];
        if (!def) return null;
        const p = at(0.04 + (0.92 * i) / Math.max(1, n - 1));
        const drop = i % 2 ? charm * 0.55 : charm * 0.15;
        const size = state === 'got' ? charm : state === 'missed' ? charm * 0.55 : charm * 0.32;
        const body = <Charm state={state} size={size} enamel={ENAMELS[def.enamel] ?? GOLD} icon={def.icon as IconName} showIcon={showIcons} />;
        if (swing && state === 'got') {
          // A hanging charm swings from where it hooks onto the chain: its box starts there and turns about its top.
          return (
            <SwingingCharm key={i} swing={swing} reach={1 + (i % 3) * 0.18 + (i % 2) * 0.1}
              style={{ position: 'absolute', left: p.x - size / 2, top: p.y, width: size, height: size + drop }}>
              {drop > 2 ? <View style={{ position: 'absolute', left: size / 2 - 0.5, top: 0, width: 1, height: drop, backgroundColor: GOLD }} /> : null}
              <View style={{ position: 'absolute', top: drop, left: 0 }}>{body}</View>
            </SwingingCharm>
          );
        }
        return (
          <View key={i} style={{ position: 'absolute', left: p.x - size / 2, top: p.y + (state === 'got' ? drop : 0) - (state === 'got' ? 0 : size / 2), width: size, height: size }}>
            {state === 'got' && drop > 2 ? <View style={{ position: 'absolute', left: size / 2 - 0.5, top: -drop, width: 1, height: drop, backgroundColor: GOLD }} /> : null}
            {pop === i + 1 ? (
              <>
                <Animated.View entering={flash(popDelay + 750)} style={[StyleSheet.absoluteFill, { borderRadius: size, borderWidth: 3, borderColor: GOLD_LIGHT }]} />
                <Animated.View entering={arrive(popDelay)}>{body}</Animated.View>
              </>
            ) : body}
          </View>
        );
      })}
    </View>
  );
}

/**
 * A year diary's finished months, worn on its front cover: a gold chain draped across the lower cover with a charm
 * hanging for each month you wrote every day of (the month's own charm), as on the charm diaries. Drawn over the
 * cover face, `width` × `height`.
 */
export function CoverCharms({ months, width, height }: { months: readonly number[]; width: number; height: number }) {
  const shown = months.slice(0, COVER_CHARMS_MAX);
  const a = { x: width * 0.16, y: height * 0.66 };
  const b = { x: width * 0.9, y: height * 0.66 };
  const c = { x: (a.x + b.x) / 2, y: height * 0.94 };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y,
  });
  const size = Math.min(width * 0.13, 22);
  const spread = Math.min(0.75, 0.2 * (shown.length - 1));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Path d={`M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`} stroke={GOLD_DARK} strokeWidth={Math.max(1.4, width * 0.012)} fill="none" strokeLinecap="round" />
        <Path d={`M${a.x} ${a.y - 0.5} Q${c.x} ${c.y - 0.5} ${b.x} ${b.y - 0.5}`} stroke={GOLD_LIGHT} strokeWidth={Math.max(0.7, width * 0.005)} fill="none" strokeLinecap="round" />
      </Svg>
      {shown.map((month, i) => {
        const def = CHARMS[(month - 1) % CHARMS.length];
        if (!def) return null;
        const t = shown.length === 1 ? 0.5 : 0.5 - spread / 2 + (spread * i) / (shown.length - 1);
        const p = at(t);
        const drop = size * 0.35;
        return (
          <View key={month} style={{ position: 'absolute', left: p.x - size / 2, top: p.y + drop, width: size, height: size }}>
            <View style={{ position: 'absolute', left: size / 2 - 0.5, top: -drop, width: 1, height: drop, backgroundColor: GOLD }} />
            <Charm state="got" size={size} enamel={ENAMELS[def.enamel] ?? GOLD} icon={def.icon as IconName} showIcon />
          </View>
        );
      })}
    </View>
  );
}

/** The most charms a diary's cover carries (more would crowd it). */
const COVER_CHARMS_MAX = 6;

/** A charm on its link, turned by `swing` (degrees) about the top, where it hangs; `reach` varies it a little per charm. */
function SwingingCharm({ swing, reach, style, children }: { swing: SharedValue<number>; reach: number; style: object; children: ReactNode }) {
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.get() * reach}deg` }] }));
  return <Animated.View style={[style, { transformOrigin: 'top' }, turn]}>{children}</Animated.View>;
}

/** One charm: a gold-rimmed enamel coin with its little picture; a plain pearl for a missed day; a gold link to come. */
function Charm({ state, size, enamel, icon, showIcon }: { state: PieceState; size: number; enamel: string; icon: IconName; showIcon: boolean }) {
  if (state === 'got') {
    return (
      <View style={{
        width: size, height: size, borderRadius: size / 2, padding: Math.max(0.6, size * 0.09), boxShadow: size > 8 ? `0px ${size * 0.08}px ${size * 0.18}px ${withAlpha('#000000', 0.4)}` : undefined,
        backgroundImage: `linear-gradient(135deg, ${GOLD_LIGHT} 0%, ${GOLD} 55%, ${GOLD_DARK} 100%)`,
      }}>
        <View style={{ flex: 1, borderRadius: size, alignItems: 'center', justifyContent: 'center', backgroundImage: `radial-gradient(circle at 35% 30%, ${withAlpha('#FFFFFF', 0.45)} 0%, ${enamel} 45%, ${enamel} 100%)` }}>
          {showIcon ? <Ionicons name={icon} size={size * 0.48} color={GOLD_LIGHT} style={{ textShadowColor: withAlpha(GOLD_DARK, 0.9), textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 }} /> : null}
        </View>
      </View>
    );
  }
  if (state === 'missed') {
    return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundImage: `radial-gradient(circle at 35% 30%, #FFFFFF 0%, ${SPARE_BEAD} 60%)` }} />;
  }
  return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderStyle: state === 'today' ? 'dashed' : 'solid', borderColor: state === 'today' ? GOLD_LIGHT : withAlpha(GOLD, 0.8) }} />;
}

/**
 * What your portrait's necklace wears: this month's charms (their enamel colours), and once a month you finished
 * (every day written) is over, its charms stay on too. The necklace shows the newest few. None when keepsakes are
 * kept off display (You → Keepsakes on display).
 */
export function useWornCharms(entries: readonly { localDate: string }[], today: string): string[] {
  const shown = useShowKeepsakes();
  return useMemo(() => !shown ? [] : monthlyKeepsakes(entries.map((e) => e.localDate), today).filter((item) => item.kind === 'portrait' && item.placed).slice(0, 4).map((item) => ENAMELS[item.month % ENAMELS.length] ?? GOLD), [entries, today, shown]);
}
