// App entry: expo-router, plus the headless jobs that run without a screen (Android): the home-screen widget and the
// half-hourly app icon check. Both must be defined here, at the top level, so they exist when Android starts the app
// in the background.
import 'expo-router/entry';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { ICON_TASK, syncAppIcon } from './src/device/appIcon';
import { widgetTaskHandler } from './src/widget';

registerWidgetTaskHandler(widgetTaskHandler);

TaskManager.defineTask(ICON_TASK, async () => {
  try {
    await syncAppIcon();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});
