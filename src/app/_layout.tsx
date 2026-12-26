import { showsCouple } from '../lib/couple';
import { lookbackFor } from '../lib/lookback';
import { charmRepository } from '../data/charmRepository';
import { preloadCharms, CharmProvider } from '../hooks/useCharms';
import { Caveat_500Medium, Caveat_600SemiBold, Caveat_700Bold } from '@expo-google-fonts/caveat';
import { CormorantGaramond_600SemiBold, CormorantGaramond_600SemiBold_Italic } from '@expo-google-fonts/cormorant-garamond';
import { IMFellEnglish_400Regular, IMFellEnglish_400Regular_Italic } from '@expo-google-fonts/im-fell-english';
import { useFonts } from 'expo-font';
import { APP_VERSION } from '../lib/version';
import * as Notifications from 'expo-notifications';
import { Stack, usePathname, useRouter } from 'expo-router';
import { keepFront, keepRouter, router } from '../lib/router';
import { pagesMove, pagesRest } from '../components/Covered';
import { MovingPage, SwipeBackLayout } from '../components/SwipeBack';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookFlightProvider } from '../components/BookFlight';
import { GiftArrival } from '../components/GiftArrival';
import { Intro, LaunchPicture, useRoomBehind } from '../components/Intro';
import { startupOver } from '../components/opening';
import { afterLoveOpening, closeLoveOpening, useLoveOpening } from '../components/loveOpen';
import { LoveOpening } from '../components/LoveOpening';
import { NavBar, NavBarProvider } from '../components/NavBar';
import { preloadBuddy } from '../components/scrapbook/Buddy';
import { StatusPillProvider } from '../components/StatusPill';
import { WritingReminderPortraits } from '../components/WritingReminderPortraits';
import { OtherPhone } from '../components/OtherPhone';
import { openLetter } from '../components/letterFlight';
import { WhatsNewSheet } from '../components/WhatsNewSheet';
import { NoticeHost } from '../components/Notice';
import { KeepsakeRevealHost } from '../components/KeepsakeReveal';
import { preloadLook, ScreenThemeHold, ThemeProvider, useFrontTheme } from '../components/ThemeProvider';
import { afterCalmFrames } from '../components/calmFrames';
import { iconShowing, matchSplash, retireIconTask, syncAppIcon } from '../device/appIcon';
import { backupRepository, capsulesRepository, entriesRepository, settingsRepository } from '../data';
import { startPostman, sweepBlocked } from '../data/social/postman';
import { readCouple, startCouple } from '../data/social/couple';
import { loadProfile, preloadEntries, preloadShowKeepsakes } from '../hooks/useData';
import { preloadPeople } from '../hooks/useSharing';
import { configureNotifications, isRequestingNotificationPermission, refreshReminders, refreshWritingReminders } from '../notifications/scheduler';
import { WRITING_KIND } from '../notifications/writingPlanner';
import { motion as motionTokens, useTheme, withAlpha } from '../theme';
import { refreshPersonWidget, refreshWidget } from '../widget';
import { sharingRepository } from '../data/sharingRepository';
import { tellsRename } from '../lib/rename';
import { latestTour, whatsNewToShow, type WhatsNewCard } from '../lib/whatsNew';
import { lockPhonePortrait } from '../lib/orientation';
import { AppColumn } from '../components/AppColumn';
import { whenRouterReady } from '../lib/whenRouterReady';

// Phones stay upright (from code, not the manifest: see `lockPhonePortrait`), before the first screen draws.
lockPhonePortrait();


/** How long the native splash takes to fade into the intro (the intro waits for it before moving). */
const SPLASH_FADE_MS = 150;

// The native splash (the logo) stays up until the intro, which starts from the same picture, is on screen.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
// A quick fade: the intro's logo sits exactly where the splash's was, and only starts moving after this.
SplashScreen.setOptions({ duration: SPLASH_FADE_MS, fade: true });

/** Background work (reminders, backup) waits until the intro has finished, so it can't cost frames there. */
const DEFER_STARTUP_WORK_MS = 3000;

function refreshWriting() {
  refreshWritingReminders().catch((error: unknown) => console.warn('[writing reminders] refresh failed', error));
}

function refresh() {
  refreshWriting();
  refreshReminders().catch((error: unknown) => console.warn('[reminders] refresh failed', error));
}

/** Opened straight onto another page (the widget's "+ add today", a notification), home is still underneath, so Back goes home. */
export const unstable_settings = { initialRouteName: '(tabs)' };

/** Pages that go back with a swipe (SwipeBackLayout). */
/** How long reminders and widgets wait after a settings change (a tap on the paper or tone), so the page changes first. */
const SETTINGS_SETTLE_MS = 1200;
const SWIPE_BACK = new Set(['capsule/new', 'capsule/[id]', 'review/[year]', 'calendar/[year]', 'memory/[id]', 'year/[year]', 'settings', 'look', 'account', 'keepsakes', 'future', 'portrait', 'letter/[id]']);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Caveat_500Medium,
    Caveat_600SemiBold,
    Caveat_700Bold,
    CormorantGaramond_600SemiBold,
    CormorantGaramond_600SemiBold_Italic,
    IMFellEnglish_400Regular,
    IMFellEnglish_400Regular_Italic,
  });
  const [ready, setReady] = useState(false);
  const [startupError, setStartupError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let stopModels: (() => void) | null = null;
    let stopCouple: (() => void) | null = null;
    (async () => {
      try {
        await entriesRepository.count(); // opens + migrates the database
        // Every entry goes into memory now, so the home screen and the intro have them in their first frame.
        // The paper look too, so the first frame is already on the person's own paper.
        await Promise.all([preloadEntries().then((entries) => preloadCharms(entries).catch(() => undefined)), preloadShowKeepsakes().catch(() => true), preloadLook(), preloadPeople().catch(() => undefined), loadProfile().catch(() => undefined)]);
        void configureNotifications(); // nothing on the first page waits for it
        if (!cancelled) setReady(true);
        setTimeout(() => {
          preloadBuddy().catch(() => undefined); // its pictures, ready for when a page shows it
          refresh();
          backupRepository.syncIfDue(); // quiet daily backup when connected; never throws
          matchSplash();
          void retireIconTask(); // the old half-hourly icon job (2.1.0 and before)
          // Open your inbox, so people can give you pages (and pages waiting for them can go).
          startPostman().catch(() => undefined);
          // Couple mode: your page goes to your partner, and an end that's due happens.
          stopCouple = startCouple();
          // People blocked 7 days ago: what you shared with them goes.
          void sweepBlocked().catch(() => undefined);
          // The on-phone models, when turned on: voice memories in words (Whisper), search by meaning (mpnet).
          Promise.all([import('../ml/voiceWords'), import('../ml/meaningIndex')]).then(([v, m]) => {
            if (cancelled) return;
            const stops = [v.voiceWords.startWorker(), m.meaningSearch.startWorker()];
            stopModels = () => stops.forEach((stop) => stop());
          }, () => undefined);
        }, DEFER_STARTUP_WORK_MS);
      } catch (error) {
        console.warn('[startup]', error);
        if (!cancelled) setStartupError(error instanceof Error ? error.message : String(error));
      }
    })();

    // Rolling notification window: refresh on app open and after every data change.
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refresh();
        void sweepBlocked().catch(() => undefined);
        backupRepository.syncIfDue();
      } else if (state === 'background' && !isRequestingNotificationPermission()) {
        // The icon follows the chosen paper, switched only once the app is left (see device/appIcon).
        syncAppIcon();
      }
    });
    // Tapping a memory notification opens the home page, where today's letters are waiting.
    const tapped = Notifications.addNotificationResponseReceivedListener((response) => void whenRouterReady(() => {
      const kind = response.notification.request.content.data?.kind;
      if (kind === 'memory' || kind === 'test') {
        router.navigate('/');
        // Love view keeps your past self's letters off Home, so the one you were told about opens by itself.
        const date = response.notification.request.content.data?.localDate;
        if (typeof date === 'string') void Promise.all([readCouple(), entriesRepository.getAll()]).then(([couple, entries]) => {
          const letter = showsCouple(couple) ? lookbackFor(entries, date).years[0] : undefined;
          if (letter) router.push(`/memory/${letter.id}`);
        }, () => undefined);
      }
      // Someone has a page for you: open Shared, where it arrives (Lettersplus coming online fetches it from their phone).
      else if (kind === 'page-offer') router.navigate('/shared');
      // Someone asked to be friends: Chat, with the Requests window open.
      else if (kind === 'friend-request') router.navigate({ pathname: '/shared', params: { requests: '1' } });
      // Couple mode (iPhone; Android's are drawn by modules/lookback-notify and open through their link).
      else if (kind === 'couple') {
        const data = response.notification.request.content.data;
        const url = typeof data?.url === 'string' ? data.url : '';
        if (url.includes('/person/') && typeof data?.person === 'string') router.push(`/person/${data.person}${url.endsWith('?invite=1') ? '?invite=1' : ''}`);
        else router.navigate(url.endsWith('/shared') ? '/shared' : '/');
      }
      // A page that came in while Lettersplus was in the background: open it.
      else if (kind === 'page-kept') {
        const gift = response.notification.request.content.data?.gift;
        if (typeof gift === 'string') router.push(`/letter/${gift}`);
      }
    }));
    const unsubEntries = entriesRepository.subscribe(() => {
      refresh();
      refreshWidget();
    });
    const unsubWritingReminder = settingsRepository.subscribeWritingReminder(refreshWriting);
    // A new portrait or name goes up to Drive straight away (if connected), so a reinstall gets it back.
    const unsubCharms = charmRepository.subscribeEdits(() => backupRepository.syncSoon());
    const unsubProfile = settingsRepository.subscribeProfileEdits(() => backupRepository.syncSoon());
    // Reminders and widgets (drawn on the chosen paper) catch up once things are quiet: done at the tap, they ran on the
    // JS thread just as the page was changing (a new paper or tone), and made the switch stutter.
    let settingsTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelCalm: (() => void) | null = null;
    const onSettings = () => {
      if (settingsTimer) clearTimeout(settingsTimer);
      cancelCalm?.();
      settingsTimer = setTimeout(() => {
        // Not while Love view opens either: widgets are painted on the thread the paper moves on.
        afterLoveOpening(() => {
          cancelCalm = afterCalmFrames(() => {
            refresh();
            refreshWidget(); // the widget is drawn on the chosen paper
          }, 1500);
        });
      }, SETTINGS_SETTLE_MS);
    };
    const unsubSettingsNow = settingsRepository.subscribe(onSettings);
    const unsubLook = settingsRepository.subscribeLook(onSettings);
    const unsubSettings = () => {
      unsubSettingsNow();
      unsubLook();
      if (settingsTimer) clearTimeout(settingsTimer);
      cancelCalm?.();
    };
    // A page from your person arrived, was opened or removed: their widget shows the newest.
    const unsubCapsules = capsulesRepository.subscribe(() => {
      refreshReminders().catch((error: unknown) => console.warn('[reminders] refresh failed', error));
    });
    const unsubSharing = sharingRepository.subscribe(() => void refreshPersonWidget());
    return () => {
      cancelled = true;
      stopModels?.();
      stopCouple?.();
      appState.remove();
      tapped.remove();
      unsubEntries();
      unsubSettings();
      unsubWritingReminder();
      unsubProfile();
      unsubCharms();
      unsubCapsules();
      unsubSharing();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <RouterKeeper />
      <ThemeProvider>
        <SafeAreaProvider>
          {/* On an open foldable or a tablet, a phone-sized column in the middle (AppColumn). */}
          <AppColumn>
            <AppShell loading={(!fontsLoaded && !fontError) || !ready} error={startupError} />
          </AppColumn>
        </SafeAreaProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

/** Hands the app's router the one that can't come unbound (see `lib/router.ts`). */
function RouterKeeper() {
  const own = useRouter();
  const path = usePathname();
  useEffect(() => { keepRouter(own); }, [own]);
  useEffect(() => { keepFront(path); }, [path]);
  return null;
}

function AppShell({ loading, error }: { loading: boolean; error: string | null }) {
  const theme = useTheme();
  const { colors, motion } = theme;
  const [showIntro, setShowIntro] = useState(true);
  // Home is built when the startup (Intro) asks for it, and `there` once it has been.
  const [building, setBuilding] = useState(false);
  const build = useCallback(() => setBuilding(true), []);
  const [there, setThere] = useState(false);
  const opened = useCallback(() => { setShowIntro(false); startupOver(); }, []);
  const loveOpening = useLoveOpening();
  const roomStyle = useRoomBehind();
  // First run: once the intro has lifted, the bunny asks its few questions. After an update instead, what's new. The
  // launch tour (`tour` in lib/whatsNew) is also shown to someone new, as soon as they finish those questions.
  const [news, setNews] = useState<WhatsNewCard[]>([]);
  const [rename, setRename] = useState(false);
  const newsShown = useRef(false);
  useEffect(() => {
    if (showIntro || loading) return;
    let first = true;
    const check = async () => {
      if (newsShown.current) return;
      const [done, seen] = await Promise.all([settingsRepository.getOnboarded(), settingsRepository.getWhatsNewSeen()]);
      if (!done) {
        if (first) whenRouterReady(() => router.push('/welcome'));
        first = false;
        // A fresh install has nothing to catch up on, unless this version is the tour: that waits for the questions.
        if (!latestTour(APP_VERSION) && seen !== APP_VERSION) await settingsRepository.setWhatsNewSeen(APP_VERSION);
        return;
      }
      first = false;
      const cards = whatsNewToShow({ seen, current: APP_VERSION, onboarded: true });
      if (cards.length > 0) {
        newsShown.current = true;
        setRename(tellsRename({ seen, current: APP_VERSION }));
        setNews(cards);
      } else if (seen !== APP_VERSION) await settingsRepository.setWhatsNewSeen(APP_VERSION);
    };
    check().catch(() => undefined);
    // Finishing the first run is a settings change: look again then.
    return settingsRepository.subscribe(() => {
      check().catch(() => undefined);
    });
  }, [showIntro, loading]);
  const closeNews = () => {
    setNews([]);
    settingsRepository.setWhatsNewSeen(APP_VERSION).catch(() => undefined);
  };
  const lastResponse = Notifications.useLastNotificationResponse();
  // A page opened over one being typed on (a notification, a link) starts without its keyboard. The writing page raises its own.
  const pathname = usePathname();
  useEffect(() => {
    if (pathname !== '/entry') Keyboard.dismiss();
  }, [pathname]);
  useEffect(() => {
    if (loading || showIntro || lastResponse?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const data = lastResponse.notification.request.content.data;
    // A friend's message (or their wrapped gift being ready): their chat. (Android's message notifications are drawn
    // by modules/lookback-notify and open the chat through its link instead.)
    if (data?.kind === 'chat' && typeof data.person === 'string') {
      Notifications.clearLastNotificationResponse();
      const { person } = data;
      whenRouterReady(() => router.push(`/person/${person}`));
      return;
    }
    if (data?.kind !== WRITING_KIND) return;
    Notifications.clearLastNotificationResponse();
    whenRouterReady(() => router.navigate('/entry'));
  }, [loading, showIntro, lastResponse]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.desk).catch(() => undefined);
  }, [colors.desk]);

  useEffect(() => {
    if (error) SplashScreen.hideAsync().catch(() => undefined);
  }, [error]);

  // Theme switch: the previous desk color fades out over the new one.
  const previousDesk = useRef(colors.desk);
  const [fadeFrom, setFadeFrom] = useState<string | null>(null);
  const fade = useSharedValue(0);
  useEffect(() => {
    if (previousDesk.current === colors.desk) return;
    setFadeFrom(previousDesk.current);
    previousDesk.current = colors.desk;
    fade.set(1);
    fade.set(withTiming(0, { duration: motion.lampFadeMs }));
  }, [colors.desk, fade, motion.lampFadeMs]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.desk, padding: theme.spacing.gutter }]}>
        <Text style={[theme.typography.print, { color: colors.onDesk }]}>
          Your diary didn’t open. Nothing in it was changed.{'\n\n'}Close Lettersplus and open it again.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
    {/* The clock lies on the icon's paper until the camera is through, then on the page in front. */}
    <FrontStatusBar intro={showIntro} />
    {loading || !building ? <LaunchPicture /> : (
    <StatusPillProvider>
      <CharmProvider>
      <BookFlightProvider>
      <NavBarProvider>
      <Built then={setThere} />
      {/* The desk behind every page (screens are transparent, so the navigator needn't know the look). */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }]} />
      {/* While the app starts, all of this is the room behind the torn paper (Intro), a texture so only the camera moves. */}
      <Animated.View style={[{ flex: 1 }, roomStyle]} renderToHardwareTextureAndroid={showIntro || !!loveOpening} pointerEvents="box-none">
        <RootStack />
        <StatusShade />
        <NavBar />
      </Animated.View>
      {!showIntro ? <WritingReminderPortraits /> : null}
      <NoticeHost />
      <KeepsakeRevealHost />
      <GiftArrival />
      {showIntro || news.length > 0 ? null : <OtherPhone />}
      {news.length > 0 ? <WhatsNewSheet visible version={APP_VERSION} cards={news} rename={rename} onDone={closeNews} onWrite={() => { closeNews(); whenRouterReady(() => openLetter()); }} /> : null}
      </NavBarProvider>
      {fadeFrom ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fadeFrom }, fadeStyle]} />
      ) : null}
      {loveOpening ? <LoveOpening change={loveOpening} onDone={closeLoveOpening} /> : null}
      </BookFlightProvider>
      </CharmProvider>
    </StatusPillProvider>
    )}
    {showIntro ? <Intro room={there} onBuild={build} onDone={opened} /> : null}
    </View>
  );
}

/** Says the pages have been mounted. */
function Built({ then }: { then: (built: boolean) => void }) {
  useEffect(() => { then(true); }, [then]);
  return null;
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
});

/**
 * The pages. Built once and never re-rendered by a new look: re-rendering the navigator rebuilt every screen's
 * descriptors, which re-rendered every page (Home, Years, Chat, You) and cost ~0.8 s on each day/night switch. Pages
 * take the look from the theme (`ThemeHold` lets the ones out of sight catch up later); the desk colour behind them is
 * painted by the shell.
 */
const RootStack = memo(function RootStack() {
  return (
    <Stack
      // Every page you open into goes back like a chat app: swipe right and it follows the finger, showing the page
      // behind (SwipeBackLayout; its container is transparent so that page really shows). Chat and a friend's profile
      // do this themselves (useAppOpen); Home's tabs, the writing page and first run don't.
      screenLayout={({ route, children }) => <ScreenThemeHold>{SWIPE_BACK.has(route.name) ? <SwipeBackLayout>{children}</SwipeBackLayout> : route.name === 'entry' ? <MovingPage>{children}</MovingPage> : children}</ScreenThemeHold>}
      screenListeners={{ transitionStart: pagesMove, transitionEnd: pagesRest }}
      screenOptions={({ route }) => ({
        headerShown: false,
        contentStyle: { backgroundColor: 'transparent' },
        // The plain slide: 'ios_from_right' redrew the page behind in software (CPU) mid-slide, a 1 s stall.
        animation: 'slide_from_right',
        animationDuration: motionTokens.screenMs,
      })}
    >
      <Stack.Screen name="(tabs)" />
      {/* Pages you open into are transparent modals: they look and move exactly like a push, but Android keeps the
          pages underneath attached, so going back shows Home as it was instead of repainting it (a 270 ms frame). */}
      {/* From Home the letter lifts off the diary itself (letterFlight); from other pages it rises from Write. */}
      <Stack.Screen name="entry" options={({ route }) => ({ presentation: 'transparentModal', animation: route.params && 'lift' in route.params ? 'none' : 'slide_from_bottom' })} />
      <Stack.Screen name="capsule/new" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="capsule/[id]" options={({ route }) => ({ presentation: 'transparentModal', animation: route.params && 'w' in route.params ? 'none' : 'slide_from_right' })} />
      <Stack.Screen name="review/[year]" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="calendar/[year]" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="memory/[id]" options={({ route }) => ({ presentation: 'transparentModal', ...(route.params && 'sw' in route.params ? { animation: 'none', contentStyle: { backgroundColor: 'transparent' } } : { animation: 'slide_from_right' }) })} />
      {/* Opens hidden under the diary's page (BookFlight), which then fades away; going back fades too. */}
      <Stack.Screen name="year/[year]" options={{ presentation: 'transparentModal', animation: 'fade', animationDuration: 190 }} />
      <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="settings" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="look" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="account" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="keepsakes" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="future" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="portrait" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      <Stack.Screen name="letter/[id]" options={{ presentation: 'transparentModal', animation: 'slide_from_right' }} />
      {/* Chat and a friend's profile open like apps on a Samsung phone (useAppOpen): no stack slide of their own. */}
      <Stack.Screen name="person/[id]" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="friend/[id]" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
    </Stack>
  );
});

/**
 * The status bar and Android's 3-button bar follow the look just chosen, with the page in front (the rest of the app
 * catches up after). The 3-button bar is see-through (`enforceContrast: false` in app.json): without it Android drew
 * a solid pale strip under every page, with near-invisible buttons by day.
 */
/**
 * Under the clock and the system icons: the page's paper, fading out just below them, so a page scrolled up passes
 * behind it instead of running into the clock. Over every page, under the bar, sheets, the intro and the diary flight.
 */
function StatusShade() {
  const { colors } = useFrontTheme();
  const { top } = useSafeAreaInsets();
  if (!top) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: top + 14,
      backgroundImage: `linear-gradient(180deg, ${colors.desk} 0%, ${colors.desk} ${Math.round((top / (top + 14)) * 70)}%, ${withAlpha(colors.desk, 0)} 100%)` }} />
  );
}

function FrontStatusBar({ intro }: { intro: boolean }) {
  const front = useFrontTheme().dark;
  // While the app starts, the clock lies on the icon's paper: black for Pearl's, pale for the others.
  const dark = intro ? iconShowing() === 'PaperInk' : front;
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <NavigationBar style={dark ? 'dark' : 'light'} />
    </>
  );
}
