/**
 * Android's own on-phone speech reader for speak to type (Android 13 and up, where the maker put one in): words come while they're said, and nothing leaves the phone. Null where there is
 * none, or it hasn't the language yet (it's asked to fetch it, for next time): Whisper listens then, if it has been downloaded.
 */
import { phoneListener } from '../../modules/lookback-audio';
import { listenLanguage } from '../lib/liveWords';

let asked: Promise<string | null> | null = null;

export function phoneLanguage(): Promise<string | null> {
  if (!phoneListener) return Promise.resolve(null);
  asked ??= phoneListener.listenLanguages().then(({ ready, fetchable }) => {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    const language = listenLanguage(locale, ready);
    console.log('SPEAK', JSON.stringify({ locale, ready, fetchable: fetchable.length, language }));
    if (language) return language;
    asked = null;
    const next = listenLanguage(locale, fetchable);
    if (next) void phoneListener!.fetchLanguage(next).catch(() => undefined);
    return null;
  }).catch(() => { asked = null; return null; });
  return asked;
}
