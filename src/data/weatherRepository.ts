import { fetch } from 'expo/fetch';
import { isNews, readReport, REPORT_FIELDS, roughly, stillStands, weatherOf, type Seen } from '../lib/weather';
import type { Weather } from '../lib/windowLight';
import { createChangeEmitter } from './changes';
import { settingsRepository } from './settingsRepository';

/**
 * The weather outside the diaries' window (2026-12-23, the user's yes): asked of Open-Meteo (free for apps without ads or subscriptions, no
 * account, its data CC BY 4.0: credited in Settings → About). It is sent a place to about 10 km and nothing else, in the message's body and not
 * its address. Offline or refused, the last answer stands for three hours, then the sky is clear.
 */
const SERVICE = 'https://api.open-meteo.com/v1/forecast';
const PATIENCE_MS = 10_000;
/** After a failure, no new try before this. */
const REST_MS = 5 * 60_000;

const changes = createChangeEmitter();
let seen: Seen | null = null;
let loaded: Promise<void> | null = null;
let asking = false;
let restUntil = 0;

const load = () => (loaded ??= settingsRepository.getWeatherSeen().then((saved) => { seen ??= saved; if (saved) changes.emit(); }, () => undefined));

export const weatherRepository = {
  subscribe: changes.subscribe,
  /** The last answer, or null: the same object until there is a new one. */
  last: () => seen,
  /** The weather there now, as far as is known; null = not known. */
  at(place: { lat: number; lon: number }, now: number): Weather | null {
    return seen && stillStands(seen, place, now) ? weatherOf(seen.report) : null;
  },
  /** Asks again if what is known is old. Never throws. */
  async refresh(place: { lat: number; lon: number }): Promise<void> {
    await load();
    const now = Date.now();
    if (asking || now < restUntil || isNews(seen, place, now)) return;
    asking = true;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), PATIENCE_MS);
    try {
      const [lat, lon] = [roughly(place.lat), roughly(place.lon)];
      const answer = await fetch(SERVICE, {
        method: 'POST', signal: stop.signal, credentials: 'omit', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `latitude=${lat}&longitude=${lon}&current=${REPORT_FIELDS.join(',')}`,
      });
      const report = answer.ok ? readReport(await answer.json()) : null;
      if (!report) throw new Error('no report');
      seen = { at: Date.now(), lat, lon, report };
      changes.emit();
      await settingsRepository.setWeatherSeen(seen);
    } catch {
      restUntil = Date.now() + REST_MS;
    } finally {
      clearTimeout(timer);
      asking = false;
    }
  },
};
