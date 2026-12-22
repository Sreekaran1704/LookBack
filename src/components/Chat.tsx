import Ionicons from '@expo/vector-icons/Ionicons';
import { makeImageFromView, ImageFormat, Skia, type SkImage } from '@shopify/react-native-skia';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Modal } from './AppColumn';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { REACTIONS, TEXT_MAX, deliveryOptions, laterEnough, type DeliveryMode } from '../lib/chat';
import { useBarPaper } from './PaperTabs';
import { barCardFace } from './Screen';
import { toLocalDate } from '../lib/dates';
import { ScheduleSheet, SheetActions } from './ScheduleSheet';
import { snippetFrame } from '../lib/snippetFrame';
import { myPortraitArtwork, portraitArtwork } from '../device/nowPlaying';
import { voiceNowPlaying } from '../lib/notices';
import { useVoicePlayback } from '../hooks/useVoicePlayback';
import { mixHex, useTheme, withAlpha } from '../theme';
import { PillButton } from './Buttons';
import { PressableScale } from './PressableScale';
import { Cover } from './Songs';
import { Texture } from './scrapbook/Texture';
import { Waveform } from './scrapbook/Waveform';
import { sheetIn } from './transitions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVoiceTextOffer } from './VoiceTextOffer';
import { WaveformIcon } from './WaveformIcon';
import { GoogleEmoji } from './ChatStickers';
import { acceptKeyboardPictures, onKeyboardPicture, type KeyboardPicture } from '../../modules/lookback-keyboard';
import { openTranscriber } from '../ml/transcribe';
import { voiceWords } from '../ml/voiceWords';
import { cleanTranscript } from '../lib/transcript';
import { useVoiceMeter, useVoiceRecording, type VoiceDraft, type VoiceRecording } from './VoiceRecorder';
import { holdHaptic, selectHaptic, sendHaptic } from '../lib/haptics';

/**
 * The chat's pieces for the person page (lib/chat.ts holds the rules): the message box with its song and voice buttons, a voice
 * message's player, the reactions under a bubble, the reaction bar that opens on a long press, and the sheet that
 * quotes picked lines into today's page. Paper stays light, so words on it are ink.
 */

/** The message box grows up to this share of the window's height, then scrolls inside. */
const COMPOSER_MAX_SHARE = 0.3;

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

/** Type a message (or hold nothing and tap the mic to record a voice message; tap again to send it). */
/** How a message goes: at a later moment (`sendAt`, ISO), or now as a time bomb they can't open until `opensAt`. */
export interface SendOptions { sendAt: string | null; opensAt: string | null }

export function Composer({ onSendText, onSendVoice, onSong, onPicture, replying = null, onCancelReply, disabled }: {
  onSendText: (text: string, options?: SendOptions) => Promise<boolean>; onSendVoice: (v: VoiceDraft) => void; onSong?: () => void;
  /** A sticker or GIF sent from the keyboard (Gboard's own), straight into the chat. */
  onPicture?: (picture: KeyboardPicture) => void;
  /** The message being answered (like WhatsApp): shown above the box until sent or cancelled. */
  replying?: { who: string; text: string } | null;
  onCancelReply?: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const { colors, spacing, typography, control } = theme;
  const bar = useBarPaper();
  // A long message grows the box (about 11 lines on the Nord 5) before it scrolls inside: reading back what you wrote
  // through a 5-line slot was hard.
  const { height: windowH } = useWindowDimensions();
  const boxMax = Math.round(windowH * COMPOSER_MAX_SHARE);
  const [text, setText] = useState('');
  // Starting a reply opens the keyboard on the box, like WhatsApp.
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const replyKey = replying ? `${replying.who}${replying.text}` : null;
  useEffect(() => {
    if (replyKey) input.current?.focus();
  }, [replyKey]);
  // Gboard's stickers and GIFs: the box takes pictures once it's focused, and one the keyboard sends goes straight in.
  // Only the box being typed in sends it (a chat built ahead has its own, unfocused one).
  useEffect(() => onKeyboardPicture((p) => {
    if (input.current?.isFocused()) onPicture?.(p);
  }), [onPicture]);
  // One recorder for both: a voice message, or (dictating) your words written out into the box to fix and send.
  const dictating = useRef(false);
  const [writingOut, setWritingOut] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const voiceText = useVoiceTextOffer();
  const rec = useVoiceRecording((draft) => {
    if (!dictating.current) return onSendVoice(draft);
    dictating.current = false;
    setSpeaking(false);
    setWritingOut(true);
    void (async () => {
      const transcriber = await openTranscriber();
      try {
        const words = cleanTranscript(await transcriber.transcribeUri(draft.uri), draft.ms);
        if (words) setText((current) => (current.trim() ? current.trimEnd() + ' ' : '') + words);
      } finally {
        transcriber.dispose();
      }
    })()
      .catch(() => Alert.alert('Couldn’t write that out', 'Try again, or type it.'))
      .finally(() => setWritingOut(false));
  });
  const dictate = () => {
    if (rec.recording || writingOut) return;
    void voiceText.offer(async () => {
      if (!(await voiceWords.ready().catch(() => false))) {
        if (voiceWords.getState().downloading !== null)
          Alert.alert('Still downloading', 'The voice reader is on its way. Try again once it’s done (You → Turn voice into text).');
        return;
      }
      dictating.current = true;
      setSpeaking(true);
      void rec.start();
    }, true);
  };
  // A dictation too short to be anything never reaches onDone: put the mic back to sending voice messages.
  const stopRec = async () => {
    await rec.stop();
    dictating.current = false;
    setSpeaking(false);
  };
  const startVoiceMessage = () => {
    dictating.current = false;
    setSpeaking(false);
    void rec.start();
  };
  const pending = useRef(false);
  const [sending, setSending] = useState(false);
  // Send later (the clock beside the box, or a long press on Send): when it goes, then how it's delivered.
  const [later, setLater] = useState(false);
  const send = async (options?: SendOptions) => {
    const t = text.trim();
    if (!t || pending.current || disabled) return;
    pending.current = true;
    setSending(true);
    try {
      if (await onSendText(t, options)) {
        sendHaptic();
        setText((current) => current === text ? '' : current);
      }
    } finally {
      pending.current = false;
      setSending(false);
    }
  };
  return (
    // The same card as Chat's friend rows (their name card): one bar-paper face, gilt rim and glow, no stitched inner rule.
    // Buttons sit at the box's foot, beside the line being written, however tall it grows.
    <View style={[{ marginHorizontal: spacing.gutter, marginBottom: spacing.sm, padding: spacing.xs, borderRadius: control.radius * 1.5 }, barCardFace(theme, bar.bg)]}>
      <Texture kind="paper" opacity={bar.texture} radius={control.radius * 1.5} />
      {replying ? (
        <View style={[styles.row, { gap: spacing.sm, marginHorizontal: spacing.xs, marginTop: spacing.xs, marginBottom: 2, paddingLeft: spacing.sm, borderLeftWidth: 3, borderLeftColor: colors.gilt }]}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[typography.label, { color: colors.giltBright, fontSize: 15 }]}>Replying to {replying.who}</Text>
            <Text numberOfLines={1} style={[typography.print, { color: bar.muted, fontSize: 15, lineHeight: 20 }]}>{replying.text}</Text>
          </View>
          <RoundButton icon="close" label="Don't reply" onPress={() => onCancelReply?.()} />
        </View>
      ) : null}
      <View style={[styles.row, { alignItems: 'flex-end', gap: spacing.xs }]}>
      {rec.recording ? (
        <View style={[styles.row, { flex: 1, gap: spacing.sm, paddingHorizontal: spacing.sm, minHeight: 44 }]}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.wax }} />
          <RecordingClock rec={rec} speaking={speaking} />
        </View>
      ) : (
        <>
        {/* Send a song (search it, pick ten seconds, send): like sending one on Snapchat. */}
        {onSong && !text.trim() ? <RoundButton icon="musical-notes-outline" label="Send a song" onPress={onSong} disabled={disabled} /> : null}
        {/* With words in the box, the song's place is Send later: scheduling found without knowing to hold Send. */}
        {text.trim() ? <RoundButton icon="alarm-outline" label="Send later" onPress={() => setLater(true)} disabled={disabled || sending} /> : null}
        <TextInput
          ref={input}
          onFocus={acceptKeyboardPictures}
          value={text}
          onChangeText={setText}
          placeholder="Write to them…"
          placeholderTextColor={bar.muted}
          multiline
          maxLength={TEXT_MAX}
          editable={!disabled}
          // Upright print, like the messages (handwriting was hard to read in a chat).
          style={[typography.print, { flex: 1, color: bar.ink, minHeight: 44, maxHeight: boxMax, paddingHorizontal: spacing.sm, paddingVertical: 10, fontSize: 16, lineHeight: 22, textAlignVertical: 'top' }]}
          accessibilityLabel="Message"
        />
        </>
      )}
      {/* Speak and it's written into the box (Turn voice into text), beside the mic; turning as it writes. */}
      {!rec.recording ? (
        <RoundButton icon={writingOut ? 'ellipsis-horizontal' : 'waveform'} label={writingOut ? 'Writing out what you said' : 'Speak to type'} onPress={dictate} disabled={disabled || writingOut} />
      ) : null}
      {text.trim() && !rec.recording ? (
        <RoundButton icon="send" label={sending ? 'Sending' : 'Send · hold to send later'} onPress={() => void send()}
          onLongPress={() => { holdHaptic(); setLater(true); }} filled disabled={disabled || sending} />
      ) : (
        <RoundButton icon={rec.recording ? 'stop' : 'mic-outline'} label={rec.recording ? (speaking ? 'Stop and write it out' : 'Stop and send') : 'Record a voice message'} onPress={() => void (rec.recording ? stopRec() : startVoiceMessage())} filled={rec.recording} disabled={disabled} />
      )}
      </View>
      {voiceText.sheet}
      <SendLaterSheet visible={later} onClose={() => setLater(false)} onChoose={(options) => { setLater(false); void send(options); }} />
    </View>
  );
}

/**
 * Send later: a day and a time (`ScheduleSheet`; its Continue sends nothing), then Delivery, a sheet at the foot: the
 * chosen moment ("Change date or time" goes back), two modes to pick from (Send later: it goes then; Send locked now: a
 * wrapped gift that goes now and opens then, the time bomb), and only its last button sends. Cancel always backs out,
 * leaving the words in the box. (It used to ask "Send it as a time bomb?" Yes / No, and both sent.)
 */
function SendLaterSheet({ visible, onChoose, onClose }: { visible: boolean; onChoose: (options: SendOptions) => void; onClose: () => void }) {
  const [when, setWhen] = useState<Date | null>(null);
  const [changing, setChanging] = useState(false);
  const close = () => {
    setWhen(null);
    setChanging(false);
    onClose();
  };
  const choose = (options: SendOptions) => {
    setWhen(null);
    setChanging(false);
    onChoose(options);
  };
  return (
    <>
      <ScheduleSheet visible={visible && (!when || changing)} initial={when} onClose={close} onSet={(at) => { setWhen(at); setChanging(false); }} />
      <DeliverySheet visible={visible && !!when && !changing} when={when} onChange={() => setChanging(true)} onCancel={close}
        onSend={(mode) => when && choose(deliveryOptions(mode, when))} />
    </>
  );
}

/** "Tue 15 Dec · 3:00 pm" (or "Today · …", "Tomorrow · …"). */
function momentWords(at: Date): string {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const day = toLocalDate(at) === toLocalDate(now) ? 'Today'
    : toLocalDate(at) === toLocalDate(tomorrow) ? 'Tomorrow'
      : at.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} · ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

const DELIVERY_MODES: readonly { mode: DeliveryMode; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; detail: string }[] = [
  { mode: 'later', icon: 'alarm-outline', title: 'Send later', detail: 'It goes from this phone at the chosen time. If LookBack is closed then, it goes the next time you open it.' },
  { mode: 'locked', icon: 'gift-outline', title: 'Send locked now', detail: 'They get a wrapped gift now, counting down. It opens at the chosen time.' },
];

function DeliverySheet({ visible, when, onChange, onCancel, onSend }: { visible: boolean; when: Date | null; onChange: () => void; onCancel: () => void; onSend: (mode: DeliveryMode) => void }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const bar = useBarPaper();
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<DeliveryMode>('later');
  // Checked again while it stays open: a moment that slips too close (left open for minutes) asks for a new time.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!visible) return;
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(tick);
  }, [visible]);
  const stale = !!when && !laterEnough(when, new Date(now));
  // Each time it opens, it starts on Send later (the plain one).
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) setMode('later');
  }
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <Pressable accessibilityLabel="Cancel" onPress={onCancel} style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.55) }]} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.md }]}>
        <Animated.View entering={sheetIn(reduceMotion)} style={{ gap: spacing.md, padding: spacing.lg, borderRadius: 22, backgroundColor: bar.bg,
          borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.gilt, 0.6), boxShadow: theme.shadow(undefined, 3) }}>
          <Text accessibilityRole="header" style={[typography.label, { color: bar.muted, letterSpacing: 2, fontSize: 13 }]}>DELIVERY</Text>
          {/* The chosen moment, and the way back to change it. */}
          <View style={{ gap: 2 }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[typography.title, { color: colors.giltBright, fontSize: 26, lineHeight: 32, alignSelf: 'stretch' }]}>
              {when ? `${momentWords(when)} ` : ''}
            </Text>
            <PressableScale onPress={onChange} accessibilityRole="button" accessibilityLabel="Change date or time" hitSlop={8} style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
              <Text style={[typography.caption, { color: colors.giltBright, textDecorationLine: 'underline' }]}>{'Change date or time '}</Text>
            </PressableScale>
          </View>
          {DELIVERY_MODES.map((m) => {
            const on = m.mode === mode;
            return (
              <PressableScale key={m.mode} onPress={() => { setMode(m.mode); selectHaptic(); }} haptic={false} accessibilityRole="radio" accessibilityState={{ checked: on }}
                accessibilityLabel={`${m.title}. ${m.detail}`}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.md, borderRadius: 16,
                  borderWidth: on ? 1.5 : StyleSheet.hairlineWidth * 2, borderColor: on ? colors.giltBright : withAlpha(colors.gilt, 0.35),
                  backgroundColor: on ? withAlpha(colors.gilt, 0.12) : 'transparent' }}>
                  {/* A radio, then the mode's own icon. */}
                  <View style={{ width: 22, height: 22, borderRadius: 11, marginTop: 4, borderWidth: 1.5, borderColor: on ? colors.giltBright : bar.muted, alignItems: 'center', justifyContent: 'center' }}>
                    {on ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.giltBright }} /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Ionicons name={m.icon} size={18} color={on ? colors.giltBright : bar.muted} />
                      <Text style={[typography.heading, { color: bar.ink, flex: 1 }]}>{`${m.title} `}</Text>
                    </View>
                    <Text style={[typography.caption, { color: bar.muted }]}>{`${m.detail} `}</Text>
                  </View>
                </View>
              </PressableScale>
            );
          })}
          {stale ? <Text style={[typography.caption, { color: colors.warn }]}>{'That time is too close now. Pick a new one. '}</Text> : null}
          <SheetActions onCancel={onCancel} label={stale ? 'Pick a new time' : mode === 'later' ? 'Schedule' : 'Send locked now'} icon={stale ? 'time-outline' : mode === 'later' ? 'alarm-outline' : 'gift-outline'} onPress={() => {
            // Checked again as it goes: a moment that has slipped too close (or past) goes back to choosing the time.
            if (when && laterEnough(when, new Date())) onSend(mode);
            else onChange();
          }} />
        </Animated.View>
      </View>
    </Modal>
  );
}

function RoundButton({ icon, label, onPress, onLongPress, filled, disabled }: { icon: React.ComponentProps<typeof Ionicons>['name'] | 'waveform'; label: string; onPress: () => void; onLongPress?: () => void; filled?: boolean; disabled?: boolean }) {
  const { colors } = useTheme();
  const bar = useBarPaper();
  // Bare icons on the card, no discs (the user found the circles ugly); the main one (Send, Stop) in bright gilt.
  const ink = filled ? colors.giltBright : bar.ink;
  return (
    <PressableScale onPress={onPress} onLongPress={onLongPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}>
      <View style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}>
        {icon === 'waveform' ? <WaveformIcon color={ink} /> : <Ionicons name={icon} size={filled ? 24 : 22} color={ink} />}
      </View>
    </PressableScale>
  );
}

/** A voice message: play / pause, its waveform filling as it plays, and its length. */
export function VoiceBubble({ uri, wave, ms, from = null, to = '' }: {
  uri: string | null; wave: number[] | null; ms: number | null;
  /** Their message (their name and portrait for the lock screen), or null for yours (to `to`). */
  from?: { name: string; portrait: string | null } | null; to?: string;
}) {
  const { colors, typography, spacing } = useTheme();
  const player = useVoicePlayback(uri, async () => from
    ? { ...voiceNowPlaying({ friend: from.name }), artworkUrl: await portraitArtwork(from.name, from.portrait) }
    : { title: to ? `Your voice message to ${to}` : 'Your voice message', artist: 'LookBack', artworkUrl: await myPortraitArtwork() });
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
            <GoogleEmoji emoji={r.emoji} size={18} />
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
 * A bottom sheet, where the thumb is, under a light veil: the message you held stays in sight (and outlined) above it.
 */
export function MessageMenu({
  visible,
  current,
  onReact,
  onSelect,
  onDeleteMe,
  onDeleteAll,
  onReport = null,
  onSendNow = null,
  onReply = null,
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
  /** A message of yours waiting to be sent later: send it now. */
  onSendNow?: (() => void) | null;
  /** Answer it (like WhatsApp's reply). */
  onReply?: (() => void) | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.2) }]} />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.md }]}>
        <Animated.View entering={sheetIn(reduceMotion)} style={{ gap: spacing.sm, alignItems: 'stretch' }}>
          {onReact ? (
            <View style={[styles.row, { gap: 4, padding: spacing.sm, borderRadius: 30, backgroundColor: colors.panel, boxShadow: theme.shadow(undefined, 2), justifyContent: 'center' }]}>
              {REACTIONS.map((e) => (
                <PressableScale key={e} onPress={() => onReact(current === e ? '' : e)} accessibilityRole="button" accessibilityLabel={current === e ? `Take back ${e}` : `React ${e}`}>
                  <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: current === e ? withAlpha(colors.gilt, 0.35) : 'transparent' }}>
                    {/* Google's animated emoji, the same on both phones. */}
                    <GoogleEmoji emoji={e} size={34} animated />
                  </View>
                </PressableScale>
              ))}
            </View>
          ) : null}
          {onSendNow || onReply || onSelect || onDeleteMe || onDeleteAll || onReport ? (
            <View style={{ borderRadius: 14, backgroundColor: colors.panel, boxShadow: theme.shadow(undefined, 2), overflow: 'hidden' }}>
              {onSendNow ? <MenuRow icon="send-outline" label="Send it now" onPress={onSendNow} /> : null}
              {onReply ? <MenuRow icon="arrow-undo-outline" label="Reply" onPress={onReply} /> : null}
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
export function SnippetSheet({ visible, title, bubbles, replaces, onAdd, onClose }: {
  visible: boolean;
  title: string;
  bubbles: readonly SnippetBubble[];
  /** Today's page already has a photo: say plainly that this picture takes its place. */
  replaces: boolean;
  onAdd: (base64: string) => void;
  /** Back to picking (the picks are kept). */
  onClose: () => void;
}) {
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
              <Text numberOfLines={1} style={[typography.stamp, { color: colors.wine, textAlign: 'center', alignSelf: 'stretch' }]}>{title}</Text>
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
                <Text style={[typography.caption, { color: colors.inkMuted, fontSize: 13, lineHeight: 16, textAlign: b.mine ? 'right' : 'left', alignSelf: 'stretch', paddingHorizontal: 4 }]}>{`${b.who} · ${b.time}`}</Text>
              </View>
            ))}
            <Text style={[typography.caption, { color: withAlpha(colors.inkMuted, 0.8), fontSize: 12, lineHeight: 16, textAlign: 'right', alignSelf: 'stretch' }]}>{'kept in LookBack '}</Text>
          </View>
          <Text style={[typography.caption, { color: colors.onDesk, textAlign: 'center', alignSelf: 'stretch' }]}>
            {replaces ? "Saved as today's photo, in place of the one there now. Your words stay. " : "Saved as today's photo, beside your words. "}
          </Text>
          <View style={[styles.row, { gap: spacing.md }]}>
            <PillButton label="Back to selection" icon="chevron-back" grow onPress={onClose} />
            <PillButton label={busy ? 'Saving…' : ready ? 'Save as photo' : 'Loading…'} icon="image-outline" tone="dark" grow disabled={busy || !ready} onPress={() => void snap()} />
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
function RecordingClock({ rec, speaking }: { rec: VoiceRecording; speaking?: boolean }) {
  const { typography } = useTheme();
  const bar = useBarPaper();
  const { elapsed } = useVoiceMeter(rec);
  // Says plainly which it is: words typed into the box, or a voice message that is sent.
  return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[typography.print, { color: bar.ink, flex: 1 }]}>
    {speaking ? `Speak to type · ${fmt(elapsed)} · words go in the box` : `Voice message · ${fmt(elapsed)} · ■ sends it`}
  </Text>;
}
