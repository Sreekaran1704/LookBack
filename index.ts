// App entry: expo-router, plus the headless jobs that run without a screen (Android): the home-screen widget and the
// old half-hourly icon job (it only takes itself off now; see src/device/appIcon.ts). Both must be defined here, at the top level, so they exist when Android starts the app
// in the background.
import 'expo-router/entry';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { AppRegistry } from 'react-native';
import { registerWidgetConfigurationScreen, registerWidgetTaskHandler } from 'react-native-android-widget';
import { pushHandled } from './modules/lookback-notify';
import { ICON_TASK, retireIconTask } from './src/device/appIcon';
import { SHOW_DEV_TOOLS } from './src/lib/flags';
import { refreshPersonWidget, widgetTaskHandler } from './src/widget';
import { PickPerson } from './src/widget/PickPerson';
import { WriteBackBox } from './src/widget/WriteBackBox';

registerWidgetTaskHandler(widgetTaskHandler);
// Asked when the friend widget is put on the home screen (or held and set up again), and the box it opens to write in.
registerWidgetConfigurationScreen(PickPerson);
AppRegistry.registerComponent('WriteBack', () => WriteBackBox);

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
  // The Developer panel's own push from Sam: 'stuck' plays an app that never gets there.
  if (SHOW_DEV_TOOLS && typeof fields.rehearse === 'string') {
    if (fields.rehearse !== 'stuck') await (await import('./src/dev/notifyDemo')).samWakesYou(fields.rehearse);
    if (fields.rehearse !== 'stuck') pushHandled();
    return Notifications.BackgroundNotificationTaskResult.NewData;
  }
  const got = await collectMailNow(sender).catch(() => 'failed' as const);
  if (got === 'nothing' || got === 'collected') {
    pushHandled();
    await refreshPersonWidget().catch(() => undefined);
    return Notifications.BackgroundNotificationTaskResult.NewData;
  }
  const { sharingRepository } = await import('./src/data/sharingRepository');
  const person = await sharingRepository.person(sender).catch(() => null);
  if (person && !(await sharingRepository.isBlocked(sender).catch(() => false))) {
    await notifyMessage({ personId: sender, name: person.name, portrait: person.portrait, text: '💬 Sent you a message' });
  }
  pushHandled();
  return got === 'sealed' ? Notifications.BackgroundNotificationTaskResult.NewData : Notifications.BackgroundNotificationTaskResult.Failed;
});
Notifications.registerTaskAsync(MESSAGE_TASK).catch(() => undefined);

// A push can be lost (no address on the server yet, too many in an hour, a phone that was off): now and then a closed Lettersplus looks in the mailbox itself, so nothing waits
// in silence until it's opened. Android runs it together with other apps' work, only with a network.
const MAIL_TASK = 'letters-mailbox-look';
const LOOK_EVERY_MIN = 15;
TaskManager.defineTask(MAIL_TASK, async () => {
  try {
    const { collectMailNow } = await import('./src/data/social/postman');
    await collectMailNow('');
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});
BackgroundTask.registerTaskAsync(MAIL_TASK, { minimumInterval: LOOK_EVERY_MIN }).catch(() => undefined);
