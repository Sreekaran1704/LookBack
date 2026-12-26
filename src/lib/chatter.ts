/**
 * What Chatter says about each friend, and who leads the page. Someone opens it to read what was written to them, then to go on with the talk they were in, so the
 * last thing said is there in its own words, and only one friend leads. (Pure, tested.)
 */
import { countdown, type Reply } from './chat';
import { formatMonthDay, parseLocalDate, toLocalDate } from './dates';
import { clock, oneLine } from './notices';
import { messageWord, sentWord, type MessageState, type SentState } from './sentStatus';

/** Whether they can be written to: yes, not until they add you back, or never again (their account is gone). */
export type Reach = 'yes' | 'waiting' | 'gone';
export interface TalkFacts {
  id: string;
  reach: Reach;
  /** They write from a phone they had left: messages wait until you say it's them. */
  oldPhone?: boolean;
  addedAt: string | null;
  /** The newest message between you, either way. */
  message: { mine: boolean; kind: string; body: string; voiceMs: number | null; at: string; state: MessageState; opensAt?: string | null; unwrapped?: boolean; voicePath?: string | null; voiceWave?: readonly number[] | null; reply?: Reply | null } | null;
  /** The newest letter you gave them, and the newest they gave you. */
  given: { givenAt: string; memoryDate: string | null; state: SentState } | null;
  received: { receivedAt: string; memoryDate: string } | null;
  /** Messages and letters of theirs you haven't opened. */
  unread: number;
  /** Kept at the top. */
  pinned?: boolean;
  /** Their messages come quietly, so they never take the lead by being new. */
  muted?: boolean;
}
export type TalkIcon = 'mic' | 'musical-notes' | 'gift' | 'mail' | 'happy' | 'image';
/** What was sent, when it isn't words: Chatter's lead shows the thing itself. `path` is where a keyboard picture is kept on the phone. */
export type TalkThing = { kind: 'letter' | 'gift' } | { kind: 'voice'; wave: readonly number[]; ms: number } | { kind: 'song' | 'sticker' | 'gif'; body: string } | { kind: 'image'; body: string; path: string | null };
export interface TalkLine {
  /** What their words answer, when they're a reply. */
  reply: Reply | null;
  thing: TalkThing | null;
  words: string;
  /** Somebody's own words (written by hand at the head of the list); everything else is ours, and printed. */
  own: boolean;
  icon: TalkIcon | null;
  /** The same in a row, where there's less room and the time stands beside it. */
  brief: string;
  /** How it stands: "5 new", "Opened". Empty when there's nothing to say. */
  state: string;
  at: string | null;
  unread: number;
}

const letterFrom = (whose: 'Your' | 'A', date: string | null) => ({ words: date ? `${whose} letter from ${formatMonthDay(date)}` : `${whose} letter`, brief: `${whose} letter` });
const songName = (body: string): string => {
  try {
    const { title, artist } = JSON.parse(body) as { title?: unknown; artist?: unknown };
    if (typeof title === 'string' && title) return typeof artist === 'string' && artist ? `${title} · ${artist}` : title;
  } catch { /* An older or broken song still says what it is. */ }
  return 'A song';
};

function said(m: NonNullable<TalkFacts['message']>, now: Date): Pick<TalkLine, 'words' | 'brief' | 'own' | 'icon' | 'thing'> {
  const ours = (thing: TalkThing, icon: TalkIcon, words: string, brief = words) => ({ thing, words, brief, icon, own: false });
  const { body } = m;
  if (m.opensAt && !m.unwrapped) {
    const left = countdown(m.opensAt, now);
    // The words of a gift that's still wrapped are never shown. Yours simply opens when its time comes.
    if (left) return ours({ kind: 'gift' }, 'gift', `A wrapped gift, opens in ${left}`, 'A wrapped gift');
    if (!m.mine) return ours({ kind: 'gift' }, 'gift', 'A gift, ready to unwrap');
  }
  switch (m.kind) {
    case 'voice': return ours({ kind: 'voice', wave: m.voiceWave ?? [], ms: m.voiceMs ?? 0 }, 'mic', m.voiceMs ? `Voice message, ${clock(m.voiceMs)}` : 'Voice message');
    case 'song': return ours({ kind: 'song', body }, 'musical-notes', songName(m.body));
    case 'sticker': return ours({ kind: 'sticker', body }, 'happy', 'A sticker');
    case 'gif': return ours({ kind: 'gif', body }, 'image', 'A GIF');
    case 'image': {
      const thing = { kind: 'image' as const, body, path: m.voicePath ?? null };
      return /"ext":"gif"/.test(body) ? ours(thing, 'image', 'A GIF') : ours(thing, 'happy', 'A sticker');
    }
    // In full: the card scrolls. A row has room for its start.
    default: return { words: m.body.replace(/\s+/g, ' ').trim(), brief: oneLine(m.body), own: true, icon: null, thing: null };
  }
}

/** When something last passed between you, or null. */
export function lastMoment({ message, given, received }: Pick<TalkFacts, 'message' | 'given' | 'received'>): string | null {
  return [message?.at, given?.givenAt, received?.receivedAt].reduce<string | null>((best, at) => (at && (!best || at > best) ? at : best), null);
}

export function talkLine(f: TalkFacts, now: Date): TalkLine {
  const at = lastMoment(f);
  const none = { reply: null, own: false, icon: null, thing: null, state: '', at, unread: f.unread };
  if (f.reach === 'gone') return { ...none, words: 'Deleted their account', brief: 'Deleted their account' };
  if (f.reach === 'waiting' && !f.unread) return { ...none, words: 'Hasn’t added you back yet', brief: 'Hasn’t added you back yet' };
  if (f.oldPhone) return { ...none, words: 'Back on an old phone. Is it them?', brief: 'Back on an old phone. Is it them?' };
  if (!at) return { ...none, words: 'Go first', brief: 'Go first' };
  const fresh = f.unread ? (f.unread === 1 ? 'New' : `${f.unread} new`) : '';
  if (f.message?.at === at) return { ...said(f.message, now), reply: f.message.reply ?? null, at, unread: f.unread, state: fresh || (f.message.mine ? messageWord(f.message.state) ?? '' : '') };
  if (f.received?.receivedAt === at) return { ...none, icon: 'mail', thing: { kind: 'letter' }, ...letterFrom('A', f.received.memoryDate), state: fresh };
  return { ...none, icon: 'mail', thing: { kind: 'letter' }, ...letterFrom('Your', f.given!.memoryDate), state: fresh || sentWord(f.given!.state) };
}

/**
 * Who leads, and the rest in order. An unread friend leads (your partner before anyone, then the newest); with nothing new, your partner, then whoever you last talked
 * with. Someone who can't be written to never leads and comes last.
 */
export function chatterOrder<T extends TalkFacts>(friends: readonly T[], partner: string | null): { lead: T | null; rest: T[]; /** The rows as they stand: whoever you pinned, the one you're talking with, the rest. */ rows: T[] } {
  const rank = (f: T) => (f.reach !== 'yes' && !f.unread ? 2 : f.id === partner ? 0 : 1);
  const sorted = [...friends].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    const [x, y] = [lastMoment(a) ?? a.addedAt ?? '', lastMoment(b) ?? b.addedAt ?? ''];
    return x < y ? 1 : x > y ? -1 : 0;
  });
  const lead = sorted.find((f) => f.unread && !f.muted) ?? sorted.find((f) => rank(f) < 2) ?? null;
  const rest = sorted.filter((f) => f !== lead);
  const all = lead ? [lead, ...rest] : rest;
  return { lead, rest, rows: [...sorted.filter((f) => f.pinned), ...all.filter((f) => !f.pinned)] };
}

/** When, as short as it can be said: the time today, then the day, then the date. `tight` leaves out "Yesterday" (a postmark's ring has no room for it). */
export function talkWhen(at: string | null, now: Date, tight = false): string {
  if (!at) return '';
  const then = new Date(at);
  if (Number.isNaN(then.getTime())) return '';
  const [day, today] = [toLocalDate(then), toLocalDate(now)];
  const number = (d: string) => { const p = parseLocalDate(d); return Math.round(Date.UTC(p.year, p.month - 1, p.day) / 86_400_000); };
  const days = number(today) - number(day);
  if (days <= 0) return then.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 1 && !tight) return 'Yesterday';
  if (days < 7) return then.toLocaleDateString('en-US', { weekday: 'short' });
  if (parseLocalDate(day).year === parseLocalDate(today).year) return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return then.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/** What someone did when it wasn't words, said outright beside the thing: whose it is must never be a guess. */
export const HANDED = { voice: 'sent you a voice message', song: 'sent you a song', sticker: 'sent you a sticker', gif: 'sent you a GIF', image: 'sent you a picture', gift: 'gave you a gift', letter: 'gave you a letter' } as const;

/** The words beside a gift or a letter, once the line above has said what it is. */
export function handedCaption(kind: 'gift' | 'letter', words: string): string {
  return kind === 'letter' ? words.replace(/^A letter from /, 'From ') : words.replace(/^A (wrapped )?gift, /, '').replace(/^./, (c) => c.toUpperCase());
}

/** How many messages the panel can be scrolled back through; the chat itself has the rest. */
export const TALK_BACK = 30;
export interface Said extends TalkLine { mine: boolean }
/**
 * What was said around the exchange, for scrolling back on the panel: everything before their last words (yours that they answered too), and what you've said since,
 * all but your newest, which `exchange` already holds. Oldest first. `more`: the chat goes further back than this.
 */
export function talkAround(f: TalkFacts, messages: readonly NonNullable<TalkFacts['message']>[], now: Date, most = TALK_BACK): { earlier: Said[]; since: Said[]; more: boolean } {
  if (f.reach !== 'yes') return { earlier: [], since: [], more: false };
  const { theirs, yours } = exchange(f, messages, now);
  const newest = f.message;
  const all = newest && !messages.some((m) => m.at === newest.at && m.mine === newest.mine) ? [...messages, newest] : messages;
  const none = { ...f, message: null, given: null, received: null, unread: 0 };
  const line = (facts: Partial<TalkFacts>, mine: boolean): Said => ({ ...talkLine({ ...none, ...facts }, now), mine });
  const said = [...all.map((message) => line({ message }, message.mine)), ...(f.received ? [line({ received: f.received }, false)] : []), ...(f.given ? [line({ given: f.given }, true)] : [])]
    .sort((a, b) => (a.at! < b.at! ? -1 : a.at! > b.at! ? 1 : 0));
  const rest = said.filter((s) => !(s.mine ? s.at === yours?.at : s.at === theirs?.at));
  const before = theirs ? rest.filter((s) => s.at! < theirs.at!) : rest;
  return { earlier: before.slice(-most), since: theirs ? rest.filter((s) => s.at! >= theirs.at!) : [], more: before.length > most };
}

/** What the panel that leads Chatter holds: the last thing THEY said or sent, and what you've said or given since, if anything. Older words of yours never stand there. */
export function exchange(f: TalkFacts, messages: readonly NonNullable<TalkFacts['message']>[], now: Date): { theirs: TalkLine | null; yours: TalkLine | null } {
  const last = (mine: boolean) => [f.message, ...messages].reduce<TalkFacts['message']>((best, m) => (m && m.mine === mine && (!best || m.at > best.at) ? m : best), null);
  const theirs = talkLine({ ...f, message: last(false), given: null }, now);
  const yours = talkLine({ ...f, message: last(true), received: null, unread: 0 }, now);
  if (f.reach !== 'yes') return { theirs, yours: null };
  return { theirs: theirs.at ? theirs : null, yours: yours.at && (!theirs.at || yours.at > theirs.at) ? yours : null };
}

/** How many things said the balloons on Chatter can be flicked back through. */
export const PEEK_BACK = 12;
/** The talk one thing at a time, oldest first, the newest last: what the two people on Chatter say in turn. */
export function talkTurns(f: TalkFacts, messages: readonly NonNullable<TalkFacts['message']>[], now: Date, most = PEEK_BACK): Said[] {
  const { theirs, yours } = exchange(f, messages, now);
  const { earlier, since } = talkAround(f, messages, now, most);
  return [...earlier, ...(theirs ? [{ ...theirs, mine: false }] : []), ...since, ...(yours ? [{ ...yours, mine: true }] : [])].slice(-most);
}
