import Ionicons from '@expo/vector-icons/Ionicons';
import { tellProblem } from './Notice';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { DEFAULT_REMINDER, DEFAULT_WRITING_REMINDER, settingsRepository } from '../data';
import { useAllEntries, useReminderSettings, useToday, useWritingReminderSettings } from '../hooks/useData';
import { suggestReminderTime, usualWritingTime } from '../lib/writingTime';
import { ConfirmSheet } from './ConfirmSheet';
import { hasPermission, requestPermission } from '../notifications/scheduler';
import { useTheme } from '../theme';
import { Fold } from './Fold';
import { ListGroup, ListRow, RowLine } from './ListParts';
import { useTrouble } from '../dev/trouble';
import { PressableScale } from './PressableScale';
import { ProblemLine } from './ProblemLine';
import { TimeSheet } from './TimeSheet';

/** The Reminders on Settings. */

function formatTime(hour: number, minute: number): string {
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** One of the two times: the whole row opens the clock, and the time stands out by its size as well as the accent (on Pearl by day the accent is nearly the ink), since it is what you came to change. */
function TimeRow({ label, hour, minute, onPress }: { label: string; hour: number; minute: number; onPress: () => void }) {
  const { colors, spacing, typography, sizes } = useTheme();
  const time = formatTime(hour, minute);
  return (
    <ListRow label={label} hint={`${time}. Tap to change`} onPress={onPress} right={(
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Text numberOfLines={1} style={[typography.cardTitle, { color: colors.primary }]}>{time}</Text>
        <Ionicons name="chevron-forward" size={sizes.iconSmall} color={colors.cardMuted} />
      </View>
    )} />
  );
}

/** Reminders, read as one sentence: Remind me / to write / to read old letters. Writing is every day, so it comes first. Off, the two go away. */
export function ReminderGroup() {
  const { spacing } = useTheme();
  const { held } = useTrouble();
  const { data: savedReminder } = useReminderSettings();
  const reminder = savedReminder ?? DEFAULT_REMINDER;
  const [permitted, setPermitted] = useState<boolean | null>(null);
  const [picking, setPicking] = useState(false);
  const { data: savedWriting } = useWritingReminderSettings();
  const writing = savedWriting ?? DEFAULT_WRITING_REMINDER;
  const [writingTime, setWritingTime] = useState(false);
  const [pending, setPending] = useState<{ enabled: boolean } | null>(null);
  const busy = useRef(false);
  const [moving, setMoving] = useState(false);
  const { data: entries } = useAllEntries();
  const today = useToday();
  // When you really write (feature 7): offer to move the reminder there, never move it by itself.
  const better = useMemo(() => writing.enabled && entries
    ? suggestReminderTime(usualWritingTime(entries, today), writing, { today, keptOn: writing.keptTimeOn })
    : null, [entries, today, writing]);

  // One switch for both (2026-12-14, the user's ask): the letters from your past self and the nudge to write.
  async function changeReminder(enabled: boolean) {
    if (busy.current) return;
    busy.current = true;
    setPending({ enabled });
    try {
      if (enabled) {
        const allowed = await requestPermission();
        setPermitted(allowed);
        if (!allowed) {
          tellProblem('notificationsOff');
          return;
        }
      }
      await settingsRepository.setReminder({ enabled });
      await settingsRepository.setWritingReminder({ enabled });
    } catch {
      tellProblem('reminder');
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  // The phone's own say can change while they are in its settings, so it is asked again on the way back.
  useEffect(() => {
    const ask = () => void hasPermission().then(setPermitted, () => setPermitted(null));
    ask();
    const appState = AppState.addEventListener('change', (state) => { if (state === 'active') ask(); });
    return () => appState.remove();
  }, []);

  const on = reminder.enabled || writing.enabled;
  return (
    <>
      <ListGroup plain>
        <View>
          <ListRow label="Remind me" hint="to write, and to read old letters" sub={on || !savedReminder || !savedWriting ? undefined : 'Old letters still come back. Nothing tells you.'} toggle={{
              checked: on, busy: pending !== null, disabled: pending !== null || !savedReminder || !savedWriting,
              onChange: (value) => void changeReminder(value),
            }} />
          {/* A setting still being read isn't a change, so it doesn't fold. */}
          <Fold key={savedReminder && savedWriting ? 'read' : 'reading'} open={on}>
            <RowLine />
            <TimeRow label="To write" hour={writing.hour} minute={writing.minute} onPress={() => setWritingTime(true)} />
            <RowLine />
            <TimeRow label="To read old letters" hour={reminder.hour} minute={reminder.minute} onPress={() => setPicking(true)} />
          </Fold>
        </View>
        {on && (permitted === false || held) ? (
          <PressableScale accessibilityRole="button" accessibilityLabel="Your phone is holding these back. Tap to allow them" onPress={() => tellProblem('notificationsOff')} style={{ paddingVertical: spacing.md }}>
            <ProblemLine>Your phone is holding these back. Tap to allow them.</ProblemLine>
          </PressableScale>
        ) : null}
        {on && better ? <ListRow label={`You write around ${formatTime(Math.floor(better.usual / 60), better.usual % 60)}`} value="Move it" onPress={() => setMoving(true)} /> : null}
      </ListGroup>
      {better ? <ConfirmSheet visible={moving}
        title={`Move it to ${formatTime(better.hour, better.minute)}?`}
        message={`You usually write around ${formatTime(Math.floor(better.usual / 60), better.usual % 60)}.`}
        confirmLabel="Move it" confirmIcon="time-outline"
        onConfirm={() => {
          setMoving(false);
          void settingsRepository.setWritingReminder({ hour: better.hour, minute: better.minute });
        }}
        onCancel={() => {
          setMoving(false);
          void settingsRepository.setWritingReminder({ keptTimeOn: today });
        }}
        onDismiss={() => setMoving(false)} /> : null}
      <TimeSheet visible={writingTime} title="Remind me to write" hour={writing.hour} minute={writing.minute} onClose={() => setWritingTime(false)}
        onSet={(hour, minute) => {
          setWritingTime(false);
          void settingsRepository.setWritingReminder({ hour, minute });
        }} />
      <TimeSheet visible={picking} title="Remind me to read" hour={reminder.hour} minute={reminder.minute} onClose={() => setPicking(false)}
        onSet={(hour, minute) => {
          setPicking(false);
          void settingsRepository.setReminder({ hour, minute });
        }} />
    </>
  );
}
