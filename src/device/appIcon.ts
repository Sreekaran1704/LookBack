import * as BackgroundTask from 'expo-background-task';
import { getAppIconName, setAlternateAppIcon, supportsAlternateIcons } from 'expo-alternate-app-icons';
import * as TaskManager from 'expo-task-manager';
import { AppState, Platform } from 'react-native';
import { settingsRepository } from '../data';
import { iconToSwitchTo, pictureOf } from '../lib/appIcon';
import { setSplash } from '../../modules/lookback-notify';
import { isOverOurApp } from './away';

type IconName = Parameters<typeof setAlternateAppIcon>[0];

/**
 * Switches the launcher icon to the logo on the person's paper (You → Look; see lib/appIcon.ts). Only called while the app is in the background (leaving it): on Android the icon is an activity alias, and swapping it in the foreground
 * can close the open screen.
 */
export async function syncAppIcon(): Promise<void> {
  // iOS only lets the open app change its icon, and says so in a pop-up every time: see applyChosenIcon.
  if (!supportsAlternateIcons || Platform.OS !== 'android' || isOverOurApp()) return;
  try {
    const { paper } = await settingsRepository.getLook();
    const want = iconToSwitchTo(getAppIconName() ?? null, paper);
    // Not while Lettersplus has a sign-in sheet, picker or share sheet over it: the switch would close the app.
    if (!want || AppState.currentState === 'active' || isOverOurApp()) return;
    // The launch screen first: the switch can end the app.
    setSplash(want);
    await setAlternateAppIcon(want as IconName);
  } catch (error) {
    console.warn('[app icon] could not switch', error);
  }
}

/** The icon on the home screen now (its picture's name): the startup shot begins on it. */
export function iconShowing(): string {
  try {
    return pictureOf(supportsAlternateIcons ? getAppIconName() ?? null : null);
  } catch {
    return pictureOf(null);
  }
}

/** Android's launch screen shows the same icon (also after an update from a version that had one for all). */
export function matchSplash(): void {
  if (Platform.OS === 'android') setSplash(iconShowing());
}

/**
 * iPhone: picking a paper switches the icon there and then, while the app is open (iOS shows its own "You have changed
 * the icon" note). Android follows on leaving the app (syncAppIcon).
 */
export async function applyChosenIcon(paper: string): Promise<void> {
  if (Platform.OS !== 'ios' || !supportsAlternateIcons) return;
  try {
    const want = iconToSwitchTo(getAppIconName() ?? null, paper);
    if (want) await setAlternateAppIcon(want as IconName);
  } catch (error) {
    console.warn('[app icon] could not switch', error);
  }
}

/**
 * The half-hourly job 2.1.0 and before used to turn the icon to its mood. The icon has no moods now, so it is taken off
 * phones that still have it; index.ts keeps its definition, because Android may fire it once more after the update.
 */
export const ICON_TASK = 'lookback-app-icon';

export async function retireIconTask(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (await TaskManager.isTaskRegisteredAsync(ICON_TASK)) await BackgroundTask.unregisterTaskAsync(ICON_TASK);
  } catch (error) {
    console.warn('[app icon] could not stop the old job', error);
  }
}
