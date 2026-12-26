import { FilterMode, MipmapMode, Skia, type SkCanvas } from '@shopify/react-native-skia';
import { drawHanging, drawSong, drawSticker, drawTape } from '../components/scrapbook/comicScenes';
import { FOIL, FLAP_RATIO, ENVELOPE_RATIO } from '../components/scrapbook/Envelope';
import { paintScene } from '../components/scrapbook/paintedScene';
import { HEART } from '../components/scrapbook/WaxSeal';
import { PEN, RECORD_LABEL, VOICE_BARS } from '../components/ComicPanel';
import { sharingRepository } from '../data/sharingRepository';
import { HANDED, handedCaption, type TalkLine } from '../lib/chatter';
import { animatedEmojiUrl } from '../lib/googleEmoji';
import { gifFrom, keyboardPicture, songFrom } from '../lib/messageBody';
import { clock } from '../lib/notices';
import { mixHex, type Theme } from '../theme';
import { CASSETTE_HEIGHT, CASSETTE_WIDTH } from '../theme/cassetteFaces';
import { COMIC_ON_INK, thoughtCloud, waveBars, type ComicInk } from '../theme/comic';
import type { widgetComicFit } from '../theme/fit';

export type WidgetFit = ReturnType<typeof widgetComicFit>;

/** What stands out over the widget's top edge: one picture as wide as the widget, painted once, and what's said beside it. */
export interface WidgetThing { /** Where the words beside it start. */ left: number; sent: string; caption: string; picture: string; height: number; /** The cassette is a drawing of its own, laid over the tape. */ cassette: { left: number; width: number; height: number } | null }

type Draw = Parameters<typeof paintScene>[4];

/**
 * The same things as on Chatter's card (ComicPanel `handed`), drawn for a home screen: a widget can't hold views, only pictures. Everything is at the left, over the one who sent
 * it. Null for words, and for a picture that can't be read (offline, or gone), which is then told in words.
 */
export async function widgetThing({ thing, words }: TalkLine, width: number, fit: WidgetFit, theme: Theme, ink: ComicInk): Promise<WidgetThing | null> {
  const { them, you, side, rise, tall, thing: size } = fit;
  // Room below for what trails down to the head it came from.
  const height = Math.ceil(rise + tall + them * 0.6);
  const paint = async (key: string, url: string | null, draw: Draw) => {
    const made = await paintScene(`widget|${key}|${Math.round(width)}|${Math.round(height)}|${Math.round(size)}|${theme.paper.name}|${theme.dark}`, width, height, url, draw, true);
    return made === 'none' ? null : made;
  };
  if (!thing) return null;
  if (thing.kind === 'voice') {
    const shell = size * 1.8;
    const high = (shell * CASSETTE_HEIGHT) / CASSETTE_WIDTH;
    const bars = waveBars(thing.wave, VOICE_BARS);
    const picture = await paint(`tape3|${bars.map((b) => b.toFixed(2)).join()}`, null, (c) => {
      drawHanging(Skia, c, [side + shell * 0.42, high - size * 0.14], [them * 0.5, rise + tall + size * 0.4], size * 0.27);
      drawTape(Skia, c, { from: them * 0.6, to: width - you - side * 1.6, low: rise + tall - size * 0.04, behind: size * 0.36, tall: size * 0.27, bars });
      return true;
    });
    return picture ? { left: side + shell, sent: HANDED.voice, caption: thing.ms ? clock(thing.ms) : '', picture, height, cassette: { left: side, width: shell, height: high } } : null;
  }
  const of = (wide: number, kind: keyof typeof HANDED, caption: string, picture: string | null): WidgetThing | null => (picture ? { left: side + wide, sent: HANDED[kind], caption, picture, height, cassette: null } : null);
  if (thing.kind === 'song') {
    const song = songFrom(thing.body);
    if (!song) return null;
    const s = size * 1.3;
    return of(s * 1.45, 'song', song.title, await paint(`song|${song.art ?? ''}`, song.art || null, (c, art) => {
      drawSong(Skia, c, { size: s, left: side, top: s * 0.02, mouth: them * 0.6, end: width - you - side, foot: rise + tall - size * 0.02, behind: size * 0.4, art, label: RECORD_LABEL });
      return true;
    }));
  }
  /** As big as its cloud and trail leave it, over the head and in under half the width. */
  const clouded = (shape: number): [number, number] => {
    const one = thoughtCloud(shape, 1, 0, 0);
    const h = Math.min((rise + tall - PEN * 4) / one.height, (width * 0.44) / one.width);
    return [h * shape, h];
  };
  const stuck = async (url: string) => {
    const s = size * 1.55;
    const rim = s * 0.04;
    return of(s, 'sticker', '', await paint(`stuck|${url}`, url, (c, art, scale) => {
      if (!art) return false;
      c.save();
      c.translate(side - s * 0.15, -s * 0.13);
      const done = drawSticker(Skia, c, art, { side: s * 1.3, pic: s - rim * 2, rim, scale });
      c.restore();
      return done;
    }));
  };
  if (thing.kind === 'sticker') return stuck(animatedEmojiUrl(thing.body));
  if (thing.kind === 'gif' || thing.kind === 'image') {
    const picture = thing.kind === 'image' ? keyboardPicture(thing.body, thing.path ? sharingRepository.fileUri(thing.path) : null) : gifFrom(thing.body);
    if (!picture) return null;
    if (thing.kind === 'image' && !/"ext":"(gif|jpg)"/.test(thing.body)) return stuck(picture.url);
    const [w, h] = clouded(picture.w / picture.h);
    return of(thoughtCloud(w, h, PEN, 0).width - side * 0.5, thing.kind, '', await paint(`pic|${picture.url}`, picture.url, (c, art) => {
      if (!art) return false;
      inCloud(c, fit, ink, w, h);
      const edge = size * 0.05;
      shadowed(c, w, h, 1.6, COMIC_ON_INK);
      const [iw, ih, bw, bh] = [art.width(), art.height(), w - edge * 2, h - edge * 2];
      const k = Math.max(bw / iw, bh / ih);
      const from = Skia.XYWHRect((iw - bw / k) / 2, (ih - bh / k) / 2, bw / k, bh / k);
      c.drawImageRectOptions(art, from, Skia.XYWHRect(edge, edge, bw, bh), FilterMode.Linear, MipmapMode.None, Skia.Paint());
      c.restore();
      return true;
    }));
  }
  if (thing.kind === 'letter') {
    const [w, h] = clouded(1 / ENVELOPE_RATIO);
    return of(thoughtCloud(w, h, PEN, 0).width - side * 0.5, 'letter', handedCaption('letter', words), await paint('letter', null, (c) => {
      inCloud(c, fit, ink, w, h);
      shadowed(c, w, h, w * 0.02, theme.colors.paperWhite);
      return svg(c, w, h, letterSvg(theme));
    }));
  }
  const w = size * 1.45;
  return of(w, 'gift', handedCaption('gift', words), await paint('gift', null, (c) => {
    c.save();
    c.translate(side, size * 0.04);
    return svg(c, w, w * 0.94, giftSvg(theme));
  }));
}

/** Draws in a box `w` by `h` at the canvas's own corner, then gives back what was saved before it. */
function svg(c: SkCanvas, w: number, h: number, markup: string): boolean {
  const drawing = Skia.SVG.MakeFromString(markup);
  if (drawing) c.drawSvg(drawing, w, h);
  c.restore();
  return !!drawing;
}

/** The cloud over the one who had it in mind, its bubbles trailing down to their head; leaves the canvas at the corner of what stands in it, `w` by `h` (saved: restore it). */
function inCloud(c: SkCanvas, { them, side }: WidgetFit, ink: ComicInk, w: number, h: number) {
  const left = side * 0.5;
  const shape = thoughtCloud(w, h, PEN, them * 0.5 - left);
  const [fill, line] = [Skia.Paint(), Skia.Paint()];
  fill.setAntiAlias(true); fill.setColor(Skia.Color(ink.bubble));
  line.setAntiAlias(true); line.setColor(Skia.Color(ink.ink)); line.setStyle(1); line.setStrokeWidth(PEN);
  const path = Skia.Path.MakeFromSVGString(shape.path);
  c.save();
  c.translate(left, 0);
  if (path) { c.drawPath(path, fill); c.drawPath(path, line); }
  for (const b of shape.bubbles) { c.drawCircle(b.x, b.y, b.d / 2, fill); c.drawCircle(b.x, b.y, b.d / 2, line); }
  c.translate(shape.left, shape.top);
  c.rotate(-2.5, w / 2, h / 2);
}

/** A sheet lying there, with the lamp's shadow under it. */
function shadowed(c: SkCanvas, w: number, h: number, corner: number, color: string) {
  const shade = Skia.Paint();
  shade.setAntiAlias(true); shade.setColor(Skia.Color('rgba(26, 14, 6, 0.36)'));
  shade.setMaskFilter(Skia.MaskFilter.MakeBlur(0, w * 0.03, true));
  c.drawRRect(Skia.RRectXY(Skia.XYWHRect(w * 0.02, h * 0.05, w, h), corner, corner), shade);
  const sheet = Skia.Paint();
  sheet.setAntiAlias(true); sheet.setColor(Skia.Color(color));
  c.drawRRect(Skia.RRectXY(Skia.XYWHRect(0, 0, w, h), corner, corner), sheet);
}

/** SealedLetter, as a drawing: the foil rule, the flap and the wax with its heart. */
function letterSvg({ colors }: Theme): string {
  const [w, h] = [100, 100 * ENVELOPE_RATIO];
  const f = h * FLAP_RATIO;
  const [wax, r] = [colors.wax, 11];
  const cy = f + r * 0.35;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect x="4" y="4" width="${w - 8}" height="${h - 8}" rx="1" fill="none" stroke="${FOIL}" stroke-width="0.9" stroke-opacity="0.85"/>
    <path d="M0 0L${w} 0L${w / 2 + 3} ${f - 3}Q${w / 2} ${f} ${w / 2 - 3} ${f - 3}Z" fill="${colors.paperWhite}" stroke="${colors.ink}" stroke-opacity="0.35" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M6 0L${w / 2} ${f - 5}L${w - 6} 0" fill="none" stroke="${FOIL}" stroke-width="0.9" stroke-opacity="0.85"/>
    <circle cx="${w / 2 + 0.5}" cy="${cy + 1}" r="${r}" fill="#1A0E06" fill-opacity="0.3"/>
    <circle cx="${w / 2}" cy="${cy}" r="${r}" fill="${wax}"/>
    <circle cx="${w / 2}" cy="${cy}" r="${r * 0.76}" fill="${mixHex(wax, '#000000', 0.14)}"/>
    <path d="${HEART}" fill="${mixHex('#FFF1E4', wax, 0.12)}" transform="translate(${w / 2 - 300 * 0.034} ${cy - 290 * 0.034}) scale(0.034)"/>
  </svg>`;
}

/** The chat's wrapped gift, as a drawing. */
function giftSvg({ card }: Theme): string {
  const [face, gilt] = [card.face, card.gilt];
  const edge = mixHex(gilt, '#000000', 0.35);
  const loop = (x: number, turn: number) => `<ellipse cx="${x}" cy="17" rx="16" ry="10" fill="none" stroke="${edge}" stroke-width="7.6" transform="rotate(${turn} ${x} 17)"/><ellipse cx="${x}" cy="17" rx="16" ry="10" fill="none" stroke="${gilt}" stroke-width="6" transform="rotate(${turn} ${x} 17)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 124" width="132" height="124">
    <rect x="8" y="54" width="122" height="70" rx="6" fill="#1A0E06" fill-opacity="0.28"/>
    <rect x="5" y="50" width="122" height="70" rx="6" fill="${face}"/><rect x="59" y="50" width="14" height="70" fill="${gilt}"/><rect x="5" y="80" width="122" height="14" fill="${gilt}"/>
    <rect x="5" y="50" width="122" height="7" fill="#000000" fill-opacity="0.2"/>
    ${loop(47, 14)}${loop(85, -14)}
    <rect x="0" y="28" width="132" height="24" rx="5" fill="${mixHex(face, '#FFFFFF', 0.1)}"/><rect x="59" y="28" width="14" height="24" fill="${gilt}"/>
    <rect x="58" y="12" width="16" height="16" rx="5" fill="${gilt}" stroke="${edge}" stroke-width="1"/>
  </svg>`;
}
