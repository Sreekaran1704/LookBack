import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Keyboard, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { searchFriends, type FriendMatch } from '../lib/friendSearch';
import { useTheme, withAlpha } from '../theme';
import { riseIn, riseMove, riseOut, SearchCapsule, SearchShell, useCloseSearch, useDebounced } from './PageSearch';
import { PersonSeal } from './PersonSeal';
import { PressableScale } from './PressableScale';
import { Texture } from './scrapbook/Texture';

/** The highlighter wash behind the typed letters in a name (as in the page search). */
const MATCH_WASH = 0.45;
/** A list longer than this is a long scroll to build; a few more letters find anyone. */
const MAX_RESULTS = 40;
const PORTRAIT = 40;
/** With fewer friends than this, a list is quicker than a search, so pages show no search button. */
export const FRIEND_SEARCH_FROM = 1;

export interface FriendLike { id: string; name: string; portrait?: string | null }

/**
 * Find a friend by name: the same round button and search bar as the page search (it grows into the bar at the foot,
 * results rise from the bottom up, best match nearest the thumb). `onPick` gets the friend; `closeOnPick` puts the search
 * away first (giving a page), otherwise it stays open behind what opens (a chat, which comes back to it).
 */
export function FriendSearch<T extends FriendLike>({ bottom, right, people, statusFor, onPick, closeOnPick = false, label = 'Find a friend', onOpenChange }: {
  onOpenChange?: (open: boolean) => void;
  bottom: number;
  right?: number;
  people: readonly T[];
  statusFor?: (person: T) => string;
  onPick: (person: T) => void;
  closeOnPick?: boolean;
  label?: string;
}) {
  return (
    <SearchCapsule bottom={bottom} right={right} label={label} onOpenChange={onOpenChange}
      panel={(from, at, onClosed) => (
        <FriendPanel from={from} right={at} onClosed={onClosed} people={people} statusFor={statusFor} onPick={onPick} closeOnPick={closeOnPick} label={label} />
      )} />
  );
}

function FriendPanel<T extends FriendLike>({ from, right, onClosed, people, statusFor, onPick, closeOnPick, label }: {
  from: number; right: number; onClosed: () => void; people: readonly T[]; statusFor?: (person: T) => string;
  onPick: (person: T) => void; closeOnPick: boolean; label: string;
}) {
  const reduce = useReducedMotion();
  const [input, setInput] = useState('');
  const query = useDebounced(input.trim());
  const found = useMemo(() => searchFriends(query, people), [query, people]);
  // Best match nearest the thumb: the list reads from the bottom up.
  const bottomUp = useMemo(() => found.slice(0, MAX_RESULTS).reverse(), [found]);
  const count = (n: number) => `${n} ${n === 1 ? 'friend' : 'friends'}`;
  const headline = !query ? label : found.length === 0 ? 'No one yet' : count(found.length);
  const subline = !query ? count(people.length) : found.length === 0 ? 'No friend by that name.' : `for “${query}”`;
  return (
    <SearchShell from={from} right={right} onClosed={onClosed} input={input} onInput={setInput} scrollKey={query}
      label={label} placeholder="A name" headline={headline} subline={subline}>
      {bottomUp.map((match, i) => (
        <Animated.View key={match.item.id} entering={riseIn(reduce, bottomUp.length - 1 - i)} exiting={riseOut(reduce)} layout={riseMove(reduce)}>
          <FriendResult match={match} status={statusFor?.(match.item) ?? ''} onPick={onPick} closeOnPick={closeOnPick} />
        </Animated.View>
      ))}
    </SearchShell>
  );
}

function FriendResult<T extends FriendLike>({ match, status, onPick, closeOnPick }: { match: FriendMatch<T>; status: string; onPick: (person: T) => void; closeOnPick: boolean }) {
  const theme = useTheme();
  const { colors, typography, spacing, radii, sizes } = theme;
  const close = useCloseSearch();
  const { item, ranges } = match;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={status ? `${item.name}, ${status}` : item.name}
      onPress={() => {
        Keyboard.dismiss();
        if (closeOnPick) close();
        onPick(item);
      }}
    >
      {/* Made like the page search's result cards. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.paper, boxShadow: theme.shadow(undefined, 1), overflow: 'hidden' }}>
        <Texture kind="paper" opacity={0.4} radius={radii.card} />
        <PersonSeal name={item.name} portrait={item.portrait ?? null} size={PORTRAIT} hole={colors.paper} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typography.print, { color: colors.inkBlue }]}>
            {ranges.map(([start, end], index) => (
              <Text key={start}>
                {item.name.slice(ranges[index - 1]?.[1] ?? 0, start)}
                <Text style={{ backgroundColor: withAlpha(colors.gilt, MATCH_WASH), color: colors.ink }}>{item.name.slice(start, end)}</Text>
              </Text>
            ))}
            {item.name.slice(ranges.at(-1)?.[1] ?? 0)}
          </Text>
          {status ? <Text numberOfLines={1} style={[typography.small, { color: colors.inkMuted }]}>{status}</Text> : null}
        </View>
        <Ionicons name="chevron-forward" size={sizes.iconSmall} color={colors.inkMuted} style={{ opacity: 0.8 }} />
      </View>
    </PressableScale>
  );
}
