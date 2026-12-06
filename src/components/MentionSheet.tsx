import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, Text, View, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import type { Person } from '../data/sharingRepository';
import { tapHaptic } from '../lib/haptics';
import { toggleMention, type Mention } from '../lib/mentions';
import { useTheme, withAlpha } from '../theme';
import { PaperCard, Toggle } from './ListParts';
import { PersonSeal } from './PersonSeal';
import { sheetIn, sheetOut } from './transitions';

const CHIP_H = 56;
const CHIP_PAD = 5;
const CHIP_RADIUS = 10;

/**
 * A friend chip: a paper button. Picked, it stands raised off the card (a brighter sheet, a soft shadow under it,
 * a fine gilt rim); not picked, it lies flat with a quiet outline. Pressing sinks it a little.
 */
function useChipStyle() {
  const theme = useTheme();
  const { colors, spacing } = theme;
  return (raised: boolean, pressed: boolean): ViewStyle => ({
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: CHIP_PAD, paddingRight: spacing.sm,
    height: CHIP_H, borderRadius: CHIP_RADIUS,
    borderWidth: raised ? 1 : 1.5,
    borderColor: raised ? withAlpha(colors.gilt, 0.7) : withAlpha(colors.ink, 0.35),
    backgroundColor: raised ? colors.control : 'transparent',
    boxShadow: raised && !pressed ? theme.shadow(undefined, 0.6) : raised ? theme.shadow(undefined, 0.25) : undefined,
    transform: [{ translateY: raised && !pressed ? -1 : 0 }, { scale: pressed ? 0.97 : 1 }],
  });
}

/**
 * Who was with you, on the writing page: your friends as chips to tap (their portrait and name, inked once picked),
 * then for each one picked a switch to send them the page when you seal it. It arrives in your chat with them.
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
  const face = colors.panel;
  const chipStyle = useChipStyle();
  return (
    <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
      <PaperCard raster={false} style={{ padding: spacing.md, gap: spacing.md }}>
        <Text style={[typography.label, { color: ink }]}>Who was with you?</Text>
        {friends.length === 0 ? (
          <Text style={[typography.caption, { color: ink }]}>Add friends in Chat (My code / Scan), then you can mention them here.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, padding: spacing.md, paddingBottom: spacing.lg, alignItems: 'center' }}
            // Room all round (the scroller pulled out by as much) so a raised chip's shadow isn't cut off by the scroller.
            style={{ margin: -spacing.md, marginBottom: -spacing.lg }}>
            {friends.map((p) => {
              const on = mentions.some((m) => m.id === p.id);
              return (
                <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${p.name} was with you`}
                  onPress={() => {
                    tapHaptic();
                    const next = toggleMention(mentions, { id: p.id, name: p.name });
                    onChange(next);
                    if (!next.some((m) => m.id === p.id)) onNotify(notify.filter((id) => id !== p.id));
                  }}
                  // A boxy chip (the film frame is a rectangle, so a round pill end cut across it): the portrait sits
                  // inside the border with the same margin all round, the name centred beside it, and a tick in a
                  // fixed slot so picking someone doesn't change the chip's size.
                  style={({ pressed }) => chipStyle(on, pressed)}>
                  <PersonSeal name={p.name} portrait={p.portrait} size={CHIP_H - CHIP_PAD * 2 - 3} hole={on ? colors.control : face} />
                  <Text numberOfLines={1} style={[typography.print, { color: ink, paddingRight: 2, fontWeight: on ? '700' : '400' }]}>{`${p.name} `}</Text>
                  <View style={{ width: 18, alignItems: 'center' }}>
                    <Ionicons name={on ? 'checkmark' : 'add'} size={18} color={on ? colors.gilt : colors.inkMuted} />
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        {mentions.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="paper-plane-outline" size={18} color={ink} />
            <Text numberOfLines={1} style={[typography.print, { color: ink, flex: 1 }]}>{`Send ${m.name} this page`}</Text>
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
  const { typography, spacing, colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const ink = colors.ink;
  const chipStyle = useChipStyle();
  return (
    <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
      <PaperCard raster={false} style={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.sm }}>
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.sm, alignItems: 'center' }}>
          {people.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name} was with you`}
              onPress={() => {
                tapHaptic();
                onPick(p);
              }}
              style={({ pressed }) => [chipStyle(true, pressed), { paddingRight: spacing.md }]}>
              <PersonSeal name={p.name} portrait={p.portrait} size={CHIP_H - CHIP_PAD * 2 - 3} hole={colors.control} />
              <Text numberOfLines={1} style={[typography.print, { color: ink, paddingRight: 2 }]}>{`@${p.name} `}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </PaperCard>
    </Animated.View>
  );
}
