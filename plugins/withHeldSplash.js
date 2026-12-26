/**
 * Holds Android's launch picture until the startup shot is on screen (`components/Intro.tsx`). expo-splash-screen only learns that it should
 * wait from JavaScript, and when the app's first (empty) draw came before that word did, the picture faded out to a blank page, then
 * Home, and only then came the shot (seen on the phone, 2026-12-25). Said here, before anything is drawn, it can't be late.
 * (Never spell out the class's package here: expo-splash-screen then thinks its import is there already, and leaves it out.)
 */
const { withMainActivity } = require('expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

module.exports = function withHeldSplash(config) {
  return withMainActivity(config, (cfg) => {
    cfg.modResults.contents = mergeContents({
      src: cfg.modResults.contents,
      newSrc: '    SplashScreenManager.preventAutoHideCalled = true',
      tag: 'lettersplus-held-splash',
      anchor: /super\.onCreate\(/,
      offset: 0,
      comment: '//',
    }).contents;
    return cfg;
  });
};
