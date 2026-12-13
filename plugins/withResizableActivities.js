/**
 * No orientation lock in the manifest (Play: from Android 16, foldables and tablets ignore it, and it flags any app
 * that has one). LookBack's own activity is unlocked through `orientation: "default"` in app.json and kept upright on
 * phones from code (`lockPhonePortrait`). The ML Kit scanner screens come locked to portrait in their library's
 * manifest; this removes that attribute when the manifests are merged (`tools:remove`).
 */
const { withAndroidManifest } = require('expo/config-plugins');

const LOCKED = [
  'com.google.mlkit.vision.documentscanner.internal.GmsDocumentScanningDelegateActivity',
  'com.google.mlkit.vision.codescanner.internal.GmsBarcodeScanningDelegateActivity',
];

module.exports = function withResizableActivities(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] ?? 'http://schemas.android.com/tools';
    const app = manifest.application[0];
    const activities = (app.activity = app.activity ?? []);
    for (const name of LOCKED) {
      const entry = { 'android:name': name, 'tools:remove': 'android:screenOrientation' };
      const existing = activities.find((a) => a.$?.['android:name'] === name);
      if (existing) Object.assign(existing.$, entry);
      else activities.push({ $: entry });
    }
    return cfg;
  });
};
