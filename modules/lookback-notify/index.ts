import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

interface LookBackNotifyModule {
  conversation(tag: string, channel: string, title: string, name: string, text: string, portrait: string | null, url: string, friend: string): boolean;
  progress(tag: string, channel: string, title: string, text: string, percent: number, ongoing: boolean, url: string): void;
  cancel(tag: string): void;
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<LookBackNotifyModule>('LookBackNotify') : null;

/** This build can draw conversations and progress bars (Android with the module built in). */
export const notifySupported = native !== null;

/**
 * A conversation line from a friend with their portrait (a PNG data URI, or null for their initial), their name and a
 * title that says what it is ("Sam sent you a message"); one notification per `tag`, new lines added under the earlier ones. Returns
 * false when it couldn't be shown (no module, or notifications off).
 */
export function postConversation(n: {
  tag: string; channel: string; title: string; name: string; text: string; portrait: string | null; url: string;
  /** The friend's id: their conversation shortcut, which opens their chat. */
  friend: string;
}): boolean {
  if (!native) return false;
  try {
    return native.conversation(n.tag, n.channel, n.title, n.name, n.text, n.portrait, n.url, n.friend);
  } catch {
    return false;
  }
}

/** A download's progress bar: `percent` 0–100, -1 while unknown; `ongoing` while it runs. */
export function postProgress(n: { tag: string; channel: string; title: string; text: string; percent: number; ongoing: boolean; url: string }): void {
  try {
    native?.progress(n.tag, n.channel, n.title, n.text, n.percent, n.ongoing, n.url);
  } catch {
    // Only a notification.
  }
}

export function cancelNotice(tag: string): void {
  try {
    native?.cancel(tag);
  } catch {
    // Only a notification.
  }
}
