import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { weatherRepository } from '../data/weatherRepository';
import { usePageActive } from '../components/PageActive';
import { placeOf, skyAt } from '../lib/sky';
import { useWindowPlace } from './useWindowPlace';
import { CLEAR, seasonOf, windowState, type Season, type Weather, type WindowState } from '../lib/windowLight';

/** How often the window looks out again. The sun moves a degree in four minutes. */
const LOOK_MS = 3 * 60_000;

/** The developer panel's own hour and weather (nothing else sets it). */
let trial: { minutes: number; /** null = the real weather. */ weather: Weather | null; season: Season | null } = { minutes: 0, weather: null, season: null };
const watching = new Set<() => void>();
export function tryWindow(change: (now: typeof trial) => typeof trial) {
  trial = change(trial);
  watching.forEach((tell) => tell());
}
const watchTrial = (tell: () => void) => { watching.add(tell); return () => { watching.delete(tell); }; };

/** The sky outside the case's window now: over the person's own place if they allow it, otherwise over their time zone's city. */
export function useWindowSky(): WindowState {
  const active = usePageActive();
  const tried = useSyncExternalStore(watchTrial, () => trial);
  const own = useWindowPlace();
  const report = useSyncExternalStore(weatherRepository.subscribe, weatherRepository.last);
  const [look, setLook] = useState(() => Math.floor(Date.now() / LOOK_MS));
  useEffect(() => {
    if (!active) return;
    const see = () => setLook(Math.floor(Date.now() / LOOK_MS));
    see();
    const id = setInterval(see, LOOK_MS / 6);
    return () => clearInterval(id);
  }, [active]);
  const place = useMemo(() => own ?? placeOf(Intl.DateTimeFormat().resolvedOptions().timeZone, -new Date(look * LOOK_MS).getTimezoneOffset()), [own, look]);
  // The weather there, asked only while someone is looking out of the window.
  useEffect(() => { if (active) void weatherRepository.refresh(place); }, [active, place, look]);
  return useMemo(() => {
    const at = new Date(look * LOOK_MS + tried.minutes * 60_000);
    const weather = tried.weather ?? (report && weatherRepository.at(place, look * LOOK_MS)) ?? CLEAR;
    return windowState(skyAt(at, place), place.lat, weather, tried.season ?? seasonOf(at, place.lat));
  }, [look, tried, place, report]);
}
