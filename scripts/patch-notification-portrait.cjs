const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..', 'node_modules', 'expo-notifications');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const source = join(root, 'android/src/main/java/expo/modules/notifications/notifications/presentation/builders/ExpoNotificationBuilder.kt');
const original = readFileSync(source, 'utf8');
const marker = '// LookBack: local writing reminder portrait.';
const baseline = '    if (notificationContent.containsImage()) {';

if (!original.includes(marker)) {
  if (!version.startsWith('58.1.') || original.split(baseline).length !== 2) {
    throw new Error(`Review LookBack’s local notification portrait patch for expo-notifications ${version}.`);
  }
  // The built-in image reader handles remote messages. Keep local images in app-private storage
  // and accept only portrait filenames, so notification data cannot read arbitrary paths.
  const replacement = `    ${marker}
    val data = content.body
    val portraitName = data?.optString("portrait").orEmpty()
    val portrait = if (
      content is expo.modules.notifications.notifications.model.NotificationContent &&
      data?.optString("kind") == "writing-reminder" &&
      portraitName.matches(Regex("p[a-z0-9]{1,32}-(blink|wink|joy)\\\\.png"))
    ) {
      BitmapFactory.decodeFile(java.io.File(context.filesDir, "writing-portraits/$portraitName").path)
    } else {
      null
    }
    if (portrait != null) {
      builder.setLargeIcon(portrait)
    } else if (notificationContent.containsImage()) {`;
  writeFileSync(source, original.replace(baseline, replacement));
}
