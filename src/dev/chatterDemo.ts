import { useSyncExternalStore } from 'react';
import type { TalkFacts } from '../lib/chatter';

/** DEV ONLY. Pretend people for looking at Chatter in every state it can be in: in memory only, never on the account, in a chat or in Drive; a restart forgets them. */
export interface PretendFriend extends TalkFacts { name: string; portrait: string | null; /** What was said before. */ thread?: NonNullable<TalkFacts['message']>[] }
interface Pretend { say: string; signedOut?: boolean; friends?: PretendFriend[]; problem?: boolean }

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const friend = (name: string, more: Partial<PretendFriend> = {}): PretendFriend =>
  ({ id: `seed-chatter-${name.toLowerCase()}`, name, portrait: null, reach: 'yes', addedAt: ago(900), message: null, given: null, received: null, unread: 0, ...more });
const text = (body: string, hours: number, more: Partial<NonNullable<TalkFacts['message']>> = {}) => ({ mine: false, kind: 'text', body, voiceMs: null, at: ago(hours), state: 'read' as const, ...more });
const LONG = 'I read your letter twice on the train and then once more at home, out loud, so the cat could hear it too. Come over on Saturday, I will make the soup you like and we can look for the photo.';

/** A talk of a few days, for scrolling back on the card. */
const TALK = [text('The harbour was full of kites today, you would have loved it', 70), text('Send me a photo next time!', 69, { mine: true, state: 'seen' }), text(LONG, 48), text('1f970', 47, { mine: true, kind: 'sticker' }),
  text('', 40, { kind: 'voice', voiceMs: 12_000 }), text('Ha, the cat', 39, { mine: true, state: 'seen' }), text('Same spot this weekend?', 28, { mine: true, state: 'seen' })];
const STATES: Pretend[] = [
  { say: 'Chatter: the real page' },
  { say: 'Pretending: signed out', signedOut: true },
  { say: 'Pretending: no friends yet', friends: [] },
  { say: 'Pretending: nobody has added you back', friends: [friend('Noor', { reach: 'waiting' })], problem: true },
  { say: 'Pretending: a new friend, nothing said', friends: [friend('Noor')] },
  { say: 'Pretending: a friend back on an old phone', friends: [friend('Noor', { message: text('Did it arrive?', 4), oldPhone: true }), friend('Ivo', { message: text('See you', 30) })] },
  { say: 'Pretending: a long message, several new', friends: [friend('Bartholomew', { message: text(LONG, 1), unread: 3 }), friend('Noor', { message: text('Did it arrive?', 4), unread: 1 }), friend('Ivo', { message: text('', 30, { kind: 'voice', voiceMs: 12_000 }) })] },
  { say: 'Pretending: they answered you', friends: [friend('Noor', { message: text('Yes! I’ll bring the blanket and the good biscuits', 9, { reply: { id: 'x', text: 'Same spot this weekend?', by: 'me' } }), unread: 1, thread: TALK }), friend('Ivo')] },
  { say: 'Pretending: your own words, read', friends: [friend('Noor', { message: text('Yes, bring the blanket', 3, { mine: true, state: 'seen' }), received: { receivedAt: ago(30), memoryDate: '2026-12-14' } }), friend('Ivo')] },
  { say: 'Pretending: a gift that’s still wrapped', friends: [friend('Noor', { message: text('x', 1, { opensAt: new Date(Date.now() + 2 * 86_400_000).toISOString() }), unread: 1 }), friend('Ivo', { reach: 'gone' })] },
  ...([['a song', 'song', JSON.stringify({ id: '1', title: 'Kites over the harbour', artist: 'The Long Afternoon', art: '', preview: 'https://audio-ssl.itunes.apple.com/pretend.m4a', startMs: 0, clipMs: 15000, line: '' })], ['a sticker', 'sticker', '1f970'], ['a voice message', 'voice', ''], ['a GIF', 'gif', '{"url":"https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif","w":480,"h":480,"title":"GIF"}'], ['a picture that’s gone', 'image', '{"w":300,"h":200,"ext":"png"}']] as const).map(([what, kind, body]) =>
    ({ say: `Pretending: ${what}`, friends: [friend('Noor', { message: text(body, 26, { kind, voiceMs: kind === 'voice' ? 12_000 : null, voiceWave: kind === 'voice' ? Array.from({ length: 60 }, (_, i) => Math.abs(Math.sin(i * 0.9) * Math.sin(i * 0.21 + 0.4)) * 0.8 + 0.08) : null }), unread: kind === 'sticker' ? 0 : 2, thread: TALK })] })),
  { say: 'Pretending: a letter from them', friends: [friend('Noor', { received: { receivedAt: ago(1), memoryDate: '2026-12-14' }, unread: 1 })] },
  { say: 'Pretending: many friends', friends: ['Noor', 'Ivo', 'Mei', 'Ada', 'Luca', 'Zara', 'Tomas', 'Elif', 'Kofi', 'Ines', 'Yuki', 'Omar', 'Greta', 'Paulo'].map((n, i) =>
    friend(n, i === 13 ? { reach: 'waiting' } : i % 3 ? { message: text(i % 2 ? 'See you on Sunday then' : 'Yes, bring the blanket', 3 + i * 20, { mine: !!(i % 2), state: i % 2 ? 'seen' : 'read' }) } : { given: { givenAt: ago(2 + i * 20), memoryDate: '2026-12-14', state: 'kept' } })) },
];

let at = 0;
const listeners = new Set<() => void>();
let shown: Pretend = STATES[0]!;
export const pretendThread = (id: string) => shown.friends?.find((f) => f.id === id)?.thread ?? [];
export function nextChatter(): string {
  at = (at + 1) % STATES.length;
  shown = STATES[at]!;
  listeners.forEach((tell) => tell());
  return STATES[at]!.say;
}
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
};
export function usePretendChatter(): Pretend { return useSyncExternalStore(subscribe, () => shown); }
