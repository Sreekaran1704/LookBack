import * as Location from 'expo-location';
import { useSyncExternalStore } from 'react';
import { settingsRepository } from '../data';
import { roughly } from '../lib/weather';
import type { Place } from '../lib/sky';

/**
 * Where the window's sky is seen from: the phone's own place once the person allows it (Settings), otherwise null and the time zone's city
 * stands in. Only roughly (a tenth of a degree, about 10 km): the sky looks the same across a town. Only the weather service is told it (weatherRepository).
 */
let place: Place | null = null;
let loaded = false;
let read = 0;
const listeners = new Set<() => void>();
const FRESH_MS = 60 * 60_000;

function set(next: Place | null, keep = true) {
  if (next?.lat === place?.lat && next?.lon === place?.lon) return;
  place = next;
  listeners.forEach((tell) => tell());
  if (keep) void settingsRepository.setWindowPlace(next);
}
async function find(): Promise<Place | null> {
  const at = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest }));
  read = Date.now();
  return at ? { lat: roughly(at.coords.latitude), lon: roughly(at.coords.longitude) } : null;
}
/** Someone who has moved sees the sky there; someone who took the permission back is on the time zone's city again. */
async function refresh() {
  if (!place || Date.now() - read < FRESH_MS) return;
  read = Date.now();
  try {
    const { granted } = await Location.getForegroundPermissionsAsync();
    if (!granted) set(null);
    else set((await find()) ?? place);
  } catch { /* The last place still stands. */ }
}
function subscribe(tell: () => void) {
  listeners.add(tell);
  if (!loaded) {
    loaded = true;
    settingsRepository.getWindowPlace().then((saved) => { if (saved) { set(saved, false); void refresh(); } }, () => undefined);
  } else void refresh();
  return () => { listeners.delete(tell); };
}
export function useWindowPlace(): Place | null {
  return useSyncExternalStore(subscribe, () => place);
}

/** Asks the phone. 'no' = it was refused, 'blocked' = the phone won't ask again, 'lost' = allowed, but it can't tell where it is. */
export async function askForPlace(): Promise<'yes' | 'no' | 'blocked' | 'lost'> {
  const { granted, canAskAgain } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return canAskAgain ? 'no' : 'blocked';
  const found = await find().catch(() => null);
  if (!found) return 'lost';
  set(found);
  return 'yes';
}
export const forgetPlace = () => set(null);
