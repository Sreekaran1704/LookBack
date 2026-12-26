/**
 * Speak to type, live: where the words go on the page while they're still being said, and how the sound is cut into turns. Pure, tested in __tests__/liveWords.test.ts.
 */
import { addSpokenWords } from './transcript';

export const HEARD_RATE = 16_000;

/** What speaking has put on the page: the text it goes after, how many said words that text already holds, and the page as we left it. */
export interface Spoken { base: string; cut: number; count: number; shown: string }

const split = (said: string) => said.split(/\s+/).filter(Boolean);

/** The page with everything said so far. Whatever the person changed meanwhile stands: only words said after that are added to it. */
export function placeSpoken(held: Spoken | null, now: string, said: string): Spoken {
  const words = split(said);
  const touched = held !== null && now !== held.shown;
  const base = held === null || touched ? now : held.base;
  const cut = held === null ? 0 : touched ? held.count : held.cut;
  const rest = words.slice(cut).join(' ');
  return { base, cut, count: words.length, shown: rest ? addSpokenWords(base, rest) : base };
}

/** The last reading, of all of it at once, takes the place of the words written along the way; never of a page someone has changed since. */
export function settleSpoken(held: Spoken | null, now: string, said: string): string {
  if (held && (now !== held.shown || held.cut > 0)) return now;
  return said ? addSpokenWords(held?.base ?? now, said) : now;
}

/** Thrown away: the page as it was, unless it has been changed since. */
export const takeBackSpoken = (held: Spoken | null, now: string) => (held && now === held.shown ? held.base : now);

/** Loudness of a piece of sound (its peak), in the decibels a recorder's meter gives. */
export function peakDb(samples: Float32Array): number {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  return peak > 0 ? 20 * Math.log10(peak) : -160;
}

/** A pause this long, after at least this much speech, ends a turn: its words are settled and not read again. */
const PAUSE_S = 0.6;
const TURN_S = 5;
/** The reader hears 29 s at a time, so a turn ends there with or without a pause. */
const LONGEST_S = 27;

/** Whether what has been heard since the last turn can be settled. Quiet is judged against that voice, not against silence: rooms hum. */
export function turnEnds(heard: Float32Array): boolean {
  const seconds = heard.length / HEARD_RATE;
  if (seconds >= LONGEST_S) return true;
  if (seconds < TURN_S) return false;
  return peakDb(heard.subarray(heard.length - Math.round(PAUSE_S * HEARD_RATE))) < peakDb(heard) - 22;
}

/** Any microphone's sound at the rate the reader hears. */
export function toHeardRate(samples: Float32Array, rate: number): Float32Array {
  if (rate === HEARD_RATE) return samples;
  const out = new Float32Array(Math.floor((samples.length * HEARD_RATE) / rate));
  for (let i = 0; i < out.length; i++) {
    const [from, to] = [Math.floor((i * rate) / HEARD_RATE), Math.max(Math.floor((i * rate) / HEARD_RATE) + 1, Math.floor(((i + 1) * rate) / HEARD_RATE))];
    let sum = 0;
    for (let k = from; k < to; k++) sum += samples[Math.min(k, samples.length - 1)]!;
    out[i] = sum / (to - from);
  }
  return out;
}

export function joinSound(parts: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Which of the reader's languages to listen in: the phone's own, the same one from another country, then English. */
export function listenLanguage(locale: string, has: readonly string[]): string | null {
  const same = (a: string, b: string) => a.toLowerCase().replace('_', '-') === b.toLowerCase().replace('_', '-');
  const tongue = (l: string) => l.split(/[-_]/)[0]!.toLowerCase();
  const find = (l: string) => has.find((h) => same(h, l));
  return find(locale) ?? has.find((h) => tongue(h) === tongue(locale)) ?? find('en-IN') ?? find('en-US') ?? has.find((h) => tongue(h) === 'en') ?? null;
}
