/**
 * The real sky over the person: where the sun and the moon stand at a moment, the moon's true phase and tilt, and how light it is.
 * Pure (no React Native), tested against almanac values in __tests__/sky.test.ts. Low-precision almanac formulas (Meeus, *Astronomical
 * Algorithms*): the sun to about 0.01°, the moon to about 0.3°, far finer than a window on a phone can show.
 *
 * The place is the phone's time zone's own city (`zones.ts`), so no location is ever asked for; at the far side of a wide time zone the
 * sun can be up to about an hour off.
 */
import { ZONES } from './zones';

const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);
const tan = (d: number) => Math.tan(d * RAD);
const asin = (x: number) => Math.asin(Math.max(-1, Math.min(1, x))) / RAD;
const acos = (x: number) => Math.acos(Math.max(-1, Math.min(1, x))) / RAD;
const atan2 = (y: number, x: number) => Math.atan2(y, x) / RAD;
const turn = (d: number) => ((d % 360) + 360) % 360;

export interface Place { lat: number; lon: number }

/** Old names phones still report. */
const RENAMED: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Katmandu': 'Asia/Kathmandu', 'Europe/Kiev': 'Europe/Kyiv', 'Asia/Rangoon': 'Asia/Yangon', 'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'US/Eastern': 'America/New_York', 'US/Central': 'America/Chicago', 'US/Mountain': 'America/Denver', 'US/Pacific': 'America/Los_Angeles' };

/** The time zone's city; for one we don't know, the middle of its hour at a middling latitude. */
export function placeOf(zone: string, offsetMinutes: number): Place {
  const name = RENAMED[zone] ?? zone;
  const cut = name.indexOf('/');
  const found = ZONES[name.slice(0, cut)]?.split(' ').find((s) => s.startsWith(`${name.slice(cut + 1)}:`));
  if (found) {
    const [lat, lon] = found.slice(found.indexOf(':') + 1).split(',').map(Number);
    return { lat: lat ?? 0, lon: lon ?? 0 };
  }
  return { lat: 30, lon: Math.max(-180, Math.min(180, offsetMinutes / 4)) };
}

interface Celestial { ra: number; dec: number; lon: number }
/** Where a thing stands: height over the horizon and compass direction (0 = north, 90 = east), in degrees. */
export interface Standing { alt: number; az: number }

const days = (at: Date) => at.getTime() / 86400000 - 10957.5; // since 2000-01-01 12:00 UT
const tiltOfEarth = (d: number) => 23.439 - 0.00000036 * d;

function equatorial(lon: number, lat: number, d: number): Celestial {
  const e = tiltOfEarth(d);
  return { lon, ra: turn(atan2(sin(lon) * cos(e) - tan(lat) * sin(e), cos(lon))), dec: asin(sin(lat) * cos(e) + cos(lat) * sin(e) * sin(lon)) };
}
function sunAt(d: number): Celestial & { far: number } {
  const g = 357.529 + 0.98560028 * d;
  const lon = turn(280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g));
  return { ...equatorial(lon, 0, d), far: 149597871 * (1.00014 - 0.01671 * cos(g) - 0.00014 * cos(2 * g)) };
}
function moonAt(d: number): Celestial & { far: number; lat: number; F: number } {
  const L = 218.31645 + 13.17639648 * d;
  const M = 134.9634 + 13.06499295 * d;
  const F = 93.27209 + 13.22935024 * d;
  const D = 297.85019 + 12.19074911 * d;
  const S = 357.52911 + 0.98560028 * d;
  // The largest terms of its path (Meeus, Astronomical Algorithms, 47): within a few hundredths of a degree.
  const lon = turn(L + 6.288774 * sin(M) + 1.274027 * sin(2 * D - M) + 0.658314 * sin(2 * D) + 0.213618 * sin(2 * M) - 0.185116 * sin(S) - 0.114332 * sin(2 * F)
    + 0.058793 * sin(2 * D - 2 * M) + 0.057066 * sin(2 * D - S - M) + 0.053322 * sin(2 * D + M) + 0.045758 * sin(2 * D - S) - 0.040923 * sin(S - M)
    - 0.03472 * sin(D) - 0.030383 * sin(S + M) + 0.015327 * sin(2 * D - 2 * F) - 0.012528 * sin(M + 2 * F) + 0.01098 * sin(M - 2 * F) + 0.010675 * sin(4 * D - M) + 0.010034 * sin(3 * M));
  const lat = 5.128122 * sin(F) + 0.280602 * sin(M + F) + 0.277693 * sin(M - F) + 0.173237 * sin(2 * D - F) + 0.055413 * sin(2 * D - M + F) + 0.046271 * sin(2 * D - M - F)
    + 0.032573 * sin(2 * D + F) + 0.017198 * sin(2 * M + F) + 0.009266 * sin(2 * D + M - F) + 0.008822 * sin(2 * M - F);
  const far = 385000.56 - 20905.355 * cos(M) - 3699.111 * cos(2 * D - M) - 2955.968 * cos(2 * D) - 569.925 * cos(2 * M) + 48.888 * cos(S) + 246.158 * cos(2 * D - 2 * M)
    - 152.138 * cos(2 * D - S - M) - 170.733 * cos(2 * D + M) - 204.586 * cos(2 * D - S) - 129.62 * cos(S - M) + 108.743 * cos(D) + 104.755 * cos(S + M);
  return { ...equatorial(lon, lat, d), lat, F, far };
}

/**
 * How the moon's face is turned to us (Meeus 53): its own axis against the sky's north (degrees through east), and the slow nod and sway that let
 * us see a little round its edges (the place on it, east and north, in the middle of its disc).
 */
export function moonFace(at: Date): { axis: number; east: number; north: number; far: number } {
  const d = days(at);
  const m = moonAt(d);
  const tilt = 1.54242;
  const node = 125.04455 - 0.0529537648 * d;
  const w = m.lon - node;
  const east = turn(atan2(sin(w) * cos(m.lat) * cos(tilt) - sin(m.lat) * sin(tilt), cos(w) * cos(m.lat)) - m.F + 180) - 180;
  const north = asin(-sin(w) * cos(m.lat) * sin(tilt) - sin(m.lat) * cos(tilt));
  const e = tiltOfEarth(d);
  const x = sin(tilt) * sin(node);
  const y = sin(tilt) * cos(node) * cos(e) - cos(tilt) * sin(e);
  return { axis: asin((Math.hypot(x, y) * cos(m.ra - atan2(x, y))) / cos(north)), east, north, far: m.far };
}

/** The bright stars that draw the constellations: right ascension, declination (2000), magnitude (less is brighter), color. */
const STARS = '101.287 -16.716 -1.46 b;95.988 -52.696 -.74 w;213.915 19.182 -.05 o;219.902 -60.834 -.27 y;279.234 38.784 .03 b;79.172 45.998 .08 y;78.634 -8.202 .13 b;114.825 5.225 .34 w;24.429 -57.237 .46 b;88.793 7.407 .5 r;210.956 -60.373 .61 b;297.696 8.868 .76 w;186.65 -63.099 .76 b;68.98 16.509 .86 o;247.352 -26.432 .96 r;201.298 -11.161 .97 b;116.329 28.026 1.14 o;344.413 -29.622 1.16 w;310.358 45.28 1.25 b;191.93 -59.689 1.25 b;152.093 11.967 1.39 b;104.656 -28.972 1.5 b;113.65 31.888 1.58 w;187.791 -57.113 1.63 r;263.402 -37.104 1.62 b;81.283 6.35 1.64 b;81.573 28.608 1.65 b;84.053 -1.202 1.69 b;85.19 -1.943 1.77 b;83.002 -.299 2.23 b;86.939 -9.67 2.09 b;165.932 61.751 1.79 o;165.46 56.382 2.37 w;178.458 53.695 2.44 w;183.857 57.033 3.31 w;193.507 55.96 1.77 w;200.981 54.925 2.23 w;206.885 49.313 1.86 b;37.955 89.264 1.98 y;107.098 -26.393 1.84 y;95.675 -17.956 1.98 b;111.024 -29.303 2.45 b;177.265 14.572 2.14 w;154.993 19.842 2.08 o;141.897 -8.659 1.98 o;31.793 23.463 2 o;10.897 -17.987 2.04 o;283.816 -26.297 2.05 b;276.043 -34.385 1.85 b;264.33 -42.998 1.87 w;240.083 -22.622 2.32 b;241.359 -19.805 2.6 b;2.097 29.09 2.06 b;17.433 35.621 2.05 r;346.19 15.205 2.48 b;345.944 28.083 2.42 r;3.309 15.184 2.83 b;326.046 9.875 2.39 o;10.127 56.537 2.24 o;2.295 59.15 2.27 w;14.177 60.717 2.47 b;21.454 60.235 2.68 w;28.599 63.67 3.37 b;305.557 40.257 2.23 w;311.553 33.97 2.48 o;292.68 27.96 3.1 o;56.871 24.105 2.87 b;57.291 24.053 3.6 b;56.219 24.113 3.7 b;47.042 40.956 2.1 b;51.081 49.861 1.79 w;89.882 44.947 1.9 w;99.428 16.399 1.93 w;263.734 12.56 2.08 w;183.952 -17.542 2.58 b;187.466 -16.515 2.94 b;188.597 -23.397 2.65 y;182.531 -22.62 3 o';
const WARMTH: Record<string, number> = { b: -1, w: -0.3, y: 0.3, o: 0.7, r: 1 };
/** The planets the eye sees at a glance: node, tilt, perihelion, distance from the sun, eccentricity, anomaly; the daily turn of node, perihelion and anomaly; brightness, color. */
const PLANETS = [
  [76.6799, 3.3946, 54.891, 0.72333, 0.006773, 48.0052, 2.4659e-5, 1.38374e-5, 1.6021302244, -4.2, 0],
  [49.5574, 1.8497, 286.5016, 1.523688, 0.093405, 18.6021, 2.11081e-5, 2.92961e-5, 0.5240207766, 0.6, 1],
  [100.4542, 1.303, 273.8777, 5.20256, 0.048498, 19.895, 2.76854e-5, 1.64505e-5, 0.0830853001, -2.3, 0.2],
  [113.6634, 2.4886, 339.3939, 9.55475, 0.055546, 316.967, 2.3898e-5, 2.97661e-5, 0.0334442282, 0.6, 0.4],
] as const;
export interface Light extends Standing { magnitude: number; /** -1 blue-white - 1 red. */ warmth: number }

/** Every star and planet above the horizon there now, the brightest first. */
export function starsAt(at: Date, place: Place): Light[] {
  const d = days(at);
  const years = d / 365.25;
  const found: Light[] = STARS.split(';').map((s) => {
    const [ra0, dec0, magnitude, color] = s.split(' ');
    const [ra, dec] = [Number(ra0), Number(dec0)];
    // The earth's axis wanders, so the whole sky has slid a little since 2000.
    const c = { lon: 0, ra: ra + (0.01281 + 0.00557 * sin(ra) * tan(Math.min(dec, 85))) * years, dec: dec + 0.00557 * cos(ra) * years };
    const { alt, az } = standing(c, d, place);
    return { alt, az, magnitude: Number(magnitude), warmth: WARMTH[color ?? 'w'] ?? 0 };
  });
  const s = sunAt(d);
  const day = d + 1.5;
  for (const [node, tilt, peri, a, e, M, dn, dp, dM, magnitude, warmth] of PLANETS) {
    const anomaly = M + dM * day;
    let E = anomaly + (e * sin(anomaly) * (1 + e * cos(anomaly)) * 180) / Math.PI;
    for (let i = 0; i < 4; i++) E -= (E - (e * sin(E) * 180) / Math.PI - anomaly) / (1 - e * cos(E));
    const [x, y] = [a * (cos(E) - e), a * Math.sqrt(1 - e * e) * sin(E)];
    const r = Math.hypot(x, y);
    const u = atan2(y, x) + peri + dp * day;
    const n = node + dn * day;
    // From the sun to the planet, then from us to it.
    const X = r * (cos(n) * cos(u) - sin(n) * sin(u) * cos(tilt)) + (s.far / 149597871) * cos(s.lon);
    const Y = r * (sin(n) * cos(u) + cos(n) * sin(u) * cos(tilt)) + (s.far / 149597871) * sin(s.lon);
    const Z = r * sin(u) * sin(tilt);
    const { alt, az } = standing(equatorial(turn(atan2(Y, X)), atan2(Z, Math.hypot(X, Y)), d), d, place);
    found.push({ alt, az, magnitude, warmth });
  }
  return found.filter((l) => l.alt > 0).sort((p, q) => p.magnitude - q.magnitude);
}

/** Air bends light, so a thing at the horizon looks about half a degree higher than it is (Sæmundsson). */
export function refraction(alt: number): number {
  return alt < -2 ? 0 : 1.02 / 60 / tan(alt + 10.3 / (alt + 5.11));
}

function standing(c: Celestial, d: number, place: Place, parallax = 0): Standing & { turnOfSky: number } {
  const hour = turn(280.46061837 + 360.98564736629 * d + place.lon - c.ra);
  const high = asin(sin(place.lat) * sin(c.dec) + cos(place.lat) * cos(c.dec) * cos(hour));
  const az = turn(atan2(-sin(hour), tan(c.dec) * cos(place.lat) - sin(place.lat) * cos(hour)));
  const alt = high - parallax * cos(high);
  return {
    alt: alt + refraction(alt), az,
    // How far the sky's north leans from straight up, there.
    turnOfSky: atan2(sin(hour), tan(place.lat) * cos(c.dec) - sin(c.dec) * cos(hour)),
  };
}

export interface Sky {
  sun: Standing;
  moon: Standing & {
    /** How much of its face is lit, 0 (new) to 1 (full), and whether it is growing. */
    lit: number;
    growing: boolean;
    /** Which way its bright side faces as you look at it: degrees clockwise from straight up. */
    bright: number;
    /** Which way its own north points, the same way; what is in the middle of its face (east, north); how large it looks against its usual size. */
    north: number;
    middle: [number, number];
    size: number;
  };
  stars: Light[];
}

export function skyAt(at: Date, place: Place): Sky {
  const d = days(at);
  const s = sunAt(d);
  const m = moonAt(d);
  const sun = standing(s, d, place);
  const moon = standing(m, d, place, asin(6378 / m.far));
  const apart = acos(sin(s.dec) * sin(m.dec) + cos(s.dec) * cos(m.dec) * cos(s.ra - m.ra));
  const phase = atan2(s.far * sin(apart), m.far - s.far * cos(apart));
  // The bright side's direction, counted from the sky's north through east (to the left, looking up), then from straight up.
  const chi = atan2(cos(s.dec) * sin(s.ra - m.ra), sin(s.dec) * cos(m.dec) - cos(s.dec) * sin(m.dec) * cos(s.ra - m.ra));
  const face = moonFace(at);
  return {
    stars: starsAt(at, place),
    sun: { alt: sun.alt, az: sun.az },
    moon: { alt: moon.alt, az: moon.az, lit: (1 + cos(phase)) / 2, growing: turn(m.lon - s.lon) < 180, bright: turn(moon.turnOfSky - chi),
      north: turn(moon.turnOfSky - face.axis), middle: [face.east, face.north], size: 385001 / face.far },
  };
}
