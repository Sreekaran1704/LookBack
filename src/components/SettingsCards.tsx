import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Linking, View } from 'react-native';
import { capsulesRepository, DEFAULT_REMINDER, DEFAULT_WRITING_REMINDER, settingsRepository } from '../data';
import { useAllEntries, useReminderSettings, useToday, useWritingReminderSettings } from '../hooks/useData';
import { suggestReminderTime, usualWritingTime } from '../lib/writingTime';
import { ConfirmSheet } from './ConfirmSheet';
import { hasPermission, refreshReminders, requestPermission } from '../notifications/scheduler';
import { useLook, useTheme, type PaperTone, type YearPalette } from '../theme';
import { ListGroup, ListRow, SectionLabel } from './ListParts';
import { SlideSwitch } from './Hardware';
import { usePageActive } from './PageActive';
import { CassettePicker, PaperPicker } from './Pickers';
import { applyChosenIcon } from '../device/appIcon';
import { Panel } from './Screen';
import { TimeSheet } from './TimeSheet';
import { overOurApp } from '../device/away';

/** The Look card (on its own page, from You) and the Reminders rows on You. */

function formatTime(hour: number, minute: number): string {
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

const TONES = [
  { value: 'light', label: 'Day', icon: 'sunny-outline' },
  { value: 'dark', label: 'Night', icon: 'moon-outline' },
] as const;

export function LookCard({ palette }: { palette: YearPalette }) {
  const { spacing } = useTheme();
  const { look, setLook } = useLook();
  // The knob slides at once; the look itself changes a moment later, under a cover (ThemeProvider).
  const [tone, setTone] = useState<PaperTone | null>(null);
  // The card is a still texture except while the picked cassette's reels are turning.
  const [playing, setPlaying] = useState(false);
  // Three sections, each its own card under a small heading (they were one card): the paper, its lighting, the cassette.
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionLabel title="Paper" />
      <Panel seed="look-paper" accent={palette.secondary} accent2={palette.primary}>
        <View style={{ paddingVertical: spacing.sm }}>
          <PaperPicker nudge={false} value={look.paper} tone={look.tone} onChange={(paper) => setLook({ ...look, paper })} />
        </View>
      </Panel>
      <View style={{ height: spacing.lg }} />
      <SectionLabel title="Lighting" />
      <Panel seed="look-light" accent={palette.primary} accent2={palette.secondary}>
        <View style={{ paddingVertical: spacing.sm }}>
          <SlideSwitch<PaperTone> options={TONES} value={tone ?? look.tone} onChange={(next) => { setTone(next); setLook({ ...look, tone: next }); }} />
        </View>
      </Panel>
      <View style={{ height: spacing.lg }} />
      <SectionLabel title="Cassette" />
      <Panel seed="look-cassette" accent={palette.secondary} accent2={palette.primary} raster={!playing}>
        <CassettePicker value={look.cassette} onPlaying={setPlaying} onChange={(cassette) => {
          setLook({ ...look, cassette, cassetteChosen: true });
          void applyChosenIcon(cassette);
        }} />
      </Panel>
    </View>
  );
}

/**
 * Reminders as rows on You: a switch for the letters from your past self and, while it's on, the time they arrive (tap
 * for the clock); under the card, when they come and how many are on their way.
 */
export function ReminderGroup() {
  const { data: savedReminder } = useReminderSettings();
  const reminder = savedReminder ?? DEFAULT_REMINDER;
  const [permitted, setPermitted] = useState<boolean | null>(null);
  const [, setScheduled] = useState<number | null>(null);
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
          Alert.alert('Notifications are off', 'Allow LookBack notifications in your phone settings.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open settings', onPress: () => {
              overOurApp(() => Linking.openSettings()).catch(() => Alert.alert('Open LookBack in your phone settings to allow notifications.'));
            } },
          ]);
          return;
        }
      }
      await settingsRepository.setReminder({ enabled });
      await settingsRepository.setWritingReminder({ enabled });
    } catch {
      Alert.alert('Couldn’t change the reminder', 'Try again in a moment.');
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  const recount = useCallback(() => {
    hasPermission().then(setPermitted, () => setPermitted(null));
    refreshReminders().then(setScheduled, () => setScheduled(null));
  }, []);
  // You is built at startup while hidden; reminders are left alone until the page is first shown.
  const active = usePageActive();
  const [shown, setShown] = useState(active);
  if (active && !shown) setShown(true);
  useEffect(() => {
    if (!shown) return undefined;
    recount();
    const unsubscribeSettings = settingsRepository.subscribe(recount);
    const unsubscribeCapsules = capsulesRepository.subscribe(recount);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') hasPermission().then(setPermitted, () => setPermitted(null));
    });
    return () => { unsubscribeSettings(); unsubscribeCapsules(); appState.remove(); };
  }, [recount, shown]);

  const pendingNote = pending?.enabled ? 'Turning on reminders…' : 'Turning off reminders…';
  const time = formatTime(reminder.hour, reminder.minute);
  const on = reminder.enabled || writing.enabled;
  const note = on && permitted === false
    ? 'Notifications are turned off for LookBack in your phone settings.'
    : undefined;

  return (
    <>
      <ListGroup title="Reminders" note={pending ? pendingNote : note}>
        <ListRow icon="notifications-outline" label="Remind me" toggle={{
            checked: on, busy: pending !== null, disabled: pending !== null || !savedReminder || !savedWriting,
            onChange: (value) => void changeReminder(value),
          }} />
        {on ? <>
          <ListRow icon="mail-outline" label="Letters at" value={time} onPress={() => setPicking(true)} />
          <ListRow icon="pencil-outline" label="Write at" value={formatTime(writing.hour, writing.minute)} onPress={() => setWritingTime(true)} />
          {better ? <ListRow icon="bulb-outline" label={`You write around ${formatTime(Math.floor(better.usual / 60), better.usual % 60)}`}
            value="Move it?" onPress={() => setMoving(true)} /> : null}
        </> : null}
      </ListGroup>
      {better ? <ConfirmSheet visible={moving} mood="happy"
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
      <TimeSheet visible={writingTime} title="Write at" hour={writing.hour} minute={writing.minute} onClose={() => setWritingTime(false)}
        onSet={(hour, minute) => {
          setWritingTime(false);
          void settingsRepository.setWritingReminder({ hour, minute });
        }} />
      <TimeSheet visible={picking} hour={reminder.hour} minute={reminder.minute} onClose={() => setPicking(false)}
        onSet={(hour, minute) => {
          setPicking(false);
          void settingsRepository.setReminder({ hour, minute });
        }} />
    </>
  );
}
