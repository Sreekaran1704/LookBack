import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { type Gif } from '../lib/chat';
import { animatedEmojiUrl, emojiCode, emojiFromCode, isEmojiCode, stillEmojiUrl } from '../lib/googleEmoji';
import { useTheme, withAlpha } from '../theme';

/** How big a sticker sits in the chat. */
const STICKER_SIZE = 120;
/** The widest a GIF is drawn in the chat. */
const GIF_MAX_W = 220;

/** A sticker's words for screen readers and lists: the emoji itself. */
export function stickerWords(code: string): string {
  const emoji = emojiFromCode(code);
  return emoji ? `Sticker ${emoji}` : 'A sticker';
}

/**
 * One of Google's emoji as a picture (Noto), so it looks the same on both phones: `animated` plays Google's animated
 * one, otherwise the still one (small, for grids and reaction chips). Falls back to the phone's own emoji.
 */
export function GoogleEmoji({ emoji, code: given, size, animated = false }: { emoji?: string; code?: string; size: number; animated?: boolean }) {
  const code = given ?? (emoji ? emojiCode(emoji) : '');
  const [failed, setFailed] = useState(false);
  if (!isEmojiCode(code) || failed) {
    return <Text style={{ fontSize: size * 0.8, lineHeight: size, width: size, textAlign: 'center' }}>{emoji ?? emojiFromCode(code)}</Text>;
  }
  return (
    <Image source={{ uri: animated ? animatedEmojiUrl(code) : stillEmojiUrl(code) }} style={{ width: size, height: size }} contentFit="contain"
      cachePolicy="disk" autoplay={animated} onError={() => setFailed(true)} accessibilityLabel={emoji ?? emojiFromCode(code)} />
  );
}

/** A sticker in the chat: Google's animated emoji on the page, no bubble. */
export function StickerBubble({ name }: { name: string }) {
  if (!isEmojiCode(name)) return null;
  return <GoogleEmoji code={name} size={STICKER_SIZE} animated />;
}

/** A GIF in the chat, at its own shape (it loads from GIPHY). */
export function GifBubble({ gif, plain = false }: { gif: Gif; plain?: boolean }) {
  const { colors } = useTheme();
  // A sticker from the keyboard is drawn a little smaller, with no frame (it's usually cut out).
  const w = Math.min(plain ? STICKER_SIZE * 1.2 : GIF_MAX_W, gif.w);
  const h = Math.round((w * gif.h) / gif.w);
  return (
    <Image source={{ uri: gif.url }} style={plain ? { width: w, height: h } : { width: w, height: h, borderRadius: 12, backgroundColor: withAlpha(colors.cardInk, 0.08) }}
      contentFit="cover" autoplay cachePolicy="disk" accessibilityLabel={gif.title && gif.title !== 'gif' ? `GIF: ${gif.title}` : plain ? 'A sticker' : 'A GIF'} />
  );
}

/** The message this one answers: whose it was and a line of it, quieter than the answer. `bare`: over something that lies straight on the page. */
export function ReplyQuote({ who, text, bare = false, onPress }: { who: string; text: string; bare?: boolean; onPress?: () => void }) {
  const { colors, typography, spacing } = useTheme();
  const ink = bare ? colors.onDesk : colors.cardInk;
  const body = (
    <View style={{ borderLeftWidth: 2, borderLeftColor: withAlpha(ink, 0.4), paddingLeft: spacing.sm, marginVertical: spacing.xs }}>
      <Text numberOfLines={1} style={[typography.labelSmall, { color: ink }]}>{who}</Text>
      <Text numberOfLines={2} style={[typography.fine, { color: bare ? colors.onDeskMuted : colors.cardMuted }]}>{text || 'a message'}</Text>
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Go to the message from ${who}`}>{body}</Pressable> : body;
}
