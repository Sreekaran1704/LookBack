// App entry: expo-router, plus the headless jobs that run without a screen (Android): the home-screen widget and the
// old half-hourly icon job (it only takes itself off now; see src/device/appIcon.ts). Both must be defined here, at the top level, so they exist when Android starts the app
// in the background.
import 'expo-router/entry';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { ICON_TASK, retireIconTask } from './src/device/appIcon';
import { widgetTaskHandler } from './src/widget';

registerWidgetTaskHandler(widgetTaskHandler);

TaskManager.defineTask(ICON_TASK, async () => {
  try {
    await retireIconTask();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

// A friend's message waits sealed in your mailbox (their app pushed a data-only alert, supabase/functions/alert): wake,
// collect it, and show it with their portrait (src/notifications/live.ts). Runs with LookBack closed too. If the
// mailbox can't be reached, a plain "<name> sent you a message" stands in.
const MESSAGE_TASK = 'lookback-message-push';
TaskManager.defineTask<Notifications.NotificationTaskPayload>(MESSAGE_TASK, async ({ data }) => {
  const raw = data && 'data' in data ? (data.data as Record<string, unknown>) : null;
  const fields = raw && typeof raw.dataString === 'string' ? (JSON.parse(raw.dataString) as Record<string, unknown>) : raw;
  if (fields?.kind !== 'chat-mail' || typeof fields.sender !== 'string') return Notifications.BackgroundNotificationTaskResult.NoData;
  const sender = fields.sender;
  const { collectMailNow } = await import('./src/data/social/postman');
  const { notifyMessage } = await import('./src/notifications/live');
  try {
    await collectMailNow();
    return Notifications.BackgroundNotificationTaskResult.NewData;
  } catch {
    const { sharingRepository } = await import('./src/data/sharingRepository');
    const person = await sharingRepository.person(sender).catch(() => null);
    if (!person || (await sharingRepository.isBlocked(sender).catch(() => false))) return Notifications.BackgroundNotificationTaskResult.Failed;
    await notifyMessage({ personId: sender, name: person.name, portrait: person.portrait, text: '💬 Sent you a message' });
    return Notifications.BackgroundNotificationTaskResult.Failed;
  }
});
Notifications.registerTaskAsync(MESSAGE_TASK).catch(() => undefined);
