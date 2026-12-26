import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { playPulses } from '../../modules/lookback-haptics';

/**
 * Lettersplus's small vocabulary of touches. On Android these are the system's own haptic effects (the crisp
 * ticks the keyboard and clock use, played by the haptics engine), not the old buzzy vibrator; on iOS the
 * matching taptic feedback. Each one means one thing, so the app feels the same everywhere:
 *
 * - press / release: a button going down under the finger and coming back up (a two-part click)
 * - tap: something happened from a tap (a spine pulled from the shelf, a letter shuffled)
 * - select: one of several choices picked (a page in the bar, a toggle half, a year stamp, a sticker)
 * - toggle on / off: something opens or closes (a sheet, an envelope, playing, recording)
 * - gestureStart / gestureEnd: a drag begins, or something comes to rest (a turned polaroid lands)
 * - arrive: a new page has slid into place
 * - thud: something heavy lands (the diary's cover falls open)
 * - confirm: saved; reject: something is let go for good
 * - tear: one perforation giving way as a page is torn out (varied, so a run of them feels like paper ripping);
 *   tearGrip when the tab is taken, tearStrain while the paper holds against the pull, tearPop when the first
 *   (stiffest) perforation finally gives
 *
 * Haptics are best-effort: a missing engine never breaks a tap.
 */
const android = Platform.OS === 'android';

function play(androidType: Haptics.AndroidHaptics, ios: () => Promise<void>): void {
  (android ? Haptics.performAndroidHapticsAsync(androidType) : ios()).catch(() => undefined);
}

const impact = (style: Haptics.ImpactFeedbackStyle) => () => Haptics.impactAsync(style);

/**
 * Plays a pattern of strong pulses where the phone can (`timings` on/off in ms starting on, `strengths` 0-255), else
 * the ordinary touch. Every touch below is one of these, so they are all crisp, firm and start at once.
 */
function feel(timings: number[], strengths: number[], fallback: () => void): void {
  if (!playPulses(timings, strengths)) fallback();
}

export function pressHaptic(): void {
  feel([8], [150], () => play(Haptics.AndroidHaptics.Keyboard_Press, impact(Haptics.ImpactFeedbackStyle.Soft)));
}

export function releaseHaptic(): void {
  // iOS has no "key up": the press alone reads as one clean click there.
  if (android) feel([5], [80], () => play(Haptics.AndroidHaptics.Keyboard_Release, () => Promise.resolve()));
}

export function tapHaptic(): void {
  feel([10], [170], () => play(Haptics.AndroidHaptics.Virtual_Key, impact(Haptics.ImpactFeedbackStyle.Light)));
}

export function selectHaptic(): void {
  feel([7], [130], () => play(Haptics.AndroidHaptics.Segment_Tick, () => Haptics.selectionAsync()));
}

export function toggleHaptic(on: boolean): void {
  feel(on ? [7, 16, 10] : [10, 16, 6], on ? [120, 0, 190] : [180, 0, 100],
    () => play(on ? Haptics.AndroidHaptics.Toggle_On : Haptics.AndroidHaptics.Toggle_Off, impact(on ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Soft)));
}

export function gestureStartHaptic(): void {
  feel([9], [130], () => play(Haptics.AndroidHaptics.Gesture_Start, impact(Haptics.ImpactFeedbackStyle.Soft)));
}

export function gestureEndHaptic(): void {
  feel([12], [175], () => play(Haptics.AndroidHaptics.Gesture_End, impact(Haptics.ImpactFeedbackStyle.Light)));
}

export function arriveHaptic(): void {
  feel([8], [110], () => play(Haptics.AndroidHaptics.Segment_Frequent_Tick, impact(Haptics.ImpactFeedbackStyle.Soft)));
}

export function thudHaptic(): void {
  feel([30, 10, 16], [255, 0, 120], () => play(Haptics.AndroidHaptics.Context_Click, impact(Haptics.ImpactFeedbackStyle.Medium)));
}

export function successHaptic(): void {
  feel([12, 50, 24], [170, 0, 255], () => play(Haptics.AndroidHaptics.Confirm, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)));
}

export function rejectHaptic(): void {
  feel([24, 40, 14], [235, 0, 140], () => play(Haptics.AndroidHaptics.Reject, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)));
}

/** A run of `count` light landings, `stepMs` apart, fading a little: cards dealt onto a pile, one after another. */
function landings(count: number, stepMs: number, from: number, to: number, on = 7): { timings: number[]; strengths: number[] } {
  const n = Math.max(1, Math.round(count));
  const timings: number[] = [];
  const strengths: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      timings.push(Math.max(4, stepMs - on));
      strengths.push(0);
    }
    timings.push(on);
    strengths.push(Math.round(from + (to - from) * (n === 1 ? 0 : i / (n - 1))));
  }
  return { timings, strengths };
}

/** A year's pile stacking up: each memory landing on the one under it, `stepMs` apart (one exact pattern, in time). */
export function stackUpHaptic(count: number, stepMs: number): void {
  const { timings, strengths } = landings(Math.min(count, 24), stepMs, 150, 90, 6);
  feel(timings, strengths, arriveHaptic);
}

/** Cards dropped into a box one after another, `stepMs` apart, each landing with a small knock. */
export function cardsLandHaptic(count: number, stepMs: number): void {
  const { timings, strengths } = landings(Math.min(count, 9), stepMs, 210, 120, 10);
  feel(timings, strengths, gestureEndHaptic);
}

/** Something crumbling to dust over `ms`: a fine scatter of grains, thinning out as it blows away. */
export function dustHaptic(ms: number): void {
  const timings: number[] = [];
  const strengths: number[] = [];
  let t = 0;
  let i = 0;
  while (t < ms * 0.85 && i < 40) {
    const k = t / ms;
    if (i > 0) {
      const gap = Math.round(22 + k * 70 + ((i * 37) % 17));
      timings.push(gap);
      strengths.push(0);
      t += gap;
    }
    timings.push(4);
    strengths.push(Math.round(170 * (1 - k) + 40 + ((i * 53) % 30)));
    t += 4;
    i += 1;
  }
  feel(timings, strengths, arriveHaptic);
}

/** Something picked up off the page: a soft lift. */
export function liftHaptic(): void {
  feel([9, 22, 5], [140, 0, 70], tapHaptic);
}

/** Something set back down in its place: a soft knock. */
export function setDownHaptic(): void {
  feel([12], [165], gestureEndHaptic);
}

/** A charm settling into view: a bright knock with a small ring. */
export function charmLandHaptic(): void {
  feel([14, 24, 6], [210, 0, 90], gestureEndHaptic);
}

/** A reward: three rising knocks, the last full (the moment the confetti bursts). */
export function rewardHaptic(): void {
  feel([12, 60, 14, 60, 26], [150, 0, 200, 0, 255], successHaptic);
}

/** A strip of days or numbers passing under the finger, one notch each. */
export function notchHaptic(): void {
  feel([5], [100], () => play(Haptics.AndroidHaptics.Segment_Frequent_Tick, () => Haptics.selectionAsync()));
}

/*
 * Tearing a page out. These play strong, exact pulses where the phone can (`playPulses`, a short buzz at a chosen
 * strength, 0-255, started at once), shaped like the moment: a crisp tick is short and hard, a thud long and heavy.
 * Elsewhere they fall back to the ordinary touches above.
 */

/** The pull-tab taken between the fingers: the paper is caught. */
export function tearGripHaptic(): void {
  if (!playPulses([14], [150])) play(Haptics.AndroidHaptics.Drag_Start, impact(Haptics.ImpactFeedbackStyle.Soft));
}

/** The paper holding against the pull, `pull` 0-1 of the way to giving: a creak that firms up as it strains. */
export function tearStrainHaptic(pull = 0.5): void {
  const p = Math.max(0, Math.min(1, pull));
  if (!playPulses([5 + p * 4], [60 + p * 110])) play(Haptics.AndroidHaptics.Segment_Frequent_Tick, () => Haptics.selectionAsync());
}

/** The first perforation, the stiffest, finally giving way: a hard crack with a small rebound. */
export function tearPopHaptic(): void {
  if (!playPulses([24, 8, 12], [255, 0, 150])) play(Haptics.AndroidHaptics.Long_Press, impact(Haptics.ImpactFeedbackStyle.Heavy));
}

/**
 * Perforations giving way: `count` at once when the pull is quick (a fast rip is a quick run of ticks, not one),
 * `grain` (the hole's index) varies each tick a little so a run feels like paper ripping, not a metronome, and the last
 * hole (`last`) gives with a harder snap.
 */
export function tearHaptic(grain: number, count = 1, last = false): void {
  const n = Math.max(1, Math.min(6, Math.round(count)));
  const timings: number[] = [];
  const strengths: number[] = [];
  for (let i = 0; i < n; i++) {
    const g = Math.abs(Math.round(grain) + i) % 3;
    if (i > 0) {
      timings.push(7);
      strengths.push(0);
    }
    timings.push([12, 9, 11][g] ?? 11);
    strengths.push([235, 190, 215][g] ?? 215);
  }
  if (last) {
    timings.push(6, 20);
    strengths.push(0, 255);
  }
  if (playPulses(timings, strengths)) return;
  const kind = Math.abs(Math.round(grain)) % 3;
  if (kind === 0) play(Haptics.AndroidHaptics.Clock_Tick, impact(Haptics.ImpactFeedbackStyle.Rigid));
  else if (kind === 1) play(Haptics.AndroidHaptics.Text_Handle_Move, impact(Haptics.ImpactFeedbackStyle.Light));
  else play(Haptics.AndroidHaptics.Keyboard_Tap, impact(Haptics.ImpactFeedbackStyle.Soft));
}

/** Let go early: the strip zips back up, `holes` torn ones closing in a quick fading run. */
export function tearZipHaptic(holes: number): void {
  const n = Math.max(1, Math.min(8, Math.round(holes)));
  const timings: number[] = [];
  const strengths: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      timings.push(14);
      strengths.push(0);
    }
    timings.push(7);
    strengths.push(Math.round(170 * (1 - i / (n + 1))));
  }
  if (!playPulses(timings, strengths)) gestureEndHaptic();
}

/** The page comes away in your hand: a heavy, dull thud that dies off. */
export function tearAwayHaptic(): void {
  if (!playPulses([40, 10, 30, 10, 20], [255, 0, 140, 0, 60])) thudHaptic();
}

/*
 * Paper and books, played as strong, exact pulses where the phone can (falling back to the ordinary touches): each
 * timed to what you see, a soft brush for paper sliding, a crisp flick for a page landing, a deep thud for a cover.
 */

/** A book sliding out of its row on the shelf: three soft brushes against its neighbours, fading. */
export function bookSlideHaptic(): void {
  if (!playPulses([7, 26, 6, 30, 5], [120, 0, 85, 0, 55])) tapHaptic();
}

/** A book or card turned to face you, settling into place: a short, firm knock. */
export function bookSettleHaptic(): void {
  if (!playPulses([12], [175])) gestureEndHaptic();
}

/** A cover falling open and landing flat: a heavy thud with a soft bounce. */
export function coverThudHaptic(): void {
  if (!playPulses([30, 10, 16], [255, 0, 120])) thudHaptic();
}

/** A page turning over and landing: a crisp flick of paper. */
export function pageFlickHaptic(strength = 1): void {
  const s = Math.max(0.3, Math.min(1, strength));
  if (!playPulses([9], [Math.round(170 * s)])) selectHaptic();
}

/** A card turned edge-on to you, mid-turn: the faintest tick of its edge. */
export function cardEdgeHaptic(): void {
  if (!playPulses([5], [90])) play(Haptics.AndroidHaptics.Segment_Frequent_Tick, () => Haptics.selectionAsync());
}

/** A flap lifted open (or tucked shut): a paper catch, then the give. */
export function flapHaptic(open: boolean): void {
  if (!playPulses(open ? [8, 18, 12] : [12, 14, 7], open ? [130, 0, 190] : [190, 0, 110])) toggleHaptic(open);
}

/** The tidied memories thrown back into a loose pile: a scatter of soft landings. */
export function cardsScatterHaptic(): void {
  feel([8, 30, 6, 24, 9, 40, 5], [170, 0, 120, 0, 150, 0, 80], gestureEndHaptic);
}

/** Couple view's main buttons and a love tape starting: a heartbeat, lub-dub. */
export function heartbeatHaptic(): void {
  feel([14, 90, 10], [210, 0, 140], tapHaptic);
}

/** Sent: a quick rising whoosh as it leaves. */
export function sendHaptic(): void {
  feel([5, 14, 10], [90, 0, 190], tapHaptic);
}

/** A long press caught: a firm, held knock, so you know to let go. */
export function holdHaptic(): void {
  feel([18], [200], () => play(Haptics.AndroidHaptics.Long_Press, impact(Haptics.ImpactFeedbackStyle.Medium)));
}
