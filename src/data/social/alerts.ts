import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { socialClient } from './client';
import { rpc } from './repository';

/**
 * Alerts like Blip's: when you give someone a page and their LookBack is closed, they get a notification ("Sree has a
 * page for you"), sent by the server's `alert` function: through Firebase Cloud Messaging to Android, and straight to
 * Apple (APNs) for an iPhone, whose push address is its APNs device token. The alert carries no part of
 * the memory: tapping it opens LookBack, and the page comes across phone to phone.
 */

let listening = false;

/** Tells the server where to reach this phone (its push address), and keeps it current. */
export async function registerForAlerts(): Promise<void> {
  if ((Platform.OS !== 'android' && Platform.OS !== 'ios') || !socialClient) return;
  // Android keeps the one-argument call (an 'android' address), so it works whether or not the server has the
  // iPhone migration (202612050001_ios_alerts.sql) yet.
  const save = (token: string) => rpc('save_push_token', Platform.OS === 'ios' ? { p_token: token, p_platform: 'ios' } : { p_token: token });
  const { data } = await Notifications.getDevicePushTokenAsync();
  if (typeof data === 'string' && data) await save(data);
  if (listening) return;
  listening = true;
  Notifications.addPushTokenListener(({ data: next }) => {
    if (typeof next === 'string' && next) void save(next).catch(() => undefined);
  });
}

/** Signing out: no more alerts to this phone. */
export async function forgetAlerts(): Promise<void> {
  await rpc('forget_push_token', {}).catch(() => undefined);
}

/**
 * Sends someone the alert that you have a page for them (`page`), or that a message of yours waits sealed in their
 * mailbox (`chat`: on Android a silent push that wakes their LookBack to collect it and show it with your portrait), or
 * that you asked to be their friend (`friend`: "👋 Sree wants to be friends").
 */
export async function alertPerson(to: string, name: string, kind: 'page' | 'chat' | 'friend' = 'page'): Promise<boolean> {
  if (!socialClient) return false;
  const { data, error } = await socialClient.functions.invoke<{ sent?: boolean }>('alert', { body: kind === 'page' ? { to, name } : { to, name, kind } });
  return !error && !!data?.sent;
}
