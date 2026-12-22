import { useState, type ComponentRef, type ReactNode } from 'react';
import { Dimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { EASE_IN, EASE_OUT } from './transitions';
import { cardsLandHaptic, liftHaptic } from '../lib/haptics';

/**
 * Moving things from one layout to another, like Tidy up ↔ Scatter. Two lists that both stay built (the chat and its
 * memories): every item's place in the list you're leaving is measured, then each item of the list you're going to
 * flies from where its twin was to its own place, one after another (`flyBetween`). Items with no twin in view come
 * in with the list's fade. Nothing is built or unmounted on the way, so the flight is only movement.
 */
interface Rect { x: number; y: number; w: number; h: number }
interface From { dx: number; dy: number; s: number; twin: boolean; r?: number }
interface Item { view: ComponentRef<typeof View> | null; p: SharedValue<number>; from: SharedValue<From> }

/** How long one item takes to move, and how far apart they set off. */
const MOVE_MS = 520;
const STAGGER_MS = 40;
const STAGGER_MAX = 8;
/** How quickly the list you're leaving fades. */
const FADE_OUT_MS = 160;
/** How quickly the list you're going to fades in. */
const FADE_IN_MS = 220;

export interface Flip {
  items: Map<string, Item>;
  /** The whole list's opacity: 1 in front, 0 behind. */
  shown: SharedValue<number>;
}

/** One list's items, and its opacity. `front`: whether it starts in front. */
export function useFlip(front: boolean): Flip {
  // A plain mutable holder kept for the screen's life (not state: changing it never re-renders).
  const [items] = useState(() => new Map<string, Item>());
  const shown = useSharedValue(front ? 1 : 0);
  return { items, shown };
}

/** The list's own animated style: fades it in and out (it stays built, so it's ready the moment it's needed). */
export function useFlipListStyle(flip: Flip, hiddenOpacity = 0) {
  const { shown } = flip;
  // A list behind can stay faintly drawn (`hiddenOpacity`), so its pictures are already on the GPU when it comes forward.
  return useAnimatedStyle(() => ({ opacity: Math.max(hiddenOpacity, shown.get()) }));
}

function measure(flip: Flip, done: (rects: Map<string, Rect>) => void) {
  const out = new Map<string, Rect>();
  const keys = [...flip.items.keys()];
  let left = keys.length;
  if (left === 0) { done(out); return; }
  for (const key of keys) {
    const view = flip.items.get(key)?.view;
    if (!view) { if (--left === 0) done(out); continue; }
    view.measureInWindow((x: number, y: number, w: number, h: number) => {
      if (w > 0) out.set(key, { x, y, w, h });
      if (--left === 0) done(out);
    });
  }
}

/**
 * From one list to the other: `from` fades out while each of `to`'s items flies in from its twin's place in `from`
 * (only twins you could see: one scrolled off screen would come flying in from beyond the edge).
 */
export function flyBetween(from: Flip, to: Flip, reduced: boolean, done?: () => void) {
  const screenH = Dimensions.get('window').height;
  measure(from, (before) => {
    measure(to, (now) => {
      const keys = [...to.items.keys()];
      // Top of the screen first, like the year pile tidying up.
      const order = keys.filter((k) => now.has(k)).sort((a, b) => (now.get(a)?.y ?? 0) - (now.get(b)?.y ?? 0));
      let flying = 0;
      order.forEach((key) => {
        const item = to.items.get(key);
        const at = now.get(key);
        if (!item || !at) return;
        // Off screen in the list you're going to: no one sees it move, so it simply waits in its place.
        if (at.y > screenH || at.y + at.h < 0) {
          item.from.set({ dx: 0, dy: 0, s: 1, twin: false });
          item.p.set(1);
          return;
        }
        const seen = before.get(key);
        const twin = seen && seen.y + seen.h > 0 && seen.y < screenH ? seen : undefined;
        // No twin in view: it arrives with the list's own fade, not on its own (a chat full of messages each moving
        // separately cost ~8 ms a frame).
        if (!twin || reduced) {
          item.from.set({ dx: 0, dy: 0, s: 1, twin: false });
          item.p.set(1);
          return;
        }
        item.from.set({ dx: twin.x + twin.w / 2 - (at.x + at.w / 2), dy: twin.y + twin.h / 2 - (at.y + at.h / 2), s: twin.w / Math.max(1, at.w), twin: true });
        item.p.set(0);
        item.p.set(withDelay(reduced ? 0 : Math.min(flying, STAGGER_MAX) * STAGGER_MS, withTiming(1, { duration: reduced ? 160 : MOVE_MS, easing: EASE_OUT })));
        flying++;
      });
      // Anything that couldn't be measured just shows.
      keys.filter((k) => !now.has(k)).forEach((k) => to.items.get(k)?.p.set(1));
      // Starts in the same frame as the items' starting places, so nothing shows in its final place first.
      to.shown.set(withTiming(1, { duration: reduced ? 0 : FADE_IN_MS, easing: EASE_OUT }));
      from.shown.set(withTiming(0, { duration: reduced ? 0 : FADE_OUT_MS, easing: EASE_IN }));
      setTimeout(() => done?.(), reduced ? 160 : MOVE_MS + Math.min(flying, STAGGER_MAX) * STAGGER_MS);
    });
  });
}

/**
 * `layer`: the item is drawn once into a GPU texture and only moved (a tilted card with rounded corners had its clip
 * re-drawn in software at every size, ~8 ms a frame).
 */
/** Falling in: how long a card takes to drop, how far apart they set off, and the little bounce as one lands. */
const DROP_MS = 760;
const DROP_STAGGER_MS = 90;
const DROP_EASE = Easing.bezier(0.33, 0, 0.25, 1.07);
/** How quickly the list's page (its title, the spaces) fades in under the falling cards. */
const DROP_FADE_MS = 360;
/** Lifting away: how long, how far apart, and how far up. */
const LIFT_MS = 320;
const LIFT_STAGGER_MS = 35;
const LIFT_SHARE = 0.3;

/**
 * The list's items fall in from above the screen, one after another top to bottom, each turning a little as it drops
 * and landing with a small bounce, like photos dropped into a box. Items off screen just wait in place.
 */
export function dropIn(flip: Flip, reduced: boolean, delayMs = 0) {
  const screenH = Dimensions.get('window').height;
  measure(flip, (now) => {
    const order = [...now.keys()].sort((a, b) => (now.get(a)?.y ?? 0) - (now.get(b)?.y ?? 0));
    let n = 0;
    order.forEach((key) => {
      const item = flip.items.get(key);
      const at = now.get(key);
      if (!item || !at) return;
      if (reduced || at.y > screenH || at.y + at.h < 0) {
        item.from.set({ dx: 0, dy: 0, s: 1, twin: false });
        item.p.set(1);
        return;
      }
      const turn = (n % 2 ? 1 : -1) * (4 + (n % 3) * 2);
      item.from.set({ dx: 0, dy: -(at.y + at.h + 40), s: 1, twin: true, r: turn });
      item.p.set(0);
      item.p.set(withDelay(delayMs + Math.min(n, STAGGER_MAX) * DROP_STAGGER_MS, withTiming(1, { duration: DROP_MS, easing: DROP_EASE })));
      n++;
    });
    [...flip.items.keys()].filter((k) => !now.has(k)).forEach((k) => flip.items.get(k)?.p.set(1));
    flip.shown.set(withTiming(1, { duration: reduced ? 0 : DROP_FADE_MS, easing: EASE_OUT }));
    // Each card's knock as it lands (its ease reaches the page ~78% through), one exact pattern in step with them.
    if (n > 0) setTimeout(() => cardsLandHaptic(Math.min(n, STAGGER_MAX + 1), DROP_STAGGER_MS), delayMs + DROP_MS * 0.78);
  });
}

/** The list's items in view lift up and fade away, the lowest first; then the list hides. `done` once it's gone. */
export function liftOut(flip: Flip, reduced: boolean, done: () => void) {
  const screenH = Dimensions.get('window').height;
  measure(flip, (now) => {
    const order = [...now.keys()].filter((k) => { const r = now.get(k)!; return r.y < screenH && r.y + r.h > 0; })
      .sort((a, b) => (now.get(b)?.y ?? 0) - (now.get(a)?.y ?? 0));
    order.forEach((key, n) => {
      const item = flip.items.get(key);
      if (!item || reduced) return;
      item.from.set({ dx: 0, dy: -screenH * LIFT_SHARE, s: 0.94, twin: false, r: n % 2 ? 3 : -3 });
      item.p.set(withDelay(Math.min(n, STAGGER_MAX) * LIFT_STAGGER_MS, withTiming(0, { duration: LIFT_MS, easing: EASE_IN })));
    });
    const total = reduced ? 0 : LIFT_MS + Math.min(order.length, STAGGER_MAX) * LIFT_STAGGER_MS;
    // Felt as the cards are seen rising, not on the tap that started it (the button's own tap is felt then).
    if (!reduced && order.length > 0) setTimeout(liftHaptic, 90);
    flip.shown.set(withDelay(Math.max(0, total - 120), withTiming(0, { duration: reduced ? 0 : 120 })));
    setTimeout(() => {
      // Back in place (hidden), ready for next time.
      flip.items.forEach((item) => { item.from.set({ dx: 0, dy: 0, s: 1, twin: false }); item.p.set(1); });
      done();
    }, total + 20);
  });
}

/** Room round a layer for its shadow (the same as `Raster`'s). */
const LAYER_BLEED = 28;

export function FlipItem({ flip, id, layer = false, children }: { flip: Flip; id: string; layer?: boolean; children: ReactNode }) {
  const p = useSharedValue(1);
  const from = useSharedValue<From>({ dx: 0, dy: 0, s: 1, twin: false });
  const style = useAnimatedStyle(() => {
    const t = p.get();
    const f = from.get();
    const k = 1 - t;
    return {
      opacity: f.twin ? 1 : Math.max(0, Math.min(1, t)),
      transform: [{ translateX: f.dx * k }, { translateY: f.dy * k }, { scale: 1 + (f.s - 1) * k }, { rotate: `${(f.r ?? 0) * k}deg` }],
    };
  });
  return (
    <Animated.View
      ref={(view: ComponentRef<typeof View> | null) => {
        if (view) flip.items.set(id, { view, p, from });
        else flip.items.delete(id);
      }}
      collapsable={false}
      renderToHardwareTextureAndroid={layer}
      // A layer is a texture, and a texture clips what hangs outside it: room round it (pulled back by a negative
      // margin, so layout is unchanged) keeps the shadow whole, like every other bubble's (`Raster` does the same).
      style={[layer ? { margin: -LAYER_BLEED, padding: LAYER_BLEED } : null, style]}
    >
      {children}
    </Animated.View>
  );
}
