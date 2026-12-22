import Ionicons from '@expo/vector-icons/Ionicons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { Modal } from './AppColumn';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CLIP_CHOICES, CLIP_MS, LINE_MAX, PREVIEW_MS, SEARCH_STORES, clampStart, lastStart, clipLabel, fullSongUrl, mergeSearches, searchUrl, type Song } from '../lib/song';
import { useTheme } from '../theme';
import { withAlpha } from '../theme/yearColors';
import { PressableScale } from './PressableScale';
import { Texture } from './scrapbook/Texture';
import { EASE_IN, EASE_OUT, sheetIn } from './transitions';
import { overOurApp } from '../device/away';
import { hideNowPlaying, showNowPlaying } from '../device/nowPlaying';

/** Wait this long after typing stops before asking the catalog. */
const SEARCH_DEBOUNCE_MS = 350;
/** A record turns at 33⅓ rpm: once in 1.8 s. */
const SPIN_MS = 1800;
/** Getting up to speed (and coasting to a stop) takes this long, a quarter turn at constant pull. */
const SPIN_RAMP_MS = 900;
const SPIN_RAMP_TURNS = (SPIN_RAMP_MS / SPIN_MS) / 2;
const KINETIC = EASE_OUT;
/** Drawing constants for the record: pressed black vinyl, a lighter rim, light caught in the grooves. */
const VINYL = '#141414';
const VINYL_DEEP = '#060606';
const VINYL_RIM = '#2B2B2B';
const LIGHT = '#FFFFFF';
const SHADE = '#000000';
/** The grooves, as fractions of the record's size (the gaps between them are the tracks). */
const GROOVES = [0.92, 0.86, 0.8, 0.74, 0.68, 0.62, 0.56, 0.5, 0.45];

/**
 * Plays one song's clip: from its start inside the preview, stopping by itself when the clip ends. `progress` is
 * 0–1 through the clip.
 */
export function useClip(song: Song | null, controls = false) {
  // The same source object while the preview stays the same, so typing a line doesn't reload the song.
  const uri = song?.preview ?? null;
  const source = useMemo(() => (uri ? { uri } : null), [uri]);
  const player = useAudioPlayer(source, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const start = (song?.startMs ?? 0) / 1000;
  const length = (song?.clipMs ?? CLIP_MS) / 1000;
  const end = start + length;
  useEffect(() => {
    if (status.playing && status.currentTime >= end) {
      player.pause();
      hideNowPlaying(player);
    }
  }, [status.playing, status.currentTime, end, player]);
  useEffect(() => () => hideNowPlaying(player), [player]);
  const progress = status.playing || status.currentTime > start ? Math.min(1, Math.max(0, (status.currentTime - start) / length)) : 0;
  return {
    playing: status.playing,
    loading: status.playing && !status.isLoaded,
    progress,
    toggle: () => {
      if (!song) return;
      if (status.playing) {
        player.pause();
        return;
      }
      // Plays through the speaker even on silent: you tapped play.
      setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => undefined);
      void player.seekTo(start).then(() => player.play(), () => player.play());
      // A song sent in a chat: its cover, title and artist on the lock screen while the clip plays.
      if (controls) void showNowPlaying(player, { title: song.title, artist: song.line ? `${song.artist} · “${song.line}”` : song.artist, artworkUrl: song.art || null });
    },
    stop: () => {
      player.pause();
      hideNowPlaying(player);
    },
  };
}

/**
 * A record's turning: up to 33⅓ in a quarter turn when it starts playing, coasting to a stop over another quarter when
 * it pauses. Returns the style for the part that turns.
 */
function useSpin(playing: boolean) {
  const reduce = useReducedMotion();
  const spin = useSharedValue(0);
  const was = useRef(false);
  useEffect(() => {
    if (reduce || playing === was.current) return;
    was.current = playing;
    const at = spin.get();
    if (playing) {
      // Speeds up evenly, then carries on at exactly the speed it reached.
      spin.set(withSequence(
        withTiming(at + SPIN_RAMP_TURNS, { duration: SPIN_RAMP_MS, easing: Easing.in(Easing.quad) }),
        withRepeat(withTiming(at + SPIN_RAMP_TURNS + 1, { duration: SPIN_MS, easing: Easing.linear }), -1, false),
      ));
    } else {
      cancelAnimation(spin);
      spin.set(withTiming(spin.get() + SPIN_RAMP_TURNS, { duration: SPIN_RAMP_MS, easing: Easing.out(Easing.quad) }));
    }
  }, [playing, reduce, spin]);
  return useAnimatedStyle(() => ({ transform: [{ rotate: `${(spin.get() % 1) * 360}deg` }] }));
}

/**
 * A black vinyl record: fine grooves, a lighter rim, the song's cover art as its label and the spindle hole. The vinyl
 * turns (`turn`) under light that stays still, the way it does on a real turntable.
 */
function Record({ art, size, turn, label = 0.36, children }: {
  art: string; size: number; turn: ReturnType<typeof useSpin>; label?: number; children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const l = size * label;
  return (
    <View style={{ width: size, height: size, borderRadius: size, boxShadow: `0px ${size * 0.03}px ${size * 0.08}px ${withAlpha(SHADE, 0.45)}` }}>
      <Animated.View style={[StyleSheet.absoluteFill, {
        borderRadius: size, alignItems: 'center', justifyContent: 'center', borderWidth: Math.max(1, size * 0.012), borderColor: VINYL_RIM,
        backgroundImage: `radial-gradient(circle closest-side at 50% 50%, ${VINYL} 0%, ${VINYL} 60%, ${VINYL_DEEP} 100%)`,
      }, turn]}>
        {GROOVES.filter((g) => g > label + 0.04).map((g) => (
          <View key={g} style={{ position: 'absolute', width: size * g, height: size * g, borderRadius: size, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(LIGHT, g > 0.6 ? 0.07 : 0.05) }} />
        ))}
        {/* The label is the song's own art, so you can see it turning. */}
        <View style={{ width: l, height: l, borderRadius: l, overflow: 'hidden', backgroundColor: colors.wax, borderWidth: Math.max(1, size * 0.01), borderColor: withAlpha(SHADE, 0.6) }}>
          {art ? <Image source={{ uri: art }} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
        </View>
        <View style={{ position: 'absolute', width: Math.max(4, size * 0.035), height: Math.max(4, size * 0.035), borderRadius: size, backgroundColor: colors.desk, borderWidth: 1, borderColor: withAlpha(SHADE, 0.5) }} />
      </Animated.View>
      {/* Light falling across the grooves from the top left: it doesn't turn with the record. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, {
        borderRadius: size,
        backgroundImage: `linear-gradient(135deg, ${withAlpha(LIGHT, 0)} 22%, ${withAlpha(LIGHT, 0.16)} 38%, ${withAlpha(LIGHT, 0)} 50%, ${withAlpha(LIGHT, 0)} 62%, ${withAlpha(LIGHT, 0.1)} 76%, ${withAlpha(LIGHT, 0)} 90%)`,
      }]} />
      {children ? <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>{children}</View> : null}
    </View>
  );
}

/**
 * The song as a record in its sleeve: a glossy cover with the sleeve's open edge on the right, and a black vinyl peeking
 * out of it, its label the song's own cover art. Press play and the record slides most of the way out and spins up to
 * 33⅓; pause and it coasts to a stop and slides back in.
 */
export function Cover({ song, size, playing, pulled = false, onLoad }: { song: Song | Pick<Song, 'art'>; size: number; playing: boolean; pulled?: boolean; onLoad?: () => void }) {
  const { colors, radii } = useTheme();
  // `pulled`: the record sits half out of its sleeve, still (a picture of it, as in the chat snippet).
  const out = useSharedValue(pulled ? 1 : 0);
  const turn = useSpin(playing);
  useEffect(() => {
    out.set(withTiming(playing || pulled ? 1 : 0, { duration: playing ? 620 : 460, easing: KINETIC }));
  }, [playing, pulled, out]);
  const disc = size * 0.94;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: size * (0.16 + out.get() * 0.3) }] }));
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: -out.get() * size * 0.015 }] }));
  const corner = Math.max(3, radii.paper);

  return (
    <View style={{ width: size * 1.46, height: size }}>
      <Animated.View style={[{ position: 'absolute', top: (size - disc) / 2, left: (size - disc) / 2 }, slide]}>
        <Record art={song.art} size={disc} turn={turn} />
      </Animated.View>

      {/* The sleeve: cover art with a gloss, a fine light edge, and its open side darker where the record comes out. */}
      <Animated.View style={[{ width: size, height: size, borderRadius: corner, boxShadow: `0px ${size * 0.04}px ${size * 0.1}px ${withAlpha(SHADE, 0.35)}, 0px 1px 2px ${withAlpha(SHADE, 0.25)}` }, lift]}>
        <View style={{ flex: 1, borderRadius: corner, overflow: 'hidden', backgroundColor: colors.inkBlue, alignItems: 'center', justifyContent: 'center' }}>
          {song.art ? (
            <Image source={{ uri: song.art }} contentFit="cover" transition={onLoad ? 0 : 200} onLoad={onLoad} onError={onLoad} style={StyleSheet.absoluteFill} />
          ) : (
            <Ionicons name="musical-notes" size={size * 0.4} color={colors.paperWhite} />
          )}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, {
            backgroundImage: `linear-gradient(125deg, ${withAlpha(LIGHT, 0.26)} 0%, ${withAlpha(LIGHT, 0.06)} 28%, ${withAlpha(LIGHT, 0)} 45%, ${withAlpha(SHADE, 0)} 70%, ${withAlpha(SHADE, 0.18)} 100%)`,
          }]} />
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: size * 0.07, backgroundImage: `linear-gradient(90deg, ${withAlpha(SHADE, 0)} 0%, ${withAlpha(SHADE, 0.28)} 100%)` }} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: corner, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(LIGHT, 0.3) }]} />
        </View>
      </Animated.View>
    </View>
  );
}

/** How far through its clip a song is. */
function ClipBar({ progress, color, track }: { progress: number; color: string; track: string }) {
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${progress * 100}%`, height: 4, backgroundColor: color }} />
    </View>
  );
}

/**
 * A song in the chat, the same as when you picked it: its sleeve with the record peeking out (tap it: the record slides
 * out and spins while your clip plays), then
 * the title and artist, which seconds, how far through, the line sent with it in handwriting, and "Full song".
 */
export function SongCard({ song, bare = false }: { song: Song; bare?: boolean }) {
  const { colors, typography, spacing, sizes } = useTheme();
  // Bare: straight on the page (no bubble), so its words take the page's ink.
  const ink = bare ? colors.onDesk : colors.ink;
  const muted = bare ? colors.onDeskMuted : colors.inkMuted;
  const hand = bare ? colors.giltBright : colors.inkBlue;
  const clip = useClip(song, true);
  const cover = 150;
  return (
    <View style={{ gap: spacing.sm, width: 240 }}>
      <PressableScale onPress={clip.toggle} accessibilityRole="button" accessibilityLabel={clip.playing ? 'Pause the song' : `Play ${song.clipMs / 1000} seconds of ${song.title}`}
        style={{ alignSelf: 'center', paddingTop: spacing.xs }}>
        <Cover song={song} size={cover} playing={clip.playing} />
        {/* Play / pause on the sleeve. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: spacing.xs, left: 0, width: cover, height: cover, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.ink, 0.6), borderWidth: 1.5, borderColor: withAlpha(colors.paperWhite, 0.45) }}>
            {clip.loading ? <ActivityIndicator size="small" color={colors.paperWhite} /> : <Ionicons name={clip.playing ? 'pause' : 'play'} size={28} color={colors.paperWhite} style={{ marginLeft: clip.playing ? 0 : 3 }} />}
          </View>
        </View>
      </PressableScale>
      <View style={{ gap: 2 }}>
        <Text numberOfLines={2} style={[typography.label, { color: ink, textAlign: 'center' }]}>{`${song.title} `}</Text>
        <Text numberOfLines={1} style={[typography.small, { color: muted, textAlign: 'center' }]}>{song.artist}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={[typography.small, { color: bare ? muted : colors.sepia, fontSize: 15, lineHeight: 19 }]}>{`♪ ${clipLabel(song.startMs, song.clipMs)} `}</Text>
        <View style={{ flex: 1 }}><ClipBar progress={clip.progress} color={hand} track={withAlpha(ink, 0.15)} /></View>
      </View>
      {song.line ? <Text style={[typography.hand, { color: hand, fontSize: 20, lineHeight: 24, textAlign: 'center' }]}>{song.line}</Text> : null}
      <Pressable accessibilityRole="link" accessibilityLabel={`Hear all of ${song.title} in YouTube Music`} onPress={() => void overOurApp(() => Linking.openURL(fullSongUrl(song)))}
        hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, alignSelf: 'center', minHeight: 44,
          paddingHorizontal: spacing.md, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(muted, 0.5) }}>
        {/* A real button (it was a 13 pt line of text): the whole song in YouTube Music. */}
        <Ionicons name="logo-youtube" size={sizes.iconSmall + 4} color={ink} />
        <Text style={[typography.small, { color: ink, fontSize: 16, lineHeight: 20, fontWeight: '700' }]}>{'Full song '}</Text>
        <Ionicons name="arrow-forward" size={16} color={ink} />
      </Pressable>
    </View>
  );
}

/**
 * Send a song, the Snapchat way: a sheet rises with a search box at the foot (under the thumb) and songs appear above
 * it as you type, each with its cover and a quick listen. Pick one and it opens big: drag the bright window along the
 * 30-second preview to choose your ten seconds (it plays as you let go), add a line if you like, and send.
 */
/** How far the sheet must be pulled (or how fast flicked) to put it away, and where it slides to. */
const DISMISS_PX = 120;
const DISMISS_VELOCITY = 900;
const DISMISS_TO_PX = 700;

export function SongSheet({ visible, name, onClose, onSend }: { visible: boolean; name: string; onClose: () => void; onSend: (song: Song) => void }) {
  const theme = useTheme();
  const { colors, typography, spacing, sizes, radii, control } = theme;
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [term, setTerm] = useState('');
  const [songs, setSongs] = useState<Song[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [picked, setPicked] = useState<Song | null>(null);
  const [startMs, setStartMs] = useState(0);
  const [clipMs, setClipMs] = useState<number>(CLIP_MS);
  const [line, setLine] = useState('');
  const [peek, setPeek] = useState<Song | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // While the keyboard is up (writing the line), the picked song shrinks to a small row and the clip controls step
  // aside, so the line and Send stay above the keyboard (the full sheet was taller than the room left).
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Ask the catalog once typing pauses (the latest answer wins).
  useEffect(() => {
    const q = term.trim();
    if (q.length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      setBusy(true);
      setProblem(null);
      // India's store and the US store at once: one alone misses many film songs.
      Promise.allSettled(SEARCH_STORES.map((store) => fetch(searchUrl(q, store)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))))
        .then((answers) => {
          if (!live) return;
          if (answers.every((a) => a.status === 'rejected')) {
            setProblem("Couldn't reach the songs. Check your internet and try again.");
            return;
          }
          setSongs(mergeSearches(answers.map((a) => (a.status === 'fulfilled' ? (a.value as unknown) : null))));
        })
        .finally(() => live && setBusy(false));
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [term]);

  const chosen = useMemo(() => (picked ? { ...picked, startMs, clipMs, line: line.trim() } : null), [picked, startMs, clipMs, line]);
  const clip = useClip(chosen);
  const quick = useClip(peek);
  const reset = () => {
    clip.stop();
    quick.stop();
    setPicked(null);
    setPeek(null);
    setLine('');
    setStartMs(0);
  };
  const close = () => {
    reset();
    setTerm('');
    setSongs([]);
    onClose();
  };
  const shown = term.trim().length < 2 ? [] : songs;

  // Pull the sheet down by its top to put it away: it follows the finger, the dim lifts with it, and it goes once
  // pulled far enough (or flicked); otherwise it springs back.
  const drag = useSharedValue(0);
  useEffect(() => {
    if (visible) drag.set(0);
  }, [visible, drag]);
  const pull = usePanGesture({
    activeOffsetY: 8,
    failOffsetX: [-24, 24],
    onUpdate: (e) => {
      // A little give upwards, none past the top.
      drag.set(e.translationY > 0 ? e.translationY : e.translationY * 0.15);
    },
    onDeactivate: (e) => {
      if (e.translationY > DISMISS_PX || e.velocityY > DISMISS_VELOCITY) {
        drag.set(withTiming(DISMISS_TO_PX, { duration: 220, easing: EASE_IN }, (done) => {
          if (done) scheduleOnRN(close);
        }));
      } else {
        drag.set(withSpring(0, { damping: 22, stiffness: 260 }));
      }
    },
  });
  const sheetDrag = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(-12, drag.get()) }] }));
  const dimDrag = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.max(0, drag.get()) / DISMISS_TO_PX) }));

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => (picked ? reset() : close())}>
      <GestureHandlerRootView style={{ flex: 1 }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.6) }, dimDrag]} />
      <View style={StyleSheet.absoluteFill}>
        <Pressable accessibilityLabel="Close" onPress={close} style={StyleSheet.absoluteFill} />
        <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View style={sheetDrag}>
          <Animated.View entering={sheetIn(reduce)} style={{
            marginHorizontal: spacing.sm, marginBottom: insets.bottom + spacing.sm, maxHeight: '86%', borderRadius: radii.card * 1.5,
            backgroundColor: colors.panel, overflow: 'hidden', boxShadow: theme.shadow(undefined, 3),
          }}>
            <Texture kind="paper" opacity={0.45} radius={radii.card * 1.5} />
            <GestureDetector gesture={pull}>
            <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: 2 }}>
              <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: withAlpha(colors.ink, 0.18), marginBottom: spacing.sm }} />
              <Text style={[typography.heading, { color: colors.ink }]}>{picked ? `Pick your ${clipMs / 1000} seconds ` : `A song for ${name} `}</Text>
              <Text style={[typography.small, { color: colors.inkMuted }]}>
                {picked ? (typing ? 'A line to go with it, if you like.' : 'Slide to pick the part. It plays when you let go.') : 'Something that sounds like them, or like you two.'}
              </Text>
            </View>
            </GestureDetector>

            {chosen ? (
              <Animated.View key="pick" entering={reduce ? FadeIn : FadeInDown.duration(320).easing(EASE_OUT)} style={{ flexShrink: 1 }}>
               <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
                <View style={typing ? { flexDirection: 'row', alignItems: 'center', gap: spacing.md } : { alignItems: 'center', gap: spacing.sm }}>
                  <PressableScale onPress={clip.toggle} accessibilityRole="button" accessibilityLabel={clip.playing ? 'Pause' : `Play your ${clipMs / 1000} seconds`}>
                    <Cover song={chosen} size={typing ? 56 : 168} playing={clip.playing} />
                  </PressableScale>
                  <View style={typing ? { flex: 1 } : { alignSelf: 'stretch' }}>
                    <Text numberOfLines={1} style={[typography.headline, { color: colors.ink, textAlign: typing ? 'left' : 'center' }]}>{chosen.title}</Text>
                    <Text numberOfLines={1} style={[typography.print, { color: colors.inkMuted, textAlign: typing ? 'left' : 'center' }]}>{chosen.artist}</Text>
                  </View>
                </View>
                {typing ? null : (
                  <>
                    <ClipLength value={clipMs} onChange={(ms) => { clip.stop(); setClipMs(ms); setStartMs((at) => clampStart(at, ms)); }} />
                    <ClipPicker startMs={startMs} clipMs={clipMs} progress={clip.playing ? clip.progress : null}
                      onChange={(ms) => { clip.stop(); setStartMs(ms); }} onRelease={() => setTimeout(clip.toggle, 60)} />
                  </>
                )}
                <TextInput
                  value={line}
                  onChangeText={setLine}
                  maxLength={LINE_MAX}
                  placeholder="Add a line… (this one's you 🙈)"
                  placeholderTextColor={colors.inkMuted}
                  style={[typography.hand, { color: colors.inkBlue, fontSize: 20, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: control.radius, backgroundColor: withAlpha(colors.ink, 0.05) }]}
                />
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <PressableScale onPress={reset} accessibilityRole="button" accessibilityLabel="Pick another song" style={{ flex: 1 }}>
                    <View style={[styles.button, { minHeight: sizes.pillHeight, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline }]}>
                      <Ionicons name="chevron-back" size={sizes.iconSmall + 2} color={colors.ink} />
                      <Text style={[typography.label, { color: colors.ink }]}>{'Another '}</Text>
                    </View>
                  </PressableScale>
                  <PressableScale onPress={() => { clip.stop(); onSend(chosen); close(); }} accessibilityRole="button" accessibilityLabel={`Send ${chosen.title} to ${name}`} style={{ flex: 1.4 }}>
                    <View style={[styles.button, { minHeight: sizes.pillHeight, borderRadius: radii.pill, backgroundColor: colors.ink, boxShadow: theme.shadow(undefined, 2) }]}>
                      <Ionicons name="send" size={sizes.iconSmall + 2} color={colors.paperWhite} />
                      <Text style={[typography.label, { color: colors.paperWhite, fontSize: 20 }]}>{'Send '}</Text>
                    </View>
                  </PressableScale>
                </View>
               </ScrollView>
              </Animated.View>
            ) : (
              <>
                <ScrollView ref={scroll} keyboardShouldPersistTaps="always" style={{ flexGrow: 0, maxHeight: 420 }}
                  contentContainerStyle={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: 2 }}>
                  {shown.map((song, i) => (
                    <Animated.View key={song.id} entering={reduce ? FadeIn : FadeInDown.delay(Math.min(i, 8) * 30).duration(280)} exiting={FadeOut.duration(120)} layout={reduce ? undefined : LinearTransition.duration(220)}>
                      <SongRow song={song} playing={peek?.id === song.id && quick.playing}
                        onListen={() => (peek?.id === song.id ? quick.toggle() : (quick.stop(), setPeek(song)))}
                        onPick={() => { quick.stop(); setPeek(null); setPicked(song); setStartMs(0); }} />
                    </Animated.View>
                  ))}
                  {problem ? <Text style={[typography.small, { color: colors.wax, textAlign: 'center', padding: spacing.md }]}>{problem}</Text> : null}
                  {!problem && term.trim().length >= 2 && !busy && shown.length === 0 ? (
                    <Text style={[typography.small, { color: colors.inkMuted, textAlign: 'center', padding: spacing.md }]}>No songs by that name.</Text>
                  ) : null}
                </ScrollView>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, margin: spacing.md, marginTop: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: withAlpha(colors.ink, 0.06), minHeight: control.height }}>
                  <Ionicons name="musical-notes" size={sizes.icon - 2} color={colors.inkMuted} />
                  <TextInput value={term} onChangeText={setTerm} autoFocus placeholder="Search a song or an artist" placeholderTextColor={colors.inkMuted}
                    autoCorrect={false} returnKeyType="search" accessibilityLabel="Search songs"
                    style={[typography.hand, { flex: 1, color: colors.inkBlue, fontSize: 21 }]} />
                  {busy ? <ActivityIndicator size="small" color={colors.inkMuted} /> : term ? (
                    <Pressable accessibilityLabel="Clear" onPress={() => setTerm('')}><Ionicons name="close-circle" size={sizes.icon} color={colors.inkMuted} /></Pressable>
                  ) : null}
                </View>
                <Text style={[typography.small, { color: colors.inkMuted, fontSize: 12, textAlign: 'center', marginBottom: spacing.sm }]}>Song previews from Apple Music</Text>
              </>
            )}
          </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function SongRow({ song, playing, onListen, onPick }: { song: Song; playing: boolean; onListen: () => void; onPick: () => void }) {
  const { colors, typography, spacing, radii } = useTheme();
  return (
    <PressableScale onPress={onPick} accessibilityRole="button" accessibilityLabel={`${song.title} by ${song.artist}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radii.card }}>
        {song.art ? <Image source={{ uri: song.art }} style={{ width: 52, height: 52, borderRadius: radii.paper * 2 }} contentFit="cover" /> : null}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[typography.label, { color: colors.ink }]}>{song.title}</Text>
          <Text numberOfLines={1} style={[typography.small, { color: colors.inkMuted }]}>{song.artist}</Text>
        </View>
        <PressableScale onPress={onListen} accessibilityRole="button" accessibilityLabel={playing ? 'Stop' : `Listen to ${song.title}`}>
          <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: playing ? colors.ink : withAlpha(colors.ink, 0.07) }}>
            <Ionicons name={playing ? 'pause' : 'play'} size={22} color={playing ? colors.paperWhite : colors.ink} />
          </View>
        </PressableScale>
      </View>
    </PressableScale>
  );
}

/**
 * The 30-second preview as a strip of bars with a bright window as long as your clip: drag (or tap) to move the window,
 * and it plays your ten seconds when you let go. While playing, the window fills from the left.
 */
function ClipPicker({ startMs, clipMs, progress, onChange, onRelease }: { startMs: number; clipMs: number; progress: number | null; onChange: (ms: number) => void; onRelease: () => void }) {
  const { colors, typography, spacing, radii } = useTheme();
  const [w, setW] = useState(0);
  const winW = w * (clipMs / PREVIEW_MS);
  const last = lastStart(clipMs);
  // The whole preview chosen: the window fills the strip and there is nothing to slide.
  const left = w > 0 && last > 0 ? (startMs / last) * (w - winW) : 0;
  const bars = useMemo(() => Array.from({ length: 36 }, (_, i) => 0.3 + 0.7 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6))), []);
  const grab = useRef(0);
  const at = (x: number) => clampStart(((x - grab.current) / Math.max(1, w - winW)) * last, clipMs);
  return (
    <View style={{ gap: spacing.xs }}>
      <View
        onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          const x = e.nativeEvent.locationX;
          // Grabbing the window keeps your finger where it is on it; tapping elsewhere centres it there.
          grab.current = x >= left && x <= left + winW ? x - left : winW / 2;
          onChange(at(x));
        }}
        onResponderMove={(e) => onChange(at(e.nativeEvent.locationX))}
        onResponderRelease={onRelease}
        accessibilityRole="adjustable"
        accessibilityLabel={`Your ${clipMs / 1000} seconds: ${clipLabel(startMs, clipMs)}`}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(clampStart(startMs + (e.nativeEvent.actionName === 'increment' ? 1000 : -1000), clipMs))}
        style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 2 }}
      >
        {bars.map((h, i) => {
          const x = ((i + 0.5) / bars.length) * w;
          const inside = x >= left && x <= left + winW;
          const filled = progress !== null && inside && x <= left + winW * progress;
          return <View key={i} pointerEvents="none" style={{ flex: 1, height: 44 * h, borderRadius: 2, backgroundColor: filled ? colors.wax : inside ? colors.inkBlue : withAlpha(colors.ink, 0.15) }} />;
        })}
        {w > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', left, width: winW, top: 0, bottom: 0, borderRadius: radii.paper * 2, borderWidth: 2, borderColor: colors.inkBlue, backgroundColor: withAlpha(colors.inkBlue, 0.08) }} />
        ) : null}
      </View>
      <Text style={[typography.small, { color: colors.inkMuted, textAlign: 'center' }]}>{clipLabel(startMs, clipMs)}</Text>
    </View>
  );
}

/** How long to send: a row of equal choices (5s … 30s), the chosen one filled ink. */
function ClipLength({ value, onChange }: { value: number; onChange: (ms: number) => void }) {
  const { colors, typography, spacing, radii } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="How long" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: 3, borderRadius: radii.pill, backgroundColor: withAlpha(colors.ink, 0.06) }}>
      {CLIP_CHOICES.map((ms) => {
        const on = ms === value;
        return (
          <Pressable key={ms} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${ms / 1000} seconds`} onPress={() => onChange(ms)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radii.pill, backgroundColor: on ? colors.ink : 'transparent' }}>
            <Text style={[typography.label, { width: '100%', textAlign: 'center', fontSize: 17, color: on ? colors.paperWhite : colors.ink }]}>{`${ms / 1000}s `}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
