import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, {
  Easing,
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
import { resolvePhotoUri } from '../data';
import { useAllEntries } from '../hooks/useData';
import { useAllGivenPages, usePeople, useReceivedLetters } from '../hooks/useSharing';
import { formatDisplayDate, parseLocalDate } from '../lib/dates';
import { searchPages, type SearchResult } from '../lib/search';
import { monthName } from '../lib/yearSpread';
import { useTheme } from '../theme';
import { withAlpha } from '../theme/yearColors';
import { holdNavBar } from './NavBar';
import { Stitches } from './PaperTabs';
import { PressableScale } from './PressableScale';
import { holdPager } from './pagerPosition';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';
import { EASE_IN, EASE_OUT } from './transitions';
import { BarButton, useInkCard } from './Screen';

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
/** The page behind stays faintly there while you search: it's the same page, not a new one. */
const VEIL = 0.97;
/** The round button grows into the bar (and shrinks back) this fast. */
const MORPH_MS = 340;
const MORPH_OUT_MS = 260;

type Filter = 'all' | 'words' | 'photos' | 'voice' | 'friends';
const FILTERS: readonly { key: Filter; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'all', label: 'All', icon: 'albums-outline' },
  { key: 'words', label: 'Words', icon: 'create-outline' },
  { key: 'photos', label: 'Photos', icon: 'image-outline' },
  { key: 'voice', label: 'Voice', icon: 'mic-outline' },
  { key: 'friends', label: 'Friends', icon: 'people-outline' },
];

function keep(filter: Filter, r: SearchResult): boolean {
  if (filter === 'photos') return r.photo;
  if (filter === 'voice') return r.voice;
  if (filter === 'friends') return !!r.person;
  if (filter === 'words') return !r.photo && !r.voice;
  return true;
}

/** How tall the closed search pill is, so a page can leave room for it at the foot of its scroll. */
export function useSearchPillSpace(): number {
  const { control, spacing } = useTheme();
  return control.height + control.stitchInset * 2 + spacing.md;
}

/**
 * Search, right on the page (One UI style, one hand): a round stitched button with a magnifier waits at the bottom
 * right, `bottom` above the page's edge. Tap it and the same piece of paper stretches out into the search bar, gliding to
 * the foot and riding up with the keyboard, while the page behind fades back under a veil, filters gather above the capsule and results rise from the
 * bottom up, nearest the thumb. Back (the chevron, or the phone's back) puts it all away again: you never leave the page.
 * Inside a diary (`year`) only that year's pages are searched.
 */
export function PageSearch({ bottom, year }: { bottom: number; year?: number }) {
  const [open, setOpen] = useState(false);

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
      {open ? (
        <SearchPanel year={year} from={bottom} onClosed={() => setOpen(false)} />
      ) : (
        <SearchButton year={year} bottom={bottom} onPress={() => setOpen(true)} />
      )}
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

function CapsulePaper() {
  const size = useCapsuleSize();
  return (
    <>
      <Texture kind="paper" opacity={0.5} radius={size / 2} />
      <Stitches radius={size / 2} />
    </>
  );
}

/** Closed: a round stitched button with a magnifier, bottom right where the thumb rests. */
function SearchButton({ year, bottom, onPress }: { year?: number; bottom: number; onPress: () => void }) {
  const theme = useTheme();
  const { spacing, sizes } = theme;
  const size = useButtonSize();
  const ink = useInkCard().ink;
  return (
    <View style={{ position: 'absolute', right: spacing.gutter, bottom }}>
      <PressableScale accessibilityRole="search" accessibilityLabel={year ? `Search ${year}` : 'Search your pages'} onPress={onPress}>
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

function SearchPanel({ year, from, onClosed }: { year?: number; from: number; onClosed: () => void }) {
  const theme = useTheme();
  const { colors, typography, spacing, sizes, control } = theme;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const size = useCapsuleSize();
  const btn = useButtonSize();
  const { data: allEntries } = useAllEntries();
  const allLetters = useReceivedLetters();
  const people = usePeople();
  const given = useAllGivenPages();
  const prefix = year ? `${year}-` : '';
  const entries = useMemo(() => (allEntries ?? []).filter((e) => e.localDate.startsWith(prefix)), [allEntries, prefix]);
  const letters = useMemo(() => allLetters.filter((l) => l.memoryDate.startsWith(prefix)), [allLetters, prefix]);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input]);

  // One piece of paper: the round button grows sideways into the bar (to the left, from where it sat) while gliding down
  // to the foot; the keyboard then lifts it. Closing runs the same backwards and only then lets go of the panel, so the
  // round button is back exactly where the bar shrank to.
  const footPad = Math.max(insets.bottom, spacing.sm) + spacing.sm;
  const lift = Math.max(0, from - footPad);
  const fullW = width - spacing.gutter * 2;
  const grow = useSharedValue(reduce ? 1 : 0);
  const closing = useRef(false);
  useEffect(() => {
    grow.set(withTiming(1, { duration: MORPH_MS, easing: Easing.out(Easing.cubic) }));
  }, [grow]);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    if (reduce) {
      onClosed();
      return;
    }
    grow.set(withTiming(0, { duration: MORPH_OUT_MS, easing: Easing.inOut(Easing.cubic) }, (finished) => {
      if (finished) scheduleOnRN(onClosed);
    }));
  }, [grow, onClosed, reduce]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [close]);
  const capsuleStyle = useAnimatedStyle(() => {
    const g = grow.get();
    const h = btn + (size - btn) * g;
    return { width: btn + (fullW - btn) * g, height: h, borderRadius: h / 2, transform: [{ translateY: -lift * (1 - g) }] };
  });
  // The field and the back chevron come in once there's room for them; the magnifier is what the button was.
  const fieldStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, (grow.get() - 0.45) / 0.45)) }));
  const veilStyle = useAnimatedStyle(() => ({ opacity: grow.get() }));
  const restStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, (grow.get() - 0.3) / 0.7)) }));

  const all = useMemo(() => searchPages(query, { entries, letters, people, given }), [query, entries, letters, people, given]);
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

  // Keep the newest result in view as the list changes.
  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: !reduce }), 30);
    return () => clearTimeout(t);
  }, [query, filter, reduce]);

  const rise = (i: number) => (reduce ? FadeIn.duration(160) : FadeInDown.duration(RISE_MS).delay(Math.min(i, STAGGER_MAX) * STAGGER_MS).easing(EASE_OUT));
  const leave = reduce ? FadeOut.duration(120) : FadeOut.duration(140).easing(EASE_IN);
  const move = reduce ? undefined : LinearTransition.duration(260).easing(EASE_OUT);
  const total = entries.length;
  const headline = !query ? (year ? `Search ${year}` : 'Search') : results.length === 0 ? 'Nothing yet' : `${results.length} ${results.length === 1 ? 'page' : 'pages'}`;
  const subline = !query
    ? `${total} ${total === 1 ? 'page' : 'pages'} to look through`
    : results.length === 0 ? 'No page has that, yet.' : `for “${query}”`;

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* The page stays where it was, just quieter behind the search. Tapping it puts the search away. */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(colors.desk, VEIL) }, veilStyle]} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Animated.View style={[{ flex: 1 }, restStyle]}>
        {/* The big title (One UI's top half): easy to read, nothing to reach for. */}
        <Animated.View entering={reduce ? undefined : FadeInDown.duration(300).delay(60).easing(EASE_OUT)} exiting={FadeOut.duration(140)}
          style={{ paddingTop: insets.top + spacing.xl, paddingHorizontal: spacing.gutter, paddingBottom: spacing.md }}>
          <Animated.Text key={headline} entering={reduce ? undefined : FadeInDown.duration(260).easing(EASE_OUT)}
            style={[typography.title, { color: colors.giltBright }]} numberOfLines={1}>{`${headline} `}</Animated.Text>
          <Text style={[typography.caption, { color: colors.onDeskMuted }]} numberOfLines={1}>{subline}</Text>
        </Animated.View>

        <ScrollView
          ref={scroll}
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm, gap: spacing.sm }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {!query && suggestions.length > 0 ? (
            <Animated.View entering={rise(1)} exiting={leave} style={{ gap: spacing.sm }}>
              <Text style={[typography.handSmall, { color: colors.onDeskMuted }]}>Try</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {suggestions.map((s) => <Chip key={s.query} label={s.label} icon={s.icon} onPress={() => setInput(s.query)} />)}
              </View>
            </Animated.View>
          ) : null}
          {results.length > MAX_RESULTS ? (
            <Text style={[typography.handSmall, { color: colors.onDeskMuted, textAlign: 'center' }]}>
              {`the newest ${MAX_RESULTS}; add a word to narrow it down`}
            </Text>
          ) : null}
          {bottomUp.map((item, i) => (
            <Animated.View key={`${item.kind}-${item.id}`} entering={rise(bottomUp.length - 1 - i)} exiting={leave} layout={move}>
              <ResultCard item={item} />
            </Animated.View>
          ))}
        </ScrollView>

        {/* Filters, then the search capsule: both at the foot of the page, under the thumb. */}
        <Animated.View entering={reduce ? undefined : FadeInDown.duration(260).delay(120).easing(EASE_OUT)} exiting={FadeOut.duration(120)}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm }}>
            {FILTERS.map((f) => (
              <Chip key={f.key} label={f.label} icon={f.icon} on={filter === f.key} onPress={() => setFilter(f.key)} />
            ))}
          </ScrollView>
        </Animated.View>
        </Animated.View>
        <View style={{ paddingHorizontal: spacing.gutter, paddingBottom: footPad, alignItems: 'flex-end' }}>
          <Animated.View style={[{
            backgroundColor: colors.panel, overflow: 'hidden', boxShadow: theme.shadow(undefined, 2),
          }, capsuleStyle]}>
            <CapsulePaper />
            {/* Laid out at the bar's full width and pinned right, so while it's still round only the magnifier shows. */}
            <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: fullW, flexDirection: 'row', alignItems: 'center', padding: control.stitchInset }}>
            <Animated.View style={[{ flex: 1, flexDirection: 'row', alignItems: 'center' }, fieldStyle]}>
            <PressableScale accessibilityRole="button" accessibilityLabel="Close the search" style={styles.roundSlot} onPress={close}>
              <Ionicons name="chevron-back" size={sizes.icon} color={colors.ink} />
            </PressableScale>
            <TextInput
              ref={field}
              value={input}
              onChangeText={setInput}
              autoFocus
              accessibilityLabel={year ? `Search ${year}` : 'Search your pages'}
              placeholder="A word, a name, a month"
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              onSubmitEditing={() => Keyboard.dismiss()}
              placeholderTextColor={colors.inkMuted}
              style={[typography.hand, { flex: 1, color: colors.inkBlue, paddingVertical: spacing.xs }]}
            />
            </Animated.View>
            {/* The magnifier sits where it sat in the round button (centred in the button's width). */}
            <View style={{ width: btn - control.stitchInset * 2, alignItems: 'center', justifyContent: 'center' }}>
            {input ? (
              <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)}>
                <PressableScale accessibilityRole="button" accessibilityLabel="Clear the search" style={styles.roundSlot}
                  onPress={() => { setInput(''); field.current?.focus(); }}>
                  <Ionicons name="close-circle" size={sizes.icon} color={colors.inkMuted} />
                </PressableScale>
              </Animated.View>
            ) : (
              <Ionicons name="search" size={sizes.icon - 2} color={colors.ink} />
            )}
            </View>
            </View>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function Chip({ label, icon, on = false, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; on?: boolean; onPress: () => void }) {
  const { colors, typography, spacing, radii, sizes } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress}>
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2,
        borderRadius: radii.pill, backgroundColor: on ? colors.gilt : withAlpha(colors.panel, 0.92),
        borderWidth: StyleSheet.hairlineWidth, borderColor: on ? colors.gilt : colors.hairline,
      }}>
        <Ionicons name={on ? (icon.replace('-outline', '') as keyof typeof Ionicons.glyphMap) : icon} size={sizes.iconSmall} color={on ? colors.onPrimary : colors.ink} />
        <Text style={[typography.small, { color: on ? colors.onPrimary : colors.ink, fontWeight: on ? '700' : '600' }]}>{label}</Text>
      </View>
    </PressableScale>
  );
}

function ResultCard({ item }: { item: SearchResult }) {
  const theme = useTheme();
  const { colors, typography, spacing, sizes, radii } = theme;
  const palette = theme.year(parseLocalDate(item.localDate).year);
  const date = formatDisplayDate(item.localDate);
  const person = item.person ? `${item.kind === 'letter' ? 'from' : 'given to'} ${item.person}` : '';
  const photoPath = item.photo ? item.photoPath : null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[date, person, item.snippet].filter(Boolean).join(', ')}
      onPress={() => {
        Keyboard.dismiss();
        router.push(item.kind === 'entry' ? `/memory/${item.id}` : `/letter/${item.id}`);
      }}
    >
      <View style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.paper, boxShadow: theme.shadow(undefined, 1), overflow: 'hidden' }}>
        <Texture kind="paper" opacity={0.4} radius={radii.card} />
        {/* The year's color down the edge, like a tab in the diary. */}
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: spacing.xs, backgroundColor: palette.primary }} />
        {photoPath ? (
          <Image source={resolvePhotoUri(photoPath)} contentFit="cover" recyclingKey={photoPath}
            style={{ width: sizes.rowHeight, height: sizes.rowHeight, borderRadius: radii.paper }} />
        ) : (
          <View style={{ width: sizes.rowHeight, height: sizes.rowHeight, borderRadius: radii.paper, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(palette.primary, 0.18) }}>
            <Ionicons name={item.voice ? 'mic' : item.person ? 'mail' : 'create'} size={sizes.icon} color={palette.ink} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typography.small, { color: colors.inkMuted }]}>{date}{person ? ` · ${person}` : ''}</Text>
          <Text numberOfLines={2} style={[typography.body, { color: colors.inkBlue }]}>
            {item.ranges.map(([start, end], index) => {
              const before = item.snippet.slice(item.ranges[index - 1]?.[1] ?? 0, start);
              return <Text key={start}>{before}<Text style={{ backgroundColor: withAlpha(colors.gilt, MATCH_WASH), color: colors.ink }}>{item.snippet.slice(start, end)}</Text></Text>;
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
