/**
 * Live notifications, the way messaging apps do them (Android, `modules/lookback-notify`):
 * - a friend's message or memory as a conversation: their portrait, "Sam sent you a message" / "Sam gave you a memory" as
 *   the title, one notification per friend with new lines under the earlier ones; tap → their chat (or the memory).
 *   Never while you're looking at that chat, and cleared when you open it.
 * - a model download's progress bar (Turn voice into text), turning into "ready" or an error.
 * On iPhone (no module) a message falls back to an ordinary expo notification.
 */
import * as Notifications from 'expo-notifications';
import { AppState } from 'react-native';
import { cancelNotice, notifySupported, postConversation, postProgress } from '../../modules/lookback-notify';
import { chatLink, downloadNotice, friendTitle, shouldRedraw, type DownloadStage } from '../lib/notices';
import { defaultPortrait, parsePortrait } from '../lib/portrait';
import { DOWNLOADS_CHANNEL_ID, ensureLiveChannels, MESSAGES_CHANNEL_ID } from './scheduler';

/** The chat on screen right now (its friend's id), if any. */
let chatOnScreen: string | null = null;

/** The chat page says when it's in front (and when it isn't): its friend's notifications stay quiet then. */
export function setChatOnScreen(personId: string | null): void {
  chatOnScreen = personId;
  if (personId) clearChatNotice(personId);
  backInFront ??= AppState.addEventListener('change', (next) => {
    // Back in Lettersplus on their chat: what came in meanwhile is being read now.
    if (next === 'active' && chatOnScreen) clearChatNotice(chatOnScreen);
  });
}
let backInFront: ReturnType<typeof AppState.addEventListener> | null = null;

/** True while that friend's chat is open and Lettersplus is in front. */
export function isChatOnScreen(personId: string): boolean {
  return chatOnScreen === personId && AppState.currentState === 'active';
}

const chatTag = (personId: string) => `chat-${personId}`;
const memoryTag = (personId: string) => `memory-${personId}`;

/** Their portrait as a small PNG (a data URI), painted off screen; null if it can't be (their initial is drawn). */
async function portraitPicture(name: string, code: string | null): Promise<string | null> {
  try {
    const { portraitPartUri } = await import('../components/scrapbook/portraitImage');
    return portraitPartUri(parsePortrait(code) ?? defaultPortrait(name), 'round', 192);
  } catch {
    return null;
  }
}

export interface FriendNotice {
  personId: string;
  name: string;
  /** Their portrait's code (people.portrait), null for their default face. */
  portrait: string | null;
  /** The line under their name (lib/notices messagePreview / memoryPreview). */
  text: string;
}

async function post(kind: 'Message' | 'Memory', tag: string, n: FriendNotice, url: string, data: Record<string, string>) {
  await ensureLiveChannels();
  if (notifySupported) {
    const portrait = await portraitPicture(n.name, n.portrait);
    if (postConversation({ tag, channel: MESSAGES_CHANNEL_ID, title: friendTitle(n.name, kind), name: n.name, text: n.text, portrait, url, friend: n.personId })) return;
  }
  await Notifications.scheduleNotificationAsync({
    identifier: tag,
    content: { title: friendTitle(n.name, kind), body: n.text, data },
    trigger: { channelId: MESSAGES_CHANNEL_ID },
  }).catch(() => undefined);
}

/** Muted in Chatter: their messages arrive and are counted, quietly. */
export async function isMuted(personId: string): Promise<boolean> {
  const { sharingRepository } = await import('../data/sharingRepository');
  return !!(await sharingRepository.person(personId).catch(() => null))?.muted;
}

/** A friend's new message (unless you're in their chat right now). */
export async function notifyMessage(n: FriendNotice): Promise<void> {
  if (isChatOnScreen(n.personId) || (await isMuted(n.personId))) return;
  await post('Message', chatTag(n.personId), n, chatLink(n.personId), { kind: 'chat', person: n.personId });
}

/** A memory (a page) a friend gave you; tapping opens it. */
export async function notifyMemory(n: FriendNotice & { gift: string }): Promise<void> {
  await post('Memory', memoryTag(n.personId), n, `yearbook:///letter/${encodeURIComponent(n.gift)}`, { kind: 'page-kept', gift: n.gift });
}

/** Couple mode (data/social/couple.ts): a request, a yes, an end, a come-back or a Miss you, with their portrait. */
export async function notifyCouple(n: { personId: string; name: string; portrait: string | null; title: string; text: string; url: string }): Promise<void> {
  await ensureLiveChannels();
  const tag = `couple-${n.personId}`;
  if (notifySupported) {
    const portrait = await portraitPicture(n.name, n.portrait);
    if (postConversation({ tag, channel: MESSAGES_CHANNEL_ID, title: n.title, name: n.name, text: n.text, portrait, url: n.url, friend: n.personId })) return;
  }
  await Notifications.scheduleNotificationAsync({
    identifier: tag,
    content: { title: n.title, body: n.text, data: { kind: 'couple', url: n.url, person: n.personId } },
    trigger: { channelId: MESSAGES_CHANNEL_ID },
  }).catch(() => undefined);
}

export function clearCoupleNotice(personId: string): void {
  cancelNotice(`couple-${personId}`);
  void Notifications.dismissNotificationAsync(`couple-${personId}`).catch(() => undefined);
}

/** Opening their chat: their message notifications go. */
export function clearChatNotice(personId: string): void {
  cancelNotice(chatTag(personId));
  void Notifications.dismissNotificationAsync(chatTag(personId)).catch(() => undefined);
}

// ---- downloads

let lastDrawn: { percent: number; at: number } | null = null;

/** A model download's notification: call with progress as it goes, then 'done' or 'failed'. */
export function showDownload(tag: string, what: string, size: string, stage: DownloadStage): void {
  if (!notifySupported) return;
  const n = downloadNotice(what, size, stage);
  const now = Date.now();
  if (typeof stage === 'object') {
    if (!shouldRedraw(lastDrawn, n.percent, now)) return;
    lastDrawn = { percent: n.percent, at: now };
  } else {
    lastDrawn = null;
  }
  void ensureLiveChannels().then(() => postProgress({ tag, channel: DOWNLOADS_CHANNEL_ID, ...n, url: 'yearbook:///settings' }));
}

/** The download's notification goes (turned off before it finished). */
export function hideDownload(tag: string): void {
  lastDrawn = null;
  cancelNotice(tag);
}
