import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { portraitFor } from '../lib/portrait';
import { useTheme } from '../theme';
import { PressableScale } from './PressableScale';
import { Raster } from './scrapbook/Raster';
import { PortraitSticker } from './scrapbook/FilmPortrait';
import { useInkCard } from './Screen';

/** The widest a friend's circle grows on a big screen; cells are at least this wide before another column fits. */
const CIRCLE_MAX = 84;
const CELL_MIN = 100;
const MIN_COLUMNS = 3;
const RING = 3;
const DOT = 12;
const CHECK = 24;

/** The height of one row of the grid for this cell width (circle, the gap, the name), for sizing a window onto it. */
export function friendRowHeight(cellWidth: number, spacing: { xs: number; sm: number }, nameLine: number): number {
  return Math.min(CIRCLE_MAX, cellWidth - spacing.sm) + spacing.xs + nameLine;
}

export interface GridFriend {
  id: string;
  name: string;
  portrait?: string | null;
  /** A short line under the name ("2 new", "not added back"); keep it to a couple of words. */
  detail?: string;
  /** Something new from them: a gilt dot on their circle and their name in bold. */
  fresh?: boolean;
  /** Your best friend: a heart on their circle. */
  best?: boolean;
  /** Picked (to send a page to): a thick gilt ring and a check. */
  selected?: boolean;
  /** Not reachable yet (they haven't added you back): faded. */
  dim?: boolean;
  /** Read aloud for the button (defaults to the name and detail). */
  label?: string;
}

/**
 * Friends as a grid, the way a phone shows favourite contacts: each one a round portrait with their name under it. As
 * many columns as fit (at least three); the circles grow with the screen up to `CIRCLE_MAX`.
 */
export function FriendGrid({ friends, onPress, ink, width: known, columns: fixed }: {
  friends: readonly GridFriend[]; onPress: (friend: GridFriend) => void; ink?: { name: string; muted: string };
  /** Its width, when known up front (in a sheet): drawn in the first frame, no measuring pass that changes its height. */
  width?: number;
  /** A fixed number of columns (otherwise as many as fit). */
  columns?: number;
}) {
  const { spacing } = useTheme();
  const [measured, setWidth] = useState(0);
  const width = known ?? measured;
  const gap = spacing.md;
  const columns = fixed ?? Math.max(MIN_COLUMNS, Math.floor((width + gap) / (CELL_MIN + gap)));
  const cell = width > 0 ? Math.floor((width - gap * (columns - 1)) / columns) : 0;
  return (
    <View onLayout={known === undefined ? (e) => setWidth(e.nativeEvent.layout.width) : undefined} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap: spacing.lg }}>
      {cell > 0 ? friends.map((f) => <FriendCell key={f.id} friend={f} width={cell} onPress={onPress} ink={ink} />) : null}
    </View>
  );
}

const FriendCell = memo(function FriendCell({ friend, width, onPress, ink }: { friend: GridFriend; width: number; onPress: (friend: GridFriend) => void; ink?: { name: string; muted: string } }) {
  const theme = useTheme();
  const { colors, typography, spacing } = theme;
  const bar = useInkCard();
  const reduce = useReducedMotion();
  const circle = Math.min(CIRCLE_MAX, width - spacing.sm);
  return (
    <PressableScale onPress={() => onPress(friend)} accessibilityRole="button"
      accessibilityLabel={friend.label ?? (friend.detail ? `${friend.name}, ${friend.detail}` : friend.name)}
      accessibilityState={friend.selected === undefined ? undefined : { selected: friend.selected }}
      style={{ width, alignItems: 'center', gap: spacing.xs }}>
      {/* Still, so a texture: the circle's shadow isn't re-blurred while the page moves. */}
      <Raster>
        <View style={{ opacity: friend.dim ? 0.55 : 1, padding: friend.selected ? RING - 1.5 : RING, borderRadius: circle / 2, backgroundColor: bar.bg, borderWidth: friend.selected ? 3 : 1.5, borderColor: friend.selected ? colors.primary : colors.gilt, boxShadow: theme.shadow(undefined, friend.selected ? 1.6 : 1) }}>
          <PortraitSticker portrait={portraitFor(friend.portrait, friend.name)} size={circle - RING * 2 - 3} />
          {friend.fresh ? (
            <View style={{ position: 'absolute', top: RING, right: RING, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.primary, borderWidth: 2, borderColor: bar.bg }} />
          ) : null}
          {friend.best && !friend.selected ? <Text style={{ position: 'absolute', bottom: -2, right: -2, fontSize: 16 }}>❤️</Text> : null}
        </View>
      </Raster>
      {/* Outside the texture so it can fade on and off. */}
      {friend.selected ? (
        <Animated.View entering={FadeIn.duration(reduce ? 1 : 160)} exiting={FadeOut.duration(120)}
          style={{ position: 'absolute', top: circle - CHECK + 4, left: (width + circle) / 2 - CHECK + 4, width: CHECK, height: CHECK, borderRadius: CHECK / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, borderWidth: 2, borderColor: bar.bg }}>
          <Ionicons name="checkmark" size={15} color={colors.onPrimary} />
        </Animated.View>
      ) : null}
      {/* Full width + centred: Android under-measures a shrink-wrapped label and cuts its last letter. The type's tail
          room on the right is matched on the left, or the name sits a little left of the portrait's middle. */}
      <Text numberOfLines={1} style={[typography.print, { paddingLeft: typography.print.paddingRight, color: ink?.name ?? colors.onDesk, alignSelf: 'stretch', textAlign: 'center', fontWeight: friend.fresh ? '700' : '400' }]}>
        {friend.name}
      </Text>
      {friend.detail ? (
        <Text numberOfLines={1} style={[typography.small, { paddingLeft: typography.small.paddingRight, color: friend.fresh ? colors.primary : ink?.muted ?? colors.onDeskMuted, alignSelf: 'stretch', textAlign: 'center', marginTop: -spacing.xs }]}>
          {friend.detail}
        </Text>
      ) : null}
    </PressableScale>
  );
});
