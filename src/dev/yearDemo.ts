import type { Entry } from '../data';
import { hashString } from '../lib/seeded';
import { datesOf } from '../lib/yearTake';

const LINES = ['The kettle sang before I did.', 'Walked home the long way and counted dogs. Eleven.', 'First rain. Everybody stood at the window like it was television.', 'I said it out loud today. It was easier than keeping it.', 'Nothing happened, and it was lovely.', 'The mango tree gave us one mango. We cut it into six.'];
/** A made-up year for looking at the year's take: nothing of it is saved anywhere. `every`: written every so many days, in runs. */
export function pretendYear(year: number, kind: string): Entry[] {
  const dates = datesOf(year, 365);
  const kept = kind === 'one' ? [dates[171]!] : kind === 'full' ? dates : dates.filter((d, i) => (hashString(d) % 100 < 34 + 22 * Math.sin(i / 38)) || (i > 210 && i < 222));
  return kept.map((localDate, i) => ({
    id: `seed-year-${localDate}`, localDate, text: LINES[i % LINES.length]!, photoPath: null, createdAt: `${localDate}T20:00:00.000Z`, updatedAt: `${localDate}T20:00:00.000Z`,
    objectType: null, tapePattern: null, sticker: null, stickerColor: null, tapeColor: null, voicePath: null, voiceWave: null, voiceMs: null, reply: i % 40 === 7 ? 'It passed.' : null, repliedAt: null,
  }));
}
