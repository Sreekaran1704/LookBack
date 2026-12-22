import {
  CASSETTE_HEIGHT, CASSETTE_HUB_RADIUS, CASSETTE_HUB_X, CASSETTE_HUB_Y, CASSETTE_WIDTH,
  cassetteFace, cassetteScrews, heart, cassetteWindowPanels, reelRadii,
} from './cassetteFaces';
import { BRUSHED_GRAIN, BRUSHED_SHADE, CASSETTE_FOOT, CLEAR_BACK, CLEAR_GLASS, DOOR_TOOLING, FACE_PRINT, LABEL_GRAIN, SHELL_SPECKLE, SHELL_TOOLING } from './cassetteFinishes';
import type { CassetteStyle } from './cassettes';

type Panel = ReturnType<typeof cassetteFace>['label'];

const rect = ({ x, y, width, height, radius }: Panel, attributes = '') =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" ${attributes}/>`;

const n = (v: number) => Number(v.toFixed(2));

/** A full circle as path data, so many rings batch into one path. */
const ring = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${y}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;

/** A wedge of a disc from angle a0 to a1 (radians), for the sheen across a tape pack. */
const wedge = (x: number, y: number, r: number, a0: number, a1: number) =>
  `M${x} ${y}L${n(x + r * Math.cos(a0))} ${n(y + r * Math.sin(a0))}A${n(r)} ${n(r)} 0 0 1 ${n(x + r * Math.cos(a1))} ${n(y + r * Math.sin(a1))}Z`;

/** Where tape leaving a pack of radius r touches it on its way to (px, py), on the outer side. */
function tangent(cx: number, cy: number, r: number, px: number, py: number, outer: 'left' | 'right') {
  const dx = px - cx;
  const dy = py - cy;
  const d = Math.hypot(dx, dy);
  const a = Math.atan2(dy, dx);
  const b = Math.acos(Math.min(1, r / d));
  const t1: [number, number] = [cx + r * Math.cos(a + b), cy + r * Math.sin(a + b)];
  const t2: [number, number] = [cx + r * Math.cos(a - b), cy + r * Math.sin(a - b)];
  const pick = outer === 'left' ? (t1[0] < t2[0] ? t1 : t2) : (t1[0] > t2[0] ? t1 : t2);
  return pick;
}

export function cassetteSvgDocument(body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CASSETTE_WIDTH} ${CASSETTE_HEIGHT}" width="400" height="252">${body}</svg>`;
}

/**
 * A moulded hub: a lit ring with a groove, the tape clamp's notch, and six drive teeth round the spindle hole. Its own
 * gradient travels with it, because spinning cassettes draw it as a separate document.
 */
export function cassetteHub(style: CassetteStyle, x: number, y: number) {
  const face = cassetteFace(style.id);
  const id = `hubFace_${style.id}_${x}`;
  const r = CASSETTE_HUB_RADIUS;
  const teeth = Array.from({ length: 6 }, (_, i) =>
    `<path d="M${n(x - 0.55)} ${n(y - 3.55)}h1.1l-0.2 1.75h-0.7Z" fill="url(#${id})" transform="rotate(${i * 60 + 12} ${x} ${y})"/>`).join('');
  // The love cassette's hub carries three little hearts in place of the moulded spokes.
  const spokes = Array.from({ length: 3 }, (_, i) => style.id === 'love'
    ? `<path d="${heart(x, y - r + 1.05, 1.15)}" fill="${style.accent}" transform="rotate(${i * 120 + 70} ${x} ${y})"/>`
    : `<path d="M${n(x - 0.35)} ${n(y - r + 0.55)}h0.7v1.1h-0.7Z" fill="#2A2C30" opacity="0.55" transform="rotate(${i * 120 + 70} ${x} ${y})"/>`).join('');
  return `<defs><radialGradient id="${id}" cx="0.36" cy="0.32" r="0.8">
      <stop offset="0" stop-color="#FFFFFF"/><stop offset="0.45" stop-color="${face.hub}"/><stop offset="1" stop-color="${face.hubEdge}"/>
    </radialGradient></defs>
    <circle cx="${x}" cy="${y + 0.3}" r="${r + 0.5}" fill="#0B0C0E" opacity="0.55"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})" stroke="${face.hubEdge}" stroke-width="0.3"/>
    <circle cx="${x}" cy="${y}" r="${r - 1.05}" fill="none" stroke="${face.hubEdge}" stroke-width="0.22" opacity="0.8"/>
    <circle cx="${x}" cy="${y + 0.12}" r="${r - 1.05}" fill="none" stroke="#FFFFFF" stroke-width="0.16" opacity="0.6"/>
    <circle cx="${x}" cy="${y}" r="4.05" fill="none" stroke="#462B14" stroke-opacity="0.52" stroke-width="0.22"/>
    ${spokes}
    <path d="M${n(x + r - 1.1)} ${n(y - 0.5)}h1.15v1h-1.15Z" fill="#141518" opacity="0.8"/>
    <circle cx="${x}" cy="${y}" r="3.55" fill="#121315"/>
    <circle cx="${x}" cy="${y - 0.15}" r="3.55" fill="none" stroke="#000" stroke-width="0.35" opacity="0.6"/>
    <circle cx="${x}" cy="${y + 0.2}" r="3.6" fill="none" stroke="#FFFFFF" stroke-width="0.18" opacity="0.35"/>
    ${teeth}
    <path d="M${n(x - 3.2)} ${n(y - 3.4)}A${r - 0.5} ${r - 0.5} 0 0 1 ${n(x + 2.4)} ${n(y - 4.6)}" fill="none" stroke="#FFFFFF" stroke-width="0.45" stroke-linecap="round" opacity="0.7"/>`;
}

/** The tape wound on one hub: a pack with fine wound rings, a darker rim, and the bright "butterfly" sheen. */
function tapePack(style: CassetteStyle, x: number, y: number, r: number) {
  let fine = '';
  let dark = '';
  for (let i = 0, rr = CASSETTE_HUB_RADIUS + 0.6; rr < r - 0.2; i++, rr += 0.54) {
    if (i % 2 === 0) dark += ring(x, y, rr);
    else fine += ring(x, y, rr);
  }
  const sheen = [wedge(x, y, r, -2.55, -1.95), wedge(x, y, r, 0.59, 1.19)].join('');
  return `<circle cx="${x}" cy="${y}" r="${r + 0.15}" fill="#08090B"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="url(#tapePack)"/>
    <path d="${fine}" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="0.19"/>
    <path d="${dark}" fill="none" stroke="#000000" stroke-opacity="0.32" stroke-width="0.2"/>
    <path d="${sheen}" fill="url(#packSheen)" opacity="0.75"/>
    <circle cx="${x}" cy="${y}" r="6.55" fill="#0C0A09" stroke="#E2CBA6" stroke-opacity="0.55" stroke-width="0.26"/>
    <circle cx="${x}" cy="${y}" r="7.1" fill="none" stroke="#E6D9C5" stroke-opacity="0.32" stroke-width="0.3"/>
    <circle cx="${x}" cy="${y}" r="${r - 0.15}" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="0.18"/>`;
}

/** The printed footage scale along the bottom of a window: a tick every tenth, a longer one every half. */
function windowScale(window: Panel, ink: string) {
  if (window.width < 26) return '';
  const left = window.x + window.radius + 2;
  const right = window.x + window.width - window.radius - 2;
  const base = window.y + window.height - 1.1;
  let d = '';
  for (let i = 0; i <= 40; i++) {
    const tx = left + ((right - left) * i) / 40;
    d += `M${n(tx)} ${n(base)}v${i % 20 === 0 ? -1.85 : i % 4 === 0 ? -1.2 : -0.5}`;
  }
  return `<path d="${d}M${n(left)} ${n(base)}H${n(right)}" fill="none" stroke="${ink}" stroke-width="0.26" opacity="0.72"/>`;
}

/** The "A" side mark, a small engraved letter drawn as lines (no font needed). */
function sideA(x: number, y: number, color: string) {
  const d = `M${x} ${n(y + 1.4)}L${n(x + 0.6)} ${y}L${n(x + 1.2)} ${n(y + 1.4)}M${n(x + 0.26)} ${n(y + 0.86)}H${n(x + 0.94)}`;
  return `<path d="${d}" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="0.26" transform="translate(0 0.18)"/><path d="${d}" fill="none" stroke="${color}" stroke-width="0.26" stroke-linejoin="round"/>`;
}

/** Tiny printed lines that read as small type from arm's length ("TYPE I · NORMAL BIAS · 120µs"). */
function microprint(x: number, y: number, width: number, color: string) {
  let d = '';
  let at = x;
  for (let i = 0; at < x + width; i++) {
    const w = 0.5 + ((i * 37) % 7) * 0.22;
    d += `M${n(at)} ${y}h${n(Math.min(w, x + width - at))}`;
    at += w + (i % 4 === 3 ? 0.9 : 0.32);
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="0.42" opacity="0.5"/>`;
}

/** The label's printing: a coloured band with the side mark and small type, and an inset rule. */
function labelPrint(style: CassetteStyle, label: Panel) {
  const band = `<path d="M${label.x} ${label.y + 2.15}H${label.x + label.width}" stroke="${style.side}" stroke-width="0.32" opacity="0.65"/>`;
  const inset = rect({ x: label.x + 0.7, y: label.y + 0.7, width: label.width - 1.4, height: label.height - 1.4, radius: Math.max(0, label.radius - 0.4) },
    `fill="none" stroke="${style.side}" stroke-opacity="0.28" stroke-width="0.18"`);
  return `${inset}${band}${sideA(label.x + 1.7, label.y + 0.35, style.side)}${microprint(label.x + 3.6, label.y + 1.05, Math.min(30, label.width * 0.4), style.side)}`;
}

/** The fixed face and wound tape. Animated callers supply the same hubs as separate rotating layers. */
export function cassetteArtwork(style: CassetteStyle, played: number, showHubs = true, branded = false) {
  const face = cassetteFace(style.id);
  const shell = { x: 0.5, y: 0.5, width: 99, height: 62, radius: face.corner };
  const windows = cassetteWindowPanels(face);
  const [lit, mid, dark] = style.shell;
  const packs = reelRadii(played);
  const marks = (face.marks ?? []).map(({ d, color, stroke, opacity = 1 }) =>
    `<path d="${d}" ${stroke ? `fill="none" stroke="${color}" stroke-width="${stroke}"` : `fill="${color}"`} opacity="${opacity}"/>`).join('');
  const tape = CASSETTE_HUB_X.map((x, i) => tapePack(style, x, CASSETTE_HUB_Y, packs[i] ?? 9)).join('');
  // The tape leaves each pack on its outer side and runs down to the guide rollers in the bottom corners.
  const [lx, ly] = tangent(CASSETTE_HUB_X[0] ?? 29, CASSETTE_HUB_Y, packs[0] ?? 9, 12, 55, 'left');
  const [rx, ry] = tangent(CASSETTE_HUB_X[1] ?? 71, CASSETTE_HUB_Y, packs[1] ?? 9, 88, 55, 'right');
  const strands = `<path d="M${n(lx)} ${n(ly)}L12 55M${n(rx)} ${n(ry)}L88 55" stroke="${style.tape}" stroke-width="0.7"/><path d="M${n(lx)} ${n(ly)}L12 55M${n(rx)} ${n(ry)}L88 55" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="0.18"/>`;
  const metal = style.id === 'metal';
  const finish = metal
    ? `<path d="${BRUSHED_GRAIN}" fill="none" stroke="#FFFFFF" stroke-width="0.16" opacity="0.22"/><path d="${BRUSHED_SHADE}" fill="none" stroke="#2C3238" stroke-width="0.14" opacity="0.18"/>`
    : `<path d="${SHELL_SPECKLE}" fill="none" stroke="#151316" stroke-width="0.28" stroke-linecap="round" opacity="0.25"/>
       <path d="${SHELL_SPECKLE}" fill="none" stroke="#FFF5D9" stroke-width="0.22" stroke-linecap="round" opacity="0.3" transform="translate(0 0.32)"/>`;
  const paper = face.handwriting
    ? `<g clip-path="url(#label)" fill="none" stroke-linecap="round">
        <path d="${LABEL_GRAIN}" stroke="#452918" stroke-width="0.21" opacity="0.22"/>
        <path d="${SHELL_SPECKLE}" stroke="#FFFDF1" stroke-width="0.22" opacity="0.26"/>
      </g>`
    : '';
  const guide = style.id === 'clear'
    ? `<path d="M${n(lx)} ${n(ly)}L11 53M${n(rx)} ${n(ry)}L89 53" stroke="${style.tape}" stroke-width="0.8"/><path d="M11 55.6H89" stroke="${style.tape}" stroke-width="0.8"/><path d="M11 55.3H89" stroke="#FFFFFF" stroke-opacity="0.15" stroke-width="0.2"/><circle cx="11" cy="53" r="2.6" fill="${style.accent}"/><circle cx="11" cy="53" r="1.1" fill="#7E1D17"/><circle cx="89" cy="53" r="2.6" fill="${style.accent}"/><circle cx="89" cy="53" r="1.1" fill="#7E1D17"/><path d="M9.6 51.6A2 2 0 0 1 12 51.2M87.6 51.6A2 2 0 0 1 90 51.2" fill="none" stroke="#FFDFBC" stroke-width="0.5"/>`
    : '';
  const screw = cassetteScrews(style).map(([x = 0, y = 0], i) => {
    const turn = 14 + i * 27;
    return `<circle cx="${x}" cy="${y}" r="1.95" fill="url(#countersink)"/>
      <circle cx="${x}" cy="${y}" r="1.4" fill="url(#screwMetal)" stroke="#2E3236" stroke-opacity="0.55" stroke-width="0.14"/>
      <g transform="rotate(${turn} ${x} ${y})"><path d="M${n(x - 0.8)} ${y}h1.6M${x} ${n(y - 0.8)}v1.6" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="0.3" transform="translate(0.1 0.12)"/><path d="M${n(x - 0.8)} ${y}h1.6M${x} ${n(y - 0.8)}v1.6" stroke="#25292D" stroke-width="0.3"/></g>`;
  }).join('');
  const print = style.id === 'ivory' || style.id === 'retro' || style.id === 'love'
    ? marks + labelPrint(style, face.label) + paper
    : metal ? FACE_PRINT.metal(branded, finish) : FACE_PRINT[style.id](branded) + paper;

  // The foot: the five openings the deck reaches into, with the tape running past them along the bottom edge and the
  // felt pressure pad on its spring in the middle.
  const openings = 'M23.5 57.4h5.6v5.6h-5.6Z M71 57.4h5.6v5.6H71Z M45 56.8h10v6.2H45Z';
  const foot = `<path d="${CASSETTE_FOOT}" fill="${style.foot}" stroke="${style.edge}" stroke-opacity="0.64" stroke-width="0.48"/>
    <path d="${CASSETTE_FOOT}" fill="url(#footFace)"/>
    <path d="M21.4 52.3H78.6" stroke="#FFFFFF" stroke-opacity="0.38" stroke-width="0.3"/>
    ${DOOR_TOOLING}
    <path d="${openings}" fill="#08090B"/>
    <path d="${openings}" fill="url(#openingDepth)"/>
    <circle cx="35.5" cy="58.6" r="1.55" fill="#08090B"/><circle cx="64.5" cy="58.6" r="1.55" fill="#08090B"/>
    <circle cx="35.5" cy="58.85" r="1.55" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="0.2"/><circle cx="64.5" cy="58.85" r="1.55" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="0.2"/>
    <path d="M20 61.9H80" stroke="${style.tape}" stroke-width="1"/><path d="M20 61.5H80" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="0.2"/>
    <path d="M46.2 59.4Q50 57.8 53.8 59.4" fill="none" stroke="#B9BCC0" stroke-width="0.35"/>
    <rect x="48.4" y="59.6" width="3.2" height="1.8" rx="0.3" fill="#E9DFC8"/><path d="M48.6 60.1h2.8M48.6 60.7h2.8" stroke="#A89A7C" stroke-width="0.14"/>`;

  return `<defs>
    <linearGradient id="shellPaint" x1="0%" y1="0%" x2="39%" y2="100%">
      <stop offset="0" stop-color="${lit}"/><stop offset="0.28" stop-color="${mid}"/><stop offset="0.77" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="0.62">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="${metal ? 0.0 : 0.16}"/><stop offset="0.22" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="0.48" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.56" stop-color="#FFFFFF" stop-opacity="${metal ? 0.22 : 0.07}"/>
      <stop offset="0.64" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.12"/>
    </linearGradient>
    <linearGradient id="bevel" x2="20%" y2="100%">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.72"/><stop offset="0.44" stop-color="#D5E4EE" stop-opacity="0.14"/>
      <stop offset="0.77" stop-color="#14181D" stop-opacity="0.46"/><stop offset="1" stop-color="#07080A" stop-opacity="0.63"/>
    </linearGradient>
    <linearGradient id="footFace" x2="0%" y2="100%">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.2"/><stop offset="0.3" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="1" stop-color="#080A0D" stop-opacity="0.34"/>
    </linearGradient>
    <linearGradient id="openingDepth" x2="0%" y2="100%">
      <stop offset="0" stop-color="#000000" stop-opacity="0.6"/><stop offset="0.6" stop-color="#2A2D31" stop-opacity="0.3"/><stop offset="1" stop-color="#5A5E63" stop-opacity="0.35"/>
    </linearGradient>
    <linearGradient id="windowDepth" x2="0%" y2="100%">
      <stop offset="0" stop-color="#000000" stop-opacity="0.55"/><stop offset="0.18" stop-color="#000000" stop-opacity="0"/>
      <stop offset="0.86" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.3"/>
    </linearGradient>
    <linearGradient id="windowLight" x2="0.68" y2="1">
      <stop offset="0" stop-color="#DDEBFF" stop-opacity="0.2"/><stop offset="0.45" stop-color="#FFF" stop-opacity="0.02"/><stop offset="1" stop-color="#050509" stop-opacity="0.22"/>
    </linearGradient>
    <linearGradient id="glint" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.2"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="labelLight" x2="0.45" y2="1">
      <stop offset="0" stop-color="#FFF" stop-opacity="${metal ? 0.46 : 0.18}"/><stop offset="0.55" stop-color="#FFF" stop-opacity="0"/><stop offset="1" stop-color="#38220D" stop-opacity="0.16"/>
    </linearGradient>
    <radialGradient id="tapePack" cx="0.42" cy="0.38" r="0.62">
      <stop offset="0.3" stop-color="${style.tape}"/><stop offset="0.8" stop-color="${style.tape}"/><stop offset="1" stop-color="#0E1014"/>
    </radialGradient>
    <linearGradient id="packSheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE9CF" stop-opacity="0.26"/><stop offset="0.5" stop-color="#FFE9CF" stop-opacity="0.05"/><stop offset="1" stop-color="#FFE9CF" stop-opacity="0.22"/>
    </linearGradient>
    <radialGradient id="screwMetal" cx="0.3" cy="0.28" r="0.85">
      <stop offset="0" stop-color="#FFFFFA"/><stop offset="0.5" stop-color="#B9C0C6"/><stop offset="1" stop-color="#5E6870"/>
    </radialGradient>
    <radialGradient id="countersink" cx="0.5" cy="0.62" r="0.55">
      <stop offset="0.68" stop-color="#000000" stop-opacity="0.55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0.18"/>
    </radialGradient>
    <clipPath id="shell">${rect(shell)}</clipPath>
    <clipPath id="label">${rect(face.label)}</clipPath>
    <clipPath id="windows">${windows.map((window) => rect(window)).join('')}</clipPath>
  </defs>
  ${rect(shell, `fill="url(#shellPaint)" stroke="${style.edge}" stroke-width="0.78"`)}
  <g clip-path="url(#shell)">
    ${metal ? '' : finish}
    ${rect({ x: 2.05, y: 2, width: 95.9, height: 58.9, radius: Math.max(1, face.corner - 1.25) }, 'fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="0.45"')}
    ${rect({ x: 2.5, y: 2.6, width: 95, height: 58.2, radius: Math.max(1, face.corner - 1.5) }, 'fill="none" stroke="#000000" stroke-opacity="0.16" stroke-width="0.3"')}
    ${rect({ ...face.label, y: face.label.y + 0.6 }, 'fill="#101214" opacity="0.5"') + rect({ ...face.label, x: face.label.x - 0.25, y: face.label.y + 0.25, width: face.label.width + 0.5 }, 'fill="#101214" opacity="0.18"') + rect(face.label, `fill="${style.label}" stroke="${style.side}" stroke-opacity="0.50" stroke-width="0.32"`) + rect(face.label, 'fill="url(#labelLight)"')}
    ${print}
    ${SHELL_TOOLING}
    ${windows.map((window) => rect({ ...window, x: window.x - 0.7, y: window.y - 0.8, width: window.width + 1.4, height: window.height + 1.7, radius: window.radius + 0.55 }, 'fill="none" stroke="url(#bevel)" stroke-width="0.74"')).join('')}
    ${windows.map((window) => rect(window, `fill="${style.window}" stroke="#141619" stroke-width="0.85"`)).join('')}
    <g clip-path="url(#windows)">
      ${style.id === 'clear' ? CLEAR_BACK : ''}
      ${tape}
      ${style.id === 'clear' ? '' : strands}
      ${windows.map((window) => rect(window, 'fill="url(#windowDepth)"') + rect(window, 'fill="url(#windowLight)"') + windowScale(window, style.clear ? '#F4F4F0' : '#E8E4DA')).join('')}
      <path d="M${windows[0]?.x ?? 14} ${(windows[0]?.y ?? 22) + 7}L${(windows[0]?.x ?? 14) + 14} ${windows[0]?.y ?? 22}H${(windows[0]?.x ?? 14) + 20}L${(windows[0]?.x ?? 14) + 2} ${(windows[0]?.y ?? 22) + 11}Z" fill="url(#glint)"/>
      ${style.id === 'clear' ? CLEAR_GLASS : ''}
    </g>
    ${windows.map((window) => rect(window, `fill="none" stroke="${style.edge}" stroke-opacity="0.58" stroke-width="0.42"`)).join('')}
    ${windows.map((window) => `<path d="M${window.x + window.radius} ${window.y + 0.45}H${window.x + window.width - window.radius}" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="0.25"/>`).join('')}
    ${showHubs ? CASSETTE_HUB_X.map((x) => cassetteHub(style, x, CASSETTE_HUB_Y)).join('') : ''}
    ${foot}
    ${guide}${screw}
    ${rect(shell, 'fill="url(#sheen)"')}
    ${rect({ ...shell, x: 1, y: 1, width: 98, height: 61 }, 'fill="none" stroke="url(#bevel)" stroke-width="0.77"')}
  </g>`;
}
