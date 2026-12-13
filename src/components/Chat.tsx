import Ionicons from '@expo/vector-icons/Ionicons';
import { makeImageFromView, ImageFormat, Skia, type SkImage } from '@shopify/react-native-skia';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { REACTIONS, TEXT_MAX } from '../lib/chat';
import { snippetFrame } from '../lib/snippetFrame';
import { useVoicePlayback } from '../hooks/useVoicePlayback';
import { mixHex, useTheme, withAlpha } from '../theme';
import { PillButton } from './Buttons';
import { PressableScale } from './PressableScale';
import { Cover } from './Songs';
import { Texture } from './scrapbook/Texture';
import { Waveform } from './scrapbook/Waveform';
import { sheetIn } from './transitions';
import { useVoiceMeter, useVoiceRecording, type VoiceDraft, type VoiceRecording } from './VoiceRecorder';

/**
 * The chat's pieces for the person page (lib/chat.ts holds the rules): the message box with its song and voice buttons, a voice
 * message's player, the reactions under a bubble, the reaction bar that opens on a long press, and the sheet that
 * quotes picked lines into today's page. Paper stays light, so words on it are ink.
 */

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

/** Type a message (or hold nothing and tap the mic to record a voice message; tap again to send it). */
export function Composer({ onSendText, onSendVoice, onSong, disabled }: { onSendText: (text: string) => Promise<boolean>; onSendVoice: (v: VoiceDraft) => void; onSong?: () => void; disabled?: boolean }) {
  const theme = useTheme();
  const { colors, spacing, typography, control } = theme;
  const [text, setText] = useState('');
  const rec = useVoiceRecording(onSendVoice);
  const pending = useRef(false);
  const [sending, setSending] = useState(false);
  const send = async () => {
    const t = text.trim();
    if (!t || pending.current || disabled) return;
    pending.current = true;
    setSending(true);
    try {
      if (await onSendText(t)) setText((current) => current === text ? '' : current);
    } finally {
      pending.current = false;
      setSending(false);
    }
  };
  return (
    <View style={[styles.row, { gap: spacing.sm, marginHorizontal: spacing.gutter, marginBottom: spacing.sm, padding: spacing.xs, borderRadius: control.radius * 1.5, backgroundColor: colors.panel, boxShadow: theme.shadow(undefined, 1.4) }]}>
      {rec.recording ? (
        <View style={[styles.row, { flex: 1, gap: spacing.sm, paddingHorizontal: spacing.sm, minHeight: 44 }]}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.wax }} />
          <RecordingClock rec={rec} />
        </View>
      ) : (
        <>
        {/* Send a song (search it, pick ten seconds, send): like sending one on Snapchat. */}
        {onSong && !text.trim() ? <RoundButton icon="musical-notes-outline" label="Send a song" onPress={onSong} disabled={disabled} /> : null}
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Write to them…"
          placeholderTextColor={colors.inkMuted}
          multiline
          maxLength={TEXT_MAX}
          editable={!disabled}
          style={[typography.hand, { flex: 1, color: colors.ink, maxHeight: 120, paddingHorizontal: spacing.sm, paddingVertical: 6, fontSize: 19, lineHeight: 24 }]}
          accessibilityLabel="Message"
        />
        </>
      )}
      {text.trim() && !rec.recording ? (
        <RoundButton icon="send" label={sending ? "Sending" : "Send"} onPress={send} filled disabled={disabled || sending} />
      ) : (
        <RoundButton icon={rec.recording ? 'stop' : 'mic-outline'} label={rec.recording ? 'Stop and send' : 'Record a voice message'} onPress={() => void (rec.recording ? rec.stop() : rec.start())} filled={rec.recording} disabled={disabled} />
      )}
    </View>
  );
}

function RoundButton({ icon, label, onPress, filled, disabled }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; filled?: boolean; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <PressableScale onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}>
      <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: filled ? colors.ink : withAlpha(colors.ink, 0.07) }}>
        <Ionicons name={icon} size={20} color={filled ? colors.panel : colors.ink} />
      </View>
    </PressableScale>
  );
}

/** A voice message: play / pause, its waveform filling as it plays, and its length. */
export function VoiceBubble({ uri, wave, ms }: { uri: string | null; wave: number[] | null; ms: number | null }) {
  const { colors, typography, spacing } = useTheme();
  const player = useVoicePlayback(uri);
  return (
    <View style={[styles.row, { gap: spacing.sm }]}>
      <PressableScale onPress={() => player?.toggle()} accessibilityRole="button" accessibilityLabel={player?.playing ? 'Pause' : 'Play the voice message'}>
        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink }}>
          <Ionicons name={player?.playing ? 'pause' : 'play'} size={18} color={colors.panel} />
        </View>
      </PressableScale>
      <Waveform wave={wave} width={150} height={30} color={colors.inkBlue} progress={player?.progress} playing={player?.playing} heart={false} />
      <Text style={[typography.caption, { color: colors.inkMuted, fontSize: 13 }]}>{fmt(ms ?? 0)}</Text>
    </View>
  );
}

/** The reactions on a bubble, as little chips (yours outlined in gilt; tap yours to take it away). */
export function ReactionChips({ reactions, mine, onRemoveMine }: { reactions: readonly { emoji: string; from: string }[]; mine: boolean; onRemoveMine?: () => void }) {
  const { colors } = useTheme();
  if (!reactions.length) return null;
  return (
    <View style={[styles.row, { gap: 4, alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: -8, marginHorizontal: 10 }]}>
      {reactions.map((r) => {
        const chip = (
          <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 12, backgroundColor: colors.panel, borderWidth: 1, borderColor: r.from === 'me' ? colors.gilt : withAlpha(colors.ink, 0.15) }}>
            <Text style={{ fontSize: 15 }}>{r.emoji}</Text>
          </View>
        );
        return r.from === 'me' && onRemoveMine ? (
          <PressableScale key={`${r.from}${r.emoji}`} onPress={onRemoveMine} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Take back your ${r.emoji}`}>
            {chip}
          </PressableScale>
        ) : (
          <View key={`${r.from}${r.emoji}`}>{chip}</View>
        );
      })}
    </View>
  );
}

/**
 * The reaction bar (one tap on a message: tap a reaction, tap yours again to take it away) and the long-press options:
 * "Add to today's memory" (pick bubbles; a picture of them goes on today's page), Delete for me, and Delete for
 * everyone (your own message, only until they've seen it). Either part can be left out.
 */
export function MessageMenu({
  visible,
  current,
  onReact,
  onSelect,
  onDeleteMe,
  onDeleteAll,
  onReport = null,
  onClose,
}: {
  visible: boolean;
  current: string | null;
  onReact: ((emoji: string) => void) | null;
  onSelect: (() => void) | null;
  onDeleteMe: (() => void) | null;
  onDeleteAll: (() => void) | null;
  /** Their message or page: report it (and block them), App Store rule 1.2. */
  onReport?: (() => void) | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  const reduceMotion = useReducedMotion();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.35) }]} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center', padding: spacing.gutter }]}>
        <Animated.View entering={sheetIn(reduceMotion)} style={{ gap: spacing.sm, alignItems: 'stretch', minWidth: 280 }}>
          {onReact ? (
            <View style={[styles.row, { gap: 4, padding: spacing.sm, borderRadius: 30, backgroundColor: colors.panel, boxShadow: theme.shadow(undefined, 2), justifyContent: 'center' }]}>
              {REACTIONS.map((e) => (
                <PressableScale key={e} onPress={() => onReact(current === e ? '' : e)} accessibilityRole="button" accessibilityLabel={current === e ? `Take back ${e}` : `React ${e}`}>
                  <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: current === e ? withAlpha(colors.gilt, 0.35) : 'transparent' }}>
                    <Text style={{ fontSize: 28 }}>{e}</Text>
                  </View>
                </PressableScale>
              ))}
            </View>
          ) : null}
          {onSelect || onDeleteMe || onDeleteAll || onReport ? (
            <View style={{ borderRadius: 14, backgroundColor: colors.panel, boxShadow: theme.shadow(undefined, 2), overflow: 'hidden' }}>
              {onSelect ? <MenuRow icon="bookmark-outline" label="Add to today's memory" onPress={onSelect} /> : null}
              {onDeleteMe ? <MenuRow icon="trash-outline" label="Delete for me" onPress={onDeleteMe} /> : null}
              {onDeleteAll ? <MenuRow icon="trash" label="Delete for everyone" onPress={onDeleteAll} danger /> : null}
              {onReport ? <MenuRow icon="flag-outline" label="Report" onPress={onReport} danger /> : null}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

function MenuRow({ icon, label, onPress, danger }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; danger?: boolean }) {
  const { colors, typography, spacing } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, { gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 52, backgroundColor: pressed ? withAlpha(colors.ink, 0.06) : 'transparent', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: withAlpha(colors.ink, 0.12) }]}>
      <Ionicons name={icon} size={20} color={danger ? colors.wax : colors.ink} />
      <Text style={[typography.print, { color: danger ? colors.wax : colors.ink, flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

/** The captured chat card, centred on a square sheet of `paper` (see lib/snippetFrame.ts). Null if Skia can't. */
function onPaperSquare(image: SkImage, paper: string): SkImage | null {
  const f = snippetFrame(image.width(), image.height());
  const surface = Skia.Surface.MakeOffscreen(f.size, f.size) ?? Skia.Surface.Make(f.size, f.size);
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.drawColor(Skia.Color(paper));
  canvas.drawImage(image, f.x, f.y);
  surface.flush();
  return surface.makeImageSnapshot().makeNonTextureImage();
}

/** One bubble in a quoted picture. */
export interface SnippetBubble {
  key: string;
  mine: boolean;
  who: string;
  text: string | null;
  voiceMs: number | null;
  voiceWave: number[] | null;
  page: { date: string; line: string; photo: string | null } | null;
  /** A song message: its cover, name, artist and the line sent with it. */
  song: { title: string; artist: string; art: string; line: string } | null;
  time: string;
}

/** How long the picture waits for covers and photos to load before it's taken anyway. */
const SNIPPET_LOAD_WAIT_MS = 4000;
/** A song in the picture: its sleeve's size and the width of the song's block. */
const SNIPPET_COVER = 130;
const SNIPPET_SONG_W = 250;

/**
 * The picked bubbles, as they'd look in a screenshot of the chat (just those, nothing else): a little paper card with
 * the two names and the bubbles in order, theirs left and yours right. "Add to today's page" turns it into a picture
 * on today's page (it replaces a photo that's already there, after asking).
 */
export function SnippetSheet({ visible, title, bubbles, onAdd, onClose }: { visible: boolean; title: string; bubbles: readonly SnippetBubble[]; onAdd: (base64: string) => void; onClose: () => void }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const reduceMotion = useReducedMotion();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  // Covers and photos come from the network or disk: the picture waits until they have drawn (or a few seconds).
  const images = bubbles.flatMap((b) => [b.page?.photo, b.song?.art].filter((u): u is string => !!u));
  // Both are kept with the bubbles they were for, so a new pick starts again from nothing loaded.
  const [loaded, setLoaded] = useState<{ of: readonly SnippetBubble[]; uris: ReadonlySet<string> }>({ of: bubbles, uris: new Set() });
  const [waitedFor, setWaitedFor] = useState<readonly SnippetBubble[] | null>(null);
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => setWaitedFor(bubbles), SNIPPET_LOAD_WAIT_MS);
    return () => clearTimeout(timer);
  }, [visible, bubbles]);
  const have = loaded.of === bubbles ? loaded.uris : new Set<string>();
  const ready = waitedFor === bubbles || images.every((u) => have.has(u));
  const onLoaded = (uri: string) => setLoaded((prev) => {
    const uris = prev.of === bubbles ? prev.uris : new Set<string>();
    return uris.has(uri) ? prev : { of: bubbles, uris: new Set([...uris, uri]) };
  });
  const snap = async () => {
    if (!card.current || busy || !ready) return;
    setBusy(true);
    try {
      // Skia reads the card's native view (its ref types predate React Native's newer element refs).
      const image = await makeImageFromView(card as never);
      // Laid whole on a square of the same paper, so the page's photo frame (which crops to fill) never cuts it.
      const framed = image ? onPaperSquare(image, colors.paper) : null;
      const b64 = (framed ?? image)?.encodeToBase64(ImageFormat.JPEG, 92);
      if (b64) onAdd(b64);
    } finally {
      setBusy(false);
    }
  };
  const ink = colors.ink;
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.6) }]} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'center', padding: spacing.gutter, gap: spacing.md }]}>
        <Animated.View entering={sheetIn(reduceMotion)} style={{ gap: spacing.md }}>
          {/* This card is what becomes the picture: a sheet of the diary's paper, a gilt edge, the two of you at the top. */}
          <View ref={card} collapsable={false} style={{
            paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.sm, borderRadius: 14, overflow: 'hidden',
            backgroundColor: colors.paper, borderWidth: 1, borderColor: withAlpha(colors.gilt, 0.6),
          }}>
            <Texture kind="paper" opacity={0.6} radius={14} />
            <View style={{ alignItems: 'center', gap: 4, marginBottom: 2 }}>
              <Text numberOfLines={1} style={[typography.stamp, { color: colors.gilt, textAlign: 'center', alignSelf: 'stretch' }]}>{title}</Text>
              <View style={{ width: 56, height: 1, backgroundColor: withAlpha(colors.gilt, 0.6) }} />
            </View>
            {bubbles.map((b) => (
              // A set width (not maxWidth), and the bubble fills it: a shrink-wrapped Caveat line is under-measured on
              // Android and loses its last word ("Same spot this | weekend?"). A song stays its own size.
              <View key={b.key} style={{ width: '86%', alignSelf: b.mine ? 'flex-end' : 'flex-start', alignItems: b.song ? (b.mine ? 'flex-end' : 'flex-start') : 'stretch', gap: 2 }}>
                <View style={b.song ? { paddingVertical: spacing.xs } : {
                  paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.sm, borderRadius: 16,
                  borderBottomLeftRadius: b.mine ? 16 : 4, borderBottomRightRadius: b.mine ? 4 : 16,
                  backgroundColor: b.mine ? mixHex(colors.panel, colors.gilt, 0.28) : colors.panel,
                  borderWidth: 1, borderColor: b.mine ? withAlpha(colors.gilt, 0.55) : withAlpha(ink, 0.1),
                  boxShadow: `0px 1px 2px ${withAlpha('#000000', 0.12)}`,
                }}>
                  {b.song ? (
                    // The record in its sleeve, as in the chat, then its name, who sings it and the line sent with it.
                    <View style={{ alignItems: 'center', gap: spacing.xs, width: SNIPPET_SONG_W }}>
                      <Cover song={b.song} size={SNIPPET_COVER} playing={false} pulled onLoad={() => onLoaded(b.song!.art)} />
                      <Text numberOfLines={2} style={[typography.label, { color: ink, textAlign: 'center', alignSelf: 'stretch' }]}>{`${b.song.title} `}</Text>
                      <Text numberOfLines={1} style={[typography.caption, { color: colors.inkMuted, fontSize: 14, lineHeight: 18, textAlign: 'center', alignSelf: 'stretch' }]}>{`♪ ${b.song.artist}`}</Text>
                      {b.song.line ? <Text numberOfLines={3} style={[typography.hand, { color: colors.inkBlue, fontSize: 19, lineHeight: 23, textAlign: 'center', alignSelf: 'stretch' }]}>{b.song.line}</Text> : null}
                    </View>
                  ) : b.page ? (
                    <View style={[styles.row, { gap: spacing.sm }]}>
                      {b.page.photo ? <Image source={{ uri: b.page.photo }} onLoad={() => onLoaded(b.page!.photo!)} onError={() => onLoaded(b.page!.photo!)} style={{ width: 56, height: 56, borderRadius: 6 }} contentFit="cover" /> : <Ionicons name="document-text-outline" size={22} color={colors.inkMuted} />}
                      <View style={{ flexShrink: 1 }}>
                        <Text style={[typography.print, { color: ink }]}>{b.page.date}</Text>
                        <Text numberOfLines={3} style={[typography.hand, { color: colors.inkBlue, fontSize: 17, lineHeight: 21 }]}>{b.page.line}</Text>
                      </View>
                    </View>
                  ) : b.text !== null ? (
                    <Text style={[typography.hand, { color: ink, fontSize: 18, lineHeight: 23 }]}>{b.text}</Text>
                  ) : (
                    <View style={[styles.row, { gap: spacing.sm }]}>
                      <Ionicons name="play" size={16} color={ink} />
                      <Waveform wave={b.voiceWave} width={120} height={24} color={colors.inkBlue} heart={false} />
                      <Text style={[typography.caption, { color: colors.inkMuted, fontSize: 12 }]}>{fmt(b.voiceMs ?? 0)}</Text>
                    </View>
                  )}
                </View>
                <Text style={[typography.caption, { color: colors.inkMuted, fontSize: 11, lineHeight: 14, textAlign: b.mine ? 'right' : 'left', alignSelf: 'stretch', paddingHorizontal: 4 }]}>{`${b.who} · ${b.time}`}</Text>
              </View>
            ))}
            <Text style={[typography.caption, { color: withAlpha(colors.inkMuted, 0.8), fontSize: 12, lineHeight: 16, textAlign: 'right', alignSelf: 'stretch' }]}>{'kept in LookBack '}</Text>
          </View>
          <View style={[styles.row, { gap: spacing.md }]}>
            <PillButton label="Keep it" grow onPress={onClose} />
            <PillButton label={busy ? 'Saving…' : ready ? "Add to today's memory" : 'Loading…'} icon="bookmark-outline" tone="dark" grow disabled={busy || !ready} onPress={() => void snap()} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});

/** Only this line redraws as the recording runs, not the whole composer. */
function RecordingClock({ rec }: { rec: VoiceRecording }) {
  const { colors, typography } = useTheme();
  const { elapsed } = useVoiceMeter(rec);
  return <Text style={[typography.print, { color: colors.ink, flex: 1 }]}>{`Recording… ${fmt(elapsed)}  · tap to send`}</Text>;
}
