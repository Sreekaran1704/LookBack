import Ionicons from '@expo/vector-icons/Ionicons';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Keyboard, Text, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { toggleHaptic } from '../lib/haptics';
import { formatVoiceMs, levelFromDb, shapeWaveform, VOICE_MAX_MS, WAVE_BARS } from '../lib/voice';
import { useTheme } from '../theme';
import { ActionRow, type BarAction } from './Screen';
import { sheetIn, sheetOut } from './transitions';
import { RecordingDeck } from './scrapbook/RecordingDeck';
import { Waveform, type VoicePlayer } from './scrapbook/Waveform';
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
const METER_MS = 80;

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
}

function createMeter(): VoiceMeter & { set: (next: { elapsed: number; levels: number[] }) => void } {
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
      meter.set({ elapsed: status.durationMillis, levels: [...now.levels, levelFromDb(status.metering)] });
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
      Alert.alert('Microphone is off', 'Allow microphone access in Settings to record a voice note.');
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
    } catch (error) {
      live.current = false;
      setRecording(false);
      Alert.alert("Couldn't record", error instanceof Error ? error.message : String(error));
    }
  }

  async function stop() {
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
    if (!uri || ms < 500) return;
    done.current({ uri, ms, wave: shapeWaveform(levels, WAVE_BARS) });
  }

  return { recording, meter, start, stop };
}

/**
 * A slim strip just above the writing page's buttons, made like them (One UI style, every button
 * labelled): while recording, the cassette recording in its deck above (RecordingDeck), then the live
 * waveform, the time, and Done; once
 * recorded, its length, then Listen, Re-record and Remove. Nothing otherwise (Voice in the bar below
 * starts a recording). It eases up into place and away again.
 */
export function VoiceStrip({ rec, value, player, onRemove, accent, dictation }: { rec: VoiceRecording; value: VoiceDraft | null; player?: VoicePlayer; onRemove: () => void; accent: string;
  /** Speak to type: the words go on the page, so no cassette deck (that's a voice note), and Done writes them out. */
  dictation?: boolean }) {
  const theme = useTheme();
  const { colors, spacing, sizes, typography } = theme;
  const reduceMotion = useReducedMotion();
  const [deckW, setDeckW] = useState(0);
  const [waveW, setWaveW] = useState(0);
  const pulse = useSharedValue(0);
  /** The live waveform is all "heard" (full colour); no heart riding on it. */
  const full = useSharedValue(1);

  useEffect(() => {
    if (!rec.recording || reduceMotion) {
      pulse.set(0);
      return;
    }
    pulse.set(withRepeat(withTiming(1, { duration: theme.motion.buddyBobMs / 2, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [rec.recording, reduceMotion, pulse, theme.motion.buddyBobMs]);
  const dotStyle = useAnimatedStyle(() => ({ opacity: 1 - pulse.get() * 0.6, transform: [{ scale: 1 + pulse.get() * 0.25 }] }));

  if (!rec.recording && !value) return null;
  const waveH = sizes.circleButton * 0.55;
  const lead = rec.recording ? (
    <View style={{ flex: 2.6, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md }}>
      {/* The red recording lamp, the voice drawing itself as you speak, the time. */}
      <Animated.View style={[{ width: sizes.iconSmall, height: sizes.iconSmall, borderRadius: sizes.iconSmall / 2, backgroundColor: colors.wax, borderWidth: 1, borderColor: colors.gilt }, dotStyle]} />
      <View style={{ flex: 1, height: waveH }} onLayout={(e) => setWaveW(e.nativeEvent.layout.width)}>
        {waveW > 0 ? <LiveWave rec={rec} width={waveW} height={waveH} color={colors.inkBlue} progress={full} /> : null}
      </View>
      <LiveClock rec={rec} />
    </View>
  ) : value ? (
    <View style={{ flex: 1, alignItems: 'center', gap: 1 }}>
      {/* In ink, like the strip's other buttons: gilt on its cream paper was too faint to read. */}
      <Ionicons name="mic" size={sizes.icon} color={colors.ink} />
      <Text numberOfLines={1} style={[typography.small, { color: colors.ink, alignSelf: 'stretch', textAlign: 'center' }]}>
        {formatVoiceMs(value.ms)}
      </Text>
    </View>
  ) : null;

  const actions: BarAction[] = rec.recording
    ? [{ key: 'done', icon: 'stop', label: 'Done', primary: accent, accessibilityLabel: dictation ? 'Stop and write it out' : 'Stop recording', onPress: () => void rec.stop() }]
    : [
        ...(player
          ? [{ key: 'listen', icon: player.playing ? ('pause' as const) : ('play' as const), label: player.playing ? 'Pause' : 'Listen', active: player.playing, onPress: player.toggle }]
          : []),
        {
          key: 'again',
          icon: 'mic-outline',
          label: 'Re-record',
          accessibilityLabel: 'Record the voice note again',
          onPress: () => {
            if (player?.playing) player.toggle();
            void rec.start();
          },
        },
        { key: 'remove', icon: 'trash-outline', label: 'Remove', accessibilityLabel: 'Remove the voice note', onPress: onRemove },
      ];

  return (
    <Animated.View entering={sheetIn(reduceMotion)} exiting={sheetOut(reduceMotion)} style={{ marginHorizontal: spacing.gutter, gap: spacing.sm }} onLayout={(e) => setDeckW(e.nativeEvent.layout.width)}>
      {rec.recording && deckW > 0 && !dictation ? <LiveDeck rec={rec} width={deckW} /> : null}
      <ActionRow lead={lead} actions={actions} tapes={false} />
    </Animated.View>
  );
}

/** The parts that follow the live reading: only these redraw as you speak. */
function LiveWave({ rec, width, height, color, progress }: { rec: VoiceRecording; width: number; height: number; color: string; progress: SharedValue<number> }) {
  const { levels } = useVoiceMeter(rec);
  const live = levels.slice(-WAVE_BARS);
  const wave = [...Array.from({ length: WAVE_BARS - live.length }, () => 0.06), ...live];
  return <Waveform wave={wave} width={width} height={height} color={color} progress={progress} heart={false} />;
}

function LiveClock({ rec }: { rec: VoiceRecording }) {
  const { colors, typography } = useTheme();
  const { elapsed } = useVoiceMeter(rec);
  return <Text style={[typography.label, { color: colors.ink }]}>{formatVoiceMs(elapsed)} </Text>;
}

function LiveDeck({ rec, width }: { rec: VoiceRecording; width: number }) {
  const { elapsed } = useVoiceMeter(rec);
  return <RecordingDeck width={width} elapsed={elapsed} />;
}
