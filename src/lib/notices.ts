/**
 * What Lettersplus's live notifications say (pure, tested): a friend's message or memory, a model downloading, and what
 * a playing song or voice shows on the lock screen. Warm and short, never the words of a gift that's still wrapped.
 */
import { countdown } from './chat';

/** What a message notification needs to know about the message (a slice of lib/chat's ChatMessage). */
export type NoticeMessage =
  | { kind: 'text'; text: string; opens?: string | null }
  | { kind: 'voice'; ms: number }
  | { kind: 'song'; song: { title: string; artist: string; line?: string | null } }
  | { kind: 'sticker' }
  | { kind: 'gif' }
  | { kind: 'image'; ext: string };

const PREVIEW_MAX = 140;

/** One line, at most `max` letters (an ellipsis when cut). */
export function oneLine(text: string, max = PREVIEW_MAX): string {
  const plain = text.replace(/\s+/g, ' ').trim();
  const letters = [...plain];
  return letters.length > max ? `${letters.slice(0, max - 1).join('').trimEnd()}…` : plain;
}

/** "0:07", "1:00". */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The line a message notification shows under the friend's name. A wrapped gift never shows its words. */
export function messagePreview(m: NoticeMessage, now: Date): string {
  if (m.kind === 'sticker') return 'Sent a sticker';
  if (m.kind === 'gif') return 'Sent a GIF';
  if (m.kind === 'image') return m.ext === 'gif' ? 'Sent a GIF' : 'Sent a sticker';
  if (m.kind === 'voice') return m.ms > 0 ? `🎤 Voice message · ${clock(m.ms)}` : '🎤 Voice message';
  if (m.kind === 'song') {
    const line = m.song.line ? ` — “${oneLine(m.song.line, 60)}”` : '';
    return `🎵 ${oneLine(m.song.title, 50)} · ${oneLine(m.song.artist, 40)}${line}`;
  }
  if (m.opens && new Date(m.opens).getTime() > now.getTime()) {
    const left = countdown(m.opens, now);
    return left ? `🎁 A wrapped gift · opens in ${left}` : '🎁 A wrapped gift';
  }
  return oneLine(m.text) || '💬 A message';
}

/** A friend notification's title, saying what it is. */
export function friendTitle(name: string, kind: 'Message' | 'Memory'): string {
  return kind === 'Message' ? `${name} sent you a message` : `${name} gave you a memory`;
}

/** A memory (a page) a friend gave you: "💌 A letter from December 4". */
export function memoryPreview(displayDate: string): string {
  return `💌 A letter from ${displayDate}`;
}

/** Where tapping a friend's notification goes (expo-router path behind the app's scheme). */
export function chatLink(personId: string): string {
  return `yearbook:///person/${encodeURIComponent(personId)}`;
}

export type DownloadStage = { progress: number } | 'done' | 'failed';

/** A model download's notification: title, line and percent (-1 = no bar). */
export function downloadNotice(what: string, size: string, stage: DownloadStage): { title: string; text: string; percent: number; ongoing: boolean } {
  if (stage === 'done') return { title: `${what} is ready`, text: 'All on your phone. Nothing you say leaves it.', percent: -1, ongoing: false };
  if (stage === 'failed') return { title: `${what} didn't download`, text: 'Check your connection and try again in You → Settings.', percent: -1, ongoing: false };
  const percent = Math.max(0, Math.min(100, Math.floor(stage.progress * 100)));
  return { title: `Downloading ${what}`, text: `${percent}% of ${size} · keep Lettersplus open`, percent, ongoing: true };
}

/**
 * Whether a download's notification should be redrawn: a new whole percent, at most every `minMs` (Android drops
 * updates that come faster than ~5 a second).
 */
export function shouldRedraw(last: { percent: number; at: number } | null, percent: number, at: number, minMs = 400): boolean {
  if (!last) return true;
  return percent !== last.percent && (at - last.at >= minMs || percent === 100);
}

/** The lock screen's words for a voice note: a friend's message, or your own page. */
export function voiceNowPlaying(from: { friend: string } | { day: string }): { title: string; artist: string } {
  return 'friend' in from
    ? { title: `Voice message from ${from.friend}`, artist: 'Lettersplus' }
    : { title: `Your voice note · ${from.day}`, artist: 'Lettersplus' };
}
