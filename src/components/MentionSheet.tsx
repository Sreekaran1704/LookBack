import Ionicons from '@expo/vector-icons/Ionicons';
import { useId } from 'react';
import Svg, { Defs, Path, Text as SvgText, TextPath } from 'react-native-svg';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import type { Person } from '../data/sharingRepository';
import { tapHaptic } from '../lib/haptics';
import { toggleMention, type Mention } from '../lib/mentions';
import { useTheme, withAlpha } from '../theme';
import { PaperCard, Toggle } from './ListParts';
import { PressableScale } from './PressableScale';
import { PortraitSticker } from './scrapbook/FilmPortrait';
import { portraitFor } from '../lib/portrait';
import { sheetIn, sheetOut } from './transitions';

/** A friend's circle (its diameter), the ring of their name around its foot, and the check badge. */
const CIRCLE = 72;
const NAME_SIZE = 12;
const NAME_GAP = 5;
const BADGE = 22;
/** Names longer than this go on the arc as the first name only (the arc holds about this many letters). */
const ARC_LETTERS = 12;

/** The name as it goes round the circle: spaced capitals, the first name if the whole is too long for the arc. */
function arcName(name: string): string {
  const trimmed = name.trim();
  const short = trimmed.length > ARC_LETTERS ? trimmed.split(/\s+/)[0] ?? trimmed : trimmed;
  return (short.length > ARC_LETTERS ? `${short.slice(0, ARC_LETTERS - 1)}…` : short).toUpperCase();
}

/**
 * A friend as a round button, the way a phone's control centre shows its toggles: their portrait in a circle, their
 * name lettered round the foot of it. Picked: a gilt ring and a small check; not picked, a quiet outline.
 */
function FriendCircle({ person, on, onPress }: { person: Person; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { colors, typography } = theme;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const r = CIRCLE / 2 + NAME_GAP + NAME_SIZE * 0.78;
  const box = Math.ceil((r + NAME_SIZE * 0.4) * 2);
  const c = box / 2;
  const top = c - CIRCLE / 2;
  return (
    <PressableScale onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${person.name} was with you`}
      style={{ width: box, height: c + r + NAME_SIZE * 0.4 }}>
      {/* The name, on an arc just outside the circle's lower edge (left to right, so it reads upright). */}
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Defs>
          <Path id={`a${id}`} d={`M ${c - r} ${c} A ${r} ${r} 0 0 0 ${c + r} ${c}`} />
        </Defs>
        <SvgText fill={on ? colors.ink : colors.inkMuted} fontFamily={typography.label.fontFamily} fontSize={NAME_SIZE} letterSpacing={1.4} textAnchor="middle">
          <TextPath href={`#a${id}`} startOffset="50%">{arcName(person.name)}</TextPath>
        </SvgText>
      </Svg>
      <View style={{
        position: 'absolute', left: top, top, width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2,
        alignItems: 'center', justifyContent: 'center',
        borderWidth: on ? 2.5 : 1.5, borderColor: on ? colors.gilt : withAlpha(colors.ink, 0.28),
        backgroundColor: on ? colors.paperWhite : 'transparent', boxShadow: on ? theme.shadow(undefined, 0.6) : undefined,
      }}>
        <View style={{ opacity: on ? 1 : 0.82 }}>
          <PortraitSticker portrait={portraitFor(person.portrait, person.name)} size={CIRCLE - 10} />
        </View>
      </View>
      {on ? (
        <View style={{
          position: 'absolute', left: top + CIRCLE - BADGE + 2, top: top - 2, width: BADGE, height: BADGE, borderRadius: BADGE / 2,
          alignItems: 'center', justifyContent: 'center', backgroundColor: colors.gilt, borderWidth: 2, borderColor: colors.panel,
        }}>
          <Ionicons name="checkmark" size={13} color={colors.paperWhite} />
        </View>
      ) : null}
    </PressableScale>
  );
}

/**
 * Who was with you, on the writing page: your friends as round buttons (portrait in a circle, name around its foot);
 * under them, for each one picked, a switch to send them the page when you seal it. It arrives in your chat with them.
 */
export function MentionSheet({ friends, mentions, notify, onChange, onNotify }: {
  friends: readonly Person[];
  mentions: readonly Mention[];
  notify: readonly string[];
  onChange: (next: Mention[]) => void;
  onNotify: (next: string[]) => void;
}) {
  const { typography, spacing, colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const ink = colors.ink;
  return (
    <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
      <PaperCard raster={false} style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.sm }}>
        <Text style={[typography.label, { color: ink }]}>Who was with you?</Text>
        {friends.length === 0 ? (
          <Text style={[typography.caption, { color: ink }]}>Add friends in Chat first.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            // Pulled out to the card's edges so a circle's ring and shadow aren't cut off; the first circle still lines up
            // with the heading.
            style={{ marginHorizontal: -spacing.lg }} contentContainerStyle={{ gap: spacing.md, paddingHorizontal: spacing.lg - NAME_GAP, paddingTop: spacing.xs }}>
            {friends.map((p) => (
              <FriendCircle key={p.id} person={p} on={mentions.some((m) => m.id === p.id)} onPress={() => {
                tapHaptic();
                const next = toggleMention(mentions, { id: p.id, name: p.name });
                onChange(next);
                if (!next.some((m) => m.id === p.id)) onNotify(notify.filter((id) => id !== p.id));
              }} />
            ))}
          </ScrollView>
        )}
        {mentions.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: withAlpha(ink, 0.18) }}>
            <Ionicons name="paper-plane-outline" size={16} color={colors.inkMuted} />
            {/* flex: 1 (not shrink-wrapped): Android under-measures the type and would cut the last letter. */}
            <Text numberOfLines={1} style={[typography.caption, { color: ink, flex: 1 }]}>{`Send ${m.name} this page `}</Text>
            <Toggle value={notify.includes(m.id)} label={`Send ${m.name} this page when you seal it`}
              onChange={(next) => onNotify(next ? [...notify, m.id] : notify.filter((id) => id !== m.id))} />
          </View>
        ))}
      </PaperCard>
    </Animated.View>
  );
}

/**
 * While you type "@an" on the page: the friends it could be, in a strip just above the buttons (it rides up with the
 * keyboard). Tapping one writes their name in place of the @ and adds them to who was with you.
 */
export function MentionSuggest({ people, onPick }: { people: readonly Person[]; onPick: (p: Person) => void }) {
  const { spacing } = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
      <PaperCard raster={false} style={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.sm }}>
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingHorizontal: spacing.xs, alignItems: 'center' }}>
          {people.map((p) => (
            // The same round portrait with its name round the foot as the With sheet, so "@" looks like choosing there.
            <FriendCircle key={p.id} person={p} on={false} onPress={() => { tapHaptic(); onPick(p); }} />
          ))}
        </ScrollView>
      </PaperCard>
    </Animated.View>
  );
}
