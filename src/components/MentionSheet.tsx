import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import type { Person } from '../data/sharingRepository';
import { tapHaptic } from '../lib/haptics';
import { toggleMention, type Mention } from '../lib/mentions';
import { useTheme } from '../theme';
import { PaperCard, Toggle } from './ListParts';
import { PersonSeal } from './PersonSeal';
import { sheetIn, sheetOut } from './transitions';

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
  return (
    <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm }}>
      <PaperCard raster={false} style={{ padding: spacing.md, gap: spacing.md }}>
        <Text style={[typography.label, { color: ink }]}>Who was with you?</Text>
        {friends.length === 0 ? (
          <Text style={[typography.caption, { color: ink }]}>Add friends in Chat (My code / Scan), then you can mention them here.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.sm }}>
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
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: 4, paddingRight: spacing.md, height: 48, borderRadius: 24, borderWidth: 2, borderColor: ink, backgroundColor: on ? ink : 'transparent' }}>
                  <PersonSeal name={p.name} portrait={p.portrait} size={38} hole={on ? ink : face} />
                  <Text numberOfLines={1} style={[typography.print, { color: on ? face : ink }]}>{p.name}</Text>
                  {on ? <Ionicons name="checkmark" size={16} color={face} /> : null}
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
