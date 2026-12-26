import { problemLine } from '../lib/problems';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from '../lib/router';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardRoom } from './KeyboardRoom';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accountRepository, type AccountStatus } from '../data';
import { giveMemory, remindToAddBack } from '../data/social/postman';
import { useAllGivenPages, usePeople } from '../hooks/useSharing';
import { useCouplePartnerInView } from '../hooks/useCouple';
import { searchFriends } from '../lib/friendSearch';
import { GIVE, giveWord } from '../lib/letterWords';
import { latestGiven, sentWord } from '../lib/sentStatus';
import { useTheme } from '../theme';
import { withAlpha } from '../theme/yearColors';
import { FriendGrid, friendRowHeight } from './FriendGrid';
import { tellProblem } from './Notice';
import { SheetActions } from './Sheet';
import { Texture } from './scrapbook/Texture';
import { useInkCard } from './Screen';
import { EASE_IN, EASE_OUT, sheetIn, sheetOut } from './transitions';
import { sendHaptic, toggleHaptic } from '../lib/haptics';

/** How far the sheet must be pulled (or how fast flicked) to put it away, and where it slides to. */
const DISMISS_PX = 120;
const DISMISS_VELOCITY = 900;
const DISMISS_TO_PX = 700;
/** Six friends at a time: three across, two rows (scroll for more). */
const COLUMNS = 3;
const ROWS = 2;

/**
 * Giving a letter: who gets a copy, what that means, your friends (six at a time), and Send with their name on it. Whoever
 * already has this letter says so. A search box only once there are more friends than places. To one friend you land in your
 * chat with them, to several on Chatter. Pull it down by its top, or tap outside, to put it away. No springs.
 */
export function GiveSheet({ visible, entryId, onClose }: { visible: boolean; entryId: string; onClose: () => void }) {
  const theme = useTheme();
  const { colors, typography, spacing, sizes, radii, control } = theme;
  const card = useInkCard();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const everyone = usePeople();
  // Couple view: only your partner, as on Chat (the others are hidden, not gone, and come back with couple view off).
  const partnerId = useCouplePartnerInView();
  const people = useMemo(() => partnerId ? everyone.filter((p) => p.id === partnerId) : everyone, [everyone, partnerId]);
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [term, setTerm] = useState('');
  // With one friend there is nothing to choose: they're picked, and Send says their name.
  const only = people.length === 1 && people[0]!.friends ? people[0]!.id : null;
  const [chosen, setPicked] = useState<string[] | null>(null);
  const picked = chosen ?? (only ? [only] : []);
  const given = useAllGivenPages();
  const [note, setNote] = useState('');
  useEffect(() => {
    const load = () => accountRepository.getStatus().then(setAccount, () => undefined);
    load();
    return accountRepository.subscribe(load);
  }, []);
  const connected = !!account?.findable;

  const close = () => {
    setTerm('');
    setPicked(null);
    setNote('');
    onClose();
  };
  const shown = useMemo(() => searchFriends(term, people).map((m) => m.item), [term, people]);
  const pick = (id: string) => {
    const person = people.find((p) => p.id === id);
    if (!person) return;
    if (!person.friends) {
      // Not friends yet: they haven't added you back. Tapping asks them again.
      remindToAddBack(person.id).then(() => setNote(`Asked ${person.name} again.`), (e: unknown) => setNote(problemLine('addFriend', e)));
      return;
    }
    toggleHaptic(!picked.includes(id));
    setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  };
  /** Like forwarding a photo in a messaging app: sending carries on in the background. */
  const send = () => {
    if (picked.length === 0) return;
    sendHaptic();
    for (const id of picked) giveMemory(entryId, id).catch((e: unknown) => tellProblem('give', e));
    const to = picked;
    close();
    if (to.length === 1) router.push({ pathname: '/person/[id]', params: { id: to[0]! } });
    else router.navigate('/shared');
  };

  // Pull the sheet down by its top to put it away (the same feel as the song sheet).
  const drag = useSharedValue(0);
  useEffect(() => {
    if (visible) drag.set(0);
  }, [visible, drag]);
  const pull = usePanGesture({
    activeOffsetY: 8,
    failOffsetX: [-24, 24],
    onUpdate: (e) => {
      drag.set(e.translationY > 0 ? e.translationY : e.translationY * 0.15);
    },
    onDeactivate: (e) => {
      if (e.translationY > DISMISS_PX || e.velocityY > DISMISS_VELOCITY) {
        drag.set(withTiming(DISMISS_TO_PX, { duration: 220, easing: EASE_IN }, (done) => {
          if (done) scheduleOnRN(close);
        }));
      } else {
        drag.set(withTiming(0, { duration: 200, easing: EASE_OUT }));
      }
    },
  });
  const sheetDrag = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(-12, drag.get()) }] }));
  const dimDrag = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.max(0, drag.get()) / DISMISS_TO_PX) }));

  const ready = picked.length > 0;
  // The phone's back puts the sheet away first.
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  });
  // Everything is sized up front, so the sheet rises at its final height and never grows on the way (it used to: the
  // grid measured itself a frame late, and the Send area added height when someone was picked).
  const { width: windowW } = useWindowDimensions();
  // (Less its own fine edge: a hair too wide and the third friend falls to a row of their own.)
  const gridW = Math.floor(windowW - (spacing.sm + spacing.lg + StyleSheet.hairlineWidth * 2) * 2);
  const cell = (gridW - spacing.md * (COLUMNS - 1)) / COLUMNS;
  // Up to six at one glance: whole rows, only as many as there are friends for, each as tall as its tallest cell (a "remind" line under a name adds a line).
  const has = (id: string) => { const last = latestGiven(given.filter((x) => x.entryId === entryId && x.personId === id)); return last ? sentWord(last.state) : ''; };
  const detailLine = people.some((p) => !p.friends || has(p.id)) ? (typography.small.lineHeight ?? 21) - spacing.xs : 0;
  const rowH = friendRowHeight(cell, spacing, typography.print.lineHeight ?? 24) + detailLine;
  const rows = Math.min(ROWS, Math.max(1, Math.ceil(people.length / COLUMNS)));
  const searches = people.length > COLUMNS * ROWS;
  const gridH = spacing.xs + rows * rowH + (rows - 1) * spacing.lg + spacing.sm;
  const blocked = !account ? null : !connected ? { ...GIVE.signedOut, go: () => { close(); router.push('/account'); } }
    : people.length === 0 ? { ...GIVE.noFriends, go: () => { close(); router.navigate('/shared'); } } : null;
  const names = picked.map((id) => people.find((p) => p.id === id)?.name ?? '');

  return (
    // Drawn over the page itself, not in a Modal: a Modal opens a new Android window on every tap (~80 ms before
    // anything moved).
    !visible ? null : (
    <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
        <Animated.View entering={FadeIn.duration(theme.motion.sheetInMs)} exiting={FadeOut.duration(theme.motion.sheetOutMs)} style={StyleSheet.absoluteFill}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.6) }, dimDrag]} />
        </Animated.View>
        <View style={StyleSheet.absoluteFill}>
          <Pressable accessibilityLabel="Close" onPress={close} style={StyleSheet.absoluteFill} />
          <KeyboardRoom pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + spacing.lg }}>
            <Animated.View style={[{ flexShrink: 1 }, sheetDrag]}>
              <Animated.View entering={sheetIn(reduce)} exiting={sheetOut(reduce)} style={{
                marginHorizontal: spacing.sm, marginBottom: insets.bottom + spacing.sm, flexShrink: 1, borderRadius: radii.card * 1.5,
                backgroundColor: card.bg, overflow: 'hidden', boxShadow: theme.shadow(undefined, 3),
                borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, theme.dark ? 0.35 : 0.3),
              }}>
                <Texture kind="paper" opacity={card.texture} radius={radii.card * 1.5} />
                <GestureDetector gesture={pull}>
                  <View style={{ paddingTop: spacing.sm, paddingBottom: spacing.xs }}>
                    <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: withAlpha(card.ink, 0.2) }} />
                  </View>
                </GestureDetector>

                {!account ? null : (
                  <View style={{ flexShrink: 1, gap: spacing.md, paddingBottom: spacing.lg }}>
                    <View style={{ gap: spacing.xs, paddingHorizontal: spacing.lg }}>
                      <Text accessibilityRole="header" style={[typography.heading, { color: card.ink }]}>{(blocked ?? GIVE).title}</Text>
                      {/* What happened with a friend who isn't one yet takes the line's place, so nothing below it moves. */}
                      <Text accessibilityLiveRegion="polite" style={[typography.caption, { color: card.muted }]}>{note || (blocked ?? GIVE).line}</Text>
                    </View>
                    {blocked ? null : (
                      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1, height: gridH }}
                        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.sm }}>
                        <FriendGrid ink={{ name: card.ink, muted: card.muted }} width={gridW} columns={COLUMNS}
                          friends={shown.map((p) => ({ id: p.id, name: p.name, portrait: p.portrait, best: p.best, dim: !p.friends,
                            selected: picked.includes(p.id), detail: p.friends ? has(p.id) : 'Ask again',
                            label: p.friends ? [p.name, has(p.id)].filter(Boolean).join(', ') : `${p.name} hasn't added you back. Ask again` }))}
                          onPress={(f) => pick(f.id)} />
                        {shown.length === 0 ? <Text style={[typography.caption, { color: card.muted }]}>No friend by that name.</Text> : null}
                      </ScrollView>
                    )}
                    {searches && !blocked ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.lg, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: withAlpha(card.ink, 0.07), minHeight: control.height }}>
                        <Ionicons name="search" size={sizes.icon - 4} color={card.muted} />
                        <TextInput cursorColor={card.ink} value={term} onChangeText={setTerm} placeholder="Find a friend" placeholderTextColor={card.muted}
                          autoCorrect={false} returnKeyType="search" accessibilityLabel="Find a friend"
                          style={[typography.print, { flex: 1, color: card.ink, paddingVertical: 0 }]} />
                        {term ? (
                          <Pressable onPress={() => setTerm('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear the search">
                            <Ionicons name="close-circle" size={sizes.icon - 4} color={card.muted} />
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}
                    <View style={{ paddingHorizontal: spacing.lg }}>
                      <SheetActions onCancel={close} label={blocked ? blocked.confirm : giveWord(names)} icon={blocked ? undefined : 'paper-plane'} disabled={!blocked && !ready} onPress={blocked ? blocked.go : send} />
                    </View>
                  </View>
                )}
              </Animated.View>
            </Animated.View>
          </KeyboardRoom>
        </View>
    </View>
    )
  );
}
