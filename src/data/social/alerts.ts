import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { socialClient } from './client';
import { rpc } from './repository';

/**
 * Alerts like Blip's: when you give someone a page and their Lettersplus is closed, they get a notification ("Sree has a
 * page for you"), sent by the server's `alert` function: through Firebase Cloud Messaging to Android, and straight to
 * Apple (APNs) for an iPhone, whose push address is its APNs device token. The alert carries no part of
 * the memory: tapping it opens Lettersplus, and the page comes across phone to phone.
 */

let listening = false;
/** How it went with this phone's push address, for the Developer panel: without one nothing rings while Lettersplus is closed. */
let address = 'not tried yet';
export const pushAddressState = () => address;
/** The last answer of the server when you alerted someone. */
let lastAlert = 'none sent since start';
export const lastAlertState = () => lastAlert;

/** Tells the server where to reach this phone (its push address), and keeps it current. */
export async function registerForAlerts(): Promise<void> {
  if ((Platform.OS !== 'android' && Platform.OS !== 'ios') || !socialClient) return;
  // Android keeps the one-argument call (an 'android' address), so it works whether or not the server has the
  // iPhone migration (202612050001_ios_alerts.sql) yet.
  const save = (token: string) => rpc('save_push_token', Platform.OS === 'ios' ? { p_token: token, p_platform: 'ios' } : { p_token: token });
  try {
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data !== 'string' || !data) throw new Error('the phone gave none');
    await save(data);
    address = 'saved on the server';
  } catch (e) {
    address = `failed: ${e instanceof Error ? e.message : JSON.stringify(e)}`;
    throw e;
  }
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
 * mailbox (`chat`: on Android a silent push that wakes their Lettersplus to collect it and show it with your portrait), or
 * that you asked to be their friend (`friend`: "👋 Sree wants to be friends").
 */
export async function alertPerson(to: string, name: string, kind: 'page' | 'chat' | 'friend' = 'page'): Promise<boolean> {
  if (!socialClient) return false;
  const { data, error } = await socialClient.functions.invoke<{ sent?: boolean }>('alert', { body: kind === 'page' ? { to, name } : { to, name, kind } });
  const status = (error as { context?: { status?: number } } | null)?.context?.status;
  lastAlert = error ? `refused (${status ?? error.message})` : JSON.stringify(data);
  return !error && !!data?.sent;
}
