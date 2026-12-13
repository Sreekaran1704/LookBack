import { router, useIsFocused, usePathname } from 'expo-router';
import { TabList, TabTrigger, useTabsWithChildren } from 'expo-router/ui';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import PagerView, { type PagerViewProps } from 'react-native-pager-view';
import Animated, { useEvent, useReducedMotion } from 'react-native-reanimated';
import { PageActiveProvider } from '../../components/PageActive';
import { ThemeHold } from '../../components/ThemeProvider';
import { useHideWhenCovered } from '../../components/Covered';
import { pagerPosition, registerPager } from '../../components/pagerPosition';
import { selectHaptic } from '../../lib/haptics';
import { useTheme } from '../../theme';

/** The bar's pages, left to right. */
const PAGES = [
  { name: 'index', path: '/' },
  { name: 'years', path: '/years' },
  { name: 'shared', path: '/shared' },
  { name: 'you', path: '/you' },
] as const;
type PagePath = (typeof PAGES)[number]['path'];

/**
 * Build the pages you haven't opened yet once the intro is over, so the first swipe finds them ready. The tab router
 * only knows the pages you have visited, so they are preloaded first.
 */
const WARM_UP_MS = 4000;

const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

/** The bar page for a path, or -1 for anything else (a diary, a memory, the writing page). */
function indexOfPath(pathname: string): number {
  return PAGES.findIndex((p) => p.path === pathname);
}

/**
 * Home, Years, Chat and You sit side by side in the native pager. Drag, fling and snap
 * run natively so the page follows the finger while JavaScript is busy.
 *
 * The bar's highlight follows the swipe frame by frame (`pagerPosition`, set on the UI thread). The route changes
 * once a swipe has settled; a bar tap (or back) changes the route first and the pager slides to it. Every page stays
 * built, and a page that isn't in front pauses its animations (PageActive).
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  // The pager is in front unless a page is open over it; only its front page changes look at once (ThemeHold).
  const pagerFocused = useIsFocused();
  const pathname = usePathname();
  const reduced = useReducedMotion();
  // Not painted under a page that has opened over it (see `useHideWhenCovered`).
  const coveredStyle = useHideWhenCovered(true);
  // Only a bar page moves the pager. While a diary or a memory is open on top, the path is that page's,
  // and the pager stays where it was.
  const tabIndex = indexOfPath(pathname);
  const [index, setIndex] = useState(tabIndex < 0 ? 0 : tabIndex);
  if (tabIndex >= 0 && tabIndex !== index) setIndex(tabIndex);

  const { state, descriptors, NavigationContent } = useTabsWithChildren({
    backBehavior: 'firstRoute',
    children: (
      <TabList>
        <TabTrigger name="index" href="/" />
        <TabTrigger name="years" href="/years" />
        <TabTrigger name="shared" href="/shared" />
        <TabTrigger name="you" href="/you" />
      </TabList>
    ),
  });

  const pager = useRef<ComponentRef<typeof PagerView>>(null);
  /** The page the pager shows (or is settling on), as Android last reported it. */
  const shown = useRef(index);
  /** The page a swipe selected, to move the route to once the swipe has settled. */
  const selected = useRef(index);
  /** Whether the pager is still being dragged or settling. */
  const moving = useRef(false);
  /** Once a swipe has settled on a page: move the route there. Android reports "settled" and "selected" in either order. */
  const settle = () => {
    if (moving.current) return;
    const target = PAGES[selected.current];
    if (!target || selected.current === index) return;
    selectHaptic();
    router.navigate(target.path as PagePath);
  };

  // Opened straight onto a page (a link, a notification): the pager starts there without scrolling, so put the bar's
  // highlight there too.
  useEffect(() => {
    pagerPosition.set(shown.current);
  }, []);

  // Lets a sideways gesture inside a page (the letter deck) hold the pages still.
  useEffect(() => {
    registerPager(pager.current);
    return () => registerPager(null);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => PAGES.forEach((page) => router.prefetch(page.path as PagePath)), WARM_UP_MS);
    return () => clearTimeout(t);
  }, []);

  // The bar (or a back press) changed the page: slide there.
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    selected.current = index;
    if (reduced) pager.current?.setPageWithoutAnimation(index);
    else pager.current?.setPage(index);
  }, [index, reduced]);

  // Frame by frame on the UI thread: where the pages are, for the bar's highlight.
  const onPageScroll = useEvent<{ position: number; offset: number }>(
    (e) => {
      'worklet';
      pagerPosition.set(e.position + e.offset);
    },
    ['onPageScroll'],
  );

  return (
    <NavigationContent>
      <AnimatedPagerView
        ref={pager}
        style={[styles.fill, { backgroundColor: colors.desk }, coveredStyle]}
        initialPage={index}
        // Keep every page built and laid out on both sides, so a swipe never waits for one.
        offscreenPageLimit={PAGES.length - 1}
        // A Reanimated event handler runs on the UI thread; its type differs from the plain callback the prop declares.
        onPageScroll={onPageScroll as unknown as PagerViewProps['onPageScroll']}
        onPageSelected={(e) => {
          selected.current = e.nativeEvent.position;
          shown.current = e.nativeEvent.position;
          settle();
        }}
        onPageScrollStateChanged={(e) => {
          moving.current = e.nativeEvent.pageScrollState !== 'idle';
          settle();
        }}
      >
        {PAGES.map((page, i) => {
          const route = state.routes.find((r) => r.name === page.name);
          const descriptor = route ? descriptors[route.key] : undefined;
          const active = i === tabIndex;
          return (
            <View key={page.name} collapsable={false} accessibilityElementsHidden={!active}
              importantForAccessibility={active ? 'auto' : 'no-hide-descendants'} style={[styles.fill, { backgroundColor: colors.desk }]}>
              {descriptor ? <PageActiveProvider active={active}><ThemeHold live={active && pagerFocused}>{descriptor.render()}</ThemeHold></PageActiveProvider> : null}
            </View>
          );
        })}
      </AnimatedPagerView>
    </NavigationContent>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
