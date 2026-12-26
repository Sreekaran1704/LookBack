import { useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedRef, useAnimatedScrollHandler, useDerivedValue, useSharedValue } from 'react-native-reanimated';

/** How far something handed over the edge has gone when nothing of it is left. */
const GONE = 56;

/**
 * The talk inside Chatter's comic card: how tall its window is, and where it rests. It opens on the newest words (at their start when they're too long to show whole) and goes
 * back there whenever something new is said. Hidden until it has been put there, so it never jumps in sight.
 * Your words just before theirs are shown whole with them, and a little of what came before (`fade`), so it's seen that there is more. Its edges fade only where there is more to see.
 * `said` changes with every message; `handed`: the newest thing stands out over the card's edge, so the window starts exactly at it; `answered`: words of yours follow it.
 */
export function useTalkScroll({ said, handed, answered, quoted, reach, most, fade }: { said: string; handed: boolean; answered: boolean; /** Their words already hold the ones they answer. */ quoted: boolean; reach: number; most: number; fade: number }) {
  const ref = useAnimatedRef<Animated.ScrollView>();
  const [whole, setWhole] = useState(0);
  const [newest, setNewest] = useState(0);
  const [asked, setAsked] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);
  const y = useSharedValue(0);
  const start = useSharedValue(0);
  const tail = whole - newest;
  const seen = asked === null || quoted ? tail : whole - Math.max(0, asked - fade);
  const height = Math.round(Math.min(whole, handed ? Math.min(tail, most) : Math.max(reach, Math.min(seen, most))));
  const end = Math.max(0, whole - height);
  const rest = answered ? end : Math.min(newest, end);
  const last = useRef('');
  useEffect(() => {
    if (!whole) return;
    start.set(newest);
    // Two frames on: Android scrolls before it has laid out what just grew, and would stop short.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        ref.current?.scrollTo({ y: rest, animated: last.current !== '' && last.current !== said });
        if (last.current === '') y.set(rest);
        last.current = said;
        setSettled(true);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [said, whole, newest, rest, ref, start, y]);
  const onScroll = useAnimatedScrollHandler((e) => { y.set(e.contentOffset.y); });
  const away = useDerivedValue(() => start.get() - y.get());
  // It has gone before the name beside it moves over into its place.
  const here = useDerivedValue(() => Math.max(0, 1 - Math.abs(away.get()) / (GONE * 0.55)));
  const beside = useDerivedValue(() => Math.min(1, Math.max(0, 1.5 - Math.abs(away.get()) / (GONE * 0.9))));
  // At rest on something handed over the edge nothing above it shows, so nothing fades there.
  const edges = useAnimatedProps(() => ({
    fadingEdgeLength: { start: Math.round(Math.max(0, Math.min(fade, y.get(), handed ? Math.abs(away.get()) : fade))), end: Math.round(Math.max(0, Math.min(fade, end - y.get()))) },
  }));
  return {
    height, away, here, beside, long: whole > height + 1,
    shown: { opacity: settled ? 1 : 0 },
    scroll: { ref, onScroll, animatedProps: edges, scrollEventThrottle: 16, onContentSizeChange: (_w: number, h: number) => setWhole(Math.round(h)) },
    onAsked: (e: LayoutChangeEvent) => setAsked(Math.round(e.nativeEvent.layout.y)),
    onNewest: (e: LayoutChangeEvent) => setNewest(Math.round(e.nativeEvent.layout.y)),
  };
}
