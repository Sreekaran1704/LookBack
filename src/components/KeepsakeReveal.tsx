import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useAllEntries } from '../hooks/useData';
import { parseLocalDate, type LocalDate } from '../lib/dates';
import { monthName } from '../lib/yearSpread';
import { keepsake, pieceForDay } from '../lib/keepsake';
import { ENAMELS, GOLD_LIGHT } from '../theme/keepsake';
import { useTheme, withAlpha } from '../theme';
import { PillButton } from './Buttons';
import { CharmDiary } from './Keepsake';
import { HAND_TAIL, Panel, useInkCard } from './Screen';
import { Confetti } from './scrapbook/Confetti';
import { sheetIn } from './transitions';

const CONFETTI = [...ENAMELS, GOLD_LIGHT];

/** Which day's piece to show arriving, if any. One at a time; set by `revealKeepsake`, read by the host. */
let pending: LocalDate | null = null;
const listeners = new Set<() => void>();

/** After today's page is saved for the first time: show the piece it earned arriving on this month's keepsake. */
export function revealKeepsake(date: LocalDate) {
  pending = date;
  listeners.forEach((l) => l());
}

/** Mounted once in the root layout: shows the reveal whenever `revealKeepsake` asks. */
export function KeepsakeRevealHost() {
  const [date, setDate] = useState<LocalDate | null>(null);
  useEffect(() => {
    const on = () => setDate(pending);
    listeners.add(on);
    return () => void listeners.delete(on);
  }, []);
  if (!date) return null;
  return <KeepsakeReveal date={date} onDone={() => { pending = null; setDate(null); }} />;
}

/**
 * The charm today's page earned, arriving: the month's charm diary drawn big, the new
 * charm dropping into its place with a flash of light and confetti, its name ("Day 3 · the moon"), how far the
 * month has got, and a hint at tomorrow's piece.
 */
function KeepsakeReveal({ date, onDone }: { date: LocalDate; onDone: () => void }) {
  const theme = useTheme();
  const bar = useInkCard();
  const { spacing, typography } = theme;
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const { data: entries = [] } = useAllEntries();
  const { year, month } = parseLocalDate(date);
  const piece = pieceForDay(date);
  const k = useMemo(() => {
    const dates = entries.map((e) => e.localDate);
    // The page was just saved: count it even if the store hasn't caught up yet.
    return keepsake(dates.includes(date) ? dates : [...dates, date], year, month, date);
  }, [entries, date, year, month]);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (reduceMotion) return;
    const t = setTimeout(() => setBurst(1), 1100);
    return () => clearTimeout(t);
  }, [reduceMotion]);

  const drawW = Math.min(230, width - spacing.gutter * 2 - spacing.xl * 2);
  const line = k.complete
    ? `Every day of ${monthName(month)} — every charm is on your diary!`
    : `${k.got} of ${k.pieces.length} charms${piece.next ? ` · tomorrow: ${piece.next}` : ''}`;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onDone}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.6) }]}>
        <Pressable accessibilityLabel="Close" onPress={onDone} style={StyleSheet.absoluteFill} />
        <View pointerEvents="box-none" style={[styles.center, { padding: spacing.gutter }]}>
          <Animated.View entering={sheetIn(reduceMotion)} style={{ alignSelf: 'stretch' }}>
            <Panel bar style={{ alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.lg }}>
              <Text style={[typography.stamp, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>
                {`${monthName(month).toUpperCase()}'S CHARMS`}
              </Text>
              <View style={{ paddingVertical: spacing.md }} accessible accessibilityLabel={`Day ${piece.day}: ${piece.name} added`}>
                <CharmDiary keepsake={k} width={drawW} pop={reduceMotion ? undefined : piece.day} popDelay={450} />
              </View>
              <Text style={[typography.heading, { color: bar.ink, alignSelf: 'stretch', textAlign: 'center' }]}>
                {`Day ${piece.day} · ${piece.name}`}
                {HAND_TAIL}
              </Text>
              <Text style={[typography.caption, { color: bar.muted, alignSelf: 'stretch', textAlign: 'center' }]}>{line}</Text>
              <View style={{ flexDirection: 'row', marginTop: spacing.md, alignSelf: 'stretch' }}>
                <PillButton label="Lovely" icon="heart" tone="dark" grow onPress={onDone} />
              </View>
            </Panel>
          </Animated.View>
        </View>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Confetti colors={CONFETTI} burstKey={burst} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
