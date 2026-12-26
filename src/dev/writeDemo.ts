import type { Entry } from '../data';
import type { EntryDraft } from '../lib/entryDraft';
import { toLocalDate } from '../lib/dates';
import type { Mention } from '../lib/mentions';
import { dropBorrowedPhoto, resolvePhotoUri } from '../data';
import { generateSeedPhoto } from './seedPhotos';

/**
 * Pretend moments for looking at the writing page in every state. In memory only: while one is on, nothing typed, sealed or deleted there is kept, and today's real letter
 * and its draft are never read or written. A restart forgets them.
 */
export interface PretendWrite { existing: Entry | null; draft: EntryDraft | null; /** The letter can't be read. */ shut?: boolean; /** Sealing fails. */ stuck?: boolean }

const SHORT = 'Rain all morning. Tea on the step with Amma, and nobody in a hurry.';
const LONG = 'Rain all morning, so we stayed in. Amma found the old tin of buttons and we sorted them by color, which took two hours and three cups of tea. She told me about the shop on the corner that sold them loose, and how she once picked a green one just to have a reason to go back.\n\nI want to remember the sound of them falling into the tin. I want to remember that she laughed at the ugly orange ones and kept them anyway.\n\nWe never did make lunch. By four the sky had cleared and the whole street smelled of wet dust, and I thought: this is the day I will miss.';
const WAVE = [0.1, 0.3, 0.7, 0.4, 0.9, 0.5, 0.2, 0.6, 0.8, 0.3, 0.5, 0.2];
const NAMES = ['The real page', 'Pretending: a few words, not sealed', 'Pretending: a long letter', 'Pretending: a photo, no words', 'Pretending: a photo and long words', 'Pretending: a voice note alone',
  'Pretending: photo, voice, words and a friend', 'Pretending: sealed already', 'Pretending: it won’t open', 'Pretending: it won’t save', 'Pretending: a blank page'] as const;
let at = 0;
let now: PretendWrite | null = null;

/** Pictures put on a pretend letter: the app's own copies of them go as soon as the next one is asked for. */
let pictures: string[] = [];
export const pretendPicture = (uri: string) => { pictures.push(uri); };

export function nextWrite(): string {
  if (pictures.length) {
    const left = pictures.filter((uri) => !dropBorrowedPhoto(uri)).length;
    pictures = [];
    return left ? `${left} test pictures are still here` : 'The test pictures are deleted';
  }
  at = (at + 1) % NAMES.length;
  const today = toLocalDate(new Date());
  const painted = [3, 4, 6].includes(at) ? generateSeedPhoto('pretend-write', 3) : null;
  const photo = painted && resolvePhotoUri(painted);
  const draft = (text: string, more: Partial<EntryDraft> = {}): EntryDraft => ({ base: null, text, photo: { kind: 'keep' }, voice: { kind: 'keep' }, mentions: [], ...more });
  const withPhoto = photo ? { photo: { kind: 'set' as const, sourceUri: photo } } : {};
  const withVoice = { voice: { kind: 'set' as const, sourceUri: 'file:///pretend.m4a', wave: WAVE, ms: 23_000 } };
  const friend: Mention[] = [{ id: 'pretend-noor', name: 'Noor' }];
  const stamp = new Date().toISOString();
  now = [
    null,
    { existing: null, draft: draft(SHORT) },
    { existing: null, draft: draft(LONG) },
    { existing: null, draft: draft('', withPhoto) },
    { existing: null, draft: draft(LONG, withPhoto) },
    { existing: null, draft: draft('', withVoice) },
    { existing: null, draft: draft(SHORT, { ...withPhoto, ...withVoice, mentions: friend }) },
    { existing: { id: 'pretend-today', localDate: today, text: SHORT, photoPath: null, voicePath: null, createdAt: stamp, updatedAt: stamp } as Entry, draft: null },
    { existing: null, draft: null, shut: true },
    { existing: null, draft: draft(SHORT), stuck: true },
    { existing: null, draft: null },
  ][at]!;
  return NAMES[at]!;
}
/** A page that exists nowhere, for looking at the tearing scene: there is nothing behind it to delete. */
export function pageToTear(voice: boolean): Entry {
  const at = '2025-12-04T18:00:00.000Z';
  return { id: 'pretend-tear', localDate: '2025-12-04', text: SHORT, photoPath: null, voicePath: voice ? 'voices/pretend.m4a' : null, voiceWave: voice ? WAVE : null, voiceMs: voice ? 23_000 : null, createdAt: at, updatedAt: at } as Entry;
}
export const pretendWrite = () => now;
