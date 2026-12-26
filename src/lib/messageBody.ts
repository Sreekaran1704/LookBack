/** What a message's body holds when it isn't words: the picture, GIF or song in it, or null when it can't be read. */
import { imageIsGif, imageSize, parseGif, type Gif } from './chat';
import { parseSong, type Song } from './song';

/** A keyboard picture as something GifBubble draws (a GIF keeps the title 'gif', so it gets its frame). */
export function keyboardPicture(body: string, uri: string | null): Gif | null {
  const size = imageSize(body);
  return size && uri ? { url: uri, w: size.w, h: size.h, title: imageIsGif(body) ? 'gif' : '' } : null;
}

export function gifFrom(body: string): Gif | null {
  try {
    return parseGif(JSON.parse(body));
  } catch {
    return null;
  }
}

export function songFrom(body: string): Song | null {
  try {
    return parseSong(JSON.parse(body));
  } catch {
    return null;
  }
}
