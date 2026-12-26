/**
 * Usernames and friend requests on the server (supabase/migrations/202612170001_usernames.sql). Each person may pick a
 * username so friends can add them by typing it; the server keeps it unique (and the rule in lib/username.ts), and
 * keeps the name, portrait and phone key that go with it, so whoever finds you sees you as you drew yourself.
 * A friend request waits there until it's answered, so it reaches a phone that was off when it was sent.
 * Only short calls: nothing here is a Realtime message.
 */
import { chatsLive } from '../../lib/phoneKeys';
import { shownPortraitCode } from '../../lib/portrait';
import { normalizeUsername, usernameProblem } from '../../lib/username';
import { settingsRepository } from '../settingsRepository';
import { socialClient } from './client';
import { myPublicKey } from './keys';
import { myAccountId, rpc } from './repository';

export type UsernameStatus = 'free' | 'taken' | 'mine' | 'invalid';

/** How long an answer is trusted: typing back over a name doesn't ask again, but a name taken since shows soon. */
const REMEMBER_MS = 30_000;
/** At most this many answers are kept (the oldest goes first): a few bytes each. */
const REMEMBER_MAX = 64;

/** A small map of recent answers, each kept REMEMBER_MS: O(1) to read or write, never more than REMEMBER_MAX. */
function recent<T>() {
  const answers = new Map<string, { value: T; at: number }>();
  return {
    get(key: string): T | undefined {
      const hit = answers.get(key);
      if (!hit) return undefined;
      if (Date.now() - hit.at > REMEMBER_MS) {
        answers.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key: string, value: T) {
      answers.delete(key);
      answers.set(key, { value, at: Date.now() });
      // A Map keeps insertion order: the first key is the oldest.
      if (answers.size > REMEMBER_MAX) answers.delete(answers.keys().next().value as string);
    },
    clear() {
      answers.clear();
    },
  };
}
const statuses = recent<UsernameStatus>();
const people = recent<FoundPerson | null>();

/** Someone found by their username (or who sent you a request), as they show themselves. */
export interface FoundPerson {
  id: string;
  username: string | null;
  name: string;
  portrait: string | null;
  key: string | null;
}

/** Whether a username can be yours: asked as you type. */
export async function usernameStatus(typed: string): Promise<UsernameStatus> {
  const name = normalizeUsername(typed);
  if (usernameProblem(name)) return 'invalid';
  const known = statuses.get(name);
  if (known) return known;
  const status = await rpc('username_status', { p_username: name });
  const answer: UsernameStatus = status === 'free' || status === 'taken' || status === 'mine' ? status : 'invalid';
  statuses.set(name, answer);
  return answer;
}

/** Name, portrait and phone key as your friends should see them. */
async function myCard(): Promise<{ p_name: string; p_portrait: string | null; p_key: string | null }> {
  const { name, portrait } = await settingsRepository.getProfile();
  return { p_name: name || 'Someone', p_portrait: shownPortraitCode(portrait, name) ?? null, p_key: await myPublicKey().catch(() => null) };
}

/**
 * Takes the username, for good. 'taken' when someone got it first, even a moment before; 'set' when this account
 * already has one (it can't be changed: this phone then learns it).
 */
export async function claimUsername(typed: string): Promise<'ok' | 'taken' | 'invalid' | 'set'> {
  const name = normalizeUsername(typed);
  if (usernameProblem(name)) return 'invalid';
  const result = await rpc('claim_username', { p_username: name, ...(await myCard()) });
  // What was free or yours a moment ago may not be now.
  statuses.clear();
  if (result === 'ok') await settingsRepository.setUsername(name);
  if (result === 'set') {
    await refreshMyUsername();
    return 'set';
  }
  return result === 'ok' || result === 'taken' ? result : 'invalid';
}

/** Reads your username from the server (a reinstall, or another phone) into this phone. */
export async function refreshMyUsername(): Promise<void> {
  if (!socialClient || !(await myAccountId())) return;
  const name = await rpc('my_username', {});
  await settingsRepository.setUsername(typeof name === 'string' ? name : '');
}

/** Your name or portrait changed: the copy behind your username follows. Nothing without a username. */
export async function updateMyProfile(): Promise<void> {
  if (!socialClient || !(await settingsRepository.getUsername())) return;
  await rpc('update_my_profile', await myCard());
}

/**
 * The copy behind your username has the key of the phone your chats live on. It used to follow only a changed name or portrait, so after a reinstall whoever added you
 * by username got the old phone's key, and neither of you could open what the other sent (2026-12-25). Says where they live now; a phone they moved away from
 * leaves it alone. Null without a username: there is nothing to tell phones apart by.
 */
export async function settleMyPhone(): Promise<ReturnType<typeof chatsLive> | null> {
  const username = await settingsRepository.getUsername();
  if (!socialClient || !username) return null;
  people.clear();
  const mine = await myPublicKey();
  const card = await findUsername(username);
  if (!card) return null;
  const live = chatsLive(card.key, mine, await settingsRepository.getToldKey());
  if (live === 'moved') return live;
  if (live !== 'here') {
    await updateMyProfile();
    people.clear();
  }
  await settingsRepository.setToldKey(mine);
  return live;
}

/** Exactly that username, or null. */
export async function findUsername(typed: string): Promise<FoundPerson | null> {
  const name = normalizeUsername(typed);
  if (usernameProblem(name)) return null;
  const known = people.get(name);
  if (known !== undefined) return known;
  const rows = (await rpc('find_username', { p_username: name })) as { user_id: string; username: string; name: string; portrait: string | null; public_key: string | null }[] | null;
  const row = rows?.[0];
  const person = row ? { id: row.user_id.toLowerCase(), username: row.username, name: row.name, portrait: row.portrait, key: row.public_key } : null;
  people.set(name, person);
  return person;
}

/**
 * Names and portraits of people you have, changed on the server since `since` (an ISO time; '' = all), with the newest
 * change's time to pass next time: usually nothing comes back.
 */
export async function profilesOf(ids: readonly string[], since: string): Promise<{ rows: { id: string; username: string; name: string; portrait: string | null }[]; latest: string }> {
  if (!ids.length) return { rows: [], latest: since };
  const rows = (await rpc('profiles_of', { p_ids: ids.slice(0, 500), p_since: since || null })) as { user_id: string; username: string; name: string; portrait: string | null; updated_at: string }[] | null;
  let latest = since;
  for (const r of rows ?? []) if (!latest || Date.parse(r.updated_at) > Date.parse(latest)) latest = r.updated_at;
  return { rows: (rows ?? []).map((r) => ({ id: r.user_id.toLowerCase(), username: r.username, name: r.name, portrait: r.portrait })), latest };
}

/** Leaves a friend request for them on the server (it waits until they answer). */
export async function sendFriendRequest(id: string): Promise<void> {
  await rpc('send_friend_request', { p_to: id.toLowerCase() });
}

/** Friend requests waiting for you, newest first. */
export async function waitingFriendRequests(): Promise<(FoundPerson & { at: number })[]> {
  const rows = (await rpc('my_friend_requests', {})) as { from_id: string; created_at: string; username: string | null; name: string | null; portrait: string | null; public_key: string | null }[] | null;
  return (rows ?? []).map((r) => ({
    id: r.from_id.toLowerCase(),
    username: r.username,
    name: r.name || 'Someone',
    portrait: r.portrait,
    key: r.public_key,
    at: Date.parse(r.created_at) || Date.now(),
  }));
}

/** The request between you and them is answered (either way round): it leaves the server. */
export async function clearFriendRequest(id: string): Promise<void> {
  await rpc('clear_friend_request', { p_other: id.toLowerCase() });
}

