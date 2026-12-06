import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useAllEntries } from '../hooks/useData';
import { parseLocalDate, type LocalDate } from '../lib/dates';
import { keepsakeHome, monthlyKeepsake, ordinal } from '../lib/memoryKeepsakes';
import { monthName } from '../lib/yearSpread';
import { ENAMELS, GOLD, GOLD_LIGHT } from '../theme/keepsake';
import { useTheme } from '../theme';
import { PillButton } from './Buttons';
import { MemoryKeepsake } from './MemoryKeepsake';
import { HAND_TAIL, Panel, useInkCard } from './Screen';
import { Confetti } from './scrapbook/Confetti';
import { sheetIn } from './transitions';

const listeners = new Set<(date: LocalDate) => void>();
const CONFETTI = [GOLD_LIGHT, GOLD, ...ENAMELS.slice(0, 3)];

/** After a new page is saved: show the part it set on this month's keepsake. */
export function revealKeepsake(date: LocalDate) {
  listeners.forEach((listener) => listener(date));
}

/** Mounted once in the root layout: shows the reveal whenever `revealKeepsake` asks. */
export function KeepsakeRevealHost() {
  const [date, setDate] = useState<LocalDate | null>(null);
  useEffect(() => {
    listeners.add(setDate);
    return () => {
      listeners.delete(setDate);
    };
  }, []);
  if (!date) return null;
  return <KeepsakeReveal date={date} onDone={() => setDate(null)} />;
}

/**
 * The part today's page set: this month's keepsake drawn big with the new stud / hour mark / pearl dropping into its
 * place with a glint ("The 5th gilt stud is set"), how far it has got, and, on the day it's finished, confetti and
 * where it will live.
 */
function KeepsakeReveal({ date, onDone }: { date: LocalDate; onDone: () => void }) {
  const { spacing, typography, colors } = useTheme();
  const bar = useInkCard();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const { data: entries } = useAllEntries();
  const { year, month, day } = parseLocalDate(date);
  // The page was just saved: count it even if the store hasn't caught up yet.
  const dates = (entries ?? []).map((entry) => entry.localDate);
  const item = monthlyKeepsake(dates.includes(date) ? dates : [...dates, date], year, month, date);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (reduceMotion || !item.earned) return;
    const t = setTimeout(() => setBurst(1), 1300);
    return () => clearTimeout(t);
  }, [reduceMotion, item.earned]);
  const size = Math.min(220, width - spacing.gutter * 2 - spacing.xxl * 2);
  const left = item.goal - day;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onDone}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}>
        <Pressable accessibilityLabel="Close" onPress={onDone} style={StyleSheet.absoluteFill} />
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'center', padding: spacing.gutter }}>
          <Animated.View entering={sheetIn(reduceMotion)}>
            <Panel bar style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg }}>
              <Text style={[typography.stamp, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>
                {`${monthName(month).toUpperCase()}'S ${item.title.toUpperCase()}`}
              </Text>
              <View style={{ paddingVertical: spacing.md }} accessible accessibilityLabel={`The ${ordinal(day)} ${item.part} is set`}>
                <MemoryKeepsake item={item} size={size} fresh={reduceMotion ? undefined : day} />
              </View>
              <Text style={[typography.heading, { color: bar.ink, alignSelf: 'stretch', textAlign: 'center' }]}>
                {item.earned ? `Finished, every day of ${monthName(month)}` : `The ${ordinal(day)} ${item.part} is set`}
                {HAND_TAIL}
              </Text>
              <Text style={[typography.caption, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>
                {item.earned
                  ? `It goes ${keepsakeHome(item)}. `
                  : `${item.progress} of ${item.goal}${left > 0 ? ` · ${left} ${left === 1 ? 'day' : 'days'} left this month` : ''} `}
              </Text>
              <View style={{ alignSelf: 'stretch', marginTop: spacing.sm }}>
                <PillButton label="Lovely" icon="checkmark" tone="dark" onPress={onDone} large />
              </View>
            </Panel>
          </Animated.View>
        </View>
        {item.earned ? <Confetti colors={CONFETTI} burstKey={burst} /> : null}
      </View>
    </Modal>
  );
}
