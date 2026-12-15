export const CASSETTE_FOOT = 'M16.5 63L21 51.4H79L83.5 63Z';
export const CASSETTE_PRESSURE_PAD = 'M45.7 56.7H54.3V61.1H45.7Z M28 57.3A1.6 1.6 0 1 1 28 60.5A1.6 1.6 0 1 1 28 57.3Z M72 57.3A1.6 1.6 0 1 1 72 60.5A1.6 1.6 0 1 1 72 57.3Z';

/** Irregular spacing keeps the brushing from reading as evenly spaced stripes. */
export const BRUSHED_GRAIN = Array.from({ length: 150 }, (_, i) => {
  const y = ((i * 107 + 13) % 610) / 10 + 1;
  return `M${2 + (i * 17) % 58} ${y.toFixed(1)}h${18 + (i * 11) % 27}`;
}).join(' ');

/** The darker half of the brushing, offset so the two never line up. */
export const BRUSHED_SHADE = Array.from({ length: 110 }, (_, i) => {
  const y = ((i * 89 + 41) % 615) / 10 + 0.8;
  return `M${4 + (i * 23) % 60} ${y.toFixed(1)}h${12 + (i * 7) % 24}`;
}).join(' ');

/** Seeded once so the grain stays fixed while the tape winds. Each layer
 * is one path. Short strokes avoid generating one SVG node per paper fibre. */
function grain(seed: number, count: number, height: number) {
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return cuts(count, () => {
    const x = (10 + Math.round(random() * 980)) / 10;
    const y = Math.round(random() * height * 10) / 10;
    const length = Math.round(random() * 5 + 1) / 10;
    return `M${x} ${y}l${length} ${Math.round(random() * 6 - 3) / 10}`;
  });
}

export const SHELL_SPECKLE = grain(937, 320, 62);
export const LABEL_GRAIN = grain(365, 560, 48);

/** Repeated cuts share a path, keeping the static print cheap to parse. */
function cuts(count: number, segment: (i: number) => string) {
  return Array.from({ length: count }, (_, i) => segment(i)).join(' ');
}

const mirror = (art: string) => art + `<g transform="translate(100 0) scale(-1 1)">${art}</g>`;
const ribs = cuts(10, i => `M${8 + i} 52v5`);
const grooves = cuts(8, i => `M8 ${27 + i * 1.7}h5`);
const waves = cuts(6, i => {
  const y = 22 + i * 1.4;
  return `M5 ${y}C24 ${y - 10} 30 ${y + 19} 53 ${y + 10}S81 ${y - 6} 95 ${y - 3}`;
});
const index = cuts(17, i => `M${42 + i} 36v${i % 4 ? -1.5 : -3}`);

/** Opposing edges of a groove catch light differently. */
function tooling(d: string, depth: number) {
  return `<g fill="none" stroke-linecap="round">
    <path d="${d}" stroke="#FFF9E8" stroke-opacity="0.4" stroke-width="${depth}" transform="translate(0 ${depth})"/>
    <path d="${d}" stroke="#08090C" stroke-opacity="0.48" stroke-width="${depth}"/>
  </g>`;
}

const grip = cuts(24, i => `M3.35 ${12 + i * 1.5}h2.1`);
const topSeam = cuts(15, i => `M${9 + i * 1.5} 3.2v0.85`);
export const SHELL_TOOLING = mirror(tooling(grip + topSeam + 'M34 3.6H45', 0.32));

// Shallow ribs, guide sleeves and the recessed side indicator on the tape door.
const doorRibs = cuts(15, i => `M${23 + i * 1.25} 53.5v1.45`);
export const DOOR_TOOLING = mirror(`
  ${tooling(doorRibs + 'M21.2 56.5L19.7 60.6M31.4 57.5V60.4', 0.29)}
  <circle cx="35.5" cy="58.6" r="2.15" fill="none" stroke="url(#bevel)" stroke-width="0.46"/>
  <path d="M23 60V57H29.6V60" fill="none" stroke="#FFF7D9" stroke-opacity="0.48" stroke-width="0.3"/>`)
  + tooling('M44 54.2H48M52 54.2H56M48.95 55.4L50 53L51.05 55.4M49.4 54.6H50.6', 0.32);

/** Full-size label designs, in the same coordinate system as the window cutouts. */
export const FACE_PRINT = {
  black: (branded: boolean) => `<defs><linearGradient id="foil" x2="1" y2="0.15">
      <stop offset="0" stop-color="#AA7847"/><stop offset="0.32" stop-color="#FCE2A1"/>
      <stop offset="0.66" stop-color="#B88246"/><stop offset="1" stop-color="#E8C181"/>
    </linearGradient></defs>
    <g clip-path="url(#label)">
      <path d="M6 20H94V47H6Z" fill="url(#foil)"/>
      <path d="M6 21H94V45H6Z" fill="#161517"/>
      ${branded ? `<path d="M61 5H65L50 21H46Z" fill="#903621"/>
      <path d="M66 5H70L55 21H51Z" fill="#D46431"/>
      <path d="M71 5H75L60 21H56Z" fill="url(#foil)"/>` : ''}
    <path d="M6 22H94M6 44H94" stroke="#BA935A" stroke-width="0.3"/>
      <path d="M10 18H45${branded ? 'M76 16H90M76 10H90' : ''}" stroke="#F9D49A" stroke-width="0.28" opacity="0.62"/>
    </g>
    ${mirror(`<path d="${ribs}" stroke="#91785B" stroke-opacity="0.6" stroke-width="0.42"/>
      <path d="${grooves}" stroke="#B59664" stroke-width="0.58"/>
      <path d="M8 48H40" stroke="#AD8959" stroke-width="0.32"/>`)}
    <rect x="15.4" y="22.7" width="69.2" height="20.6" rx="5" fill="#080809" stroke="url(#foil)" stroke-width="0.42"/>`,
  blue: (branded: boolean) => `<defs><linearGradient id="sea" x2="0" y2="1">
      <stop offset="0" stop-color="#4190AA"/><stop offset="0.55" stop-color="#1F5780"/>
      <stop offset="1" stop-color="#092240"/>
    </linearGradient></defs>
    <g clip-path="url(#label)">
      ${branded ? `<circle cx="61" cy="18.6" r="7.1" fill="#D85632"/>
      <path d="M48 18H62M57 20H72M52 22H72" stroke="#F7E6C6" stroke-width="0.42"/>` : ''}
    <path d="M6 22Q18 17 36 22T74 20L95 16V47H6Z" fill="#88B5BE"/>
      <path d="M6 21C24 11 30 40 53 31S81 15 95 18V48H6Z" fill="url(#sea)"/>
      <path d="${waves}" fill="none" stroke="#E2EFDA" stroke-width="0.37"/>
      <path d="M5 34Q15 28 30 34T68 36T95 29V47H5Z" fill="#102C53"/>
      <path d="M5 37Q15 31 32 37T73 38T95 33M5 38Q15 32 32 38T73 39T95 34M5 40Q15 34 32 40T73 41T95 36" stroke="#699BBA" fill="none" stroke-width="0.38"/>
      <path d="M8 45H92${branded ? 'M71 8H90M71 16H90' : ''}" stroke="#80A3A7" stroke-width="0.33"/>
    </g>
    ${mirror(`<path d="M9 49H36M10 53H17M10 54.4H16M10 55.8H15" stroke="#96B5D9" stroke-width="0.4"/>`)}`,
  metal: (branded: boolean, brushing = '') => `<defs><linearGradient id="alloy" x2="1" y2="0.18">
      <stop offset="0" stop-color="#847E73"/><stop offset="0.23" stop-color="#E2DED0"/>
      <stop offset="0.5" stop-color="#AAA596"/><stop offset="0.77" stop-color="#F1EEE4"/>
      <stop offset="1" stop-color="#999588"/>
    </linearGradient></defs>
    <rect x="7" y="6" width="86" height="40" rx="2" fill="url(#alloy)" stroke="#514E4A" stroke-width="0.38"/>
    ${brushing}
    <path d="M9 6.5H91M9 19.7H91M9 45.4H91" stroke="#FFFEF7" stroke-width="0.36"/>
    <path d="M9 19.3H91${branded ? 'M73 7V18' : ''}" stroke="#534F48" stroke-width="0.3"/>
    ${branded ? `<path d="M56 14H70" stroke="#A22F1D" stroke-width="1.5"/>
    <path d="${cuts(10, i => `M${56 + i * 1.5} 12v-2`)}" stroke="#3D3A37" stroke-width="0.7"/>` : ''}
    <rect x="8.6" y="21" width="82.8" height="23.6" rx="1.7" fill="#27282A" stroke="#FAF7EA" stroke-width="0.32"/>
    ${mirror(`<circle cx="29" cy="33" r="11.2" fill="url(#alloy)"/>
      <circle cx="29" cy="33" r="10.6" fill="#161618" stroke="#6F6554" stroke-width="0.42"/>
      <path d="${grooves}" stroke="#C4BFB2" stroke-width="0.54"/>
      <path d="M9 48H40M10 54H17M10 56H16" stroke="#504F4D" stroke-width="0.5"/>`)}
    <rect x="41" y="28" width="18" height="10" rx="0.7" fill="#0D1011" stroke="#63605B" stroke-width="0.4"/>
    <path d="${index}M42 36.3H58" stroke="#E7DCC3" stroke-width="0.38"/>
    <path d="M48.6 29H51.4L50 32Z" fill="#FF502F"/>`,
  clear: (branded: boolean) => `<path d="M5 16V47L9 50H40M95 16V47L91 50H60" stroke="#BCD0D4" stroke-width="0.36" fill="none"/>
    <rect x="8" y="5.5" width="84" height="14.6" rx="1" fill="none" stroke="#FFF9EA" stroke-width="0.3"/>
    <path d="M8 17.9H92V20H8Z" fill="#BE3922"/>
    <path d="M8 18H92" stroke="#F2983A" stroke-width="0.85"/>
    ${branded ? `<path d="M57 6V17M59 6V17M61 6V17" stroke="#CA4124" stroke-width="1"/>
    <path d="M63 6V17" stroke="#D6882D" stroke-width="1"/>
    <path d="M65 6V17" stroke="#E2AF4E" stroke-width="1"/>
    <path d="M69 9H90M69 16H90" stroke="#69655A" stroke-width="0.22"/>` : ''}
    ${mirror(`<path d="M8 51L15 46H25L17 58H8Z" fill="#182624" opacity="0.55"/>
      <path d="M15 57L19 51H42M16 59L19.5 54" fill="none" stroke="#BEDBD4" stroke-width="0.4"/>`)}`,
};

/** Smoked shell internals sit behind the moving packs. Scale and reflections sit on the glass. */
export const CLEAR_BACK = mirror(`
  <path d="M8 23H46L49 26V40L44 45H19L14 40V29Z" fill="#192B2C" stroke="#94ADA6" stroke-width="0.4"/>
  <path d="M9 24H45L48 27V39L43 44H19" fill="none" stroke="#080F10" stroke-width="0.65"/>
  <circle cx="29" cy="33" r="17.8" fill="none" stroke="#91AAA3" stroke-width="0.32"/>
  <circle cx="10.5" cy="33" r="2.3" fill="#162829" stroke="#B3C8BC" stroke-width="0.42"/>
  <circle cx="10.5" cy="33" r="0.95" fill="#91A6A1"/>`);

export const CLEAR_GLASS = `<path d="M5 40L23 21H29L6 46ZM69 48L93 22V31L77 48Z" fill="#C5F2F5" opacity="0.09"/>
  <rect x="45" y="26" width="10" height="14" rx="2" fill="#142926" fill-opacity="0.55" stroke="#C5DBD0" stroke-width="0.3"/>
  <path d="${cuts(9, i => `M47 ${28 + i * 1.25}h${i % 4 ? 2 : 6}`)}" stroke="#F3F0DE" stroke-width="0.38"/>
  <path d="M51 31.6L48.5 33L51 34.4Z" fill="#FF6336"/>`;
