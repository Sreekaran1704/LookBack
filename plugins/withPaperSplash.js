/**
 * A launch screen for each paper that has its own app icon, so the startup shot begins on the icon that was tapped. The black
 * icon's is the usual one (expo-splash-screen in app.json); these are themes beside it, picked at run time by
 * `setSplash` (modules/lookback-notify), which Android remembers for the next launch.
 */
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidColors, withAndroidStyles, withDangerousMod } = require('expo/config-plugins');

/** The icon's name -> its paper (the same colors as SHEETS in src/lib/tornName.ts; tested). */
const PAPERS = { PaperIvory: '#FCDB88', PaperTobacco: '#FCC298', PaperOxblood: '#FCC0CB', PaperNavy: '#B3D4F2' };
const res = (name) => `splash_${name.toLowerCase()}`;

const withPaperSplash = (config) => {
  config = withAndroidColors(config, (cfg) => {
    for (const [name, value] of Object.entries(PAPERS)) {
      cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, { name: res(name), value });
    }
    return cfg;
  });
  config = withAndroidStyles(config, (cfg) => {
    const styles = (cfg.modResults.resources.style ?? []).filter((s) => !s.$.name.startsWith('Splash.Paper'));
    for (const name of Object.keys(PAPERS)) {
      styles.push({
        $: { name: `Splash.${name}`, parent: 'Theme.App.SplashScreen' },
        item: [
          { $: { name: 'windowSplashScreenBackground' }, _: `@color/${res(name)}` },
          { $: { name: 'windowSplashScreenAnimatedIcon' }, _: `@drawable/${res(name)}` },
        ],
      });
    }
    cfg.modResults.resources.style = styles;
    return cfg;
  });
  return withDangerousMod(config, ['android', (cfg) => {
    const to = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/drawable-xxxhdpi');
    fs.mkdirSync(to, { recursive: true });
    for (const name of Object.keys(PAPERS)) {
      fs.copyFileSync(path.join(cfg.modRequest.projectRoot, 'assets/splash', `${name}.png`), path.join(to, `${res(name)}.png`));
    }
    return cfg;
  }]);
};
module.exports = withPaperSplash;
module.exports.PAPERS = PAPERS;
