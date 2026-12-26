/**
 * DEV ONLY (Developer panel): plays the sample friend Sam's side of couple mode, removing and blocking, through the real
 * receive paths (postman.receiveSampleChat → couple.heardCouple), and skips the waits (3 days of an ending, 7 days of a
 * request or a block) so the whole flow can be tried alone on one phone.
 */
import { replayLoveOpening } from '../components/loveOpen';
import * as Crypto from 'expo-crypto';
import { getDb } from '../data/db';
import { settingsRepository } from '../data/settingsRepository';
import { sharingRepository } from '../data/sharingRepository';
import { setCoupleView, settleCouple } from '../data/social/couple';
import { receiveSampleChat, receiveSampleCut, sweepBlocked } from '../data/social/postman';
import type { CoupleAct } from '../lib/couple';
import { toLocalDate } from '../lib/dates';
import { SAMPLE_FRIEND_ID, seedSampleFriend } from './seedFriend';
import { generateSeedPhoto } from './seedPhotos';
import { generateSeedVoice } from './seedVoice';

const DELAY_MS = 1500;
const DAY_MS = 86_400_000;

async function ensureSam() {
  if (!(await sharingRepository.person(SAMPLE_FRIEND_ID)) && !(await sharingRepository.isBlocked(SAMPLE_FRIEND_ID))) await seedSampleFriend();
}

/** In a moment, Sam asks / says yes / misses you / ends it / comes back. */
export function samCouple(act: CoupleAct): void {
  void ensureSam().then(() => setTimeout(() => {
    void receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'couple', id: Crypto.randomUUID(), at: new Date().toISOString(), act }).catch(() => undefined);
  }, DELAY_MS));
}

/** Sam removes you (if you removed Sam already, you've both removed each other). */
export function samRemovesYou(): Promise<void> {
  return receiveSampleCut(SAMPLE_FRIEND_ID);
}

const back = (iso: string | null, days: number) => (iso ? new Date(new Date(iso).getTime() - days * DAY_MS).toISOString() : iso);

/** As if the waits had passed: an ending's 3 days, a request's 7 days. */
export async function skipCoupleWait(): Promise<void> {
  const c = await settingsRepository.getCouple();
  await settingsRepository.setCouple({
    ...c,
    since: c.status === 'asking' ? back(c.since, 7) : c.since,
    ending: c.ending ? { ...c.ending, at: back(c.ending.at, 3)! } : null,
    asks: c.asks.map((a) => ({ ...a, at: back(a.at, 7)! })),
  });
  await settleCouple();
}

/** As if everyone blocked had been blocked 7 days ago. */
export async function skipBlockWait(): Promise<void> {
  const db = await getDb();
  for (const b of await sharingRepository.blockedPeople()) {
    if (!b.forgottenAt) await db.runAsync('UPDATE blocked SET blocked_at = ? WHERE id = ?', back(b.blockedAt, 7), b.id);
  }
  await sweepBlocked();
}

/** Sam's page of today arrives (a received page dated today, from the sample friend): Home's couple envelope. */
/** Each tap brings the next kind of page: words, then a voice recording, then a photo (to see each in the envelope). */
let nextKind = 0;
export async function samPageToday(): Promise<'words' | 'voice' | 'photo'> {
  await ensureSam();
  const kind = (['words', 'voice', 'photo'] as const)[nextKind++ % 3]!;
  const id = `seed-letter-today-${Crypto.randomUUID()}`;
  const voice = kind === 'voice' ? generateSeedVoice(`seed-sam-${id}`, 11) : null;
  const photo = kind === 'photo' ? generateSeedPhoto(`seed-sam-${id}`, 4) : null;
  await sharingRepository.keepLetter({
    id, senderId: SAMPLE_FRIEND_ID, senderName: 'Sam', senderPortrait: null,
    memoryDate: toLocalDate(new Date()),
    body: kind === 'voice' ? '' : kind === 'photo' ? 'The sky on the way home.' : 'We walked home in the rain and laughed the whole way.',
    voiceTitle: voice ? 'Rainy walk' : null, voiceMs: voice?.ms ?? null, photoPath: photo, voicePath: voice?.path ?? null,
  });
  return kind;
}

/** The opening as it is when Love view is really turned on: out of the plain view, into Love view. For whoever is together; nobody is told. */
export async function playLoveOpening(): Promise<void> {
  const c = await settingsRepository.getCouple();
  if (c.status !== 'together') { replayLoveOpening(async () => undefined); return; }
  await setCoupleView('normal');
  setTimeout(() => replayLoveOpening(() => setCoupleView('couple')), 2500);
}
