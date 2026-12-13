import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, View } from 'react-native';
import { capsulesRepository, DEFAULT_REMINDER, DEFAULT_WRITING_REMINDER, settingsRepository } from '../data';
import { useReminderSettings, useWritingReminderSettings } from '../hooks/useData';
import { hasPermission, previewWritingReminder, refreshReminders, requestPermission } from '../notifications/scheduler';
import { useLook, useTheme, type PaperTone, type YearPalette } from '../theme';
import { CardTitle } from './CardParts';
import { ListGroup, ListRow } from './ListParts';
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
  return (
    <Panel seed="look" accent={palette.secondary} accent2={palette.primary}>
      <CardTitle icon="color-palette-outline" title="Look" color={palette.secondary} />
      <View style={{ gap: spacing.lg, paddingVertical: spacing.sm }}>
        <PaperPicker nudge={false} value={look.paper} tone={look.tone} onChange={(paper) => setLook({ ...look, paper })} />
        <SlideSwitch<PaperTone> options={TONES} value={tone ?? look.tone} onChange={(next) => { setTone(next); setLook({ ...look, tone: next }); }} />
      </View>
      <View style={{ paddingTop: spacing.md }}>
        <CassettePicker value={look.cassette} onChange={(cassette) => {
          setLook({ ...look, cassette, cassetteChosen: true });
          void applyChosenIcon(cassette);
        }} />
      </View>
    </Panel>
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
  const [pending, setPending] = useState<{ kind: 'memory' | 'writing'; enabled: boolean } | null>(null);
  const busy = useRef(false);
  const [previewing, setPreviewing] = useState(false);

  async function changeReminder(kind: 'memory' | 'writing', enabled: boolean) {
    if (busy.current) return;
    busy.current = true;
    setPending({ kind, enabled });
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
      if (kind === 'writing') await settingsRepository.setWritingReminder({ enabled });
      else await settingsRepository.setReminder({ enabled });
    } catch {
      Alert.alert('Couldn’t change the reminder', 'Try again in a moment.');
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function previewWriting() {
    if (previewing) return;
    setPreviewing(true);
    try {
      if (await previewWritingReminder()) return;
      Alert.alert('Notifications are off', 'Allow LookBack notifications in your phone settings to see the preview.');
    } catch {
      Alert.alert('Couldn’t send the preview', 'Try again in a moment.');
    } finally {
      setPreviewing(false);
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
  const note = reminder.enabled && permitted === false
    ? 'Notifications are turned off for LookBack in your phone settings.'
    : undefined;

  return (
    <>
      <ListGroup title="Reminders" note={pending?.kind === 'memory' ? pendingNote : note}>
        <ListRow icon="notifications-outline" label="Remind me" toggle={{
            checked: reminder.enabled, busy: pending?.kind === 'memory', disabled: pending !== null || !savedReminder,
            onChange: (value) => void changeReminder('memory', value),
          }} />
        {reminder.enabled ? <ListRow icon="time-outline" label="Arrive at" value={time} onPress={() => setPicking(true)} /> : null}
      </ListGroup>
      <ListGroup title="Writing reminders" note={pending?.kind === 'writing' ? pendingNote : writing.enabled && permitted === false
        ? 'Allow LookBack notifications in your phone settings to get writing reminders.'
        : undefined}>
        <ListRow icon="pencil-outline" label="Remind me to write"
          toggle={{
            checked: writing.enabled, busy: pending?.kind === 'writing', disabled: pending !== null || !savedWriting,
            onChange: (value) => void changeReminder('writing', value),
          }} />
        {writing.enabled ? <>
          <ListRow icon="time-outline" label="Check in at" value={formatTime(writing.hour, writing.minute)} onPress={() => setWritingTime(true)} />
          <ListRow icon="sparkles-outline" label="Preview reminder" onPress={() => void previewWriting()} />
        </> : null}
      </ListGroup>
      <TimeSheet visible={writingTime} title="Remind me to write at" hour={writing.hour} minute={writing.minute} onClose={() => setWritingTime(false)}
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
