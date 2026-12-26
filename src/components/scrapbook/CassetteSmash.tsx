import { useState } from 'react';
import { useTheme } from '../../theme';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { thudHaptic } from '../../lib/haptics';
import { Cassette } from './Cassette';
import { EASE_OUT } from '../transitions';

/** Hits it takes to break, how long the pieces take to fall, and the pieces (a grid, each a little uneven). */
const HITS = 4;
const BURST_MS = 900;
const COLS = 3;
const ROWS = 2;
/** A crack is a dark split in the shell; one broken edge catches the light, the plastic round a hit goes stress-white. */
const SPLIT = 'rgba(24, 14, 8, 0.82)';
const SPLIT_SHADE = 'rgba(0, 0, 0, 0.28)';
const EDGE_LIGHT = 'rgba(255, 249, 236, 0.6)';
const STRESS = '#FFFDF6';
/** Bits of tape that spill out when it bursts. */
const TAPE = '#4A2E1F';

interface Fracture {
  x: number;
  y: number;
  /** Tapering splits (filled), the lit broken edge beside each, and small chips knocked out at the impact. */
  splits: string;
  edges: string;
  chips: string;
}

const f1 = (n: number) => n.toFixed(1);

/**
 * Where a hit lands: a few main cracks run out from the impact, each wandering a little, wide at the start and
 * narrowing to nothing, with shorter branches splitting off; harder hits (later ones) run further and, from the third,
 * link up in a broken ring round the impact like a crazed shell.
 */
function fractureAt(x: number, y: number, size: number, seed: number, hitIndex: number): Fracture {
  let s = seed;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const reach = size * (0.16 + hitIndex * 0.07);
  let splits = '';
  let edges = '';
  /** One tapering crack along a wandering line from (px, py). Returns the points it passed. */
  const crack = (px: number, py: number, angle: number, length: number, width: number, depth: number): [number, number][] => {
    const steps = 5 + Math.floor(rnd() * 3);
    const pts: [number, number][] = [[px, py]];
    let a = angle;
    for (let i = 0; i < steps; i++) {
      a += (rnd() - 0.5) * 0.7;
      const seg = (length / steps) * (0.7 + rnd() * 0.6);
      px += Math.cos(a) * seg;
      py += Math.sin(a) * seg;
      pts.push([px, py]);
    }
    // Outline: out along one side, back along the other, the width easing to a point.
    const left: string[] = [];
    const right: string[] = [];
    pts.forEach(([cx, cy], i) => {
      const [nx, ny] = pts[Math.min(i + 1, pts.length - 1)] ?? [cx, cy];
      const [bx, by] = pts[Math.max(i - 1, 0)] ?? [cx, cy];
      const dx = nx - bx;
      const dy = ny - by;
      const len = Math.hypot(dx, dy) || 1;
      const w = (width * (1 - i / (pts.length - 1)) ** 1.3) / 2;
      left.push(`${f1(cx - (dy / len) * w)} ${f1(cy + (dx / len) * w)}`);
      right.push(`${f1(cx + (dy / len) * w)} ${f1(cy - (dx / len) * w)}`);
    });
    splits += `M ${left.join(' L ')} L ${right.reverse().join(' L ')} Z `;
    // The lit edge: a hairline just off the upper side of the split, fading out with it (only its first part).
    const lit = pts.slice(0, Math.ceil(pts.length * 0.7));
    edges += `M ${lit.map(([lx, ly]) => `${f1(lx - 0.4 - width * 0.3)} ${f1(ly - 0.8 - width * 0.3)}`).join(' L ')} `;
    // Branches split off partway along, thinner and shorter.
    if (depth > 0) {
      pts.slice(2, -1).forEach(([bx, by], i) => {
        if (rnd() < 0.45) crack(bx, by, a + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5), length * (0.3 + rnd() * 0.25), width * (0.45 - i * 0.05), depth - 1);
      });
    }
    return pts;
  };
  const arms = 3 + Math.floor(rnd() * 3) + (hitIndex > 1 ? 1 : 0);
  const ends: [number, number][] = [];
  for (let i = 0; i < arms; i++) {
    const angle = (i / arms) * Math.PI * 2 + rnd() * 0.9;
    const pts = crack(x, y, angle, reach * (0.6 + rnd() * 0.6), 2.2 + hitIndex * 0.5, 1);
    const at = pts[Math.min(2, pts.length - 1)];
    if (at) ends.push(at);
  }
  // Harder hits craze the shell: short broken lengths of ring joining the cracks near the impact.
  if (hitIndex >= 2) {
    ends.forEach(([ax, ay], i) => {
      if (rnd() < 0.35) return;
      const [bx, by] = ends[(i + 1) % ends.length] ?? [ax, ay];
      const mx = (ax + bx) / 2 + (rnd() - 0.5) * 4;
      const my = (ay + by) / 2 + (rnd() - 0.5) * 4;
      splits += `M ${f1(ax)} ${f1(ay)} L ${f1(mx)} ${f1(my - 0.6)} L ${f1(bx)} ${f1(by)} L ${f1(mx)} ${f1(my + 0.6)} Z `;
    });
  }
  // A few chips knocked out of the impact itself.
  let chips = '';
  const chipCount = 2 + hitIndex;
  for (let i = 0; i < chipCount; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.5 + rnd() * (3 + hitIndex);
    const cx = x + Math.cos(a) * r;
    const cy = y + Math.sin(a) * r;
    const k = 1.4 + rnd() * 2;
    chips += `M ${f1(cx)} ${f1(cy - k)} L ${f1(cx + k)} ${f1(cy + k * 0.6)} L ${f1(cx - k * 0.8)} ${f1(cy + k * 0.4)} Z `;
  }
  return { x, y, splits, edges, chips };
}

interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  spin: number;
}

/** One broken piece: its part of the cassette, flying out and falling as `burst` runs 0 → 1. */
function Shard({ piece, burst, cassW, cassH, children }: { piece: Piece; burst: SharedValue<number>; cassW: number; cassH: number; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const t = burst.get();
    const gravity = 900;
    return {
      opacity: t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25,
      transform: [{ translateX: piece.vx * t }, { translateY: piece.vy * t + gravity * t * t }, { rotate: `${piece.spin * t}deg` }],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: piece.x, top: piece.y, width: piece.w, height: piece.h, overflow: 'hidden' }, style]}>
      <View style={{ position: 'absolute', left: -piece.x, top: -piece.y, width: cassW, height: cassH }}>{children}</View>
    </Animated.View>
  );
}

/**
 * Before a voice memory's page can be torn out, its cassette is broken by hand. Strike it: each hit lands with a thud,
 * jolts it, and cracks run out across the plastic from where you hit. On the last hit it bursts: the pieces fly apart
 * and fall away, a few loops of tape spilling with them. Then the page.
 */
export function CassetteSmash({ width, title, detail, onBroken }: { width: number; title: string; detail?: string; onBroken: () => void }) {
  // The strike marks are in the page's own ink, as readable as the line that asks for them.
  const mark = useTheme().colors.onDesk;
  const cassW = width * 0.7;
  const cassH = cassW * 0.63;
  const [cracks, setCracks] = useState<Fracture[]>([]);
  const [broken, setBroken] = useState(false);
  const shake = useSharedValue(0);
  const burst = useSharedValue(0);

  const pieces: Piece[] = Array.from({ length: COLS * ROWS }, (_, i) => {
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    const w = cassW / COLS;
    const h = cassH / ROWS;
    const side = c - (COLS - 1) / 2;
    return { x: c * w, y: r * h, w, h, vx: side * cassW * 0.9 + (r ? 20 : -20), vy: r ? -120 : -320, spin: (side || 0.6) * (r ? 90 : -140) };
  });

  const hit = (e: GestureResponderEvent) => {
    if (broken) return;
    const { locationX, locationY } = e.nativeEvent;
    thudHaptic();
    const next = [...cracks, fractureAt(locationX, locationY, cassW, cracks.length * 97 + 13, cracks.length)];
    setCracks(next);
    shake.set(withSequence(withTiming(1, { duration: 45 }), withTiming(-0.7, { duration: 60 }), withTiming(0.3, { duration: 50 }), withTiming(0, { duration: 70 })));
    if (next.length >= HITS) {
      setBroken(true);
      burst.set(withTiming(1, { duration: BURST_MS, easing: EASE_OUT }));
      setTimeout(onBroken, BURST_MS + 200);
    }
  };

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() * 7 }, { rotate: `${shake.get() * 2.5}deg` }] }));
  const crackLayer = (
    <Svg width={cassW} height={cassH} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        {/* Cracks stop at the shell's edge. */}
        <ClipPath id="shell">
          <Rect x={1} y={1} width={cassW - 2} height={cassH - 2} rx={cassW * 0.04} />
        </ClipPath>
        <RadialGradient id="stress" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={STRESS} stopOpacity={0.75} />
          <Stop offset="0.55" stopColor={STRESS} stopOpacity={0.3} />
          <Stop offset="1" stopColor={STRESS} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <G clipPath="url(#shell)">
        {cracks.map((c, i) => (
          <G key={i}>
            {/* The plastic round the impact goes white under the blow. */}
            <Circle cx={c.x} cy={c.y} r={cassW * (0.05 + i * 0.012)} fill="url(#stress)" />
            <Path d={c.splits} fill={SPLIT_SHADE} transform="translate(0.9 1.2)" />
            <Path d={c.splits} fill={SPLIT} />
            <Path d={c.edges} stroke={EDGE_LIGHT} strokeWidth={0.7} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <Path d={c.chips} fill={SPLIT} />
          </G>
        ))}
      </G>
    </Svg>
  );
  const face = (
    <>
      <Cassette width={cassW} title={title} detail={detail} played={0.4} />
      {crackLayer}
    </>
  );
  const spillStyle = useAnimatedStyle(() => ({ opacity: burst.get() > 0 ? 1 - burst.get() : 0, transform: [{ translateY: burst.get() * 160 }] }));

  return (
    <View style={{ width, alignItems: 'center' }}>
      <Pressable onPress={hit} disabled={broken} accessibilityRole="button" accessibilityLabel={`Break the cassette, ${HITS - cracks.length} hits left`}>
        <Animated.View style={[{ width: cassW, height: cassH }, shakeStyle]}>
          {broken ? (
            <>
              {/* Tape spilling out of the burst shell. */}
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, spillStyle]}>
                <Svg width={cassW} height={cassH * 2}>
                  <Path d={`M ${cassW * 0.3} ${cassH * 0.5} C ${cassW * 0.1} ${cassH * 1.1}, ${cassW * 0.6} ${cassH * 1.3}, ${cassW * 0.45} ${cassH * 0.7} S ${cassW * 0.8} ${cassH * 1.2}, ${cassW * 0.72} ${cassH * 0.55}`} stroke={TAPE} strokeWidth={5} fill="none" />
                </Svg>
              </Animated.View>
              {pieces.map((p, i) => (
                <Shard key={i} piece={p} burst={burst} cassW={cassW} cassH={cassH}>
                  {face}
                </Shard>
              ))}
            </>
          ) : (
            face
          )}
        </Animated.View>
      </Pressable>
      {/* How many strikes it takes: a mark per hit, filled as each one lands. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 10, marginTop: 22, opacity: broken ? 0 : 1 }}>
        {Array.from({ length: HITS }, (_, i) => {
          const hitDone = i < cracks.length;
          return (
            <View key={i} style={{ width: 22, height: 6, borderRadius: 3, backgroundColor: hitDone ? mark : 'transparent', borderWidth: 1.5, borderColor: mark }} />
          );
        })}
      </View>
    </View>
  );
}
