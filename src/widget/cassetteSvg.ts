/** The widget uses the same shell and reels as the app, with a two-line diary label and a postmark. */
import { cassetteStyle, type CassetteStyle } from '../theme/cassettes';
import { cassetteArtwork, cassetteSvgDocument } from '../theme/cassetteArtwork';
import { cassetteFace } from '../theme/cassetteFaces';

export interface CassetteSvgOptions {
  /** Handwritten on the label's first line ("Nov 21 · Saturday"). */
  title: string;
  /** Handwritten on the label's second line: today's first words, or a nudge. */
  line: string;
  /** Printed on the band, right ("C·365", or the streak). */
  detail: string;
  /** Pages from past years that came back today (0 = no postmark). */
  letters: number;
  /** How much tape has wound onto the right reel (0–1): the year so far. */
  played: number;
  /** Font families registered for the widget. */
  hand: string;
  print: string;
  /** The person's cassette (You → Look); the classic black one if left out. */
  style?: CassetteStyle;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A red rubber-stamp postmark: "A LETTER WAITING", the number of letters in its middle. */
function postmark(letters: number, print: string): string {
  if (letters <= 0) return '';
  const word = letters === 1 ? 'LETTER' : `${letters} LETTERS`;
  // Struck on the shell's right end, over the window's edge, clear of the handwriting.
  return `<g transform="rotate(-12 88 31)" opacity="0.9">
    <circle cx="88" cy="31" r="8.6" fill="#1C1C1E" fill-opacity="0.35" stroke="#E2483A" stroke-width="0.8"/>
    <circle cx="88" cy="31" r="7" fill="none" stroke="#E2483A" stroke-width="0.35"/>
    <text x="88" y="30" font-family="${print}" font-size="2.2" fill="#E2483A" text-anchor="middle" letter-spacing="0.1">${esc(word)}</text>
    <text x="88" y="33.8" font-family="${print}" font-size="2.2" fill="#E2483A" text-anchor="middle" letter-spacing="0.1">WAITING</text>
  </g>`;
}

/** Whether a hex colour is light (paper or brass) or dark (black plastic, cobalt). */
function isLight(hex: string) {
  const v = parseInt(hex.replace('#', ''), 16);
  return ((v >> 16) & 255) * 0.299 + ((v >> 8) & 255) * 0.587 + (v & 255) * 0.114 > 140;
}

/**
 * Words cut into the cassette: a light catch along each letter's lower edge, a dark lip along its top, then the
 * letter itself, pressed in. `attrs` are the text's own attributes (position, font, anchor).
 */
function engraved(attrs: string, fill: string, words: string, light: boolean) {
  return `<text ${attrs} fill="#FFFFFF" fill-opacity="${light ? 0.75 : 0.2}" transform="translate(0 0.3)">${words}</text>`
    + `<text ${attrs} fill="#000000" fill-opacity="0.45" transform="translate(0 -0.25)">${words}</text>`
    + `<text ${attrs} fill="${fill}" fill-opacity="${light ? 0.86 : 0.92}">${words}</text>`;
}

/** The static face, lettering, and diary overlays as a single SVG. */
export function cassetteSvg(o: CassetteSvgOptions): string {
  const style = o.style ?? cassetteStyle('black');
  const { label, handwriting } = cassetteFace(style.id);
  const x = label.x + 3;
  const labelWidth = style.id === 'ivory' ? 60 : label.width - 6;
  const metadataInk = style.id === 'ivory' ? '#513524' : style.id === 'metal' ? '#272420' : '#F9F0DD';
  const art = cassetteArtwork(style, o.played);
  const light = isLight(style.label);

  return cassetteSvgDocument(`${art}
    <defs><clipPath id="writing"><rect x="${x}" y="${label.y}" width="${labelWidth}" height="14"/></clipPath></defs>
    <g clip-path="url(#writing)">
      ${engraved(`x="${x}" y="${label.y + 6.6}" font-family="${esc(handwriting ? o.hand : o.print)}" font-size="${handwriting ? 6.9 : 5.5}"`, style.ink, esc(o.title), light)}
      ${engraved(`x="${x}" y="${label.y + 12}" font-family="${esc(o.hand)}" font-size="4.5"`, style.ink, esc(o.line), light)}
    </g>
    ${engraved(`x="91" y="50" font-family="${esc(o.print)}" font-size="3.65" text-anchor="end"`, metadataInk, esc(o.detail), style.id === 'ivory' || isLight(style.shell[1]))}
    ${postmark(o.letters, esc(o.print))}`);
}
