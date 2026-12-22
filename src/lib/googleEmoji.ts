/**
 * Google's emoji (Noto Emoji, and its animated set, CC BY 4.0) for the chat's stickers and reactions, so both phones
 * see the same faces whatever their own emoji font. Pure: codes and addresses only; images load from Google's font
 * server (fonts.gstatic.com) and are cached on the phone.
 */

/** Google's animated emoji offered as stickers (each checked to exist animated, 2026-12-15). */
export const GOOGLE_STICKERS = [
  '1f600', '1f604', '1f601', '1f606', '1f605', '1f602', '1f923', '1f60a', '1f607', '1f970', '1f60d', '1f929',
  '1f618', '1f60b', '1f61c', '1f92a', '1f917', '1f92d', '1f914', '1f928', '1f610', '1f644', '1f60f', '1f62c',
  '1f60c', '1f634', '1f973', '1f60e', '1f913', '1f97a', '1f622', '1f62d', '1f631', '1f621', '1f624', '1f92f',
  '1f633', '1f975', '1f976', '1f971', '1f979', '1fae0', '1fae3', '1fae1', '1f62e', '1f44b', '1f44d', '1f44f',
  '1f64c', '1f64f', '1f91e', '1f4aa', '2764_fe0f', '1f496', '1f494', '1f525', '2728', '1f389', '1f382', '1f381',
  '1f308', '1f31f', '1f4af', '1f440', '1f480', '1f47b', '1f648', '1f98b',
] as const;

/** A sticker code: lower-case hex code points joined by "_" (Noto's file names). */
const CODE = /^[0-9a-f]{4,6}(_[0-9a-f]{4,6}){0,7}$/;
export const isEmojiCode = (code: unknown): code is string => typeof code === 'string' && CODE.test(code);

/** The Noto file name for an emoji: its code points in hex, joined by "_" ("❤️" → "2764_fe0f"). */
export function emojiCode(emoji: string): string {
  return [...emoji].map((ch) => ch.codePointAt(0)!.toString(16)).join('_');
}

/** The emoji itself from a code ("1f602" → "😂"); '' for a bad code. */
export function emojiFromCode(code: string): string {
  if (!isEmojiCode(code)) return '';
  return String.fromCodePoint(...code.split('_').map((h) => parseInt(h, 16)));
}

const BASE = 'https://fonts.gstatic.com/s/e/notoemoji/latest';
/** Google's animated emoji (512 px WebP). */
export const animatedEmojiUrl = (code: string) => `${BASE}/${code}/512.webp`;
/** Google's still emoji (a small SVG): for grids and reaction chips. */
export const stillEmojiUrl = (code: string) => `${BASE}/${code}/emoji.svg`;
