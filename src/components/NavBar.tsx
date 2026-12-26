import { useFocusEffect, usePathname } from 'expo-router';
import { router } from '../lib/router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { makeMutable, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { control, useTheme, withAlpha } from '../theme';
import type { IconName } from './Buttons';
import { pagerPosition } from './pagerPosition';
import { usePageActiveValue } from './PageActive';
import { EASE_OUT } from './transitions';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useReceivedLetters } from '../hooks/useSharing';
import { useAllEntries, useProfile, useToday } from '../hooks/useData';
import { portraitFor } from '../lib/portrait';
import { FilmPortrait } from './scrapbook/FilmPortrait';
import { tapHaptic } from '../lib/haptics';
import { openLetter } from './letterFlight';
import { PAPER_TABS_H, PaperTabs, Stitches, useBarMetrics, useBarPaper, type PaperTab } from './PaperTabs';
import { Texture } from './scrapbook/Texture';
import Svg, { Path } from 'react-native-svg';

/** A button a screen adds to the bar while it is in front (the year page's "Tidy up" / "Scatter"). */
export interface NavAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
}

interface NavBarState {
  action: NavAction | null;
  setAction: (action: NavAction | null) => void;
}

const NavBarContext = createContext<NavBarState>({ action: null, setAction: () => undefined });

/**
 * The bar is for moving between the three main pages. Pages you open into (a memory, a year's diary, the
 * writing page, the first-run questions) have their own action bar instead, so the bar steps aside there.
 */
/** How far the fade under the phone's own buttons reaches up into the page. */
const FADE_ABOVE = 18;
const HIDDEN_ON = [
  '/entry', '/welcome', '/memory/', '/year/', '/letter', '/settings', '/portrait', '/person/', '/friend/',
  '/calendar/', '/capsule/', '/review/', '/look', '/account', '/future', '/keepsakes',
];

/** Something on the page (search, open over it) asks the bar to step aside while it is up. */
let navHeld = false;
const heldListeners = new Set<() => void>();
const subscribeHeld = (listener: () => void) => {
  heldListeners.add(listener);
  return () => {
    heldListeners.delete(listener);
  };
};
export function holdNavBar(hold: boolean) {
  if (navHeld === hold) return;
  navHeld = hold;
  heldListeners.forEach((listener) => listener());
}

export function NavBarProvider({ children }: { children: ReactNode }) {
  const [action, setAction] = useState<NavAction | null>(null);
  // The same value until the action changes: a new object each render re-rendered every page (even ones waiting to
  // catch up with a new look) whenever the root did.
  const value = useMemo(() => ({ action, setAction }), [action]);
  return <NavBarContext.Provider value={value}>{children}</NavBarContext.Provider>;
}

/** Puts a screen's own button in the bar while that screen is focused. */
export function useNavAction(action: NavAction | null) {
  const { setAction } = useContext(NavBarContext);
  const key = action?.key;
  const label = action?.label;
  useFocusEffect(
    useCallback(() => {
      setAction(action);
      return () => setAction(null);
      // Re-register when what the button says changes; the handler itself is read at press time.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, label, setAction]),
  );
}

/** Room a scrolling screen leaves at its foot so its last lines aren't hidden behind the tabs. */
export function useNavBarSpace(): number {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return PAPER_TABS_H + insets.bottom + spacing.lg;
}

/**
 * The bar steps out of the way while you read: scrolling down a page slides it away, scrolling back up (or reaching the
 * top) brings it back. 0 = shown, 1 = tucked away. Each bar page's scroll view reports to it with `useNavScroll()`.
 */
const navTucked = makeMutable(0);
const tuckTarget = makeMutable(0);
/** Scroll this far in one direction before the bar moves, so small jitters don't flick it. */
const TUCK_STEP = 8;
const TUCK_AFTER = 120;
const TUCK_MS = 220;

/** A scroll handler for a bar page's (Animated) ScrollView: hides the bar going down, shows it going up. */
export function useNavScroll() {
  const last = useSharedValue(0);
  const active = usePageActiveValue();
  const reduced = useReducedMotion();
  return useAnimatedScrollHandler({
    onScroll: (e) => {
      if (!active.get()) return;
      const end = Math.max(0, e.contentSize.height - e.layoutMeasurement.height);
      const y = Math.max(0, Math.min(e.contentOffset.y, end));
      const dy = y - last.get();
      const atEdge = y <= TUCK_STEP || end - y <= TUCK_STEP;
      if (!atEdge && Math.abs(dy) < TUCK_STEP) return;
      last.set(y);
      const tuck = !atEdge && dy > 0 && y > TUCK_AFTER ? 1 : 0;
      // Compare destinations. Restarting the animation at every scroll event makes the dock trail a fling.
      if (tuckTarget.get() === tuck) return;
      tuckTarget.set(tuck);
      navTucked.set(reduced ? tuck : withTiming(tuck, { duration: TUCK_MS, easing: EASE_OUT }));
    },
  });
}

/** Home on home scrolls back to the top. */
const homeTopListeners = new Set<() => void>();
export function useHomeTopRequest(scrollToTop: () => void) {
  useEffect(() => {
    homeTopListeners.add(scrollToTop);
    return () => {
      homeTopListeners.delete(scrollToTop);
    };
  }, [scrollToTop]);
}

const PAGES = [
  { path: '/', label: 'Home', hint: undefined, icon: 'home-outline' },
  { path: '/years', label: 'Flashback', hint: 'your past years', icon: 'library-outline' },
  { path: '/shared', label: 'Chatter', hint: 'chats with your friends', icon: 'chatbubbles-outline' },
  { path: '/you', label: 'You', hint: undefined, icon: 'person-circle-outline' },
] as const;
/** The round Write button sits in the middle of the bar, before this page. */
const WRITE_AT = 2;

/**
 * The bottom bar on the main pages, one strip: Home · Years · Write · Shared · You. The page you're on sits on the
 * highlighter wash, following your finger as you swipe between pages (gliding over the middle). Write is round, a
 * little bigger, standing up out of the middle of the bar (Edit once today is written). Shared shows how many pages
 * given to you are still unopened. Settings opens from You.
 */
export function NavBar() {
  const { motion, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { action } = useContext(NavBarContext);
  const reduceMotion = useReducedMotion();
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const totalH = PAPER_TABS_H + insets.bottom;
  /** The Write button stands up out of the bar, so the bar goes that much further to be gone. */
  const WRITE_RISES = PAPER_TABS_H / 2;
  const held = useSyncExternalStore(subscribeHeld, () => navHeld);
  const hidden = keyboard || held || HIDDEN_ON.some((p) => pathname.startsWith(p));
  const shown = useSharedValue(hidden ? 0 : 1);
  useEffect(() => {
    shown.set(reduceMotion ? (hidden ? 0 : 1) : withSpring(hidden ? 0 : 1, motion.lift));
  }, [hidden, shown, reduceMotion, motion.lift]);
  // Changing page always brings the bar back.
  useEffect(() => {
    tuckTarget.set(0);
    navTucked.set(reduceMotion ? 0 : withTiming(0, { duration: TUCK_MS, easing: EASE_OUT }));
  }, [pathname, reduceMotion]);
  const barStyle = useAnimatedStyle(() => {
    const away = Math.max(1 - shown.get(), navTucked.get());
    return { opacity: 1 - away * 0.9, transform: [{ translateY: away * (totalH + WRITE_RISES) }] };
  });

  const on = PAGES.findIndex((p) => p.path === pathname);
  const unread = useReceivedLetters().filter((l) => !l.openedAt).length;
  const go = (path: (typeof PAGES)[number]['path']) => {
    if (path === '/' && pathname === '/') {
      homeTopListeners.forEach((l) => l());
      return;
    }
    if (pathname === path) return;
    router.navigate(path);
  };
  const me = useMyPortrait();
  const items: PaperTab[] = [
    ...PAGES.map((p, i) => ({
      key: p.path,
      icon: p.icon as IconName,
      label: p.label,
      accessibilityLabel: p.hint ? `${p.label}, ${p.hint}` : undefined,
      active: i === on,
      onPress: () => go(p.path),
      badge: p.path === '/shared' ? unread : undefined,
      picture: p.path === '/you' ? me : undefined,
    })),
    ...(action ? [{ key: action.key, icon: action.icon, label: action.label, onPress: action.onPress }] : []),
  ];

  return (
    <>
      {/* The strip under the phone's own buttons stays covered even when the bar tucks away while scrolling, so the
          page never shows loose behind them (3-button navigation leaves a tall strip). Static: no per-frame cost. */}
      {insets.bottom > 0 && !hidden ? (
        <View
          pointerEvents="none"
          style={[
            styles.wrap,
            {
              height: insets.bottom + FADE_ABOVE,
              backgroundImage: `linear-gradient(180deg, ${withAlpha(colors.desk, 0)} 0%, ${withAlpha(colors.desk, 0.9)} ${Math.round((FADE_ABOVE / (insets.bottom + FADE_ABOVE)) * 100)}%, ${colors.desk} 100%)`,
            },
          ]}
        />
      ) : null}
      <Animated.View
        pointerEvents={hidden ? 'none' : 'box-none'}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={hidden}
        style={[styles.wrap, barStyle]}
      >
        {/* Keep the tab artwork mounted while the bar slides away behind a reader or diary. */}
        <PaperTabs items={items} slide={on >= 0 || hidden ? pagerPosition : undefined} bottomInset={insets.bottom} center={<WriteButton />} centerAt={WRITE_AT} />
      </Animated.View>
    </>
  );
}

/** How much taller than an icon your portrait is on the You place (it stands up out of the wash's top, halfway to the bar's edge; the bottom lines up). */
const BAR_PORTRAIT_GROW = 4;

/** Your portrait for the You place, drawn again only when your portrait, name or the bar's paper changes. */
function useMyPortrait(): PaperTab['picture'] {
  const { data: profile } = useProfile();
  const { icon } = useBarMetrics();
  const bar = useBarPaper();
  const code = profile?.portrait ?? null;
  const name = profile?.name ?? '';
  const height = icon + BAR_PORTRAIT_GROW;
  return useMemo(
    () => ({ height, node: <FilmPortrait portrait={portraitFor(code, name)} size={height} hole={bar.bg} paintedArt /> }),
    [code, name, height, bar.bg],
  );
}

/**
 * The square button in the middle of the bar, with the bar's own corners (2026-12-25, the user: not a circle), a little bigger than the places beside it and standing up out of it: write today's letter (once
 * written, edit it). Filled in the main button's color while today is still waiting to be written, then made of the bar's own paper. Pressed, it
 * dips into the bar.
 */
function WriteButton() {
  const theme = useTheme();
  const { typography } = theme;
  const pathname = usePathname();
  const today = useToday();
  const { data: entries = [] } = useAllEntries();
  const written = entries.some((e) => e.localDate === today);
  const { barH, icon, middle: d } = useBarMetrics();
  const bar = useBarPaper();
  const s = theme.states.accent;
  const ink = written ? bar.ink : s.onRest;
  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        // On Home the letter lifts off the diary.
        if (pathname === '/') openLetter();
        else router.push('/entry');
      }}
      accessibilityRole="button"
      accessibilityLabel={written ? "Edit today's letter" : "Write today's letter"}
      style={({ pressed }) => ({
        width: d, height: d, borderRadius: control.radius, alignItems: 'center', justifyContent: 'center', backgroundColor: written ? bar.bg : pressed ? s.pressed : s.rest,
        ...(written ? { boxShadow: theme.shadow(undefined, pressed ? 0.6 : 1.6) } : theme.lit(pressed ? 0.6 : 1.6)),
        transform: [{ translateY: -barH * 0.28 + (pressed ? 2 : 0) }, { scale: pressed ? theme.motion.buttonPressScale : 1 }],
      })}
    >
      {written ? <Texture kind="paper" opacity={bar.texture} radius={control.radius} /> : null}
      {/* The fine rule every part of the bar has, in the button's own ink. */}
      <Stitches radius={control.radius} color={written ? undefined : ink} />
      {/* Ionicons' pencil shrinks to a stick at this size, so it is drawn, in the weight of the bar's other icons. */}
      {written ? <Ionicons name="create-outline" size={icon - 2} color={ink} /> : <PencilIcon size={icon - 2} color={ink} />}
      <Text style={[typography.fine, { color: ink, fontWeight: '700', paddingRight: 0 }]}>{written ? 'Edit' : 'Write'}</Text>
    </Pressable>
  );
}

function PencilIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 20l1.2-5L16.3 3.9a1.9 1.9 0 0 1 2.7 0l1.1 1.1a1.9 1.9 0 0 1 0 2.7L9 18.8 4 20zM13.9 6.3l3.8 3.8" stroke={color} strokeWidth={1.7} strokeLinejoin="round" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
