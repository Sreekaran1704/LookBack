/** The widget uses the same shell and reels as the app, with a two-line diary label and a postmark. */
import type { IconState } from '../lib/appIcon';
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
  state: IconState;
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

/** A short seeded random, so the cracks are the same on every draw. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A jagged crack from (x, y), wandering out `arms` ways. */
function crack(x: number, y: number, arms: number, reach: number, rnd: () => number): string {
  let d = '';
  for (let a = 0; a < arms; a++) {
    let angle = (a / arms) * Math.PI * 2 + rnd() * 0.9;
    let px = x;
    let py = y;
    d += `M${px.toFixed(1)} ${py.toFixed(1)}`;
    const steps = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < steps; i++) {
      angle += (rnd() - 0.5) * 0.9;
      const len = reach * (0.3 + rnd() * 0.5);
      px += Math.cos(angle) * len;
      py += Math.sin(angle) * len;
      d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
    }
  }
  return d;
}

function crackLayer(state: IconState): string {
  if (state === 'Default') return '';
  const rnd = seeded(state === 'Gone' ? 77 : state === 'Missed' ? 31 : 13);
  let d = '';
  if (state === 'Waiting') {
    // A hairline from the top right corner.
    d = 'M98 2 L93 7 L94.5 9 L89 14 L90 16.5 L85 21';
  } else if (state === 'Missed') {
    d = crack(60, 34, 7, 6, rnd);
  } else {
    d = crack(56, 33, 10, 9, rnd) + crack(24, 30, 5, 6, rnd) + crack(80, 48, 5, 6, rnd);
  }
  const chip =
    state === 'Missed'
      ? '<path d="M59 33 L61.5 32.4 L62.4 34.6 L60 35.6 Z" fill="#050506" stroke="#D8D8DE" stroke-opacity="0.5" stroke-width="0.2"/>'
      : state === 'Gone'
        ? '<path d="M54 31 L58.5 30.4 L59.6 34.6 L55.6 36.2 L53 34 Z" fill="#050506" stroke="#D8D8DE" stroke-opacity="0.5" stroke-width="0.2"/><path d="M22.6 28.6 L25.6 28.2 L25 31 Z" fill="#050506"/><path d="M79 47 L82 46.5 L81.4 49.4 Z" fill="#050506"/>'
        : '';
  return `<g clip-path="url(#shell)"><path d="${d}" fill="none" stroke="#000" stroke-opacity="0.6" stroke-width="0.5" stroke-linejoin="round" transform="translate(0.25 0.3)"/><path d="${d}" fill="none" stroke="#E6E6EC" stroke-opacity="0.75" stroke-width="0.22" stroke-linejoin="round"/>${chip}</g>`;
}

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
  const metadataInk = style.id === 'ivory' ? '#513524' : '#F9F0DD';
  const art = cassetteArtwork(style, o.played);
  const light = isLight(style.id === 'blue' ? style.shell[1] : style.label);

  return cassetteSvgDocument(`${art}
    <defs><clipPath id="writing"><rect x="${x}" y="${label.y}" width="${labelWidth}" height="14"/></clipPath></defs>
    <g clip-path="url(#writing)">
      ${engraved(`x="${x}" y="${label.y + 6.6}" font-family="${esc(handwriting ? o.hand : o.print)}" font-size="${handwriting ? 6.9 : 5.5}"`, style.ink, esc(o.title), light)}
      ${engraved(`x="${x}" y="${label.y + 12}" font-family="${esc(o.hand)}" font-size="4.5"`, style.ink, esc(o.line), light)}
    </g>
    ${engraved(`x="91" y="50" font-family="${esc(o.print)}" font-size="3.65" text-anchor="end"`, metadataInk, esc(o.detail), style.id === 'ivory' || isLight(style.shell[1]))}
    ${crackLayer(o.state)}
    ${postmark(o.letters, esc(o.print))}`);
}
