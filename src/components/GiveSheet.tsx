import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { FadeIn, FadeOut, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accountRepository, type AccountStatus } from '../data';
import { giveMemory, remindToAddBack } from '../data/social/postman';
import { usePeople } from '../hooks/useSharing';
import { useCouplePartnerInView } from '../hooks/useCouple';
import { searchFriends } from '../lib/friendSearch';
import { useTheme } from '../theme';
import { withAlpha } from '../theme/yearColors';
import { FriendGrid, friendRowHeight } from './FriendGrid';
import { PressableScale } from './PressableScale';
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
 * Giving a page: a sheet rises over the memory with your friends as a grid (six at a time, sized to the screen) and,
 * under the thumb, a search box with Send beside it. Tap friends to pick them; Send lights up. To one friend you land in
 * your chat with them, to several on Chat. Pull it down by its top, or tap outside, to put it away. No springs.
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
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  useEffect(() => {
    const load = () => accountRepository.getStatus().then(setAccount, () => undefined);
    load();
    return accountRepository.subscribe(load);
  }, []);
  const connected = !!account?.findable;

  const close = () => {
    setTerm('');
    setPicked([]);
    setNote('');
    onClose();
  };
  const shown = useMemo(() => searchFriends(term, people).map((m) => m.item), [term, people]);
  const pick = (id: string) => {
    const person = people.find((p) => p.id === id);
    if (!person) return;
    if (!person.friends) {
      // Not friends yet: they haven't added you back. Tapping asks them again.
      remindToAddBack(person.id).then(() => setNote(`Reminded ${person.name}.`), (e: unknown) => setNote(e instanceof Error ? e.message : String(e)));
      return;
    }
    toggleHaptic(!picked.includes(id));
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  };
  /** Like forwarding a photo in a messaging app: sending carries on in the background. */
  const send = () => {
    if (picked.length === 0) return;
    sendHaptic();
    for (const id of picked) giveMemory(entryId, id).catch(() => undefined);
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

  const quiet = (text: string, onPress?: () => void) => (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={{ padding: spacing.lg }}>
      <Text style={[typography.print, { color: card.muted, textAlign: 'center' }]}>{text}</Text>
    </Pressable>
  );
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
  const gridW = windowW - spacing.sm * 2 - spacing.lg * 2;
  const cell = (gridW - spacing.md * (COLUMNS - 1)) / COLUMNS;
  // Six at one glance: two whole rows, each as tall as its tallest cell (a "remind" line under a name adds a line).
  const detailLine = people.some((p) => !p.friends) ? (typography.small.lineHeight ?? 21) - spacing.xs : 0;
  const rowH = friendRowHeight(cell, spacing, typography.print.lineHeight ?? 24) + detailLine;
  const gridH = spacing.md + ROWS * rowH + (ROWS - 1) * spacing.lg + spacing.md;
  // Send beside the search lights up (a plain fade to the main button's color) once someone is picked.
  const lit = useSharedValue(0);
  useEffect(() => {
    lit.set(withTiming(ready ? 1 : 0, { duration: 180, easing: EASE_OUT }));
  }, [ready, lit]);
  const offInk = withAlpha(card.ink, 0.08);
  const sendBg = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(lit.get(), [0, 1], [offInk, colors.primary]) }));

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
          <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Animated.View style={sheetDrag}>
              <Animated.View entering={sheetIn(reduce)} exiting={sheetOut(reduce)} style={{
                marginHorizontal: spacing.sm, marginBottom: insets.bottom + spacing.sm, maxHeight: '86%', borderRadius: radii.card * 1.5,
                backgroundColor: card.bg, overflow: 'hidden', boxShadow: theme.shadow(undefined, 3),
                borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, theme.dark ? 0.35 : 0.3),
              }}>
                <Texture kind="paper" opacity={card.texture} radius={radii.card * 1.5} />
                <GestureDetector gesture={pull}>
                  <View style={{ paddingTop: spacing.sm, paddingBottom: spacing.xs }}>
                    <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: withAlpha(card.ink, 0.2) }} />
                  </View>
                </GestureDetector>

                {!account ? null : !connected ? (
                  quiet('Connect Google on the You page first.', () => { close(); router.navigate('/you'); })
                ) : people.length === 0 ? (
                  quiet('Add a friend in Chat first.', () => { close(); router.navigate('/shared'); })
                ) : (
                  <>
                    <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, height: gridH }}
                      contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
                      <FriendGrid ink={{ name: card.ink, muted: card.muted }} width={gridW} columns={COLUMNS}
                        friends={shown.map((p) => ({ id: p.id, name: p.name, portrait: p.portrait, best: p.best, dim: !p.friends,
                          selected: picked.includes(p.id), detail: p.friends ? '' : 'remind',
                          label: p.friends ? p.name : `${p.name} hasn't added you back · remind` }))}
                        onPress={(f) => pick(f.id)} />
                      {shown.length === 0 ? <Text style={[typography.small, { color: card.muted, textAlign: 'center' }]}>No one by that name.</Text> : null}
                    </ScrollView>
                    {note ? <Text style={[typography.small, { color: card.muted, textAlign: 'center', paddingHorizontal: spacing.lg }]}>{note}</Text> : null}
                    {/* Under the thumb: the search, and Send right beside it. */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, margin: spacing.md, marginTop: spacing.xs }}>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: withAlpha(card.ink, 0.07), minHeight: control.height }}>
                        <Ionicons name="search" size={sizes.icon - 4} color={card.muted} />
                        <TextInput value={term} onChangeText={setTerm} placeholder="Search" placeholderTextColor={card.muted}
                          autoCorrect={false} returnKeyType="search" accessibilityLabel="Search friends"
                          style={[typography.print, { flex: 1, color: card.ink, paddingVertical: 0 }]} />
                        {term ? (
                          <Pressable onPress={() => setTerm('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear the search">
                            <Ionicons name="close-circle" size={sizes.icon - 4} color={card.muted} />
                          </Pressable>
                        ) : null}
                      </View>
                      <PressableScale onPress={send} disabled={!ready} accessibilityRole="button"
                        accessibilityLabel={ready ? `Send to ${picked.length === 1 ? people.find((p) => p.id === picked[0])?.name ?? 'them' : `${picked.length} friends`}` : 'Pick who to send it to'}>
                        <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: control.height, paddingHorizontal: spacing.lg, borderRadius: radii.pill }, sendBg]}>
                          <Ionicons name="paper-plane" size={sizes.iconSmall + 2} color={ready ? colors.onPrimary : card.muted} />
                          <Text style={[typography.label, { color: ready ? colors.onPrimary : card.muted }]}>{picked.length > 1 ? `Send · ${picked.length} ` : 'Send '}</Text>
                        </Animated.View>
                      </PressableScale>
                    </View>
                  </>
                )}
              </Animated.View>
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
    </View>
    )
  );
}
