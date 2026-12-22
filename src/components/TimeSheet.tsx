import { useRef, useState, type ComponentRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Modal } from './AppColumn';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { tapHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
import { PillButton } from './Buttons';
import { HAND_TAIL, Panel } from './Screen';
import { sheetIn } from './transitions';

/** One row of a wheel; five show at a time, the middle one chosen. */
const ROW = 52;
const ROWS = 5;
const HOURS = Array.from({ length: 12 }, (_, i) => String(i === 0 ? 12 : i));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const HALVES = ['am', 'pm'];

/**
 * Choosing a time the diary's way: a paper card with three wheels in the diary's numerals (hour, minute, am/pm), the
 * chosen row under a gilt band, and Cancel / Set, low on the screen. Stands in for the phone's own clock, which didn't match the app.
 */
export function TimeSheet({ visible, title = 'Letters arrive at', hour, minute, onSet, onClose }: {
  visible: boolean; title?: string; hour: number; minute: number; onSet: (hour: number, minute: number) => void; onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* Built fresh each time it opens, so it starts from the saved time. */}
      {visible ? <TimeCard title={title} hour={hour} minute={minute} onSet={onSet} onClose={onClose} /> : null}
    </Modal>
  );
}

function TimeCard({ title, hour, minute, onSet, onClose }: { title: string; hour: number; minute: number; onSet: (hour: number, minute: number) => void; onClose: () => void }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [h, setH] = useState(hour % 12);
  const [m, setM] = useState(minute);
  const [pm, setPm] = useState(hour >= 12 ? 1 : 0);
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.55) }]}>
        <Pressable accessibilityLabel="Cancel" onPress={onClose} style={StyleSheet.absoluteFill} />
        {/* Low on the screen, under the thumb (it sat in the middle). */}
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.lg }}>
          <Animated.View entering={sheetIn(reduceMotion)} style={{ alignSelf: 'stretch' }}>
            <Panel seed="time" style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
              <Text style={[typography.heading, { color: colors.ink, alignSelf: 'stretch', textAlign: 'center' }]}>
                {title}
                {HAND_TAIL}
              </Text>
              <View style={{ height: ROW * ROWS, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
                {/* The gilt band the chosen row sits in. */}
                <View pointerEvents="none" style={{
                  position: 'absolute', left: 0, right: 0, top: ROW * 2, height: ROW, borderRadius: ROW / 2,
                  backgroundColor: withAlpha(colors.giltBright, 0.16), borderWidth: 1.5, borderColor: withAlpha(colors.giltBright, 0.8),
                }} />
                <Wheel items={HOURS} index={h} onChange={setH} width={84} label="Hour" />
                <Text style={[typography.title, { color: colors.ink, width: 18, textAlign: 'center' }]}>:</Text>
                <Wheel items={MINUTES} index={m} onChange={setM} width={84} label="Minute" />
                <Wheel items={HALVES} index={pm} onChange={setPm} width={76} label="Morning or evening" small />
                {/* Rows fade out above and below, like a drum turning away. */}
                <View pointerEvents="none" style={[styles.fade, { top: 0, backgroundImage: `linear-gradient(180deg, ${colors.panel}, ${withAlpha(colors.panel, 0)})` }]} />
                <View pointerEvents="none" style={[styles.fade, { bottom: 0, backgroundImage: `linear-gradient(0deg, ${colors.panel}, ${withAlpha(colors.panel, 0)})` }]} />
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <PillButton label="Cancel" grow onPress={onClose} />
                <PillButton label="Set" icon="checkmark" tone="dark" grow onPress={() => onSet(h + pm * 12, m)} />
              </View>
            </Panel>
          </Animated.View>
        </View>
      </View>
    </>
  );
}

/** One wheel: rows that scroll and snap, the one in the middle chosen (a tick each time it changes). */
export function Wheel({ items, index, onChange, width, label, small }: {
  items: readonly string[]; index: number; onChange: (i: number) => void; width: number; label: string; small?: boolean;
}) {
  const { colors, typography } = useTheme();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [at, setAt] = useState(index);
  const pick = (i: number, scroll = false) => {
    if (scroll) ref.current?.scrollTo({ y: i * ROW, animated: true });
    setAt(i);
    onChange(i);
  };
  const rowAt = (e: NativeSyntheticEvent<NativeScrollEvent>) => Math.max(0, Math.min(items.length - 1, Math.round(e.nativeEvent.contentOffset.y / ROW)));
  return (
    <ScrollView
      ref={ref}
      // Opens on the saved row.
      onLayout={() => ref.current?.scrollTo({ y: index * ROW, animated: false })}
      style={{ width, height: ROW * ROWS, flexGrow: 0 }}
      contentContainerStyle={{ paddingVertical: ROW * 2 }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ROW}
      decelerationRate="fast"
      nestedScrollEnabled
      scrollEventThrottle={16}
      onScroll={(e) => {
        const i = rowAt(e);
        if (i !== at) {
          setAt(i);
          tapHaptic();
        }
      }}
      onMomentumScrollEnd={(e) => pick(rowAt(e))}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: items[at] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        pick(Math.max(0, Math.min(items.length - 1, at + (e.nativeEvent.actionName === 'increment' ? 1 : -1))), true);
      }}
    >
      {items.map((item, i) => (
        <Pressable key={item} onPress={() => pick(i, true)} style={{ height: ROW, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[small ? typography.heading : typography.title, {
            color: i === at ? colors.ink : colors.inkMuted, opacity: i === at ? 1 : 0.55, alignSelf: 'stretch', textAlign: 'center',
            fontSize: small ? 26 : 36, lineHeight: small ? 32 : 44,
          }]}>{`${item} `}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  fade: { position: 'absolute', left: 0, right: 0, height: ROW * 1.6 },
});
