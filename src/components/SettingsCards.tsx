import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { capsulesRepository, DEFAULT_REMINDER, settingsRepository } from '../data';
import { useReminderSettings } from '../hooks/useData';
import { REMINDER_WINDOW_DAYS } from '../notifications/planner';
import { hasPermission, refreshReminders, requestPermission } from '../notifications/scheduler';
import { useLook, useTheme, type PaperTone, type YearPalette } from '../theme';
import { CardTitle, Help } from './CardParts';
import { ListGroup, ListRow, Toggle } from './ListParts';
import { SlideSwitch } from './Hardware';
import { usePageActive } from './PageActive';
import { CassettePicker, PaperPicker } from './Pickers';
import { applyChosenIcon } from '../device/appIcon';
import { Panel } from './Screen';
import { TimeSheet } from './TimeSheet';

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
  return (
    <Panel seed="look" accent={palette.secondary} accent2={palette.primary}>
      <CardTitle icon="color-palette-outline" title="Look" color={palette.secondary} />
      <View style={{ gap: spacing.lg, paddingVertical: spacing.sm }}>
        <PaperPicker value={look.paper} tone={look.tone} onChange={(paper) => setLook({ ...look, paper })} />
        <SlideSwitch<PaperTone> options={TONES} value={look.tone} onChange={(tone) => setLook({ ...look, tone })} />
      </View>
      <Help>The colour of your paper. Night is the same paper by lamplight.</Help>
      <View style={{ paddingTop: spacing.md }}>
        <CassettePicker value={look.cassette} onChange={(cassette) => {
          setLook({ ...look, cassette, cassetteChosen: true });
          void applyChosenIcon(cassette);
        }} />
      </View>
      <Help>{Platform.OS === 'ios' ? 'Your cassette: the app icon and every tape in the diary.' : 'Your cassette: the app icon and every tape in the diary. The icon changes once you leave the app.'}</Help>
    </Panel>
  );
}

/**
 * Reminders as rows on You: a switch for the letters from your past self and, while it's on, the time they arrive (tap
 * for the clock); under the card, when they come and how many are on their way.
 */
export function ReminderGroup() {
  const { data: reminder = DEFAULT_REMINDER } = useReminderSettings();
  const [permitted, setPermitted] = useState<boolean | null>(null);
  const [scheduled, setScheduled] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);

  const recount = useCallback(() => {
    hasPermission().then(setPermitted);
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
    return () => { unsubscribeSettings(); unsubscribeCapsules(); };
  }, [recount, shown]);

  async function toggle() {
    const enabled = !reminder.enabled;
    if (enabled && !(await requestPermission())) {
      setPermitted(false);
      Alert.alert('Notifications are off', 'Turn on notifications for LookBack in your phone settings to get reminders.');
      return;
    }
    await settingsRepository.setReminder({ enabled });
  }
  const time = formatTime(reminder.hour, reminder.minute);
  const note = reminder.enabled && permitted === false
    ? 'Notifications are turned off for LookBack in your phone settings.'
    : `Only on days when a page or a sealed letter comes back.${reminder.enabled && scheduled !== null ? ` ${scheduled} coming up in the next ${REMINDER_WINDOW_DAYS} days.` : ''}`;

  return (
    <>
      <ListGroup title="Reminders" note={note}>
        <ListRow icon="notifications-outline" label="Remind me" sub="When a letter from your past self comes back" right={<Toggle value={reminder.enabled} onChange={() => void toggle()} label="Letters from your past self" />} />
        {reminder.enabled ? <ListRow icon="time-outline" label="Arrive at" value={time} onPress={() => setPicking(true)} /> : null}
      </ListGroup>
      <TimeSheet visible={picking} hour={reminder.hour} minute={reminder.minute} onClose={() => setPicking(false)}
        onSet={(hour, minute) => {
          setPicking(false);
          void settingsRepository.setReminder({ hour, minute });
        }} />
    </>
  );
}
