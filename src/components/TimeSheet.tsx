import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { tapHaptic } from '../lib/haptics';
import { useTheme, withAlpha, STATES } from '../theme';
import { Sheet, SheetActions } from './Sheet';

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
    <Sheet visible={visible} title={title} onClose={onClose} closeLabel="Cancel">
      {/* Built fresh each time it opens, so it starts from the saved time. */}
      <TimeCard hour={hour} minute={minute} onSet={onSet} onClose={onClose} />
    </Sheet>
  );
}

function TimeCard({ hour, minute, onSet, onClose }: { hour: number; minute: number; onSet: (hour: number, minute: number) => void; onClose: () => void }) {
  const { colors, typography } = useTheme();
  const [h, setH] = useState(hour % 12);
  const [m, setM] = useState(minute);
  const [pm, setPm] = useState(hour >= 12 ? 1 : 0);
  return (
    <>
              <View style={{ height: ROW * ROWS, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
                {/* The wine band the chosen row sits in. */}
                <View pointerEvents="none" style={{
                  position: 'absolute', left: 0, right: 0, top: ROW * 2, height: ROW, borderRadius: ROW / 2,
                  backgroundColor: withAlpha(colors.cardInk, STATES.chosenWash), borderWidth: 1.5, borderColor: withAlpha(colors.primary, 0.8),
                }} />
                <Wheel items={HOURS} index={h} onChange={setH} width={84} label="Hour" />
                <Text style={[typography.title, { color: colors.cardInk, width: 18, textAlign: 'center' }]}>:</Text>
                <Wheel items={MINUTES} index={m} onChange={setM} width={84} label="Minute" />
                <Wheel items={HALVES} index={pm} onChange={setPm} width={76} label="Morning or evening" small />
                {/* Rows fade out above and below, like a drum turning away. */}
                <View pointerEvents="none" style={[styles.fade, { top: 0, backgroundImage: `linear-gradient(180deg, ${colors.raised}, ${withAlpha(colors.raised, 0)})` }]} />
                <View pointerEvents="none" style={[styles.fade, { bottom: 0, backgroundImage: `linear-gradient(0deg, ${colors.raised}, ${withAlpha(colors.raised, 0)})` }]} />
              </View>
              <SheetActions onCancel={onClose} label="Set" icon="checkmark" onPress={() => onSet(h + pm * 12, m)} />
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
            color: i === at ? colors.cardInk : colors.cardMuted, opacity: i === at ? 1 : 0.55, alignSelf: 'stretch', textAlign: 'center',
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
