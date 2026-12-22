import { useEffect, useRef, useState } from 'react';
import { useCouplePartnerInView } from '../hooks/useCouple';
import { BackHandler, Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { entriesRepository, newEntryId, type Entry } from '../data';
import { clearEntryDraft, readEntryDraft, storeEntryDraft } from '../data/entryDraft';
import { attachmentsWith, draftWithWords, liveDraft, type EntryDraft } from '../lib/entryDraft';
import { usePeople } from '../hooks/useSharing';
import { formatDayMonth, formatDiaryDate } from '../lib/dates';
import { selectHaptic, setDownHaptic } from '../lib/haptics';
import { completeMention, finishedMentions, mentionLine, mentionSuggestions, toggleMention, typingMention, type Mention } from '../lib/mentions';
import { useTheme, withAlpha } from '../theme';
import { ConfirmSheet } from './ConfirmSheet';
import { MentionSuggest } from './MentionSheet';
import { holdNavBar } from './NavBar';
import { holdPager } from './pagerPosition';
import { ActionRow, HAND_TAIL, type BarAction } from './Screen';
import { Texture } from './scrapbook/Texture';
import { EASE_IN_OUT, EASE_OUT } from './transitions';
import { LINE_GAP, RIGHT_PAGE_SHADE } from './TodaySpread';

export interface Rect { x: number; y: number; width: number; height: number }

interface Props {
  entry: Entry | null;
  today: string;
  /** Where today's page lies in the diary right now (in this layer's coordinates), to lift off from and settle back to. */
  measurePage: () => Promise<Rect | null>;
  /** The resting spread's height: the sheet keeps about that much room until you ask for more. */
  restingHeight: number;
  /** The full writing page: for a photo, or (`full`) to go on writing there with everything it offers. */
  onWrite: (mode: 'photo' | 'full') => void;
  /** The sheet is back in the diary: `kept` says whether a page was saved, and whether it was the day's first. */
  onDone: (kept: { first: boolean } | null) => void;
}

/** Room the sheet takes beyond the spread before Expand, so a few more lines show. */
const EXTRA = 48;

/**
 * Writing on Home: today's page lifts off the open diary into a sheet the full width of the screen, with Cancel ·
 * Photo · Expand · Keep at the foot, riding on the keyboard (friends typed with "@" show just above them). Expand
 * carries the words on to the full writing page. When you're done the sheet settles back onto the diary's right page.
 */
export function TodayWriter({ entry, today, measurePage, restingHeight, onWrite, onDone }: Props) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [draft, setDraft] = useState(entry?.text ?? '');
  const [mentions, setMentions] = useState<Mention[]>(entry?.mentions ?? []);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState<'photo' | 'page' | null>(null);
  const [askCancel, setAskCancel] = useState(false);
  const [area, setArea] = useState<{ y: number; height: number } | null>(null);
  const closing = useRef(false);
  // Today's draft is shared with the full writing page: open on it (its words and friends; a photo or voice it holds
  // is kept with it and saved with Keep), keep it as you write, and pass it on whole with Expand.
  const [opened, setOpened] = useState<{ draft: EntryDraft | null } | null>(null);
  const touched = useRef(false);
  useEffect(() => {
    let live = true;
    readEntryDraft(today).then((stored) => {
      if (!live) return;
      const found = liveDraft(stored, entry);
      if (found && !touched.current) {
        setDraft(found.text);
        setMentions(found.mentions);
      }
      setOpened({ draft: found });
    }, () => { if (live) setOpened({ draft: null }); });
    return () => { live = false; };
  }, [today]); // eslint-disable-line react-hooks/exhaustive-deps
  const held = opened?.draft ?? null;
  const shared = () => draftWithWords(held, entry, draft, mentions);
  const writeShared = (next: EntryDraft | null) => (next ? storeEntryDraft(today, next) : clearEntryDraft(today)).catch(() => undefined);
  useEffect(() => {
    if (!opened || closing.current) return;
    void writeShared(shared());
  }, [opened, draft, mentions]); // eslint-disable-line react-hooks/exhaustive-deps

  // Couple view: only your partner to mention or send it to.
  const partnerInView = useCouplePartnerInView();
  const friends = usePeople().filter((p) => p.friends && (!partnerInView || p.id === partnerInView));
  const typing = typingMention(draft);
  const suggestions = typing && friends.length ? mentionSuggestions(friends, typing.query, mentions) : [];
  const addMentions = (people: readonly Mention[]) =>
    setMentions((list) => people.reduce((acc, p) => (acc.some((m) => m.id === p.id) ? acc : toggleMention(acc, p)), list));
  const onWords = (next: string) => {
    const { text: words, found } = friends.length ? finishedMentions(next, friends) : { text: next, found: [] };
    if (found.length) addMentions(found.map((p) => ({ id: p.id, name: p.name })));
    touched.current = true;
    setDraft(words);
  };

  // The sheet's place, and how far it has come out of the diary (the veil and the buttons follow it).
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const w = useSharedValue(0);
  const h = useSharedValue(0);
  const out = useSharedValue(0);
  const [lifted, setLifted] = useState(false);

  // Stay put while writing: no sliding to the next page, no bar over the buttons.
  useEffect(() => {
    holdPager(true);
    holdNavBar(true);
    return () => {
      holdPager(false);
      holdNavBar(false);
    };
  }, []);

  // Lift off from the page as it lies in the diary.
  useEffect(() => {
    let live = true;
    void measurePage().then((rect) => {
      if (!live) return;
      if (rect && !reduced) {
        x.set(rect.x);
        y.set(rect.y);
        w.set(rect.width);
        h.set(rect.height);
      }
      setLifted(true);
    });
    return () => { live = false; };
  }, [measurePage, reduced, x, y, w, h]);

  // Its place above the buttons (follows the keyboard as it comes and goes).
  const target = area ? {
    x: spacing.gutter,
    y: area.y,
    width: width - spacing.gutter * 2,
    height: Math.min(area.height, restingHeight + EXTRA),
  } : null;
  useEffect(() => {
    if (!lifted || !target || closing.current) return;
    const go = (v: typeof x, to: number) => v.set(reduced ? to : withTiming(to, { duration: theme.motion.writeLiftMs, easing: EASE_OUT }));
    go(x, target.x);
    go(y, target.y);
    go(w, target.width);
    go(h, target.height);
    out.set(reduced ? 1 : withTiming(1, { duration: theme.motion.writeLiftMs, easing: EASE_OUT }));
  }, [lifted, target?.x, target?.y, target?.width, target?.height]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back into the diary: the sheet settles onto the right page, then this layer goes.
  const settle = (kept: { first: boolean } | null) => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    const done = () => onDone(kept);
    void measurePage().then((rect) => {
      if (reduced || !rect) {
        out.set(withTiming(0, { duration: theme.motion.imageFadeMs }, (finished) => { if (finished) runOnJS(done)(); }));
        return;
      }
      const t = { duration: theme.motion.writeSettleMs, easing: EASE_IN_OUT };
      x.set(withTiming(rect.x, t));
      y.set(withTiming(rect.y, t));
      w.set(withTiming(rect.width, t));
      h.set(withTiming(rect.height, t));
      out.set(withTiming(0, t, (finished) => {
        if (!finished) return;
        runOnJS(setDownHaptic)();
        runOnJS(done)();
      }));
    });
  };

  const before = entry?.mentions ?? [];
  const pendingMedia = !!held && (held.photo.kind !== 'keep' || held.voice.kind !== 'keep');
  const changed = draft.trim() !== (entry?.text.trim() ?? '') || pendingMedia
    || mentions.length !== before.length || mentions.some((m) => !before.some((b) => b.id === m.id));
  // New since this sheet opened (what Cancel would drop): the draft it opened on stays either way.
  const openedWith = held ?? { text: entry?.text ?? '', mentions: before };
  const newHere = draft.trim() !== openedWith.text.trim()
    || mentions.length !== openedWith.mentions.length || mentions.some((m) => !openedWith.mentions.some((b) => b.id === m.id));

  const keep = async (addPhoto = false) => {
    if (saving || closing.current) return;
    const media = attachmentsWith(entry, held);
    const empty = draft.trim().length === 0 && !media.photo && !media.voice;
    if (!changed || empty) {
      if (addPhoto) onWrite('photo');
      settle(null);
      return;
    }
    setSaving(true);
    try {
      await entriesRepository.saveForDate({
        id: entry?.id ?? newEntryId(), localDate: today, text: draft, mentions,
        photo: held?.photo ?? { kind: 'keep' }, voice: held?.voice ?? { kind: 'keep' },
      });
      closing.current = true;
      await clearEntryDraft(today).catch(() => undefined);
      closing.current = false;
      if (addPhoto) onWrite('photo');
      settle(addPhoto ? null : { first: !entry });
    } catch {
      setRetry(addPhoto ? 'photo' : 'page');
    } finally {
      setSaving(false);
    }
  };
  // Expand: carry on on the full writing page. The words and friends go over as its draft (it opens on them), nothing is
  // saved yet, and this layer goes once that page has slid over it.
  const expand = async () => {
    if (closing.current) return;
    closing.current = true;
    selectHaptic();
    // The whole draft goes over (a photo or voice it held included), never an empty one over it.
    await writeShared(shared());
    onWrite('full');
    setTimeout(() => onDone(null), theme.motion.screenMs + 120);
  };
  const cancel = () => {
    if (newHere && draft.trim()) setAskCancel(true);
    else settle(null);
  };
  // Leave out: only what was written here goes; the draft it opened on is put back.
  const leaveOut = () => {
    closing.current = true;
    void writeShared(held);
    closing.current = false;
    settle(null);
  };

  // Android's back closes the sheet as Cancel does (asking first if there are new words).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      cancel();
      return true;
    });
    return () => sub.remove();
  });

  const actions: BarAction[] = [
    { key: 'cancel', icon: 'close', label: 'Cancel', accessibilityLabel: 'Stop writing', disabled: saving, onPress: cancel },
    { key: 'photo', icon: 'image-outline', label: 'Photo', accessibilityLabel: 'Keep the words and add a photo', disabled: saving, onPress: () => void keep(true) },
    { key: 'expand', icon: 'expand-outline', label: 'Expand', accessibilityLabel: 'Go on writing on the full page', disabled: saving, onPress: () => void expand() },
    { key: 'keep', icon: 'checkmark', label: saving ? 'Saving' : 'Keep', primary: colors.primary, disabled: saving, accessibilityLabel: "Keep today's page", onPress: () => void keep() },
  ];

  const sheetStyle = useAnimatedStyle(() => ({ left: x.get(), top: y.get(), width: w.get(), height: h.get() }));
  const veilStyle = useAnimatedStyle(() => ({ opacity: out.get() }));
  const footStyle = useAnimatedStyle(() => ({ opacity: out.get(), transform: [{ translateY: (1 - out.get()) * 24 }] }));
  const { height: screenH } = useWindowDimensions();

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* The rest of Home dims and stops taking touches while you write (no opening a memory from under the keyboard). */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }, veilStyle]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Keep writing" onPress={() => {}} />
      </Animated.View>

      {/* The padding lives on the layer inside: the keyboard view sets its own bottom padding to the keyboard's height
          (zero once it closes), which dropped the buttons under the gesture bar. */}
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <View pointerEvents="box-none" style={{ flex: 1, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.sm }}>
        {/* Which day this is, as Home's own heading says it, so the sheet never floats without a context. */}
        <Animated.View style={[{ paddingHorizontal: spacing.gutter, marginBottom: spacing.md, gap: 2 }, veilStyle]}>
          <Text numberOfLines={1} accessibilityRole="header" style={[typography.title, { fontFamily: typography.label.fontFamily, fontVariant: ['lining-nums'], color: colors.giltBright }]}>
            {formatDayMonth(today)}
            {HAND_TAIL}
          </Text>
          <Text numberOfLines={1} style={[typography.caption, { color: colors.onDeskMuted }]}>{`${attached(entry, held)}${HAND_TAIL}`}</Text>
        </Animated.View>
        {/* The room the sheet may take. */}
        <View pointerEvents="none" style={{ flex: 1 }} onLayout={(e) => setArea({ y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })} />
        <Animated.View style={[{ paddingHorizontal: spacing.gutter, paddingTop: spacing.sm }, footStyle]}>
          {mentions.length ? (
            <Text style={[typography.print, { color: colors.giltBright, textAlign: 'center', alignSelf: 'stretch', marginBottom: spacing.xs }]}>{`${mentionLine(mentions)} `}</Text>
          ) : null}
          {suggestions.length && typing ? (
            <View style={{ marginHorizontal: -spacing.gutter }}>
              <MentionSuggest
                people={suggestions}
                onPick={(p) => {
                  setDraft(completeMention(draft, typing.start, p.name));
                  addMentions([{ id: p.id, name: p.name }]);
                }}
              />
            </View>
          ) : null}
          <ActionRow actions={actions} />
        </Animated.View>
        </View>
      </KeyboardAvoidingView>

      {/* Today's page, off the diary: the same paper, ruled lines, date and hand, only bigger. */}
      <Animated.View
        style={[{
          position: 'absolute', backgroundColor: colors.paper, borderRadius: 6, overflow: 'hidden',
          backgroundImage: RIGHT_PAGE_SHADE, padding: spacing.md, boxShadow: theme.shadow(undefined, 1.4),
        }, lifted ? sheetStyle : { opacity: 0 }]}
      >
        <Texture kind="paper" opacity={0.45} />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {Array.from({ length: Math.ceil(screenH / LINE_GAP) }, (_, i) => (
            <View key={i} style={{ position: 'absolute', left: spacing.sm, right: spacing.sm, top: spacing.xl + LINE_GAP * (i + 1), height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.ruleLine }} />
          ))}
        </View>
        <Text numberOfLines={1} style={[typography.caption, { color: colors.sepia, fontSize: 13, lineHeight: 18 }]}>
          {formatDiaryDate(today)}
        </Text>
        <TextInput
          value={draft}
          onChangeText={onWords}
          editable={!saving}
          autoFocus
          multiline
          placeholder="What would you like to remember?"
          // Readable, but still quieter than your own words.
          placeholderTextColor={withAlpha(colors.ink, 0.5)}
          textAlignVertical="top"
          cursorColor={colors.inkBlue}
          selectionColor={withAlpha(colors.inkBlue, 0.3)}
          selectionHandleColor={colors.inkBlue}
          accessibilityLabel="Today's page"
          style={[typography.hand, { flex: 1, color: colors.inkBlue, fontSize: 19, lineHeight: LINE_GAP, marginTop: spacing.xs, padding: 0, paddingRight: 0 }]}
        />
      </Animated.View>

      {retry ? (
        <ConfirmSheet visible title="Couldn’t save this page" message="Your words are still here. Try saving again before you leave."
          cancelLabel="Edit" confirmLabel="Try again" confirmIcon="refresh"
          onCancel={() => setRetry(null)} onConfirm={() => { setRetry(null); void keep(retry === 'photo'); }} />
      ) : null}
      {askCancel ? (
        <ConfirmSheet visible title="Leave these words out?" message="What you just wrote won't be kept."
          cancelLabel="Keep writing" confirmLabel="Leave out" confirmIcon="close"
          onCancel={() => setAskCancel(false)} onConfirm={() => { setAskCancel(false); leaveOut(); }} />
      ) : null}
    </View>
  );
}

/** "Today's page", or what is already on it besides the words: "Today's memory · Voice attached". */
function attached(entry: Entry | null, draft: EntryDraft | null): string {
  const media = attachmentsWith(entry, draft);
  const extras = [media.photo ? 'Photo' : null, media.voice ? 'Voice' : null].filter(Boolean);
  const name = entry ? 'Today’s memory' : 'Today’s page';
  return extras.length ? `${name} · ${extras.join(' and ')} attached` : name;
}
