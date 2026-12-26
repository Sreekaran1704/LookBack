import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { sharingRepository } from '../data/sharingRepository';
import { liftHaptic, setDownHaptic } from '../lib/haptics';
import { useTheme } from '../theme';
import { PillButton } from './Buttons';
import { useRowGrid } from './ChatterParts';
import { Fold } from './Fold';
import { usePageActive } from './PageActive';
import { EASE_IN_OUT } from './transitions';

/** A row on its way to its new place, the others making room. */
const TRAVEL_MS = 380;
const TRAVEL = LinearTransition.duration(TRAVEL_MS).easing(EASE_IN_OUT);

/**
 * Chatter's rows. Hold a friend and what can be done with them folds out from under their own row; pin them and that row folds shut, lifts, and travels to its new place while
 * the others make room (a sheet used to come up from the foot, and hid the row jumping). Unpinned, it goes back the same way.
 */
export function ChatterRows<T extends { id: string; name: string; pinned?: boolean; muted?: boolean }>({ rows, holdable, onOpen, children }: {
  rows: readonly T[]; /** Pretend friends can't be pinned. */ holdable: boolean; onOpen: (id: string) => void;
  children: (item: T, index: number, onPress: () => void, onHold: (() => void) | undefined) => ReactNode;
}) {
  const { colors, spacing, motion, shadow } = useTheme();
  const { column } = useRowGrid();
  const reduce = useReducedMotion();
  const active = usePageActive();
  const [open, setOpen] = useState<string | null>(null);
  /** Rows whose choices have been built: kept, so they fold shut as they opened. */
  const [built, setBuilt] = useState<readonly string[]>([]);
  /** Whose row is off the card and moving. Rows only glide then: while a choice folds open they are simply pushed along. */
  const [moving, setMoving] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (run: () => void, ms: number) => { timers.current.push(setTimeout(run, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) setOpen(null);
  }
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setOpen(null); return true; });
    return () => back.remove();
  }, [open]);

  const hold = (id: string) => {
    if (moving) return;
    if (built.includes(id)) { setOpen(open === id ? null : id); return; }
    setBuilt([...built, id]);
    // Measured shut first, so it unfolds instead of being there at once.
    requestAnimationFrame(() => setOpen(id));
  };
  const pin = (item: T) => {
    setOpen(null);
    if (reduce) { void sharingRepository.setPinned(item.id, !item.pinned); return; }
    later(() => {
      setMoving(item.id);
      liftHaptic();
      requestAnimationFrame(() => void sharingRepository.setPinned(item.id, !item.pinned));
      later(setDownHaptic, TRAVEL_MS * 0.9);
      later(() => setMoving(null), TRAVEL_MS + 80);
    }, motion.sheetInMs);
  };
  const mute = (item: T) => {
    setOpen(null);
    void sharingRepository.setMuted(item.id, !item.muted);
  };

  return rows.map((item, i) => (
    <Animated.View key={item.id} layout={moving && !reduce ? TRAVEL : undefined} style={{ zIndex: moving === item.id ? 1 : 0 }}>
      {moving === item.id ? <Animated.View entering={FadeIn.duration(motion.tabFadeMs)} exiting={FadeOut.duration(motion.tabFadeMs)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.panel, boxShadow: shadow(undefined, 2) }]} /> : null}
      {children(item, i, () => (open === item.id ? setOpen(null) : onOpen(item.id)), holdable ? () => hold(item.id) : undefined)}
      {built.includes(item.id) ? (
        <Fold open={open === item.id}>
          <View style={{ flexDirection: 'row', gap: spacing.sm, paddingLeft: column, paddingRight: spacing.lg, paddingTop: spacing.xxs, paddingBottom: spacing.md }}>
            <PillButton grow label={item.pinned ? 'Unpin' : 'Pin'} icon="pin" accessibilityLabel={item.pinned ? `Unpin ${item.name}` : `Pin ${item.name} to the top`} onPress={() => pin(item)} />
            <PillButton grow label={item.muted ? 'Unmute' : 'Mute'} icon={item.muted ? 'notifications' : 'notifications-off'} accessibilityLabel={item.muted ? `Unmute ${item.name}` : `Mute ${item.name}: messages arrive without a notification`} onPress={() => mute(item)} />
          </View>
        </Fold>
      ) : null}
    </Animated.View>
  ));
}
