/**
 * Keeps WebRTC's Java classes through the release build's code shrinker (R8). Its native side looks them up by name, and
 * one optional decoder class isn't shipped, which R8 otherwise stops the build on. The model downloader
 * (@kesha-antonov/react-native-background-downloader) can use MMKV if an app has it; LookBack doesn't, so R8 is told so.
 */
const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const RULES = ['# lookback-webrtc-keep', '-keep class org.webrtc.** { *; }', '-dontwarn org.webrtc.**'].join('\n');
const DOWNLOADER_RULES = ['# lookback-downloader-keep', '-dontwarn com.tencent.mmkv.**'].join('\n');

module.exports = function withWebRtcKeepRules(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      let next = current;
      if (!next.includes('# lookback-webrtc-keep')) next = `${next.trimEnd()}\n\n${RULES}\n`;
      if (!next.includes('# lookback-downloader-keep')) next = `${next.trimEnd()}\n\n${DOWNLOADER_RULES}\n`;
      if (next !== current) fs.writeFileSync(file, next);
      return cfg;
    },
  ]);
};
