import * as BackgroundTask from 'expo-background-task';
import { getAppIconName, setAlternateAppIcon, supportsAlternateIcons } from 'expo-alternate-app-icons';
import { AppState, Platform } from 'react-native';
import { entriesRepository, settingsRepository } from '../data';
import { iconStateFor, type IconState } from '../lib/appIcon';
import { isOverOurApp } from './away';
import { toLocalDate } from '../lib/dates';
import { iconNameFor } from '../theme/cassettes';

const MOODS: IconState[] = ['Default', 'Waiting', 'Missed', 'Gone'];
/** A mood picked by hand (developer tool) is kept this long before the real one takes over again. */
const MANUAL_HOLD_MS = 10 * 60 * 1000;
let manualUntil = 0;

type IconName = Parameters<typeof setAlternateAppIcon>[0];

/** Developer tool: moves the icon on to its next mood (whole → waiting → cracked → shattered → whole). Returns the new one. */
export async function cycleAppIcon(): Promise<IconState> {
  const { cassette } = await settingsRepository.getLook();
  const current = getAppIconName() ?? null;
  const at = MOODS.findIndex((m) => iconNameFor(cassette, m) === current);
  const next = MOODS[(Math.max(0, at) + 1) % MOODS.length] ?? 'Default';
  manualUntil = Date.now() + MANUAL_HOLD_MS;
  await setAlternateAppIcon(iconNameFor(cassette, next) as IconName);
  return next;
}

/**
 * Switches the launcher icon to the person's cassette (You → Look) in its current state (see lib/appIcon.ts). Only
 * called while the app is in the background (leaving the app, or the widget's half-hourly refresh): on Android the
 * icon is an activity alias, and swapping it in the foreground can close the open screen.
 */
export async function syncAppIcon(now: Date = new Date()): Promise<void> {
  // iOS only lets the open app change its icon, and says so in a pop-up every time: there the icon is just the cassette
  // you chose (applyChosenIcon), without moods.
  if (!supportsAlternateIcons || Platform.OS !== 'android' || now.getTime() < manualUntil || isOverOurApp()) return;
  try {
    const [dates, look] = await Promise.all([entriesRepository.listDates(), settingsRepository.getLook()]);
    const state = iconStateFor(dates, toLocalDate(now), now.getHours());
    const want = iconNameFor(look.cassette, state);
    // Not while LookBack has a sign-in sheet, picker or share sheet over it: the switch would close the app.
    if (AppState.currentState === 'active' || isOverOurApp() || (getAppIconName() ?? null) === want) return;
    await setAlternateAppIcon(want as IconName);
  } catch (error) {
    console.warn('[app icon] could not switch', error);
  }
}

/**
 * iPhone: picking a cassette (You → Look) switches the icon there and then, while the app is open (iOS shows its own
 * "You have changed the icon" note). Android follows on leaving the app, with moods (syncAppIcon).
 */
export async function applyChosenIcon(cassette: Parameters<typeof iconNameFor>[0]): Promise<void> {
  if (Platform.OS !== 'ios' || !supportsAlternateIcons) return;
  const want = iconNameFor(cassette, 'Default');
  try {
    if ((getAppIconName() ?? null) !== want) await setAlternateAppIcon(want as IconName);
  } catch (error) {
    console.warn('[app icon] could not switch', error);
  }
}

/** The periodic background job that keeps the icon's mood current while LookBack isn't opened (see index.ts). */
export const ICON_TASK = 'lookback-app-icon';
/** How often Android may run it (minutes; WorkManager's floor is 15, and it treats this as a minimum). */
const ICON_TASK_EVERY_MIN = 30;

/**
 * Asks Android to run ICON_TASK every half hour or so, so the cassette starts slipping at 18:00 and cracks after a
 * missed day even if the app isn't opened (before, it only changed on leaving the app or from a placed widget).
 * Safe to call on every start: registering again keeps the one job.
 */
export async function scheduleAppIconSync(): Promise<void> {
  if (Platform.OS !== 'android' || !supportsAlternateIcons) return;
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
    await BackgroundTask.registerTaskAsync(ICON_TASK, { minimumInterval: ICON_TASK_EVERY_MIN });
  } catch (error) {
    console.warn('[app icon] could not schedule', error);
  }
}
