import { useRef, useState } from 'react';
import { Alert } from 'react-native';
import { settingsRepository } from '../data';
import { voiceWords } from '../ml/voiceWords';
import { ConfirmSheet } from './ConfirmSheet';

/** Asked when recording until the person has said Not now this many times (the user's rule, 2026-12-14). */
export const VOICE_TEXT_ASKS = 2;

/** The same words as the switch in You → "Turn voice into text". */
export const VOICE_TEXT_TITLE = 'Turn your voice into text?';
export const VOICE_TEXT_MESSAGE =
  'Your voice becomes words you can read and search. A 510 MB voice reader downloads once (best on Wi‑Fi). It runs on your phone; your voice never leaves it.';

/** Turns it on and downloads the reader in the background (progress shows in You). */
export function turnOnVoiceText() {
  voiceWords.turnOn().catch(() => {
    Alert.alert('Couldn’t download it', 'Check your connection and try again.');
    void voiceWords.turnOff();
  });
}

/**
 * Offers "Turn voice into text" when the person starts a recording, while it's off: `offer(then)` shows the sheet
 * (Download / Not now) and then goes on with `then` either way; after two Not nows (`always` false) it stops asking.
 * With `always` it asks every time (the chat's dictation button, which can't work without it) and doesn't count.
 */
export function useVoiceTextOffer() {
  const [visible, setVisible] = useState(false);
  const next = useRef<(() => void) | null>(null);
  const counting = useRef(true);
  const offer = async (then?: () => void, always = false) => {
    const ready = await voiceWords.ready().catch(() => false);
    const downloading = voiceWords.getState().downloading !== null;
    if (ready || downloading || (!always && (await settingsRepository.getVoiceTextDeclined()) >= VOICE_TEXT_ASKS)) {
      then?.();
      return;
    }
    next.current = then ?? null;
    counting.current = !always;
    setVisible(true);
  };
  const finish = (yes: boolean) => {
    setVisible(false);
    if (yes) turnOnVoiceText();
    else if (counting.current) void settingsRepository.getVoiceTextDeclined().then((n) => settingsRepository.setVoiceTextDeclined(n + 1));
    const then = next.current;
    next.current = null;
    then?.();
  };
  const sheet = (
    <ConfirmSheet
      visible={visible}
      mood="happy"
      title={VOICE_TEXT_TITLE}
      message={VOICE_TEXT_MESSAGE}
      confirmLabel="Download"
      confirmIcon="download-outline"
      cancelLabel="Not now"
      onConfirm={() => finish(true)}
      onCancel={() => finish(false)}
    />
  );
  return { offer, sheet };
}
