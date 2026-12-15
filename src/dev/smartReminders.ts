/** Developer panel: what the smart reminders (features 7 and 8) work out from this phone's real pages. Dev builds only. */
import * as Notifications from 'expo-notifications';
import { entriesRepository, settingsRepository } from '../data';
import { toLocalDate } from '../lib/dates';
import { currentRun, nudgeDays, weekdayMissChances } from '../lib/streakRisk';
import { suggestReminderTime, usualWritingTime } from '../lib/writingTime';

const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export async function smartReminderState(): Promise<string> {
  const [entries, reminder, scheduled] = await Promise.all([
    entriesRepository.getAll(),
    settingsRepository.getWritingReminder(),
    Notifications.getAllScheduledNotificationsAsync(),
  ]);
  const today = toLocalDate(new Date());
  const mine = entries.filter((e) => !e.id.startsWith('seed-'));
  const written = mine.map((e) => e.localDate);
  const usual = usualWritingTime(mine, today);
  const suggestion = suggestReminderTime(usual, { hour: reminder.hour, minute: reminder.minute }, { today, keptOn: reminder.keptTimeOn ?? null });
  const chances = weekdayMissChances(written, today);
  const nudges = scheduled.filter((n) => n.identifier.startsWith('writing-nudge-')).map((n) => {
    const t = n.trigger as { value?: number; date?: number } | null;
    const at = t?.value ?? t?.date;
    return `${n.identifier.slice(14)}${at ? ` at ${new Date(at).toLocaleString()}` : ''}`;
  });
  const lines = [
    `Pages: ${mine.length} · run ${currentRun(written, today)} · reminder ${clock(reminder.hour * 60 + reminder.minute)} (${reminder.enabled ? 'on' : 'off'})`,
    usual ? `Usual time ${clock(usual.minute)} ± ${Math.round(usual.spread)} min from ${usual.pages} pages` : 'Usual time: not enough of a habit yet',
    suggestion ? `Suggests ${clock(suggestion.hour * 60 + suggestion.minute)}` : 'No suggestion',
    chances ? `Miss chance: ${chances.map((c, i) => `${DAYS[i]} ${Math.round(c * 100)}%`).join(', ')}` : 'Miss chance: under 28 days of history',
    `Risky days ahead: ${nudgeDays(written, today).join(', ') || 'none'}`,
    `Scheduled nudges: ${nudges.join('; ') || 'none'}`,
  ];
  console.log('SMARTREMINDERS', JSON.stringify(lines));
  return lines.join('\n');
}
