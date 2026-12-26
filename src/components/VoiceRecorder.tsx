import { tellProblem } from './Notice';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { Keyboard, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { toggleHaptic } from '../lib/haptics';
import { addLevel, formatVoiceMs, levelFromDb, shapeWaveform, VOICE_MAX_MS, WAVE_BARS } from '../lib/voice';
import { useTheme } from '../theme';
import { ComposerIcon } from './ComposerIcons';
import { LiveVoice } from './LiveVoice';
import { PressTint, PressableScale } from './PressableScale';
import { writingSheet } from './Screen';
import { sheetIn } from './transitions';
import { Cassette } from './scrapbook/Cassette';
import { overOurApp } from '../device/away';

/** A recording made on the writing page, not saved yet (or the saved one, while editing). */
export interface VoiceDraft {
  uri: string;
  wave: number[];
  ms: number;
}

/** A voice note is a few words said out loud: one channel, speech quality, small in backups. */
const OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: true,
};
/** How often the level meter is read while recording (ms). */
export const METER_MS = 80;

/**
 * The live reading while recording: how long, and the levels (0–1) read so far, one per METER_MS. Kept outside React
 * state so a reading redraws only what shows it (`useVoiceMeter`), never the whole page that records (the writing
 * page used to redraw 12 times a second while you spoke).
 */
export interface VoiceMeter {
  get: () => { elapsed: number; levels: number[] };
  subscribe: (listener: () => void) => () => void;
}

export interface VoiceRecording {
  recording: boolean;
  meter: VoiceMeter;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  /** Stops and throws it away: nothing reaches `onDone`. */
  cancel: () => Promise<void>;
  /** The longest it runs (ms), when that isn't a voice note's minute. */
  limit?: number;
}

export function createMeter(): VoiceMeter & { set: (next: { elapsed: number; levels: number[] }) => void } {
  let value = { elapsed: 0, levels: [] as number[] };
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The live reading, for the parts that show it (the waveform, the clock, the turning reels). */
export function useVoiceMeter(rec: VoiceRecording): { elapsed: number; levels: number[] } {
  return useSyncExternalStore(rec.meter.subscribe, rec.meter.get);
}

/**
 * Records a voice note: \`start\` asks for the microphone the first time, \`stop\` hands the finished
 * recording (with its waveform) to \`onDone\`. Stops by itself at a minute.
 */
export function useVoiceRecording(onDone: (draft: VoiceDraft) => void): VoiceRecording {
  const recorder = useAudioRecorder(OPTIONS);
  const [meter] = useState(createMeter);
  const [recording, setRecording] = useState(false);
  /** Set the moment Voice is tapped; the recorder catches up (getting the microphone ready) underneath. */
  const live = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;

  // Each meter reading becomes one more sliver of the waveform; a minute is plenty for one small thing.
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      const status = recorder.getStatus();
      if (!status.isRecording) return;
      const now = meter.get();
      meter.set({ elapsed: status.durationMillis, levels: addLevel(now.levels, status.durationMillis, levelFromDb(status.metering), METER_MS) });
      if (status.durationMillis >= VOICE_MAX_MS) void stop();
    }, METER_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, recorder, meter]);

  async function start() {
    if (live.current) return;
    Keyboard.dismiss();
    const permission = await overOurApp(requestRecordingPermissionsAsync);
    if (!permission.granted) {
      tellProblem('micOff');
      return;
    }
    // Show it recording at once (the deck, the lamp, the clock at 0:00); the microphone is ready a moment later.
    live.current = true;
    meter.set({ elapsed: 0, levels: [] });
    setRecording(true);
    toggleHaptic(true);
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      // Stopped while it was getting ready: nothing to record.
      if (!live.current) return;
      recorder.record();
    } catch {
      live.current = false;
      setRecording(false);
      tellProblem('recording');
    }
  }

  async function stop(keep = true) {
    if (!live.current) return;
    live.current = false;
    const { elapsed, levels } = meter.get();
    const ms = Math.max(elapsed, recorder.getStatus().durationMillis);
    try {
      if (recorder.getStatus().isRecording) await recorder.stop();
    } finally {
      setRecording(false);
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    }
    toggleHaptic(false);
    const uri = recorder.uri;
    // Too short to be anything (a slip of the finger): keep what was there.
    if (!keep || !uri || ms < 500) return;
    done.current({ uri, ms, wave: shapeWaveform(levels, WAVE_BARS) });
  }

  return { recording, meter, start, stop: () => stop(), cancel: () => stop(false) };
}

/** Heard nothing at all by now: say so, before a minute of silence is kept. */
const DEAF_MS = 2500;
const HEARD = 0.12;
/** The last seconds of the minute are counted down. */
const LAST_MS = 10_000;

/**
 * Recording, wherever it happens (a chat, today's letter, a letter for later): your voice as it's heard leads, then how long, a way to throw it away, and the one button,
 * named for what it does. On a letter the cassette it goes on turns above it (`tape`). It has no paper of its own: the chat's box or `RecordingSheet` holds it.
 */
export function RecordingPane({ rec, label, icon, tape = false, said, onDone, onDiscard }: { rec: VoiceRecording; /** Speak to type where the page doesn't show the words itself (a chat): what's written so far. */ said?: string; label: string; icon: 'send' | 'done'; tape?: boolean; onDone: () => void; onDiscard: () => void }) {
  const theme = useTheme();
  const { colors, spacing, sizes, typography, states, control } = theme;
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const lines = useRef<ComponentRef<typeof ScrollView>>(null);
  const radius = control.radius - spacing.xs;
  return (
    <Animated.View entering={reduce ? undefined : FadeIn.duration(theme.motion.imageFadeMs)} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: spacing.sm, paddingTop: tape ? spacing.sm : spacing.xs }}>
      {tape && width ? <View style={{ alignItems: 'center', paddingBottom: spacing.xs }}><LiveTape rec={rec} width={Math.round(width * TAPE_SHARE)} /></View> : null}
      {said === undefined ? null : (
        <ScrollView ref={lines} onContentSizeChange={() => lines.current?.scrollToEnd({ animated: false })} showsVerticalScrollIndicator={false} style={{ flexGrow: 0, maxHeight: typography.chat.lineHeight! * 4 }} contentContainerStyle={{ paddingHorizontal: spacing.md }}>
          <Text accessibilityLiveRegion="polite" style={[typography.chat, { color: said ? colors.cardInk : colors.cardMuted }]}>{said || 'Start talking…'}</Text>
        </ScrollView>
      )}
      <View style={{ height: WAVE_H, paddingHorizontal: spacing.md }}>{width ? <LiveVoice rec={rec} width={width - spacing.md * 2} height={WAVE_H} /> : null}</View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <PressableScale onPress={onDiscard} accessibilityRole="button" accessibilityLabel="Throw it away">
          <View style={{ width: sizes.pillHeight, height: sizes.pillHeight, alignItems: 'center', justifyContent: 'center' }}><ComposerIcon name="discard" size={sizes.icon} color={colors.cardMuted} /></View>
        </PressableScale>
        <LiveClock rec={rec} />
        <PressableScale love onPress={onDone} accessibilityRole="button" accessibilityLabel={label}>
          <View style={{ height: sizes.pillHeight, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius, backgroundColor: colors.fill, ...theme.lit(0.6) }}>
            <PressTint color={states.accent.pressed} radius={radius} />
            <ComposerIcon name={icon} size={sizes.icon - 2} color={colors.onFill} />
            <Text style={[typography.label, { color: colors.onFill }]}>{`${label} `}</Text>
          </View>
        </PressableScale>
      </View>
    </Animated.View>
  );
}
const WAVE_H = 56;
const TAPE_SHARE = 0.56;

/** The recorder on a letter's page: it stands where the page's buttons were, as none of them can be used while you speak. */
export function RecordingSheet({ rec, writes = false, onDone, onDiscard }: { rec: VoiceRecording; /** Speak to type: the words go on the page, so there's no cassette. */ writes?: boolean; onDone: () => void; onDiscard: () => void }) {
  const theme = useTheme();
  const { spacing } = theme;
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  return (
    <Animated.View entering={sheetIn(reduce)} style={[writingSheet(theme), { marginHorizontal: spacing.gutter, marginBottom: insets.bottom + spacing.sm, padding: spacing.xs }]}>
      <RecordingPane rec={rec} tape={!writes} icon="done" label={writes ? 'Done' : 'Keep it'} onDone={onDone} onDiscard={onDiscard} />
    </Animated.View>
  );
}

/** The parts that follow the live reading: only these redraw as you speak. */
function LiveClock({ rec }: { rec: VoiceRecording }) {
  const { colors, spacing, typography } = useTheme();
  const { elapsed, levels } = useVoiceMeter(rec);
  const left = (rec.limit ?? VOICE_MAX_MS) - elapsed;
  const note = left <= LAST_MS ? `${Math.max(0, Math.ceil(left / 1000))} s left` : elapsed > DEAF_MS && !levels.some((l) => l > HEARD) ? 'Can’t hear you' : '';
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
      <Text accessibilityLabel={`Recording, ${formatVoiceMs(elapsed)}`} style={[typography.print, { color: colors.cardInk, fontVariant: ['lining-nums', 'tabular-nums'] }]}>{formatVoiceMs(elapsed)}</Text>
      <Text numberOfLines={1} accessibilityLiveRegion="polite" style={[typography.small, { color: colors.cardMuted, flex: 1 }]}>{note}</Text>
    </View>
  );
}

/** The cassette it goes on, winding from one reel to the other across the minute. */
function LiveTape({ rec, width }: { rec: VoiceRecording; width: number }) {
  const { elapsed } = useVoiceMeter(rec);
  return <Cassette width={width} title="Lettersplus" played={0.04 + 0.96 * Math.min(1, elapsed / VOICE_MAX_MS)} spinning />;
}
