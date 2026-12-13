import type { CassetteStyleId } from './cassettes';

interface Detail {
  d: string;
  color: string;
  opacity: number;
  stroke?: number;
}

/** Wear and tool marks are drawn in the same face coordinates for the widget, screen and launcher. */
export const CASSETTE_FINISHES: Record<CassetteStyleId, readonly Detail[]> = {
  clear: [
    { d: 'M5.5 17V47L8 49H17 M94.5 17V47L92 49H83 M15 23V25M19 23V25 M81 23V25M85 23V25', color: '#DCECE8', opacity: 0.58, stroke: 0.45 },
    { d: 'M7.5 51L12.8 47.4H88L93 51', color: '#9CBBB3', opacity: 0.4, stroke: 0.52 },
    { d: 'M1.5 17Q7 10 16 4.2H31L1.5 33Z M67 62L98.5 34.5V41L76 62Z', color: '#DFF8F6', opacity: 0.13 },
    { d: 'M43 47.8H57V50.4H43Z', color: '#A0AFAA', opacity: 0.83 },
    { d: 'M45 48.4H55M46 49.5H54', color: '#252C2C', opacity: 0.61, stroke: 0.24 },
  ],
  retro: [
    { d: 'M9 47H88', color: '#7A4B26', opacity: 0.32, stroke: 0.28 },
    { d: 'M8 24H22L40 15.5H56', color: '#B6753D', opacity: 0.36, stroke: 0.42 },
    { d: 'M8 50H39 M61 50H92', color: '#E2B283', opacity: 0.33, stroke: 0.42 },
    { d: 'M12 53V58 M14.5 53V58 M85.5 53V58 M88 53V58', color: '#1B1110', opacity: 0.59, stroke: 0.85 },
  ],
  black: [
    { d: 'M7 8V18 M8.8 8V18 M7 45V49 M9 45V49 M91 45V49 M93 45V49', color: '#91A1A3', opacity: 0.29, stroke: 0.38 },
    { d: 'M17 24H83 M17 42H83', color: '#D0DAD9', opacity: 0.33, stroke: 0.39 },
    { d: 'M37 47H63 M39 46V48M43.5 46.5V48M48 46V48M52 46.5V48M56.5 46V48M61 46.5V48', color: '#A8B9B6', opacity: 0.42, stroke: 0.31 },
    { d: 'M11 53H16 M10 55H15 M9 57H14 M84 53H89 M85 55H90 M86 57H91', color: '#7B898C', opacity: 0.63, stroke: 0.5 },
  ],
  ivory: [
    { d: 'M7.5 7H92.5V46.5H7.5Z', color: '#FAE0A2', opacity: 0.65, stroke: 0.38 },
    { d: 'M11 15.7H69 M11 18.3H69 M76 8.2V18.5 M85 8.2V18.5', color: '#5F381D', opacity: 0.41, stroke: 0.35 },
    { d: 'M7 49H36 M64 49H93', color: '#96764D', opacity: 0.61, stroke: 0.45 },
    { d: 'M10 52H16V58H10Z M84 52H90V58H84Z', color: '#B39A73', opacity: 0.53, stroke: 0.45 },
  ],
  blue: [
    { d: 'M4.5 13L19 3H29L3 24Z M71 58L98 31V37L79 60Z', color: '#B5DFFF', opacity: 0.21 },
    { d: 'M7 28V41 M93 28V41 M11 22H88 M11 43.7H88', color: '#BCE6FF', opacity: 0.51, stroke: 0.41 },
    { d: 'M11 48H24L29 52 M89 48H76L71 52 M7.5 50H10V58H7.5Z M90 50H92.5V58H90Z', color: '#82CFFF', opacity: 0.6, stroke: 0.39 },
    { d: 'M46 57.1H54V59.9H46Z', color: '#B3D5F6', opacity: 0.67 },
  ],
  metal: [
    { d: 'M3.5 12V5.5L6 3.2H94L96.5 5.5V12 M3.5 51V57.5L6 60H94L96.5 57.5V51', color: '#F1F5FD', opacity: 0.78, stroke: 0.68 },
    { d: 'M11 7.3H89 M11 19.5H89', color: '#F5D59C', opacity: 0.68, stroke: 0.44 },
    { d: 'M12 9V18 M88 9V18', color: '#5A3724', opacity: 0.61, stroke: 0.55 },
    { d: 'M45.7 25.5V40.7 M54.3 25.5V40.7', color: '#EBF0F8', opacity: 0.65, stroke: 0.44 },
    { d: 'M6 54H16 M7 55.7H15 M84 54H94 M85 55.7H93', color: '#273441', opacity: 0.55, stroke: 0.59 },
  ],
};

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

/** The fine moulded texture of plastic shells: tiny flecks, deterministic and batched into one path. */
export const SHELL_SPECKLE = Array.from({ length: 260 }, (_, i) => {
  const x = ((i * 389) % 970) / 10 + 1.5;
  const y = ((i * 211) % 600) / 10 + 1.5;
  return `M${x.toFixed(1)} ${y.toFixed(1)}h0.01`;
}).join(' ');

/** Tiny paper fibres, deterministic and batched so only one path is parsed. */
export const LABEL_GRAIN = Array.from({ length: 100 }, (_, i) => {
  const x = ((i * 217) % 945) / 10 + 3;
  const y = ((i * 79) % 460) / 10 + 3;
  return `M${x.toFixed(1)} ${y.toFixed(1)}l${0.16 + (i % 7) * 0.08} ${i % 2 === 0 ? -0.17 : 0.14}`;
}).join(' ');
