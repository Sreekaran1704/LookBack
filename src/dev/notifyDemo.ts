/**
 * DEV ONLY (Developer panel): shows each live notification without a real friend or a 510 MB download. A message from
 * the sample friend Sam goes through the real receive path (postman.receiveSampleChat → live.notifyMessage), a memory
 * through notifyMemory, and the download bar runs 0 → 100% in a few seconds and then reads "ready".
 */
import * as Crypto from 'expo-crypto';
import { noticesUp, receiveSampleChat } from '../data/social/postman';
import { memoryPreview } from '../lib/notices';
import { notifyMemory, showDownload } from '../notifications/live';
import { sharingRepository } from '../data/sharingRepository';
import { SAMPLE_FRIEND_ID, seedSampleFriend } from './seedFriend';

/** Soon, while Lettersplus is still in front: React Native pauses JS timers once the app leaves the screen. */
const DELAY_MS = 1500;

/** Sam must exist for the notification to have a name and a face. */
async function ensureSam() {
  if (!(await sharingRepository.person(SAMPLE_FRIEND_ID))) await seedSampleFriend();
}

/**
 * In a moment (you stay on this page, not in Sam's chat), Sam sends a text, then a voice message, a song, a wrapped
 * gift, a sticker, and a reply to the first text.
 */
export function samSendsMessages(): void {
  const at = () => new Date().toISOString();
  // A plain id: a reply only keeps one that looks real (lib/chat parseReply).
  const first = Crypto.randomUUID();
  const firstText = 'Found the photo from the beach trip 🌊 you have to see it';
  const steps = [
    () => receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'text', id: first, at: at(), text: firstText }),
    () => receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'voice', id: `seed-msg-${Crypto.randomUUID()}`, at: at(), ms: 12_000, wave: [], ext: 'm4a' }),
    () => receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'song', id: `seed-msg-${Crypto.randomUUID()}`, at: at(), song: { id: 'seed-song', title: 'A little sample song', artist: 'Lettersplus demo', art: '', preview: 'https://audio-ssl.itunes.apple.com/lookback-sample.m4a', startMs: 0, clipMs: 15000, line: 'this one is ours' } }),
    () => receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'text', id: `seed-msg-${Crypto.randomUUID()}`, at: at(), text: 'never shown', opens: new Date(Date.now() + 2 * 86_400_000).toISOString() }),
    () => receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'sticker', id: `seed-msg-${Crypto.randomUUID()}`, at: at(), sticker: '1f973' }),
    // Sam's own first message, answered: 'me' from Sam's side.
    () => receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'text', id: `seed-msg-${Crypto.randomUUID()}`, at: at(), text: 'it is the one with the kite', re: { id: first, text: firstText, by: 'me' } }),
  ];
  void ensureSam().then(() => steps.forEach((step, i) => setTimeout(() => void step().catch(() => undefined), DELAY_MS + i * 1200)));
}

/** In a moment, Sam gives you a memory. */
export function samGivesMemory(): void {
  void ensureSam().then(() => setTimeout(() => void notifyMemory({ gift: 'seed-letter-sam', personId: SAMPLE_FRIEND_ID, name: 'Sam', portrait: null, text: memoryPreview('December 15, 2025') }), DELAY_MS));
}

/** A pretend download: 0 → 100% over ~8 s, then ready. */
export function downloadDemo(): void {
  let p = 0;
  const tick = () => {
    p = Math.min(1, p + 0.031);
    showDownload('download-demo', 'Voice to text', '510 MB', p >= 1 ? 'done' : { progress: p });
    if (p < 1) setTimeout(tick, 250);
  };
  tick();
}

/** What a push from Sam brings while Lettersplus is closed (index.ts), through the real receive path. */
export async function samWakesYou(what: string): Promise<void> {
  await ensureSam();
  const id = Crypto.randomUUID();
  const at = new Date().toISOString();
  if (what === 'ask' || what === 'miss') await receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'couple', id, at, act: what });
  else await receiveSampleChat(SAMPLE_FRIEND_ID, { kind: 'text', id, at, text: 'Are you still up?' });
  await noticesUp();
}
