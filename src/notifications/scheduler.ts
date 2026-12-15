import { File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';
import { capsulesRepository, entriesRepository, resolvePhotoUri, settingsRepository, type Profile } from '../data';
import { onThisDay, toLocalDate } from '../lib/dates';
import { yearPalette } from '../theme/yearColors';
import { describeMemories, planReminders } from './planner';
import { writingPortrait, writingPortraitFile } from './writingArtwork';
import { planWritingReminders, WRITING_KIND, writingReminderPreview, type WritingExpression } from './writingPlanner';
import { overOurApp } from '../device/away';

/**
 * Android channels can't change their sound once created, so the chime gets a new channel id; the
 * old silent one is removed.
 */
const CHANNEL_ID = 'memories-chime';
const OLD_CHANNEL_IDS = ['memories'];
/** A soft three-note music box (assets/sounds/chime.wav, bundled by the expo-notifications plugin). */
const CHIME = 'chime.wav';
/** A gentle double tap rather than a buzz. */
const VIBRATION = [0, 40, 90, 40];
const MEMORY_KIND = 'memory';
const WRITING_CHANNEL = 'writing-reminders';
const WRITING_PREVIEW_ID = 'writing-reminder-preview';
let writingChannelReady = false;
const TEST_DELAY_SECONDS = 3;

let configured = false;
/** Android only: set once our channel exists. Until then, notifications use the default channel. */
let channelReady = false;

/**
 * Call once at startup. Never throws: a notification problem must not stop the app from opening.
 * (Expo Go on Android has been seen to reject setNotificationChannelAsync.)
 */
/** The channel the page alerts arrive on (named in the server's alert function). */
export const PAGES_CHANNEL_ID = 'pages';
/** A friend's message or memory, drawn as a conversation with their portrait (src/notifications/live.ts). */
export const MESSAGES_CHANNEL_ID = 'messages';
/** A model downloading (Turn voice into text): a silent progress bar. */
export const DOWNLOADS_CHANNEL_ID = 'downloads';
/** expo-audio's own media notification channel id: made here first so Settings names it "Now playing". */
const NOW_PLAYING_CHANNEL_ID = 'expo_audio_channel';

let liveChannels: Promise<void> | null = null;
/**
 * The channels the live notifications use. Also called from the headless message task (index.ts), where the app's
 * startup hasn't run: a notification posted to a channel that doesn't exist is never shown.
 */
export function ensureLiveChannels(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  liveChannels ??= (async () => {
    await Notifications.setNotificationChannelAsync(MESSAGES_CHANNEL_ID, {
      name: 'Messages',
      description: 'A message or a memory from a friend, with their portrait.',
      importance: AndroidImportance.HIGH,
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
      sound: CHIME,
      vibrationPattern: VIBRATION,
      enableVibrate: true,
      lightColor: yearPalette(2025).primary,
    });
    await Notifications.setNotificationChannelAsync(DOWNLOADS_CHANNEL_ID, {
      name: 'Downloads',
      description: 'How far a download for your diary has got (like Turn voice into text).',
      importance: AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      showBadge: false,
    });
    await Notifications.setNotificationChannelAsync(NOW_PLAYING_CHANNEL_ID, {
      name: 'Now playing',
      description: 'Controls for a song or voice note while it plays.',
      importance: AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      showBadge: false,
    });
  })().catch((error: unknown) => {
    liveChannels = null;
    console.warn('[notifications] live channels failed', error);
  });
  return liveChannels;
}

export async function configureNotifications(): Promise<void> {
  if (configured) return;
  configured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        // A letter from your past self chimes even with the app open (it's at most once a day).
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Letters from your past self',
        description: 'A little note on days you saved a memory, a year (or more) ago.',
        importance: AndroidImportance.DEFAULT,
        sound: CHIME,
        vibrationPattern: VIBRATION,
        enableVibrate: true,
        lightColor: yearPalette(2025).primary,
      });
      await Notifications.setNotificationChannelAsync(WRITING_CHANNEL, {
        name: 'Writing reminders',
        description: 'A nudge when today’s diary page is still blank.',
        importance: AndroidImportance.DEFAULT,
        lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
        sound: CHIME,
        vibrationPattern: VIBRATION,
        enableVibrate: true,
      });
      writingChannelReady = true;
      // Alerts that someone has a page for you (sent by Firebase while LookBack is closed, like Blip's).
      await Notifications.setNotificationChannelAsync(PAGES_CHANNEL_ID, {
        name: 'Pages from your people',
        description: 'When someone you trust has a page for you. It comes straight from their phone when you open it.',
        importance: AndroidImportance.HIGH,
        sound: CHIME,
        vibrationPattern: VIBRATION,
        enableVibrate: true,
        lightColor: yearPalette(2025).primary,
      });
      await ensureLiveChannels();
      await Promise.all(OLD_CHANNEL_IDS.map((id) => Notifications.deleteNotificationChannelAsync(id).catch(() => undefined)));
      channelReady = true;
    }
  } catch (error) {
    console.warn('[notifications] setup failed; reminders will use the default channel', error);
  }
}

function channelId(): string | undefined {
  return Platform.OS === 'android' && channelReady ? CHANNEL_ID : undefined;
}

function notificationsAllowed(status: Notifications.NotificationPermissionsStatus): boolean {
  return status.granted || status.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

export async function hasPermission(): Promise<boolean> {
  return notificationsAllowed(await Notifications.getPermissionsAsync());
}

let permissionRequest: Promise<boolean> | undefined;

export function isRequestingNotificationPermission() {
  return permissionRequest !== undefined;
}

export function requestPermission(): Promise<boolean> {
  permissionRequest ??= (async () => {
    const current = await Notifications.getPermissionsAsync();
    if (notificationsAllowed(current)) return true;
    if (!current.canAskAgain) return false;
    const result = await overOurApp(() => Notifications.requestPermissionsAsync());
    return notificationsAllowed(result);
  })().finally(() => { permissionRequest = undefined; });
  return permissionRequest;
}

async function cancelMemoryNotifications(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.kind === MEMORY_KIND)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/**
 * What a memory notification looks like: the bunny (large icon and status-bar icon come from the
 * expo-notifications plugin in app.json), tinted with the memory's year color, the chime, and on
 * iOS the memory's photo as a thumbnail.
 */
function memoryContent(
  item: { title: string; body: string; year: number; photoPath: string | null },
  data: Record<string, string>,
): Notifications.NotificationContentInput {
  return {
    title: item.title,
    body: item.body,
    data,
    color: yearPalette(item.year).primary,
    sound: CHIME,
    vibrate: VIBRATION,
    ...(Platform.OS === 'ios' && item.photoPath
      ? { attachments: [{ identifier: 'photo', url: resolvePhotoUri(item.photoPath), type: null, typeHint: 'public.jpeg' }] }
      : null),
  };
}

let queue: Promise<number> = Promise.resolve(0);

/**
 * Rebuilds the rolling 30-day window from stored entries. Safe to call often
 * (app open, after every save, settings change); calls are serialized.
 * Returns how many notifications are now scheduled.
 */
export function refreshReminders(): Promise<number> {
  queue = queue.catch(() => 0).then(async () => {
    await cancelMemoryNotifications();
    const settings = await settingsRepository.getReminder();
    if (!settings.enabled || !(await hasPermission())) return 0;

    const [entries, capsules] = await Promise.all([entriesRepository.getAll(), capsulesRepository.list()]);
    const plan = planReminders(entries, {
      capsules,
      today: toLocalDate(),
      now: new Date(),
      hour: settings.hour,
      minute: settings.minute,
    });
    for (const item of plan) {
      await Notifications.scheduleNotificationAsync({
        identifier: item.identifier,
        content: memoryContent(item, { kind: MEMORY_KIND, localDate: item.localDate }),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.fireAt,
          channelId: channelId(),
        },
      });
    }
    return plan.length;
  });
  return queue;
}

/** Dev helper: fires a "one year ago" notification in a few seconds using today's real matches. */
export async function sendTestNotification(): Promise<boolean> {
  if (!(await requestPermission())) return false;
  const today = toLocalDate();
  const matches = onThisDay(await entriesRepository.getAll(), today);
  const content = matches.length
    ? describeMemories(matches, today)
    : {
        title: '💌 A little letter from your past self',
        body: 'One year ago today: (no memory for today yet — seed sample data first) 🐰',
        year: new Date().getFullYear() - 1,
        photoPath: null,
      };
  await Notifications.scheduleNotificationAsync({
    content: memoryContent(content, { kind: 'test', localDate: today }),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: TEST_DELAY_SECONDS,
      channelId: channelId(),
    },
  });
  return true;
}

type WritingCopy = { title: string; body: string; expression: WritingExpression };

async function scheduleWriting(
  identifier: string,
  copy: WritingCopy,
  portrait: File | null,
  trigger: Notifications.SchedulableNotificationTriggerInput,
  signature?: string,
) {
  const content: Notifications.NotificationContentInput = {
    title: copy.title,
    body: copy.body,
    data: {
      kind: WRITING_KIND,
      ...(signature ? { signature } : null),
      ...(portrait && Platform.OS === 'android' ? { portrait: portrait.name } : null),
    },
    sound: CHIME,
    vibrate: VIBRATION,
  };

  // iOS may move an attachment when it takes ownership. Give each request its own copy.
  let attachment: File | undefined;
  try {
    if (portrait && Platform.OS === 'ios') {
      attachment = new File(Paths.cache, `${identifier}-portrait.png`);
      try {
        if (attachment.exists) attachment.delete();
        await portrait.copy(attachment);
        content.attachments = [{ identifier: 'portrait', url: attachment.uri, type: null, typeHint: 'public.png' }];
      } catch (error) {
        console.warn('[writing reminders] portrait attachment unavailable', error);
      }
    }
    await Notifications.scheduleNotificationAsync({ identifier, content, trigger });
  } finally {
    if (attachment?.exists) attachment.delete();
  }
}

function artworkFor(profile: Profile, expression: WritingExpression) {
  const file = writingPortraitFile(writingPortrait(profile), expression);
  return file.exists ? file : null;
}

let writingQueue = Promise.resolve();

export function refreshWritingReminders(): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  writingQueue = writingQueue.catch(() => undefined).then(async () => {
    const [settings, scheduled] = await Promise.all([
      settingsRepository.getWritingReminder(),
      Notifications.getAllScheduledNotificationsAsync(),
    ]);
    const previous = new Map(scheduled
      .filter((item) => item.content.data?.kind === WRITING_KIND && item.identifier !== WRITING_PREVIEW_ID)
      .map((item) => [item.identifier, item]));
    const enabled = settings.enabled && await hasPermission();
    if (!enabled) {
      await Promise.all([...previous.keys()].map((id) => Notifications.cancelScheduledNotificationAsync(id)));
      return;
    }

    const [entries, profile] = await Promise.all([entriesRepository.getAll(), settingsRepository.getProfile()]);
    const now = new Date();
    const plan = planWritingReminders(entries.map((entry) => entry.localDate), {
      today: toLocalDate(now),
      now,
      hour: settings.hour,
      minute: settings.minute,
      name: profile.name,
      // Save my streak is part of the writing reminder (always on, 2026-12-14).
      saveStreak: true,
    });
    const plannedIds = new Set(plan.map((item) => item.identifier));
    // Remove saved days even if an unrelated future notification fails to register.
    await Promise.all([...previous.keys()].filter((id) => !plannedIds.has(id))
      .map((id) => Notifications.cancelScheduledNotificationAsync(id)));
    const portraits = new Map<WritingExpression, File | null>();
    for (const item of plan) {
      if (!portraits.has(item.expression)) portraits.set(item.expression, artworkFor(profile, item.expression));
      const portrait = portraits.get(item.expression) ?? null;
      const signature = JSON.stringify([item.fireAt.getTime(), item.title, item.body, portrait?.name]);
      if (previous.get(item.identifier)?.content.data?.signature === signature) continue;
      if (item.fireAt.getTime() <= Date.now()) continue;
      await scheduleWriting(item.identifier, item, portrait, {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: item.fireAt,
        channelId: writingChannelReady ? WRITING_CHANNEL : undefined,
      }, signature);
    }
  });
  return writingQueue;
}

export async function previewWritingReminder(): Promise<boolean> {
  if (!(await requestPermission())) return false;
  const profile = await settingsRepository.getProfile();
  const copy = writingReminderPreview(profile.name);
  await scheduleWriting(WRITING_PREVIEW_ID, copy, artworkFor(profile, copy.expression), {
    type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
    seconds: TEST_DELAY_SECONDS,
    channelId: writingChannelReady ? WRITING_CHANNEL : undefined,
  });
  return true;
}
