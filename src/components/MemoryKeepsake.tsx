import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';
import { useProfile } from '../hooks/useData';
import type { PieceState } from '../lib/keepsake';
import { type MonthlyKeepsake } from '../lib/memoryKeepsakes';
import { portraitFor } from '../lib/portrait';
import { monthName } from '../lib/yearSpread';
import { mixHex, useTheme, withAlpha } from '../theme';
import { GOLD, GOLD_DARK, GOLD_LIGHT, IVORY, PEARL, PEARL_SHADE, WALNUT, WALNUT_DARK } from '../theme/keepsake';
import { CameoPortrait } from './scrapbook/FilmPortrait';
import { Texture } from './scrapbook/Texture';
import { EASE_OUT } from './transitions';

/**
 * A month's keepsake, built a part a day (lib/memoryKeepsakes.ts): a gilt diary (a gold stud set into its tooled
 * border for every day written), a mantel clock (an hour mark on its dial per day, the hand showing how far the month
 * has got) or a portrait frame (your portrait as a cameo, a pearl round it per day). A missed day leaves its part
 * out (a blind setting), days to come are faint, and a finished one gets its finishing touch: the diary its corner
 * guards and clasp, the clock its finial, the frame its bow. Personal: your initials, your portrait, the year's colour.
 * `fresh` (a day of the month) sets that day's part in with a glint, for the reveal after saving.
 */
export function MemoryKeepsake({ item, size, fresh }: { item: MonthlyKeepsake; size: number; fresh?: number }) {
  const { data: profile } = useProfile();
  const name = profile?.name?.trim() || '';
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase() || 'LB';
  const props = { item, size, fresh, initials };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}>
      {/* The soft shadow it stands in. */}
      <View pointerEvents="none" style={{ position: 'absolute', bottom: -size * 0.02, width: size * 0.92, height: size * 0.1, borderRadius: size, backgroundImage: `radial-gradient(ellipse at center, ${withAlpha(WALNUT_DARK, 0.55)} 0%, ${withAlpha(WALNUT_DARK, 0)} 70%)` }} />
      {item.kind === 'diary' ? <GiltDiary {...props} /> : item.kind === 'cupboard' ? <MantelClock {...props} /> : <PortraitFrame {...props} portrait={profile?.portrait ?? null} name={name || 'you'} />}
    </View>
  );
}

type Parts = { item: MonthlyKeepsake; size: number; fresh?: number; initials: string };

/** Polished gold, lit from the top left. */
const gold = (angle = 135) => `linear-gradient(${angle}deg, ${GOLD_LIGHT} 0%, ${GOLD} 42%, ${GOLD_DARK} 100%)`;
/** Whether a size has room for the small parts and lettering. */
const detailed = (size: number) => size >= 56;

/** Points spaced evenly round a rectangle's edge, clockwise from the top middle. */
function aroundRect(n: number, x0: number, y0: number, x1: number, y1: number): { x: number; y: number }[] {
  const w = x1 - x0;
  const h = y1 - y0;
  const perimeter = 2 * (w + h);
  return Array.from({ length: n }, (_, i) => {
    let d = (w / 2 + ((i + 0.5) * perimeter) / n) % perimeter;
    if (d < w) return { x: x0 + d, y: y0 };
    d -= w;
    if (d < h) return { x: x1, y: y0 + d };
    d -= h;
    if (d < w) return { x: x1 - d, y: y1 };
    d -= w;
    return { x: x0, y: y1 - d };
  });
}

/** Points round an ellipse, clockwise from the top. */
function aroundEllipse(n: number, cx: number, cy: number, rx: number, ry: number): { x: number; y: number; deg: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const deg = (i * 360) / n;
    const a = ((deg - 90) * Math.PI) / 180;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), deg };
  });
}

/** A new part arriving: it drops in big and bright and settles into its setting. */
const setIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 3 }] },
  35: { opacity: 1 },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: EASE_OUT },
}).delay(420).duration(820);
/** A ring of light where it lands, a beat after. */
const glint = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.6 }] },
  30: { opacity: 1, transform: [{ scale: 1.4 }] },
  100: { opacity: 0, transform: [{ scale: 4 }], easing: EASE_OUT },
}).delay(1050).duration(900);

/** One part at its place: centred on (x, y). The newest one (`fresh`) arrives with a glint. */
function Part({ x, y, d, fresh, children }: { x: number; y: number; d: number; fresh: boolean; children: ReactNode }) {
  const box = { position: 'absolute' as const, left: x - d / 2, top: y - d / 2, width: d, height: d, alignItems: 'center' as const, justifyContent: 'center' as const };
  if (!fresh) return <View pointerEvents="none" style={box}>{children}</View>;
  return (
    <View pointerEvents="none" style={box}>
      <Animated.View entering={glint} style={{ position: 'absolute', width: d, height: d, borderRadius: d, borderWidth: 1.5, borderColor: GOLD_LIGHT }} />
      <Animated.View entering={setIn} style={{ alignItems: 'center', justifyContent: 'center' }}>{children}</Animated.View>
    </View>
  );
}

/** A gold stud (written), a blind setting (missed), a gilt ring (today) or a faint mark (to come). */
function Stud({ state, d, pearl = false }: { state: PieceState; d: number; pearl?: boolean }) {
  if (state === 'got') {
    return (
      <View style={{
        width: d, height: d, borderRadius: d,
        backgroundImage: pearl
          ? `radial-gradient(circle at 34% 30%, #FFFFFF 0%, ${PEARL} 38%, ${PEARL_SHADE} 100%)`
          : `radial-gradient(circle at 34% 30%, ${GOLD_LIGHT} 0%, ${GOLD} 45%, ${GOLD_DARK} 100%)`,
        boxShadow: `0px ${d * 0.12}px ${d * 0.25}px ${withAlpha(WALNUT_DARK, 0.6)}`,
      }} />
    );
  }
  if (state === 'missed') {
    return <View style={{ width: d * 0.62, height: d * 0.62, borderRadius: d, backgroundColor: withAlpha(WALNUT_DARK, 0.45), borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(GOLD, 0.35) }} />;
  }
  if (state === 'today') return <View style={{ width: d * 0.8, height: d * 0.8, borderRadius: d, borderWidth: 1, borderColor: withAlpha(GOLD_LIGHT, 0.9) }} />;
  return <View style={{ width: d * 0.34, height: d * 0.34, borderRadius: d, backgroundColor: withAlpha(GOLD, 0.35) }} />;
}

/** The month, small and engraved ("DEC"). */
const monthTag = (month: number) => monthName(month).slice(0, 3).toUpperCase();

function GiltDiary({ item, size, fresh, initials }: Parts) {
  const theme = useTheme();
  const { typography } = theme;
  const w = size * 0.7;
  const h = size * 0.9;
  const r = w * 0.06;
  const leather = mixHex(theme.year(item.year).primary, WALNUT_DARK, 0.5);
  const spine = w * 0.13;
  const inset = w * 0.1;
  const x0 = spine + inset * 0.55;
  const x1 = w - inset;
  const y0 = inset;
  const y1 = h - inset;
  const d = Math.min(w * 0.065, ((2 * (x1 - x0 + y1 - y0)) / item.goal) * 0.62);
  const showParts = detailed(size) && d >= 1.6;
  const spots = aroundRect(item.goal, x0, y0, x1, y1);
  return (
    <View style={{ width: w + w * 0.05, height: h + h * 0.03 }}>
      {/* The page block behind the cover: gilt edges once the diary is finished. */}
      <View style={{ position: 'absolute', left: w * 0.05, top: h * 0.03, width: w, height: h, borderRadius: r, backgroundImage: item.earned ? gold(90) : `linear-gradient(90deg, ${IVORY} 0%, ${mixHex(IVORY, WALNUT, 0.18)} 100%)` }} />
      <View style={{ width: w, height: h, borderRadius: r, borderTopLeftRadius: r / 2, borderBottomLeftRadius: r / 2, backgroundColor: leather, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(WALNUT_DARK, 0.8), boxShadow: theme.shadow(WALNUT_DARK, 0.9) }}>
        <Texture kind="leather" opacity={0.6} />
        <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(150deg, ${withAlpha('#FFFFFF', 0.2)} 0%, ${withAlpha('#FFFFFF', 0)} 42%, ${withAlpha(WALNUT_DARK, 0.35)} 100%)` }]} />
        {/* The spine: a darker band with two raised bands across it. */}
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: spine, backgroundImage: `linear-gradient(90deg, ${withAlpha(WALNUT_DARK, 0.55)} 0%, ${withAlpha(WALNUT_DARK, 0.2)} 70%, ${withAlpha(GOLD_LIGHT, 0.25)} 100%)` }} />
        {[0.16, 0.84].map((t) => (
          <View key={t} style={{ position: 'absolute', left: 0, width: spine, top: h * t, height: Math.max(1, h * 0.025), backgroundImage: gold(90), opacity: 0.85 }} />
        ))}
        {/* Tooled borders, a fine one inside a heavier one. */}
        <View style={{ position: 'absolute', left: x0 - d, right: w - x1 - d, top: y0 - d, bottom: h - y1 - d, borderRadius: r * 0.6, borderWidth: Math.max(0.8, w * 0.012), borderColor: withAlpha(GOLD, 0.8) }} />
        <View style={{ position: 'absolute', left: x0 + d, right: w - x1 + d, top: y0 + d, bottom: h - y1 + d, borderRadius: r * 0.4, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(GOLD_LIGHT, 0.5) }} />
        {/* The cartouche: your initials and the month, stamped in gold. */}
        <View style={{ position: 'absolute', left: x0 + (x1 - x0) * 0.16, right: w - x1 + (x1 - x0) * 0.16, top: h * 0.36, height: h * 0.28, borderRadius: w, borderWidth: Math.max(0.8, w * 0.012), borderColor: GOLD, backgroundColor: withAlpha(WALNUT_DARK, 0.3), alignItems: 'center', justifyContent: 'center' }}>
          {detailed(size) ? (
            <>
              <Text numberOfLines={1} style={[typography.stamp, { color: GOLD_LIGHT, fontSize: w * 0.15, lineHeight: w * 0.18, letterSpacing: w * 0.01, paddingRight: 0, alignSelf: 'stretch', textAlign: 'center' }]}>{initials}</Text>
              <Text numberOfLines={1} style={[typography.stamp, { color: withAlpha(GOLD_LIGHT, 0.85), fontSize: w * 0.065, lineHeight: w * 0.08, letterSpacing: w * 0.012, paddingRight: 0, alignSelf: 'stretch', textAlign: 'center', fontVariant: ['lining-nums'] }]}>{`${monthTag(item.month)} ${item.year}`}</Text>
            </>
          ) : null}
        </View>
        {showParts ? spots.map((p, i) => (
          <Part key={i} x={p.x} y={p.y} d={d} fresh={fresh === i + 1}><Stud state={item.parts[i] ?? 'ahead'} d={d} /></Part>
        )) : null}
        {/* Finished: gold guards over the fore-edge corners. */}
        {item.earned ? [{ top: -w * 0.09 }, { bottom: -w * 0.09 }].map((pos, i) => (
          <View key={i} style={{ position: 'absolute', right: -w * 0.09, ...pos, width: w * 0.2, height: w * 0.2, transform: [{ rotate: '45deg' }], backgroundImage: gold(), boxShadow: `0px 0px 2px ${withAlpha(WALNUT_DARK, 0.6)}` }} />
        )) : null}
      </View>
      {/* Finished: a leather clasp with a gold catch over the fore-edge. */}
      {item.earned ? (
        <View style={{ position: 'absolute', right: w * 0.01, top: h * 0.44, width: w * 0.16, height: h * 0.12, borderTopLeftRadius: w * 0.04, borderBottomLeftRadius: w * 0.04, backgroundColor: mixHex(leather, WALNUT_DARK, 0.25), boxShadow: `-1px 1px 2px ${withAlpha(WALNUT_DARK, 0.6)}`, justifyContent: 'center' }}>
          <View style={{ marginLeft: w * 0.03, width: w * 0.06, height: w * 0.06, borderRadius: w, backgroundImage: gold() }} />
        </View>
      ) : null}
    </View>
  );
}

// Only finished clocks wake at the minute boundary. No running animation on the shelf.
function useClock(earned: boolean) {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    if (!earned) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = new Date();
      setTime(now);
      timer = setTimeout(tick, 60000 - now.getTime() % 60000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [earned]);
  return time;
}

function MantelClock({ item, size, fresh, initials }: Parts) {
  const theme = useTheme();
  const { typography } = theme;
  const enamel = theme.year(item.year).primary;
  const caseW = size * 0.76;
  const caseH = size * 0.74;
  const bezel = caseW * 0.8;
  const dial = bezel * 0.82;
  const c = bezel / 2;
  const showParts = detailed(size);
  const markR = dial * 0.41;
  const marks = aroundEllipse(item.goal, c, c, markR, markR);
  const markW = Math.max(1, dial * 0.022);
  const markH = dial * 0.085;
  // The hand points at the newest part set (or the start, before any).
  const last = item.parts.reduce((at, p, i) => (p === 'got' ? i : at), -1);
  const time = useClock(item.earned);
  const handDeg = item.earned ? time.getMinutes() * 6 : last < 0 ? 0 : (last * 360) / item.goal;
  const hourDeg = item.earned ? (time.getHours() % 12) * 30 + time.getMinutes() / 2 : 300;
  const ink = WALNUT_DARK;
  return (
    <View style={{ width: size * 0.92, alignItems: 'center' }}>
      {/* Finished: a gold finial on top. */}
      {item.earned ? (
        <View style={{ alignItems: 'center', marginBottom: -size * 0.02 }}>
          <View style={{ width: size * 0.07, height: size * 0.07, borderRadius: size, backgroundImage: gold() }} />
          <View style={{ width: size * 0.03, height: size * 0.04, backgroundImage: gold(90) }} />
        </View>
      ) : null}
      {/* The walnut case, arched on top. */}
      <View style={{ width: caseW, height: caseH, borderTopLeftRadius: caseW / 2, borderTopRightRadius: caseW / 2, borderBottomLeftRadius: caseW * 0.04, borderBottomRightRadius: caseW * 0.04, backgroundColor: WALNUT, overflow: 'hidden', alignItems: 'center', paddingTop: (caseW - bezel) / 2, boxShadow: theme.shadow(WALNUT_DARK, 0.9), borderWidth: StyleSheet.hairlineWidth, borderColor: WALNUT_DARK }}>
        <Texture kind="wood" opacity={0.55} />
        <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(120deg, ${withAlpha('#FFFFFF', 0.22)} 0%, ${withAlpha('#FFFFFF', 0)} 40%, ${withAlpha(WALNUT_DARK, 0.45)} 100%)` }]} />
        {/* The brass bezel, the enamel ring in the year's colour, the ivory dial. */}
        <View style={{ width: bezel, height: bezel, borderRadius: bezel, backgroundImage: gold(), alignItems: 'center', justifyContent: 'center', boxShadow: `0px 1px 3px ${withAlpha(WALNUT_DARK, 0.7)}` }}>
          <View style={{ width: bezel * 0.9, height: bezel * 0.9, borderRadius: bezel, backgroundColor: mixHex(enamel, WALNUT_DARK, 0.25), alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: dial, height: dial, borderRadius: dial, backgroundImage: `radial-gradient(circle at 45% 40%, ${IVORY} 0%, ${IVORY} 55%, ${mixHex(IVORY, WALNUT, 0.22)} 100%)` }} />
          </View>
          {showParts ? marks.map((p, i) => {
            const state = item.parts[i] ?? 'ahead';
            return (
              <Part key={i} x={p.x} y={p.y} d={markH} fresh={fresh === i + 1}>
                <View style={{ transform: [{ rotate: `${p.deg}deg` }], alignItems: 'center', justifyContent: 'center' }}>
                  {state === 'got' ? <View style={{ width: (i + 1) % 7 === 0 ? markW * 1.8 : markW, height: markH, borderRadius: markW, backgroundColor: ink }} />
                    : state === 'today' ? <View style={{ width: markW, height: markH, borderRadius: markW, backgroundColor: GOLD }} />
                    : state === 'missed' ? <View style={{ width: markW * 1.6, height: markW * 1.6, borderRadius: markW, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(ink, 0.6) }} />
                    : <View style={{ width: StyleSheet.hairlineWidth, height: markH * 0.5, backgroundColor: withAlpha(ink, 0.3) }} />}
                </View>
              </Part>
            );
          }) : null}
          {/* Progress until complete, then local time. */}
          {[{ deg: hourDeg, len: dial * 0.24, w: Math.max(1.4, dial * 0.04) }, { deg: handDeg, len: dial * 0.36, w: Math.max(1, dial * 0.026) }].map((hand, i) => (
            <View key={i} style={{ position: 'absolute', left: c - hand.w / 2, top: c - hand.len, width: hand.w, height: hand.len, borderRadius: hand.w, backgroundColor: ink, transformOrigin: 'bottom', transform: [{ rotate: `${hand.deg}deg` }] }} />
          ))}
          <View style={{ position: 'absolute', width: dial * 0.08, height: dial * 0.08, borderRadius: dial, backgroundImage: gold() }} />
          {/* The glass over the dial catching the light. */}
          <View pointerEvents="none" style={{ position: 'absolute', width: dial, height: dial, borderRadius: dial, backgroundImage: `linear-gradient(140deg, ${withAlpha('#FFFFFF', 0.45)} 0%, ${withAlpha('#FFFFFF', 0)} 38%, ${withAlpha('#FFFFFF', 0)} 75%, ${withAlpha('#FFFFFF', 0.12)} 100%)` }} />
        </View>
        {/* The plate under the dial, engraved with your initials. */}
        {detailed(size) ? (
          <View style={{ marginTop: caseH * 0.05, paddingHorizontal: caseW * 0.06, borderRadius: 2, backgroundImage: gold(), boxShadow: `0px 1px 1px ${withAlpha(WALNUT_DARK, 0.6)}` }}>
            <Text numberOfLines={1} style={[typography.stamp, { color: WALNUT_DARK, fontSize: caseW * 0.08, lineHeight: caseW * 0.11, letterSpacing: caseW * 0.01, paddingRight: 0 }]}>{`${initials} · ${monthTag(item.month)}`}</Text>
          </View>
        ) : null}
      </View>
      {/* The plinth and its brass feet. */}
      <View style={{ width: size * 0.9, height: size * 0.07, borderRadius: size * 0.015, backgroundColor: WALNUT_DARK, borderTopWidth: Math.max(0.8, size * 0.01), borderTopColor: GOLD, boxShadow: `0px 1px 2px ${withAlpha(WALNUT_DARK, 0.7)}` }} />
      <View style={{ width: size * 0.74, flexDirection: 'row', justifyContent: 'space-between' }}>
        {[0, 1].map((i) => <View key={i} style={{ width: size * 0.09, height: size * 0.04, borderBottomLeftRadius: size, borderBottomRightRadius: size, backgroundImage: gold(90) }} />)}
      </View>
    </View>
  );
}

function PortraitFrame({ item, size, fresh, initials, portrait, name }: Parts & { portrait: string | null; name: string }) {
  const theme = useTheme();
  const { typography } = theme;
  const w = size * 0.74;
  const h = size * 0.92;
  const rim = w * 0.1;
  // A velvet mat in the year's colour, deep enough for the pearls to glow on.
  const velvet = mixHex(theme.year(item.year).primary, WALNUT_DARK, 0.6);
  const ow = w * 0.5;
  const oh = h * 0.58;
  const cx = w / 2;
  const cy = h * 0.43;
  const d = Math.min(w * 0.07, ((Math.PI * (ow + oh)) / item.goal) * 0.7);
  const showParts = detailed(size) && d >= 1.6;
  const pearls = aroundEllipse(item.goal, cx, cy, ow / 2 + d * 0.95, oh / 2 + d * 0.95);
  return (
    <View style={{ width: w, alignItems: 'center' }}>
      {/* Finished: a gilt bow on the top rail. */}
      {item.earned ? (
        <View style={{ height: size * 0.08, width: w * 0.5, alignItems: 'center', justifyContent: 'flex-end', marginBottom: -size * 0.03, zIndex: 1 }}>
          {[-1, 1].map((s) => <View key={s} style={{ position: 'absolute', bottom: 0, left: w * 0.25 + s * w * 0.1 - w * 0.08, width: w * 0.16, height: size * 0.07, borderRadius: size, borderWidth: Math.max(1, w * 0.03), borderColor: GOLD, transform: [{ rotate: `${s * 18}deg` }] }} />)}
          <View style={{ width: w * 0.07, height: w * 0.07, borderRadius: w, backgroundImage: gold() }} />
        </View>
      ) : null}
      {/* The gilt frame: a bevelled moulding, a tinted mat, and the oval window. */}
      <View style={{ width: w, height: h, borderRadius: w * 0.05, backgroundImage: gold(), padding: rim * 0.45, boxShadow: theme.shadow(WALNUT_DARK, 0.9) }}>
        <View style={{ flex: 1, borderRadius: w * 0.03, borderWidth: Math.max(0.8, rim * 0.18), borderTopColor: GOLD_DARK, borderLeftColor: GOLD_DARK, borderRightColor: GOLD_LIGHT, borderBottomColor: GOLD_LIGHT, backgroundColor: velvet, overflow: 'hidden' }}>
          <View style={[StyleSheet.absoluteFill, { backgroundImage: `radial-gradient(ellipse at 40% 35%, ${withAlpha('#FFFFFF', 0.16)} 0%, ${withAlpha('#FFFFFF', 0)} 60%, ${withAlpha(WALNUT_DARK, 0.4)} 100%)` }]} />
          <Texture kind="leather" opacity={0.25} />
        </View>
      </View>
      <View style={{ position: 'absolute', top: (item.earned ? size * 0.05 : 0) + cy - oh / 2, left: cx - ow / 2, width: ow, height: oh, borderRadius: ow, overflow: 'hidden', borderWidth: Math.max(1, w * 0.025), borderColor: GOLD, boxShadow: `inset 0px 2px 4px ${withAlpha(WALNUT_DARK, 0.5)}` }}>
        <CameoPortrait portrait={portraitFor(portrait, name)} width={ow} height={oh} />
      </View>
      {showParts ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: item.earned ? size * 0.05 : 0, left: 0, width: w, height: h }}>
          {pearls.map((p, i) => (
            <Part key={i} x={p.x} y={p.y} d={d} fresh={fresh === i + 1}><Stud state={item.parts[i] ?? 'ahead'} d={d} pearl /></Part>
          ))}
        </View>
      ) : null}
      {/* A small brass plate at the foot of the mat. */}
      {detailed(size) ? (
        <View style={{ position: 'absolute', bottom: h * 0.06, paddingHorizontal: w * 0.05, borderRadius: 2, backgroundImage: gold(), boxShadow: `0px 1px 1px ${withAlpha(WALNUT_DARK, 0.5)}` }}>
          <Text numberOfLines={1} style={[typography.stamp, { color: WALNUT_DARK, fontSize: w * 0.075, lineHeight: w * 0.1, letterSpacing: w * 0.01, paddingRight: 0, fontVariant: ['lining-nums'] }]}>{`${initials} · ${monthTag(item.month)} ${item.year}`}</Text>
        </View>
      ) : null}
    </View>
  );
}
