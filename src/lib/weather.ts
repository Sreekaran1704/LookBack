import type { Weather } from './windowLight';

/** What the weather service says of a place now (Open-Meteo, open-meteo.com; its numbers for the last quarter of an hour). Pure, tested. */
export interface Report { weather_code: number; cloud_cover: number; precipitation: number; snowfall: number; wind_speed_10m: number; wind_gusts_10m: number }
export const REPORT_FIELDS = ['weather_code', 'cloud_cover', 'precipitation', 'snowfall', 'wind_speed_10m', 'wind_gusts_10m'] as const;

/** Rain this heavy (mm an hour) pours, snow this heavy (cm an hour) is a snowstorm, and wind this strong (km/h) is as much as the tree shows. */
const POURING = 6;
const THICK_SNOW = 2;
const GALE = 50;
/** Falling at all shows at least this much. */
const LEAST = 0.3;
/** Nothing falls from an open sky: how covered it is at least. */
const FROM_CLOUD = 0.85;

const share = (v: number) => Math.max(0, Math.min(1, v));
const falling = (rate: number, most: number) => LEAST + (1 - LEAST) * share(rate / most);
const within = (v: number, from: number, to: number) => v >= from && v <= to;

/** Its answer, read with care (it comes from outside); null if it isn't one. */
export function readReport(answer: unknown): Report | null {
  const now = answer && typeof answer === 'object' && 'current' in answer ? answer.current : null;
  if (!now || typeof now !== 'object') return null;
  const got = now as Record<string, unknown>;
  if (REPORT_FIELDS.some((field) => typeof got[field] !== 'number' || !Number.isFinite(got[field]))) return null;
  return Object.fromEntries(REPORT_FIELDS.map((field) => [field, got[field]])) as unknown as Report;
}

/** The weather in the window from it. The codes are the World Meteorological Organization's. */
export function weatherOf(r: Report): Weather {
  const code = r.weather_code;
  const snows = within(code, 71, 77) || within(code, 85, 86);
  const rains = !snows && (within(code, 51, 67) || within(code, 80, 82) || code >= 95);
  const snow = snows ? falling(r.snowfall * 4, THICK_SNOW) : 0;
  const rain = rains ? Math.max(falling(r.precipitation * 4, POURING), code >= 95 ? 0.8 : 0) : 0;
  const fog = within(code, 45, 48);
  return {
    rain, snow,
    cloud: Math.max(share(r.cloud_cover / 100), snows || rains ? FROM_CLOUD : 0, fog ? 1 : 0),
    // Gusts are what moves a tree, but only now and then.
    wind: share((r.wind_speed_10m * 0.6 + r.wind_gusts_10m * 0.4) / GALE),
  };
}

/** How long a report is news (asked again after), and how long it still stands when there is no new one. */
export const ASK_AGAIN_MS = 30 * 60_000;
export const STANDS_MS = 3 * 60 * 60_000;
export interface Seen { at: number; lat: number; lon: number; report: Report }
/** To about 10 km: the sky is the same across a town, and no one needs to know more. */
export const roughly = (v: number) => Math.round(v * 10) / 10;
const samePlace = (seen: Seen, place: { lat: number; lon: number }) => seen.lat === roughly(place.lat) && seen.lon === roughly(place.lon);
export const isNews = (seen: Seen | null, place: { lat: number; lon: number }, now: number) => !!seen && samePlace(seen, place) && Math.abs(now - seen.at) < ASK_AGAIN_MS;
export const stillStands = (seen: Seen | null, place: { lat: number; lon: number }, now: number) => !!seen && samePlace(seen, place) && Math.abs(now - seen.at) < STANDS_MS;
