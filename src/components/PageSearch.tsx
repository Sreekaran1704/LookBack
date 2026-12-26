import Ionicons from '@expo/vector-icons/Ionicons';
import { useLeftHanded } from '../hooks/useHand';
import { Image } from 'expo-image';
import { router } from '../lib/router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useKeyboardFoot } from './KeyboardRoom';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { photoExists, resolvePhotoUri } from '../data';
import { useCouplePartnerInView } from '../hooks/useCouple';
import { useShownLetters } from '../hooks/useLetters';
import { useAllGivenPages, usePeople, useReceivedLetters } from '../hooks/useSharing';
import { formatDisplayDate } from '../lib/dates';
import { matchesFilter, searchPages, type SearchFilter, type SearchResult } from '../lib/search';
import { blendResults } from '../lib/semanticSearch';
import { useMeaningHits } from '../hooks/useMeaningHits';
import { monthName } from '../lib/yearSpread';
import { grain, useTheme } from '../theme';
import { withAlpha } from '../theme/yearColors';
import { afterCalmFrames } from './calmFrames';
import { holdNavBar } from './NavBar';
import { Stitches } from './PaperTabs';
import { PressableScale } from './PressableScale';
import { holdPager } from './pagerPosition';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';
import { EASE_IN, EASE_IN_OUT, EASE_OUT } from './transitions';
import { BarButton, BarCapsule, CapsuleFace, useInkCard, type BarSlot } from './Screen';

/** The highlighter wash behind a matching word (a thin underline was too faint to find on the cream page). */
const MATCH_WASH = 0.45;
/** How long typing has to pause before the results move. */
const DEBOUNCE_MS = 120;
/** Each result rises a moment after the one below it (the first few only, so a long list never waits). */
const STAGGER_MS = 28;
const STAGGER_MAX = 10;
const RISE_MS = 340;
/** Enough to find a page by; more would just be a long scroll to build. */
const MAX_RESULTS = 60;
/** By this much of the bar's way the page behind is covered whole. */
const COVERED_AT = 0.5;
/** The button travels into the bar above the keyboard (and back into its place) this fast. */
const MORPH_MS = 320;
const MORPH_OUT_MS = 260;
/** What was found leaves this fast; a page brings its own things back after it. */
export const FOUND_OUT_MS = 80;
/** It never waits longer than this for the page to have drawn the bar: a tap has to be answered at once. */
const START_WITHIN_MS = 60;
/** By now the bar has covered nearly all of its way (it eases out). */
const NEARLY_THERE_MS = 130;

type Filter = SearchFilter;
const FILTERS: readonly { key: Filter; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'all', label: 'All', icon: 'albums-outline' },
  { key: 'words', label: 'Words', icon: 'create-outline' },
  { key: 'photos', label: 'Photos', icon: 'image-outline' },
  { key: 'voice', label: 'Voice', icon: 'mic-outline' },
  { key: 'friends', label: 'Friends', icon: 'people-outline' },
];

const keep = matchesFilter;

/** How tall the closed search pill is, so a page can leave room for it at the foot of its scroll. */
export function useSearchPillSpace(): number {
  const { control, spacing } = useTheme();
  return control.height + control.stitchInset * 2 + spacing.md;
}

/**
 * Search, right on the page (One UI style, one hand): a round stitched button with a magnifier waits at the bottom
 * right, `bottom` above the page's edge. Tap it and the same piece of paper stretches out into the search bar on its way to its
 * place above the keyboard, in one move, while the page behind is covered, filters gather above the capsule and results rise from the
 * bottom up, nearest the thumb. Back (the chevron, or the phone's back) puts it all away again: you never leave the page.
 * Inside a diary (`year`) only that year's pages are searched.
 */
export function PageSearch({ bottom, year }: { bottom: number; year?: number }) {
  return (
    <SearchCapsule bottom={bottom} label={year ? `Search ${year}` : 'Search your pages'}
      panel={(from, right, onClosed) => <SearchPanel year={year} from={from} right={right} onClosed={onClosed} />} />
  );
}

/**
 * The round search button and the search it opens into, for any page: `panel` draws the open search (a `SearchShell`).
 * `right` moves the button in from the page's right edge (Chat keeps Add friend in the corner).
 */
export function SearchCapsule({ bottom, right, label, panel, onOpenChange, slot }: {
  bottom: number;
  right?: number;
  label: string;
  /** Closed, a labelled "Search" capsule here instead of the round button (Chat, beside Add friend). */
  slot?: BarSlot;
  /** Told when the search opens and as soon as it starts going back (a page's other floating buttons step aside meanwhile). */
  onOpenChange?: (open: boolean) => void;
  panel: (from: number, right: number, onClosed: () => void) => ReactNode;
}) {
  const { spacing } = useTheme();
  const [open, setOpen] = useState(false);
  const at = right ?? spacing.gutter;
  useEffect(() => { onOpenChange?.(open); }, [open, onOpenChange]);
  // Going back starts everything back at once: the bar, and what had stepped aside for it.
  const from = useMemo(() => ({ slot, leaving: () => { holdNavBar(false); onOpenChange?.(false); } }), [slot, onOpenChange]);

  // While searching, the bar and the page slider step aside, and back closes the search, not the page.
  useEffect(() => {
    if (!open) return;
    holdNavBar(true);
    holdPager(true);
    return () => {
      holdNavBar(false);
      holdPager(false);
    };
  }, [open]);

  return (
    // Above the page's own dock (a diary's Back · Days · Tidy up), so the capsule stays on top with the keyboard down.
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 20 }]}>
      {open ? <Opener.Provider value={from}>{panel(bottom, at, () => setOpen(false))}</Opener.Provider>
        : slot ? (
          <PressableScale accessibilityRole="search" accessibilityLabel={label} onPress={() => setOpen(true)} style={{ position: 'absolute', left: slot.left, bottom }}>
            {/* Still, so a texture (as the round button). */}
            <Raster><BarCapsule width={slot.width} height={slot.height} icon="search" label="Search" /></Raster>
          </PressableScale>
        )
        : <SearchButton label={label} bottom={bottom} right={at} onPress={() => setOpen(true)} />}
    </View>
  );
}

/** The round search button and the search bar are one piece of stitched paper, this tall and fully rounded. */
function useCapsuleSize(): number {
  const { control } = useTheme();
  return control.height + control.stitchInset * 2;
}

/** The closed round button: a bit smaller than the bar it grows into. */
function useButtonSize(): number {
  return Math.round(useCapsuleSize() * 0.8);
}

/** Where the open search came from: its labelled capsule (without one, the round button), and what to do as it starts back. */
const Opener = createContext<{ slot?: BarSlot; leaving: () => void }>({ leaving: () => undefined });

function CapsulePaper() {
  const size = useCapsuleSize();
  const { texture } = useInkCard();
  return (
    <>
      <Texture kind="paper" opacity={texture} radius={size / 2} />
      <Stitches radius={size / 2} />
    </>
  );
}

/** Closed: a round stitched button with a magnifier, bottom right where the thumb rests. */
function SearchButton({ label, bottom, right, onPress }: { label: string; bottom: number; right: number; onPress: () => void }) {
  const theme = useTheme();
  const { sizes } = theme;
  const size = useButtonSize();
  const ink = useInkCard().ink;
  // Left-handed: the same distance in from the left edge.
  const left = useLeftHanded();
  return (
    <View style={left ? { position: 'absolute', left: right, bottom } : { position: 'absolute', right, bottom }}>
      <PressableScale accessibilityRole="search" accessibilityLabel={label} onPress={onPress}>
        {/* Still, so a texture: the bunny bobs above it and would re-blur its shadow every frame. */}
        <Raster>
          {/* Made like the bar's round Write button (and Chat's Add friend). */}
          <BarButton size={size}>
            <Ionicons name="search" size={sizes.icon - 2} color={ink} />
          </BarButton>
        </Raster>
      </PressableScale>
    </View>
  );
}

function SearchPanel({ year, from, right, onClosed }: { year?: number; from: number; right: number; onClosed: () => void }) {
  const theme = useTheme();
  const { spacing } = theme;
  const reduce = useReducedMotion();
  // Love view looks only through what you two wrote to each other; theirs are found as letters, below.
  const { data: shownLetters } = useShownLetters();
  const partner = useCouplePartnerInView();
  const received = useReceivedLetters();
  const allEntries = useMemo(() => shownLetters?.filter((e) => !e.from), [shownLetters]);
  const allLetters = useMemo(() => (partner ? received.filter((l) => l.senderId === partner) : received), [received, partner]);
  const people = usePeople();
  const given = useAllGivenPages();
  const prefix = year ? `${year}-` : '';
  const entries = useMemo(() => (allEntries ?? []).filter((e) => e.localDate.startsWith(prefix)), [allEntries, prefix]);
  const letters = useMemo(() => allLetters.filter((l) => l.memoryDate.startsWith(prefix)), [allLetters, prefix]);
  const [input, setInput] = useState('');
  const query = useDebounced(input.trim());
  const [filter, setFilter] = useState<Filter>('all');

  const byWords = useMemo(() => searchPages(query, { entries, letters, people, given }), [query, entries, letters, people, given]);
  // Search by meaning (when turned on in You): pages that mean what you typed join after the word hits.
  const entryIds = useMemo(() => new Set(entries.map((e) => e.id)), [entries]);
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const meaning = useMeaningHits(query, entryIds);
  const all = useMemo(() => blendResults(byWords, meaning, byId), [byWords, meaning, byId]);
  const results = useMemo(() => all.filter((r) => keep(filter, r)), [all, filter]);
  const shown = results.slice(0, MAX_RESULTS);
  // Newest nearest the thumb: the list is read from the bottom up, so the newest page sits just above the filters.
  const bottomUp = useMemo(() => [...shown].reverse(), [shown]);

  // With nothing typed: a few ways in (the months you wrote in, the friends who gave you pages).
  const suggestions = useMemo(() => {
    const months = [...new Set(entries.map((e) => e.localDate.slice(0, 7)))].sort().reverse().slice(0, 4)
      .map((ym) => (year ? monthName(Number(ym.slice(5, 7))) : `${monthName(Number(ym.slice(5, 7)))} ${ym.slice(0, 4)}`));
    const names = [...new Set(letters.map((l) => l.senderName))].slice(0, 3);
    return [...months.map((label) => ({ label, query: year ? `${label} ${year}` : label, icon: 'calendar-outline' as const })),
      ...names.map((label) => ({ label, query: label, icon: 'person-outline' as const }))];
  }, [entries, letters, year]);

  // A filter can hide every match: say so, and how many the others hold, instead of "nothing".
  const hiddenByFilter = query && filter !== 'all' && results.length === 0 ? all.length : 0;
  const filterWord = FILTERS.find((f) => f.key === filter)?.label.toLowerCase() ?? '';
  const none = !query || results.length ? '' : hiddenByFilter ? `Not in ${filterWord}.` : year ? `Not written down in ${year}.` : 'That was never written down.';

  return (
    <SearchShell from={from} right={right} onClosed={onClosed} input={input} onInput={setInput} scrollKey={`${query}|${filter}`}
      label={year ? `Search ${year}` : 'Search your pages'} placeholder="A word, a name, a month"
      // Nothing typed yet, nothing to narrow down: the filters come with the first word.
      foot={!query ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm }}>
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} icon={f.icon} on={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ScrollView>
      )}>
      <>
        {!query && suggestions.length > 0 ? (
          <Animated.View entering={riseIn(reduce, 1)} exiting={riseOut(reduce)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {suggestions.map((s) => <Chip key={s.query} label={s.label} icon={s.icon} onPress={() => setInput(s.query)} />)}
          </Animated.View>
        ) : null}
        {none ? <SearchNote>{none}</SearchNote> : null}
        {hiddenByFilter ? (
          <Animated.View entering={riseIn(reduce, 0)} exiting={riseOut(reduce)} style={{ alignItems: 'center', gap: spacing.sm }}>
            <Chip label={`Show all ${hiddenByFilter}`} icon="albums-outline" onPress={() => setFilter('all')} />
          </Animated.View>
        ) : null}
        {results.length > MAX_RESULTS ? (
          <SearchNote>{`The newest ${MAX_RESULTS}. Another word finds the rest.`}</SearchNote>
        ) : null}
        {bottomUp.map((item, i) => (
          <Animated.View key={`${item.kind}-${item.id}`} entering={riseIn(reduce, bottomUp.length - 1 - i)} exiting={riseOut(reduce)} layout={riseMove(reduce)}>
            <ResultCard item={item} />
          </Animated.View>
        ))}
      </>
    </SearchShell>
  );
}

/** What a search says when it has nothing to show, or not all of it: one printed line where the results would stand. */
export function SearchNote({ children }: { children: string }) {
  const { colors, typography } = useTheme();
  return <Text accessibilityLiveRegion="polite" style={[typography.small, { color: colors.onDeskMuted, textAlign: 'center' }]}>{children}</Text>;
}

const CloseSearch = createContext<() => void>(() => undefined);

/** Inside a `SearchShell`: puts the search away (the bar shrinks back into its round button). */
export function useCloseSearch(): () => void {
  return useContext(CloseSearch);
}

/** The typed text, once typing has paused (`DEBOUNCE_MS`), so the results don't jump with every letter. */
export function useDebounced(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/** Each result rises a moment after the one below it; results leave quickly; the rest slide to their new places. */
export function riseIn(reduce: boolean, i: number) {
  return reduce ? FadeIn.duration(160) : FadeInDown.duration(RISE_MS).delay(Math.min(i, STAGGER_MAX) * STAGGER_MS).easing(EASE_OUT);
}
export function riseOut(reduce: boolean) {
  return reduce ? FadeOut.duration(120) : FadeOut.duration(140).easing(EASE_IN);
}
export function riseMove(reduce: boolean) {
  return reduce ? undefined : LinearTransition.duration(260).easing(EASE_IN_OUT);
}

/**
 * An open search, the same on every page: the button itself, the same paper, goes from its own place straight to its place above the
 * keyboard, stretching into the bar on the way; the page is covered, results rising from the bar up over `foot`
 * (filters). It heads for where the keyboard is going to be, never to the foot first (the keyboard then covered it and it jumped). Back (the chevron, or the phone's back) runs it all backwards and only then calls `onClosed`, so the
 * round button is back exactly where the bar shrank to. A result that ends the search calls `useCloseSearch()`.
 */
export function SearchShell({ from, right, onClosed, input, onInput, scrollKey, label, placeholder, foot, children, inline = false }: {
  from: number;
  right: number;
  onClosed: () => void;
  input: string;
  onInput: (text: string) => void;
  /** When this changes, the list scrolls to its newest (bottom) result. */
  scrollKey: string;
  label: string;
  placeholder: string;
  foot?: ReactNode;
  children?: ReactNode;
  /** No veil: the page stays, puts its own things aside and gives what was found as `children` (Chatter). */
  inline?: boolean;
}) {
  const theme = useTheme();
  const { colors, typography, spacing, sizes, control } = theme;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const size = useCapsuleSize();
  const btn = useButtonSize();
  const paper = useInkCard();
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const { slot, leaving: onLeaving } = useContext(Opener);
  const fullW = width - spacing.gutter * 2;
  // Left-handed (a labelled capsule keeps its own slot): it grows from the left instead.
  const leftHanded = useLeftHanded() && !slot;
  // Shut: exactly the button that was tapped. Open: the page's width, just above the keyboard (or at the foot without one).
  const shut = slot ?? { left: leftHanded ? right : width - right - btn, width: btn, height: btn };
  const footPad = Math.max(insets.bottom, spacing.sm) + spacing.sm;
  const { covered, onLayout } = useKeyboardFoot();
  const rest = covered ? covered + spacing.sm : footPad;
  const restAt = useSharedValue(rest);
  const grow = useSharedValue(reduce ? 1 : 0);
  // Going back, what was found is gone before the page's own things return, so the two never show through each other.
  const gone = useSharedValue(1);
  const closing = useRef(false);
  // While it shrinks back it is the round search button again: the magnifier, not the clear ×.
  const [leaving, setLeaving] = useState(false);
  // What it finds is built once the bar is all but there: built with it, the bar skipped its first frames.
  const [arrived, setArrived] = useState(reduce);
  useEffect(() => {
    let build: ReturnType<typeof setTimeout> | undefined;
    const stop = afterCalmFrames(() => {
      if (closing.current) return;
      grow.set(withTiming(1, { duration: MORPH_MS, easing: EASE_OUT }));
      build = setTimeout(() => setArrived(true), NEARLY_THERE_MS);
    }, START_WITHIN_MS);
    return () => { stop(); clearTimeout(build); };
  }, [grow]);
  // The keyboard turned out another height, or was put down: the bar glides to stay on it. Going back, it already knows where to.
  useEffect(() => {
    if (!closing.current) restAt.set(reduce ? rest : withTiming(rest, { duration: 200, easing: EASE_OUT }));
  }, [rest, restAt, reduce]);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setLeaving(true);
    onLeaving();
    Keyboard.dismiss();
    if (reduce) {
      onClosed();
      return;
    }
    gone.set(withTiming(0, { duration: FOUND_OUT_MS, easing: EASE_OUT }));
    grow.set(withTiming(0, { duration: MORPH_OUT_MS, easing: EASE_IN_OUT }, (finished) => {
      if (finished) scheduleOnRN(onClosed);
    }));
  }, [grow, gone, onClosed, onLeaving, reduce]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [close]);
  const { left: shutX, width: shutW, height: shutH } = shut;
  const openX = spacing.gutter;
  const capsuleStyle = useAnimatedStyle(() => {
    const g = grow.get();
    const h = shutH + (size - shutH) * g;
    return { width: shutW + (fullW - shutW) * g, height: h, borderRadius: h / 2, transform: [{ translateX: shutX + (openX - shutX) * g }, { translateY: -(from + (restAt.get() - from) * g) }] };
  });
  // The button's own face goes first, where it stood; the field comes in once there's room for it.
  const buttonFace = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - grow.get() / 0.35) }));
  const fieldFrom = slot ? 0.45 : 0.75;
  const fieldStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, (grow.get() - fieldFrom) / (0.95 - fieldFrom))) }));
  // The page is covered whole before anything stands on it: one page at a time, never two through each other.
  const veilStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, grow.get() / COVERED_AT) }));
  const restStyle = useAnimatedStyle(() => ({ opacity: gone.get() * Math.min(1, Math.max(0, (grow.get() - COVERED_AT) / (1 - COVERED_AT))) }));

  // Keep the newest result in view as the list changes (Chatter's newest are at the top already).
  useEffect(() => {
    if (inline) return;
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: !reduce }), 30);
    return () => clearTimeout(t);
  }, [scrollKey, reduce, inline]);

  const found = (
    <ScrollView
      ref={scroll}
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', paddingTop: insets.top + spacing.xxxl, paddingHorizontal: inline ? spacing.gutter + spacing.xs : spacing.gutter, paddingBottom: spacing.sm, gap: spacing.sm }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <CloseSearch.Provider value={close}>
        {!arrived ? null : inline ? <Animated.View entering={riseIn(reduce, 0)}>{children}</Animated.View> : children}
      </CloseSearch.Provider>
    </ScrollView>
  );
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {/* The page stays where it was, just quieter behind the search. */}
      {inline ? null : <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.desk }, veilStyle]} />}
      <Animated.View pointerEvents={leaving ? 'none' : 'auto'} style={[{ flex: 1, paddingBottom: rest + size + spacing.sm }, restStyle]}>
        {found}
        {foot}
      </Animated.View>
          <Animated.View style={[{
            position: 'absolute', left: 0, bottom: 0, backgroundColor: paper.bg, overflow: 'hidden', boxShadow: theme.shadow(undefined, 1.6),
          }, capsuleStyle]}>
            <CapsulePaper />
            {slot ? (
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: slot.width, justifyContent: 'center' }, buttonFace]}><CapsuleFace icon="search" label="Search" /></Animated.View>
            ) : null}
            {/* Laid out at the bar's full width and pinned where the button stood, so while it's still round only the magnifier shows. */}
            {/* Left-handed: pinned left and mirrored, so the magnifier is again what shows while it's round. */}
            <View style={{ position: 'absolute', [leftHanded || slot ? 'left' : 'right']: 0, top: 0, bottom: 0, width: fullW, flexDirection: leftHanded ? 'row-reverse' : 'row', alignItems: 'center', padding: control.stitchInset }}>
            <Animated.View style={[{ flex: 1, flexDirection: leftHanded ? 'row-reverse' : 'row', alignItems: 'center' }, fieldStyle]}>
            <PressableScale accessibilityRole="button" accessibilityLabel="Close the search" style={styles.roundSlot} onPress={close}>
              <Ionicons name="chevron-back" size={sizes.icon} color={paper.ink} />
            </PressableScale>
            <TextInput
              ref={field}
              value={input}
              onChangeText={onInput}
              autoFocus
              cursorColor={paper.ink}
              selectionColor={withAlpha(paper.ink, 0.3)}
              accessibilityLabel={label}
              placeholder={placeholder}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              onSubmitEditing={() => Keyboard.dismiss()}
              placeholderTextColor={paper.muted}
              style={[typography.print, { flex: 1, color: paper.ink, paddingVertical: spacing.xs }]}
            />
            </Animated.View>
            {/* The magnifier sits where it sat in the round button (centred in the button's width). */}
            <View style={{ width: btn - control.stitchInset * 2, alignItems: 'center', justifyContent: 'center' }}>
            {input && !leaving ? (
              <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)}>
                <PressableScale accessibilityRole="button" accessibilityLabel="Clear the search" style={styles.roundSlot}
                  onPress={() => { onInput(''); field.current?.focus(); }}>
                  <Ionicons name="close-circle" size={sizes.icon} color={paper.muted} />
                </PressableScale>
              </Animated.View>
            ) : !slot ? (
              <Ionicons name="search" size={sizes.icon - 2} color={paper.ink} />
            ) : null}
            </View>
            </View>
          </Animated.View>
    </View>
  );
}

function Chip({ label, icon, on = false, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; on?: boolean; onPress: () => void }) {
  const { colors, typography, spacing, radii, sizes, lit } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress}>
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2,
        borderRadius: radii.pill, backgroundColor: on ? colors.fill : withAlpha(colors.panel, 0.92), ...(on ? lit() : null),
        borderWidth: StyleSheet.hairlineWidth, borderColor: on ? colors.primary : colors.hairline,
      }}>
        <Ionicons name={on ? (icon.replace('-outline', '') as keyof typeof Ionicons.glyphMap) : icon} size={sizes.iconSmall} color={on ? colors.onFill : colors.cardInk} />
        <Text style={[typography.small, { color: on ? colors.onFill : colors.cardInk, fontWeight: on ? '700' : '600' }]}>{`${label} `}</Text>
      </View>
    </PressableScale>
  );
}

function ResultCard({ item }: { item: SearchResult }) {
  const theme = useTheme();
  const { colors, typography, spacing, sizes, radii } = theme;
  const date = formatDisplayDate(item.localDate);
  const person = item.person ? `${item.kind === 'letter' ? 'from' : 'given to'} ${item.person}` : '';
  const photoPath = item.photo && item.photoPath && photoExists(item.photoPath) ? item.photoPath : null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[date, person, item.snippet].filter(Boolean).join(', ')}
      onPress={() => {
        Keyboard.dismiss();
        router.push(item.kind === 'entry' ? `/memory/${item.id}` : `/letter/${item.id}`);
      }}
    >
      <View style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.panel, boxShadow: theme.shadow(undefined, 1), overflow: 'hidden' }}>
        <Texture kind="paper" opacity={grain(0.4, theme.dark)} radius={radii.card} />
        {photoPath ? (
          <Image source={resolvePhotoUri(photoPath)} contentFit="cover" recyclingKey={photoPath}
            style={{ width: sizes.rowHeight, height: sizes.rowHeight, borderRadius: radii.paper }} />
        ) : (
          <View style={{ width: sizes.rowHeight, height: sizes.rowHeight, borderRadius: radii.paper, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.cardInk, 0.07) }}>
            <Ionicons name={item.voice ? 'mic' : item.person ? 'mail' : 'create'} size={sizes.icon} color={colors.cardInk} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typography.small, { color: colors.cardMuted }]}>{date}{person ? ` · ${person}` : ''}{item.feels ? ' · feels like it' : ''}</Text>
          <Text numberOfLines={2} style={[typography.body, { color: colors.cardHand }]}>
            {item.ranges.map(([start, end], index) => {
              const before = item.snippet.slice(item.ranges[index - 1]?.[1] ?? 0, start);
              return <Text key={start}>{before}<Text style={{ backgroundColor: withAlpha(colors.gilt, MATCH_WASH), color: colors.cardInk }}>{item.snippet.slice(start, end)}</Text></Text>;
            })}
            {item.snippet.slice(item.ranges.at(-1)?.[1] ?? 0)}
          </Text>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  roundSlot: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
