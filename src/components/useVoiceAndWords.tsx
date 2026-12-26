import { useEffect, useRef, useState } from 'react';
import { useProfile } from '../hooks/useData';
import { usePeople } from '../hooks/useSharing';
import { useSpeaking } from '../hooks/useSpeaking';
import { placeSpoken, settleSpoken, takeBackSpoken, type Spoken } from '../lib/liveWords';
import { phoneLanguage } from '../ml/phoneSpeech';
import { voiceWords } from '../ml/voiceWords';
import { tellProblem } from './Notice';
import { useVoiceRecording, type VoiceDraft, type VoiceRecording } from './VoiceRecorder';
import { useVoiceTextOffer } from './VoiceTextOffer';

/**
 * Both ways to use your voice, one recorder: `voice` keeps the recording itself, `speak` writes your words on the page as you say them, then puts
 * right what it misheard once you've stopped.
 * The same on today's letter, a letter for Later and in a chat. Saying nothing it can hear is told, never passed over in silence.
 */
export function useVoiceAndWords({ onVoice, text, setText, offerFirst = false, onStart }: {
  onVoice: (draft: VoiceDraft) => void;
  text: string;
  setText: (next: string) => void;
  /** Voice offers to turn it into text first, until that's been turned down twice. */
  offerFirst?: boolean;
  /** Before either starts (a sheet to close, a tape to stop). */
  onStart?: () => void;
}) {
  const [writingOut, setWritingOut] = useState(false);
  const offer = useVoiceTextOffer();
  const held = useRef<Spoken | null>(null);
  /** The page as it stands: what's typed meanwhile is never written over. */
  const page = useRef(text);
  useEffect(() => { page.current = text; }, [text]);
  const put = (next: string) => { page.current = next; setText(next); };

  const voiceRec = useVoiceRecording(onVoice);
  const speech = useSpeaking({
    onWords: (said) => {
      held.current = placeSpoken(held.current, page.current, said);
      put(held.current.shown);
    },
    onEnd: async (said) => {
      setWritingOut(true);
      try {
        const words = await said;
        if (words) put(settleSpoken(held.current, page.current, words));
        else if (!held.current) tellProblem('dictation');
      } catch {
        // What was written along the way stays; only hearing nothing at all is worth saying.
        if (!held.current) tellProblem('dictation');
      } finally {
        setWritingOut(false);
      }
    },
  });
  const people = usePeople();
  const { data: profile } = useProfile();
  /** Yours and your friends', so they're spelled right. */
  const names = [profile?.name, ...people.map((p) => p.name)].filter((n): n is string => !!n?.trim());
  const speaking = speech.recording;
  const rec: VoiceRecording = speaking ? { ...speech, start: voiceRec.start } : voiceRec;

  // The phone has no reader of its own: ours needs "Turn voice into text", offered every time while that's off.
  const withWhisper = () => offer.offer(async () => {
    if (await voiceWords.ready().catch(() => false)) void speech.start(null);
    else if (voiceWords.getState().downloading !== null) tellProblem('readerComing');
  }, true);

  const busy = () => rec.recording || writingOut;

  return {
    rec, speaking, writingOut,
    voice: () => {
      if (busy()) return;
      onStart?.();
      if (offerFirst) void offer.offer(() => { void voiceRec.start(); });
      else void voiceRec.start();
    },
    speak: () => {
      if (busy()) return;
      onStart?.();
      held.current = null;
      void phoneLanguage().then((language) => (language ? speech.start(language, names) : withWhisper()));
    },
    keep: () => void rec.stop(),
    discard: () => {
      if (speaking) put(takeBackSpoken(held.current, page.current));
      void rec.cancel();
    },
    sheet: offer.sheet,
  };
}
