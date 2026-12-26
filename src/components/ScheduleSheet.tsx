import { Sheet, SheetActions } from './Sheet';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { atDayTime, dayChoices, laterEnough, quickTimes, readTypedTime, AHEAD_MAX_DAYS } from '../lib/chat';
import { atLocalTime, toLocalDate } from '../lib/dates';
import { selectHaptic } from '../lib/haptics';
import { STATES, useTheme, withAlpha } from '../theme';
import { useBarPaper } from './PaperTabs';
import { MonthPicker } from './MonthPicker';
import { PressableScale } from './PressableScale';

/** Today and tomorrow are tiles; any other day comes from the calendar (the Custom tile after them). */
const QUICK_DAYS = 2;
/** Every tile in the sheet (days, hour, minute, AM / PM) is this tall and a third of the row wide. */
const TILE_H = 66;
const TILE_GAP = 10;

/**
 * Schedule a message (redesigned 2026-12-14, the clock face removed at the user's word): a sheet at the foot like
 * Delivery, on bar paper. The chosen moment in gold; day tiles for Today and Tomorrow, then "Custom" for a calendar a
 * year ahead; the time typed into an hour and a minute box with am | pm, or one tap on a quick time (9 am, noon, 6 pm,
 * 9 pm; those gone today aren't offered). Cancel | Continue at the foot; Continue only moves on (to how it's delivered),
 * nothing is sent from here. While typing, the sheet rides up with the number pad.
 * `initial`: open on a moment chosen before ("Change date or time").
 */
export function ScheduleSheet({ visible, initial, onSet, onClose }: { visible: boolean; initial?: Date | null; onSet: (at: Date) => void; onClose: () => void }) {
  return (
    <Sheet visible={visible} title="Send it when?" onClose={onClose} closeLabel="Keep writing">
      <ScheduleCard initial={initial ?? null} onSet={onSet} onClose={onClose} />
    </Sheet>
  );
}

function ScheduleCard({ initial, onSet, onClose }: { initial: Date | null; onSet: (at: Date) => void; onClose: () => void }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const bar = useBarPaper();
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
    <>
          <Text accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[typography.heading, {
            color: ok ? colors.giltBright : bar.muted, alignSelf: 'stretch',
          }]}>
            {`${dayWord} · ${badTime ? '–:–' : time} `}
          </Text>

          <View style={{ flexDirection: 'row', gap: TILE_GAP }}>
            {days.map((d, i) => (
              <DayTile key={toLocalDate(d)} day={d} label={i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : null} chosen={!calendar && i === dayIndex}
                onPress={() => { setDayIndex(i); setCalendar(false); selectHaptic(); }} />
            ))}
            <PressableScale onPress={() => setCalendar((v) => !v)} accessibilityRole="button" accessibilityLabel="Pick a custom date" accessibilityState={{ expanded: calendar }} style={{ flex: 1 }}>
              <View style={[tileStyle(theme, calendar), { borderStyle: calendar ? 'solid' : 'dashed', borderColor: calendar ? theme.colors.primary : withAlpha(theme.colors.gilt, 0.8) }]}>
                <Ionicons name="calendar-outline" size={20} color={theme.colors.cardInk} />
                <Text style={[typography.fine, { color: theme.colors.cardMuted }]}>Custom</Text>
              </View>
            </PressableScale>
          </View>

          {calendar ? (
            <MonthPicker first={today} last={toLocalDate(new Date(start.now.getFullYear(), start.now.getMonth(), start.now.getDate() + AHEAD_MAX_DAYS - 1))} chosen={toLocalDate(day)} onPick={(d) => pickCustom(atLocalTime(d))} />
          ) : (
            <>
              <TimeBoxes key={boxesKey} minutes={minutes} onMinutes={setMinutes} pm={pm} onPm={setPm} onBad={setBadTime} />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {quickTimes(day, new Date()).filter((q) => q.open).map((q) => {
                  const on = q.minutes === chosenMinutes;
                  return (
                    <PressableScale key={q.minutes} haptic={false} style={{ flex: 1, maxWidth: '32%' }}
                      onPress={() => { setMinutes(q.minutes % 720); setPm(q.minutes >= 720); setBadTime(false); setBoxesKey((k) => k + 1); selectHaptic(); }}
                      accessibilityRole="button" accessibilityState={{ selected: on }}>
                      <View style={{ height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
                        borderWidth: on ? 1.5 : StyleSheet.hairlineWidth * 2, borderColor: on ? colors.primary : withAlpha(colors.gilt, 0.35),
                        backgroundColor: on ? withAlpha(colors.cardInk, STATES.chosenWash) : 'transparent' }}>
                        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[typography.fine, { color: on ? bar.ink : bar.muted, fontVariant: ['lining-nums'], alignSelf: 'stretch', textAlign: 'center' }]}>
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
    </>
  );
}

function tileStyle(theme: ReturnType<typeof useTheme>, chosen: boolean) {
  return {
    height: TILE_H, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2,
    backgroundColor: theme.colors.panel, borderWidth: chosen ? 2 : 1,
    borderColor: chosen ? theme.colors.primary : withAlpha(theme.colors.gilt, 0.35),
  } as const;
}

/** A day tile: Today / Tomorrow (or a calendar day's month) over its number; the chosen one has the accent's edge. */
function DayTile({ day, label, chosen, onPress }: { day: Date; label: string | null; chosen: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { typography } = theme;
  return (
    <PressableScale onPress={onPress} haptic={false} accessibilityRole="button" accessibilityState={{ selected: chosen }} style={{ flex: 1 }}
      accessibilityLabel={label ?? day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
      <View style={tileStyle(theme, chosen)}>
        <Text style={[typography.fine, { color: chosen ? theme.colors.cardInk : theme.colors.cardMuted }]}>
          {label ?? day.toLocaleDateString('en-GB', { month: 'short' })}
        </Text>
        <Text style={[typography.cardTitle, { color: theme.colors.cardInk }]}>{`${day.getDate()} `}</Text>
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
    alignSelf: 'stretch', height: 34, textAlign: 'center', color: theme.colors.cardInk, padding: 0, fontVariant: ['lining-nums'],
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
  const caption = [typography.fine, { color: theme.colors.cardMuted }];
  return (
    <View style={{ flexDirection: 'row', gap: TILE_GAP }}>
      <View style={[tileStyle(theme, hourText !== null), { flex: 1, gap: 0 }, hourBad ? badRing : null]}>
        <Text style={[caption, hourBad ? badCaption : null]}>{hourBad ? '1 to 12' : 'Hour'}</Text>
        <TextInput value={hourText ?? String(hour)} onChangeText={typedHour} onBlur={leftHour} onFocus={() => { if (!hourBad) setHourText(''); }}
          keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel={hourBad ? 'Hour, must be 1 to 12' : 'Hour'} style={[typography.heading, box, hourBad ? badCaption : null]} />
      </View>
      <View style={[tileStyle(theme, minuteText !== null), { flex: 1, gap: 0 }, minuteBad ? badRing : null]}>
        <Text style={[caption, minuteBad ? badCaption : null]}>{minuteBad ? '0 to 59' : 'Minute'}</Text>
        <TextInput value={minuteText ?? String(minute).padStart(2, '0')} onChangeText={typedMinute} onBlur={leftMinute} onFocus={() => { if (!minuteBad) setMinuteText(''); }}
          keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel={minuteBad ? 'Minute, must be 0 to 59' : 'Minute'} style={[typography.heading, box, minuteBad ? badCaption : null]} />
      </View>
      {/* AM over PM in one tile the same size as the rest. */}
      <View style={[tileStyle(theme, false), { flex: 1, padding: 4, gap: 4, justifyContent: 'space-between' }]}>
        {(['AM', 'PM'] as const).map((half) => {
          const on = (half === 'PM') === pm;
          return (
            <PressableScale key={half} onPress={() => { onPm(half === 'PM'); selectHaptic(); }} haptic={false} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, alignSelf: 'stretch' }}>
              {/* The chosen half is filled; the other is only faint print (a soft wash read as unclear). */}
              <View style={{ flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.fill : 'transparent', ...(on ? theme.lit() : null) }}>
                <Text style={[typography.labelSmall, { color: on ? colors.onFill : withAlpha(theme.colors.cardMuted, 0.75), letterSpacing: 1 }]}>{half}</Text>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}
