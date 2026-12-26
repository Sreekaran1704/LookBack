/**
 * Which phone someone is on, told by the key it signs with. The server stamps the account every note and envelope comes from, so another key from the same account
 * is that person on a new phone (or after a reinstall): it's let in with a warning (the user, 2026-12-25; it used to be dropped without a word and both of you
 * waited). A key they had already left behind isn't: an old phone still switched on would take the chat back and forth. (Pure, tested.)
 */
export interface PhoneNote { /** When they were first heard from it. */ at: string; /** Keys they've left behind. */ old: string[] }
export type PhoneLog = Readonly<Record<string, PhoneNote>>;
const OLD_MAX = 10;

/** `same`: the phone you know. `learn`: the first key you hear. `new`: another phone of theirs. `refuse`: one they had left, or no key at all. */
export function judgeKey(saved: string | null | undefined, offered: string | null | undefined, note: PhoneNote | undefined): 'same' | 'learn' | 'new' | 'refuse' {
  if (!offered) return 'refuse';
  if (!saved) return 'learn';
  if (saved === offered) return 'same';
  return note?.old.includes(offered) ? 'refuse' : 'new';
}
/** They moved from `left` to another phone, heard from at `at`. */
export function movedPhone(log: PhoneLog, id: string, left: string, to: string, at: string): PhoneLog {
  const old = [...(log[id]?.old ?? []).filter((k) => k !== to && k !== left), left].slice(-OLD_MAX);
  return { ...log, [id]: { at, old } };
}
export function parsePhoneLog(raw: string | null): PhoneLog {
  try {
    const v: unknown = JSON.parse(raw || '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).flatMap(([id, n]) => {
      const note = n as Partial<PhoneNote> | null;
      return note && typeof note.at === 'string' && Array.isArray(note.old) ? [[id, { at: note.at, old: note.old.filter((k): k is string => typeof k === 'string') }]] : [];
    }));
  } catch {
    return {};
  }
}

/**
 * Where your own chats live: one phone, the last you signed in on. `server`: the key behind your username; `told`: the key this phone last put there.
 * `here`: this phone. `first`: nobody's yet. `takeOver`: another phone's, and you've just come to this one. `moved`: this phone had them, and another has taken over.
 */
export function chatsLive(server: string | null, mine: string, told: string | null): 'here' | 'first' | 'takeOver' | 'moved' {
  if (server === mine) return 'here';
  if (!server) return 'first';
  return told === mine ? 'moved' : 'takeOver';
}
