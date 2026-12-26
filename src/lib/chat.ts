/**
 * Chat between friends (on the person page, as soon as both have added each other): text, voice, songs, stickers,
 * GIFs, replies and reactions, and quoting lines into today's page. Pure module (no React Native imports), tested in
 * __tests__/chat.test.ts.
 *
 * A message travels sealed for the other phone (lib/mailbox.ts sealPage, the same as a page in the mailbox): inside a
 * short note when both are online, or left in the sealed mailbox when not (voice always goes that way). Inside the
 * seal it is `CHAT_MAGIC`, one line of JSON, then the recording's bytes for a voice message. Pages and messages share
 * the mailbox; the magic tells them apart.
 */

import { parseSong, type Song } from './song';
import { isEmojiCode } from './googleEmoji';
import { COUPLE_ACTS, type CoupleAct } from './couple';

export const CHAT_MAGIC = 'LBCHAT1\n';
/** The longest text message. */
export const TEXT_MAX = 2000;
/** The longest voice message (the same minute as a voice memory). */
export const VOICE_MAX_MS = 60_000;
/** The reactions offered (a reaction of '' takes yours away). */
export const REACTIONS = ['❤️', '😂', '😮', '😢', '😍', '👍'] as const;

/**
 * What a message answers (like WhatsApp's reply): the message's id, a short line of it, and who wrote it as the sender
 * sees it ('me': the sender's own message, 'you': the receiver's). The line travels so the reply reads even where the
 * original is gone.
 */
export interface Reply { id: string; text: string; by: 'me' | 'you' }
/** A sticker is one of Google's animated emoji, by its Noto code ("1f602"; lib/googleEmoji.ts). */
export type StickerName = string;
/** A GIF from GIPHY: only its picture's address and size travel (the picture loads from GIPHY's servers). */
export interface Gif { url: string; w: number; h: number; title: string }
/** Where a GIF may load from: GIPHY's own picture servers, over https. */
const GIF_HOST = /^https:\/\/(media\d?|i)\.giphy\.com\//;
/** The longest line of a replied-to message kept with a reply. */
export const REPLY_MAX = 120;
/** What a keyboard picture may be (Gboard sends GIF, PNG, WebP or JPEG). */
export const IMAGE_EXTS = ['gif', 'png', 'webp', 'jpg'] as const;
export type ImageExt = (typeof IMAGE_EXTS)[number];
/** The biggest keyboard picture sent (the module refuses bigger), and the largest side. */
export const IMAGE_MAX_BYTES = 3 * 1024 * 1024;
const IMAGE_SIDE_MAX = 4096;

export type ChatMessage =
  /** `opens`: a time bomb, sent now but wrapped like a gift they can't open until then (ISO). */
  | { kind: 'text'; id: string; at: string; text: string; opens?: string; re?: Reply }
  | { kind: 'voice'; id: string; at: string; ms: number; wave: number[]; ext: string; re?: Reply }
  /** A song from the catalog: ten seconds of its preview, and a line with it (see lib/song.ts). */
  | { kind: 'song'; id: string; at: string; song: Song; re?: Reply }
  | { kind: 'sticker'; id: string; at: string; sticker: StickerName; re?: Reply }
  | { kind: 'gif'; id: string; at: string; gif: Gif; re?: Reply }
  /** A picture from the keyboard (a Gboard sticker or GIF): its file travels sealed with it, like a voice message. */
  | { kind: 'image'; id: string; at: string; w: number; h: number; ext: ImageExt; re?: Reply }
  | { kind: 'react'; id: string; at: string; target: string; emoji: string }
  /** "I've seen these" (their ticks turn to seen; a seen message can't be deleted for everyone). */
  | { kind: 'read'; id: string; at: string; ids: string[] }
  /** Delete for everyone: take this message of mine away on your phone (and your Drive). */
  | { kind: 'unsend'; id: string; at: string; target: string }
  /** Couple mode (lib/couple.ts): a request, an answer, an end, a come-back or a Miss you. Never shown in the chat. */
  | { kind: 'couple'; id: string; at: string; act: CoupleAct }
  /** "I removed you" at `at` (lib/friendship.ts): if you removed me too, we both delete what we shared. Never shown. */
  | { kind: 'cut'; id: string; at: string };

/** How far ahead a message can be scheduled, or a time bomb set to open. */
export const AHEAD_MAX_DAYS = 365;
const AHEAD_MAX_MS = (AHEAD_MAX_DAYS + 2) * 86_400_000;

/** What's left of a countdown, short ("0:42", "12:05", "5 h 20 min", "2 d 4 h"), or null once it has run out. */
export function countdown(until: string, now: Date): string | null {
  const ms = new Date(until).getTime() - now.getTime();
  if (!(ms > 0)) return null;
  const s = Math.ceil(ms / 1000);
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const m = Math.floor(s / 60);
  if (m < 24 * 60) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
}

/** The soonest a message can be scheduled or a time bomb open (any sooner is just sending it). */
export const LATER_MIN_MS = 60_000;

/** The days a date wheel offers, from today on: "Today", "Tomorrow", then "Wed, 16 Dec" (local time). */
export function dayChoices(now: Date, count = AHEAD_MAX_DAYS): { label: string; day: Date }[] {
  return Array.from({ length: count }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow'
      : `${day.toLocaleDateString('en-GB', { weekday: 'short' })}, ${day.getDate()} ${day.toLocaleDateString('en-GB', { month: 'short' })}${day.getFullYear() !== now.getFullYear() ? ` ${day.getFullYear()}` : ''}`;
    return { label, day };
  });
}

/** A day from the wheel and a time from the clock wheels → that moment (local time). */
export function atDayTime(day: Date, hour: number, minute: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
}

/** Whether a picked moment is far enough ahead to schedule (a minute or more). */
export function laterEnough(at: Date, now: Date): boolean {
  return at.getTime() - now.getTime() >= LATER_MIN_MS;
}

/**
 * What was typed into the schedule sheet's hour (1–12) or minute (0–59) box: the number, 'empty' while it's cleared,
 * or 'invalid' (out of range). An invalid box is never quietly read as its first digit (a review typed 75 minutes and
 * got :07): it's marked and Continue waits until it's fixed.
 */
export type TypedTime = number | 'empty' | 'invalid';
export function readTypedTime(text: string, part: 'hour' | 'minute'): TypedTime {
  const digits = text.replace(/\D/g, '');
  if (!digits) return 'empty';
  if (digits.length > 2 || digits !== text.trim()) return 'invalid';
  const n = Number(digits);
  return part === 'hour' ? (n >= 1 && n <= 12 ? n : 'invalid') : n <= 59 ? n : 'invalid';
}

/**
 * How a message with a chosen moment goes: `later` is sent at that moment (it waits on this phone); `locked` is sent now
 * as a wrapped gift that opens then (a time bomb).
 */
export type DeliveryMode = 'later' | 'locked';
export function deliveryOptions(mode: DeliveryMode, at: Date): { sendAt: string | null; opensAt: string | null } {
  return mode === 'later' ? { sendAt: at.toISOString(), opensAt: null } : { sendAt: null, opensAt: at.toISOString() };
}

/** The most message ids one "read" carries. */
export const READ_MAX = 200;

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const enc = new TextEncoder();
const dec = new TextDecoder();
const MAGIC = enc.encode(CHAT_MAGIC);

/** Message (and, for voice, the recording; for a keyboard picture, its file) → the bytes that get sealed. */
export function packChat(m: ChatMessage, audio: Uint8Array | null = null): Uint8Array {
  const head = enc.encode(`${JSON.stringify(m)}\n`);
  const body = (m.kind === 'voice' || m.kind === 'image') && audio ? audio : new Uint8Array(0);
  const out = new Uint8Array(MAGIC.length + head.length + body.length);
  out.set(MAGIC, 0);
  out.set(head, MAGIC.length);
  out.set(body, MAGIC.length + head.length);
  return out;
}

/** Whether opened bytes are a chat message (and not a page). */
export function isChat(bytes: Uint8Array): boolean {
  return bytes.length > MAGIC.length && MAGIC.every((b, i) => bytes[i] === b);
}

/** Opened bytes → the message (checked) and a voice message's recording. Null if it isn't a valid message. */
export function unpackChat(bytes: Uint8Array, expectedId?: string): { message: ChatMessage; audio: Uint8Array | null } | null {
  if (!isChat(bytes)) return null;
  const rest = bytes.subarray(MAGIC.length);
  const nl = rest.indexOf(10);
  if (nl < 0 || nl > 8000) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(dec.decode(rest.subarray(0, nl))) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!raw || typeof raw.id !== 'string' || !ID.test(raw.id) || typeof raw.at !== 'string' || raw.at.length > 40) return null;
  if (expectedId && raw.id.toLowerCase() !== expectedId.toLowerCase()) return null;
  const id = raw.id.toLowerCase();
  const at = raw.at;
  const reply = parseReply(raw.re);
  const re = reply ? { re: reply } : {};
  if (raw.kind === 'sticker') {
    if (!isEmojiCode(raw.sticker)) return null;
    return { message: { kind: 'sticker', id, at, sticker: raw.sticker, ...re }, audio: null };
  }
  if (raw.kind === 'image') {
    const ext = IMAGE_EXTS.find((e) => e === raw.ext);
    const w = typeof raw.w === 'number' && Number.isFinite(raw.w) ? Math.round(raw.w) : 0;
    const h = typeof raw.h === 'number' && Number.isFinite(raw.h) ? Math.round(raw.h) : 0;
    const file = rest.subarray(nl + 1);
    if (!ext || w < 1 || h < 1 || w > IMAGE_SIDE_MAX || h > IMAGE_SIDE_MAX || file.length === 0 || file.length > IMAGE_MAX_BYTES) return null;
    return { message: { kind: 'image', id, at, w, h, ext, ...re }, audio: new Uint8Array(file) };
  }
  if (raw.kind === 'gif') {
    const gif = parseGif(raw.gif);
    if (!gif) return null;
    return { message: { kind: 'gif', id, at, gif, ...re }, audio: null };
  }
  if (raw.kind === 'text') {
    if (typeof raw.text !== 'string' || !raw.text.trim() || raw.text.length > TEXT_MAX) return null;
    const sent = Date.parse(at);
    const opens = typeof raw.opens === 'string' && raw.opens.length <= 40 ? Date.parse(raw.opens) : NaN;
    const wrapped = Number.isFinite(opens) && Number.isFinite(sent) && opens > sent && opens - sent <= AHEAD_MAX_MS;
    return { message: { kind: 'text', id, at, text: raw.text, ...(wrapped ? { opens: new Date(opens).toISOString() } : {}), ...re }, audio: null };
  }
  if (raw.kind === 'react') {
    if (typeof raw.target !== 'string' || !ID.test(raw.target) || typeof raw.emoji !== 'string') return null;
    if (raw.emoji !== '' && !(REACTIONS as readonly string[]).includes(raw.emoji)) return null;
    return { message: { kind: 'react', id, at, target: raw.target.toLowerCase(), emoji: raw.emoji }, audio: null };
  }
  if (raw.kind === 'read') {
    const ids = Array.isArray(raw.ids) ? raw.ids.filter((v): v is string => typeof v === 'string' && ID.test(v)).slice(0, READ_MAX).map((v) => v.toLowerCase()) : [];
    if (!ids.length) return null;
    return { message: { kind: 'read', id, at, ids }, audio: null };
  }
  if (raw.kind === 'cut') return { message: { kind: 'cut', id, at }, audio: null };
  if (raw.kind === 'couple') {
    const act = COUPLE_ACTS.find((a) => a === raw.act);
    return act ? { message: { kind: 'couple', id, at, act }, audio: null } : null;
  }
  if (raw.kind === 'unsend') {
    if (typeof raw.target !== 'string' || !ID.test(raw.target)) return null;
    return { message: { kind: 'unsend', id, at, target: raw.target.toLowerCase() }, audio: null };
  }
  if (raw.kind === 'song') {
    const song = parseSong(raw.song);
    if (!song) return null;
    return { message: { kind: 'song', id, at, song, ...re }, audio: null };
  }
  if (raw.kind === 'voice') {
    const ms = typeof raw.ms === 'number' && Number.isFinite(raw.ms) ? Math.min(Math.max(0, Math.round(raw.ms)), VOICE_MAX_MS) : 0;
    const wave = Array.isArray(raw.wave) ? raw.wave.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)).slice(0, 200).map((v) => Math.min(1, Math.max(0, v))) : [];
    const ext = typeof raw.ext === 'string' && /^[a-z0-9]{1,5}$/.test(raw.ext) ? raw.ext : 'm4a';
    const audio = rest.subarray(nl + 1);
    if (audio.length === 0 || audio.length > 5 * 1024 * 1024) return null;
    return { message: { kind: 'voice', id, at, ms, wave, ext, ...re }, audio: new Uint8Array(audio) };
  }
  return null;
}

/**
 * Whether a message of yours can still be deleted for everyone: only until they've seen it (and never theirs).
 */
/**
 * Whether a chat item can go into the picture saved on today's page: not a page that is no longer in your diary
 * (nothing to show), not a gift still wrapped (its words stay hidden), not a message still waiting to be sent.
 */
export function canSaveToToday(item: { kind: string; available: boolean; wrapped: boolean; state: string }): boolean {
  if (item.kind === 'love' || (item.kind === 'page' && !item.available)) return false;
  return !item.wrapped && item.state !== 'scheduled';
}

export function canUnsend(m: { mine: boolean; state: string }): boolean {
  return m.mine && m.state !== 'seen';
}

/** A reply as it arrived (checked), or null. */
export function parseReply(raw: unknown): Reply | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !ID.test(r.id)) return null;
  if (r.by !== 'me' && r.by !== 'you') return null;
  const text = typeof r.text === 'string' ? replyLine(r.text) : '';
  return { id: r.id.toLowerCase(), text, by: r.by };
}

/** A GIF as it arrived (checked: GIPHY's https servers only, a sane size), or null. */
export function parseGif(raw: unknown): Gif | null {
  const g = raw as Record<string, unknown> | null;
  if (!g || typeof g !== 'object' || typeof g.url !== 'string' || g.url.length > 500 || !GIF_HOST.test(g.url)) return null;
  const w = typeof g.w === 'number' && Number.isFinite(g.w) ? Math.round(g.w) : 0;
  const h = typeof g.h === 'number' && Number.isFinite(g.h) ? Math.round(g.h) : 0;
  if (w < 1 || h < 1 || w > 4000 || h > 4000) return null;
  const title = typeof g.title === 'string' ? g.title.slice(0, 120) : '';
  return { url: g.url, w, h, title };
}

/** One short line of a message for a reply: newlines folded, at most REPLY_MAX characters. */
export function replyLine(text: string): string {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length > REPLY_MAX ? `${one.slice(0, REPLY_MAX - 1).trimEnd()}…` : one;
}

/** The line a reply shows for the message it answers (words for text; what it was for anything else). */
export function replyText(kind: string, body: string): string {
  if (kind === 'voice') return '🎤 Voice message';
  if (kind === 'song') return '🎵 A song';
  if (kind === 'sticker') return 'Sticker';
  if (kind === 'gif') return 'GIF';
  if (kind === 'image') return imageIsGif(body) ? 'GIF' : 'Sticker';
  if (kind === 'page') return '💌 A letter';
  return replyLine(body);
}

/** A keyboard picture's kept body (JSON `{ w, h, ext }`) says it's a GIF. */
export function imageIsGif(body: string): boolean {
  return /"ext":"gif"/.test(body);
}

/** A keyboard picture's size from its kept body, or null. */
export function imageSize(body: string): { w: number; h: number } | null {
  try {
    const v = JSON.parse(body) as { w?: unknown; h?: unknown };
    return typeof v.w === 'number' && typeof v.h === 'number' && v.w > 0 && v.h > 0 ? { w: v.w, h: v.h } : null;
  } catch {
    return null;
  }
}

/** A reply as kept on the receiving phone: the sender's 'me' is the receiver's 'you', and the other way round. */
export function flipReply(r: Reply): Reply {
  return { ...r, by: r.by === 'me' ? 'you' : 'me' };
}

/** Each person's latest reaction on one thing (a later one replaces theirs; '' takes it away). */
export function reactionsOn<R extends { target: string; from: string; emoji: string; at: string }>(target: string, all: readonly R[]): R[] {
  const latest = new Map<string, R>();
  for (const r of all) {
    if (r.target !== target) continue;
    const seen = latest.get(r.from);
    if (!seen || r.at >= seen.at) latest.set(r.from, r);
  }
  return [...latest.values()].filter((r) => r.emoji !== '').sort((a, b) => a.at.localeCompare(b.at));
}

/** Lines picked to quote, each with who wrote it, as one quote for a diary page. */
export function formatQuote(lines: readonly { text: string; who: string }[]): string {
  const out: string[] = [];
  for (const l of lines) {
    const text = l.text.trim();
    if (!text) continue;
    out.push(`“${text}” — ${l.who}`);
  }
  return out.join('\n');
}

/** Adds a quote to the end of a page's words (a blank line between), or starts the page with it. */
export function appendQuote(existing: string, quote: string): string {
  const q = quote.trim();
  if (!q) return existing;
  const e = existing.trimEnd();
  return e ? `${e}\n\n${q}` : q;
}

/** The quick times under a scheduled message's time boxes (minutes since midnight): morning, noon, evening, night. */
export const QUICK_TIMES = [9 * 60, 12 * 60, 18 * 60, 21 * 60] as const;

/** The quick times on a day: each as a moment, and whether it is still far enough ahead to pick. */
export function quickTimes(day: Date, now: Date): { minutes: number; at: Date; open: boolean }[] {
  return QUICK_TIMES.map((minutes) => {
    const at = atDayTime(day, Math.floor(minutes / 60), minutes % 60);
    return { minutes, at, open: laterEnough(at, now) };
  });
}
