import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Modal } from './AppColumn';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { monthGrid } from '../lib/calendar';
import { atDayTime, dayChoices, laterEnough, quickTimes, readTypedTime, AHEAD_MAX_DAYS } from '../lib/chat';
import { formatLocalDate, toLocalDate } from '../lib/dates';
import { selectHaptic } from '../lib/haptics';
import { useTheme, withAlpha } from '../theme';
import { Stitches, useBarPaper } from './PaperTabs';
import { Texture } from './scrapbook/Texture';
import { WALNUT_DARK } from '../theme/keepsake';
import { PressableScale } from './PressableScale';
import { sheetIn } from './transitions';

/** Today and tomorrow are tiles; any other day comes from the calendar (the Custom tile after them). */
const QUICK_DAYS = 2;
/** Every tile in the sheet (days, hour, minute, AM / PM) is this tall and a third of the row wide. */
const TILE_H = 66;
const TILE_GAP = 10;
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Schedule a message (redesigned 2026-12-14, the clock face removed at the user's word): a sheet at the foot like
 * Delivery, on bar paper. The chosen moment in gold; day tiles for Today and Tomorrow, then "Custom" for a calendar a
 * year ahead; the time typed into an hour and a minute box with am | pm, or one tap on a quick time (9 am, noon, 6 pm,
 * 9 pm; those gone today are faint). Cancel | Continue at the foot; Continue only moves on (to how it's delivered),
 * nothing is sent from here. While typing, the sheet rides up with the number pad.
 * `initial`: open on a moment chosen before ("Change date or time").
 */
export function ScheduleSheet({ visible, initial, onSet, onClose }: { visible: boolean; initial?: Date | null; onSet: (at: Date) => void; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {visible ? <ScheduleCard initial={initial ?? null} onSet={onSet} onClose={onClose} /> : null}
    </Modal>
  );
}

function ScheduleCard({ initial, onSet, onClose }: { initial: Date | null; onSet: (at: Date) => void; onClose: () => void }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const bar = useBarPaper();
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  // Starts an hour from now, on the hour (or on the moment chosen before).
  const [start] = useState(() => {
    const now = new Date();
    const days = dayChoices(now, QUICK_DAYS).map((d) => d.day);
    const next = initial ?? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0);
    const quick = days.findIndex((d) => toLocalDate(d) === toLocalDate(next));
    const custom = quick >= 0 ? null : new Date(next.getFullYear(), next.getMonth(), next.getDate());
    return { now, days, first: quick >= 0 ? quick : days.length, custom, minutes: next.getHours() * 60 + next.getMinutes() };
  });
  /** A day picked on the calendar (added as a tile after Tomorrow). */
  const [custom, setCustom] = useState<Date | null>(start.custom);
  const days = custom ? [...start.days, custom] : start.days;
  const [dayIndex, setDayIndex] = useState(start.first);
  const [minutes, setMinutes] = useState(start.minutes % 720);
  const [pm, setPm] = useState(start.minutes >= 720);
  const [calendar, setCalendar] = useState(false);

  const day = days[Math.min(dayIndex, days.length - 1)]!;
  const at = atDayTime(day, Math.floor(minutes / 60) + (pm ? 12 : 0), minutes % 60);
  /** A time box holds something out of range: the moment isn't real yet. */
  const [badTime, setBadTime] = useState(false);
  /** Bumped by a quick time: the boxes start over on it (dropping anything mistyped). */
  const [boxesKey, setBoxesKey] = useState(0);
  const later = laterEnough(at, new Date());
  const ok = later && !badTime;
  const today = toLocalDate(start.now);
  const dayWord = toLocalDate(day) === today ? 'Today'
    : toLocalDate(day) === toLocalDate(start.days[1]!) ? 'Tomorrow'
      : `${day.toLocaleDateString('en-GB', { weekday: 'short' })} ${day.getDate()} ${day.toLocaleDateString('en-GB', { month: 'short' })}${day.getFullYear() !== start.now.getFullYear() ? ` ${day.getFullYear()}` : ''}`;
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  const pickCustom = (date: Date) => {
    setCalendar(false);
    selectHaptic();
    const quick = start.days.findIndex((d) => toLocalDate(d) === toLocalDate(date));
    setCustom(quick >= 0 ? null : date);
    setDayIndex(quick >= 0 ? quick : start.days.length);
  };
  const chosenMinutes = minutes + (pm ? 720 : 0);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.55) }]}>
      <Pressable accessibilityLabel="Keep writing" onPress={onClose} style={StyleSheet.absoluteFill} />
      {/* The keyboard's room is KeyboardAvoidingView's own paddingBottom (it overwrites one given to it), so the gap above
          the gesture bar is on the view inside. */}
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1 }}>
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.lg }}>
        <Animated.View entering={sheetIn(reduceMotion)} style={{
          padding: spacing.lg, gap: spacing.md, borderRadius: 22, backgroundColor: bar.bg,
          borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.gilt, 0.6), boxShadow: theme.shadow(undefined, 3),
        }}>
          <Text accessibilityRole="header" style={[typography.label, { color: bar.muted, letterSpacing: 2, fontSize: 13 }]}>SCHEDULE MESSAGE</Text>
          <Text accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[typography.title, {
            color: ok ? colors.giltBright : bar.muted, fontSize: 26, lineHeight: 32, alignSelf: 'stretch',
          }]}>
            {`${dayWord} · ${badTime ? '–:–' : time} `}
          </Text>

          <View style={{ flexDirection: 'row', gap: TILE_GAP }}>
            {days.map((d, i) => (
              <DayTile key={toLocalDate(d)} day={d} label={i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : null} chosen={i === dayIndex}
                onPress={() => { setDayIndex(i); setCalendar(false); selectHaptic(); }} />
            ))}
            <PressableScale onPress={() => setCalendar((v) => !v)} accessibilityRole="button" accessibilityLabel="Pick a custom date" accessibilityState={{ expanded: calendar }} style={{ flex: 1 }}>
              <View style={[tileStyle(theme, calendar), { borderStyle: calendar ? 'solid' : 'dashed', borderColor: calendar ? colors.giltBright : withAlpha(theme.card.gilt, 0.8) }]}>
                <Ionicons name="calendar-outline" size={20} color={theme.card.gilt} />
                <Text style={[typography.caption, { color: theme.card.inkMuted, fontSize: 13, lineHeight: 16 }]}>Custom</Text>
              </View>
            </PressableScale>
          </View>

          {calendar ? (
            <MonthPicker today={start.now} chosen={day} onPick={pickCustom} />
          ) : (
            <>
              <TimeBoxes key={boxesKey} minutes={minutes} onMinutes={setMinutes} pm={pm} onPm={setPm} onBad={setBadTime} />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {quickTimes(day, new Date()).map((q) => {
                  const on = q.minutes === chosenMinutes;
                  return (
                    <PressableScale key={q.minutes} disabled={!q.open} haptic={false} style={{ flex: 1 }}
                      onPress={() => { setMinutes(q.minutes % 720); setPm(q.minutes >= 720); setBadTime(false); setBoxesKey((k) => k + 1); selectHaptic(); }}
                      accessibilityRole="button" accessibilityState={{ selected: on, disabled: !q.open }}>
                      <View style={{ height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
                        borderWidth: on ? 1.5 : StyleSheet.hairlineWidth * 2, borderColor: on ? colors.giltBright : withAlpha(colors.gilt, 0.35),
                        backgroundColor: on ? withAlpha(colors.gilt, 0.16) : 'transparent', opacity: q.open ? 1 : 0.35 }}>
                        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[typography.print, { color: on ? bar.ink : bar.muted, fontSize: 14, lineHeight: 18, fontVariant: ['lining-nums'], alignSelf: 'stretch', textAlign: 'center' }]}>
                          {q.at.toLocaleTimeString([], { hour: 'numeric', minute: q.minutes % 60 ? '2-digit' : undefined })}
                        </Text>
                      </View>
                    </PressableScale>
                  );
                })}
              </View>
            </>
          )}

          <SheetActions onCancel={onClose} label={badTime ? 'Fix the time' : ok ? 'Continue' : 'Pick a later time'} icon={ok ? 'arrow-forward' : undefined} disabled={!ok}
            onPress={() => { if (!badTime && laterEnough(at, new Date())) onSet(at); }} />
        </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/**
 * The foot of a bar-paper sheet, made like the rest of the app: Cancel a stitched bar-paper capsule (like Chat's Search /
 * Add friend), the action a filled gilt capsule with white words (like Give's Send). Equal halves.
 */
export function SheetActions({ onCancel, label, icon, onPress, disabled }: { onCancel: () => void; label: string; icon?: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void; disabled?: boolean }) {
  const theme = useTheme();
  const { colors, typography, control, spacing, sizes } = theme;
  const bar = useBarPaper();
  const h = control.height + 4;
  const text = [typography.label, { fontSize: 17, lineHeight: 22, textAlign: 'center' as const }];
  return (
    <View style={{ flexDirection: 'row', gap: TILE_GAP, marginTop: spacing.xs }}>
      <PressableScale onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel" style={{ flex: 1 }}>
        <View style={{ height: h, borderRadius: h / 2, backgroundColor: bar.bg, alignItems: 'center', justifyContent: 'center', boxShadow: theme.shadow(undefined, 1.6) }}>
          <Texture kind="paper" opacity={bar.texture} radius={h / 2} />
          <Stitches radius={h / 2} />
          <Text style={[text, { color: bar.ink }]}>{'Cancel '}</Text>
        </View>
      </PressableScale>
      <PressableScale love onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1 }}>
        <View style={{ height: h, borderRadius: h / 2, flexDirection: 'row', gap: spacing.xs, alignItems: 'center', justifyContent: 'center',
          backgroundColor: disabled ? withAlpha(bar.ink, 0.1) : theme.couple?.accent ?? colors.gilt, boxShadow: disabled ? undefined : theme.shadow(undefined, 1.6) }}>
          {/* Dark walnut ink on the gold (white on gold was too faint: 2026-12-15 review). */}
          {/* In couple view: the rose accent with its own lettering. */}
          {icon ? <Ionicons name={icon} size={sizes.iconSmall + 2} color={disabled ? bar.muted : theme.couple?.onAccent ?? WALNUT_DARK} /> : null}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[text, { color: disabled ? bar.muted : theme.couple?.onAccent ?? WALNUT_DARK, flexShrink: 1 }]}>{`${label} `}</Text>
        </View>
      </PressableScale>
    </View>
  );
}

function tileStyle(theme: ReturnType<typeof useTheme>, chosen: boolean) {
  return {
    height: TILE_H, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2,
    backgroundColor: theme.card.face, borderWidth: chosen ? 2 : 1,
    borderColor: chosen ? theme.colors.giltBright : withAlpha(theme.card.gilt, 0.35),
  } as const;
}

/** A day tile: Today / Tomorrow (or a calendar day's month) over its number, leather and gilt. */
function DayTile({ day, label, chosen, onPress }: { day: Date; label: string | null; chosen: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { typography } = theme;
  return (
    <PressableScale onPress={onPress} haptic={false} accessibilityRole="button" accessibilityState={{ selected: chosen }} style={{ flex: 1 }}
      accessibilityLabel={label ?? day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
      <View style={tileStyle(theme, chosen)}>
        <Text style={[typography.caption, { color: chosen ? theme.card.gilt : theme.card.inkMuted, fontSize: 13, lineHeight: 16 }]}>
          {label ?? day.toLocaleDateString('en-GB', { month: 'short' })}
        </Text>
        <Text style={[typography.title, { color: theme.card.ink, fontSize: 22, lineHeight: 26 }]}>{`${day.getDate()} `}</Text>
      </View>
    </PressableScale>
  );
}

/**
 * The time typed: an hour box and a minute box (number pad), then am / pm. What's typed moves the dial's hand as soon as
 * it's a real time; the dial moves what's shown here. A box being typed in keeps its own text until you leave it.
 */
function TimeBoxes({ minutes, onMinutes, pm, onPm, onBad }: {
  minutes: number; onMinutes: (m: number) => void; pm: boolean; onPm: (pm: boolean) => void;
  /** Whether a box holds something out of range (Continue waits until it's fixed). */
  onBad: (bad: boolean) => void;
}) {
  const theme = useTheme();
  const { colors, typography } = theme;
  const [hourText, setHourText] = useState<string | null>(null);
  const [minuteText, setMinuteText] = useState<string | null>(null);
  const hourBad = hourText !== null && readTypedTime(hourText, 'hour') === 'invalid';
  const minuteBad = minuteText !== null && readTypedTime(minuteText, 'minute') === 'invalid';
  const hour = Math.floor(minutes / 60) || 12;
  const minute = minutes % 60;
  // The number sits in a tile like the days' (caption over it); the tile's ring lights while you type in it.
  const box = {
    alignSelf: 'stretch', height: 34, textAlign: 'center', color: theme.card.ink, padding: 0, fontSize: 26, lineHeight: 32, fontVariant: ['lining-nums'],
  } as const;
  const typedHour = (t: string) => {
    const digits = t.replace(/\D/g, '').slice(0, 2);
    setHourText(digits);
    const h = readTypedTime(digits, 'hour');
    onBad(h === 'invalid' || minuteBad);
    if (typeof h === 'number') onMinutes((h % 12) * 60 + minute);
  };
  const typedMinute = (t: string) => {
    const digits = t.replace(/\D/g, '').slice(0, 2);
    setMinuteText(digits);
    const m = readTypedTime(digits, 'minute');
    onBad(m === 'invalid' || hourBad);
    if (typeof m === 'number') onMinutes((hour % 12) * 60 + m);
  };
  // Leaving a box: an empty one shows the time again; an out-of-range one stays as typed and marked.
  const leftHour = () => { if (!hourBad) setHourText(null); };
  const leftMinute = () => { if (!minuteBad) setMinuteText(null); };
  const badRing = { borderColor: colors.warn, borderWidth: 2 };
  const badCaption = { color: colors.warn };
  const caption = [typography.caption, { color: theme.card.inkMuted, fontSize: 13, lineHeight: 16 }];
  return (
    <View style={{ flexDirection: 'row', gap: TILE_GAP }}>
      <View style={[tileStyle(theme, hourText !== null), { flex: 1, gap: 0 }, hourBad ? badRing : null]}>
        <Text style={[caption, hourBad ? badCaption : null]}>{hourBad ? '1 to 12' : 'Hour'}</Text>
        <TextInput value={hourText ?? String(hour)} onChangeText={typedHour} onBlur={leftHour} onFocus={() => { if (!hourBad) setHourText(''); }}
          keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel={hourBad ? 'Hour, must be 1 to 12' : 'Hour'} style={[typography.title, box, hourBad ? badCaption : null]} />
      </View>
      <View style={[tileStyle(theme, minuteText !== null), { flex: 1, gap: 0 }, minuteBad ? badRing : null]}>
        <Text style={[caption, minuteBad ? badCaption : null]}>{minuteBad ? '0 to 59' : 'Minute'}</Text>
        <TextInput value={minuteText ?? String(minute).padStart(2, '0')} onChangeText={typedMinute} onBlur={leftMinute} onFocus={() => { if (!minuteBad) setMinuteText(''); }}
          keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel={minuteBad ? 'Minute, must be 0 to 59' : 'Minute'} style={[typography.title, box, minuteBad ? badCaption : null]} />
      </View>
      {/* AM over PM in one tile the same size as the rest. */}
      <View style={[tileStyle(theme, false), { flex: 1, padding: 4, gap: 4, justifyContent: 'space-between' }]}>
        {(['AM', 'PM'] as const).map((half) => {
          const on = (half === 'PM') === pm;
          return (
            <PressableScale key={half} onPress={() => { onPm(half === 'PM'); selectHaptic(); }} haptic={false} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, alignSelf: 'stretch' }}>
              {/* The chosen half is filled gold with dark ink; the other is only faint print (a soft wash read as unclear). */}
              <View style={{ flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.gilt : 'transparent' }}>
                <Text style={[typography.label, { color: on ? WALNUT_DARK : withAlpha(theme.card.inkMuted, 0.75), fontSize: 14, lineHeight: 18, letterSpacing: 1 }]}>{half}</Text>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** Any day up to a year ahead: a month at a time, past days and those beyond a year faint. */
function MonthPicker({ today, chosen, onPick }: { today: Date; chosen: Date; onPick: (day: Date) => void }) {
  const theme = useTheme();
  const { typography, colors, spacing } = theme;
  const bar = useBarPaper();
  const [shown, setShown] = useState({ year: chosen.getFullYear(), month: chosen.getMonth() + 1 });
  const first = toLocalDate(today);
  const lastDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + AHEAD_MAX_DAYS - 1);
  const last = toLocalDate(lastDay);
  const chosenKey = toLocalDate(chosen);
  const step = (by: number) => setShown(({ year, month }) => {
    const m = month - 1 + by;
    return { year: year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 + 1 };
  });
  const thisMonth = formatLocalDate({ year: shown.year, month: shown.month, day: 1 });
  const canBack = thisMonth > formatLocalDate({ year: today.getFullYear(), month: today.getMonth() + 1, day: 1 });
  const canOn = thisMonth < formatLocalDate({ year: lastDay.getFullYear(), month: lastDay.getMonth() + 1, day: 1 });
  const cell = 36;
  return (
    <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <PressableScale onPress={() => canBack && step(-1)} disabled={!canBack} accessibilityLabel="Previous month">
          <Ionicons name="chevron-back" size={22} color={canBack ? colors.giltBright : withAlpha(bar.muted, 0.4)} style={{ padding: 6 }} />
        </PressableScale>
        <Text style={[typography.heading, { flex: 1, textAlign: 'center', color: bar.ink }]}>{`${MONTHS[shown.month - 1]} ${shown.year} `}</Text>
        <PressableScale onPress={() => canOn && step(1)} disabled={!canOn} accessibilityLabel="Next month">
          <Ionicons name="chevron-forward" size={22} color={canOn ? colors.giltBright : withAlpha(bar.muted, 0.4)} style={{ padding: 6 }} />
        </PressableScale>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {WEEKDAYS.map((w, i) => <Text key={i} style={[typography.caption, { width: cell, textAlign: 'center', color: bar.muted, fontSize: 12 }]}>{w}</Text>)}
      </View>
      {/* Always six weeks, so the card keeps its size from month to month (a shorter month left it jumping). */}
      {[...monthGrid(shown.year, shown.month, 0), ...Array.from({ length: 6 }, () => null)].slice(0, 6).map((week, wi) => !week ? (
        <View key={wi} style={{ height: cell }} />
      ) : (
        <View key={wi} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {week.map((d) => {
            const open = d.inMonth && d.date >= first && d.date <= last;
            const on = d.date === chosenKey && d.inMonth;
            return (
              <PressableScale key={d.date} disabled={!open} onPress={() => onPick(new Date(Number(d.date.slice(0, 4)), Number(d.date.slice(5, 7)) - 1, d.day))}
                accessibilityLabel={d.date} accessibilityState={{ disabled: !open, selected: on }}>
                <View style={{ width: cell, height: cell, borderRadius: cell / 2, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: on ? theme.card.face : 'transparent', borderWidth: on ? 1.5 : 0, borderColor: colors.giltBright }}>
                  <Text style={[typography.print, { fontVariant: ['lining-nums'], color: !d.inMonth ? 'transparent' : on ? theme.card.ink : open ? bar.ink : withAlpha(bar.muted, 0.35) }]}>
                    {d.inMonth ? d.day : ''}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}
