/**
 * How a cassette's reels move, as a little motor would turn them: speed (degrees per ms) eases toward where the deck
 * wants it, quickly when the motor pulls (spin-up), slowly when the reels only coast on their own weight (pause, stop,
 * the tape running out). Speed changes as tape moves from one reel to the other are eased the same way, so they're
 * never seen as steps. Pure, and a worklet: it runs every frame on the UI thread.
 */

/** Time constants (ms): the motor gets the reels up to speed in ~0.3 s; left alone they coast to rest in ~1 s. */
export const SPIN_UP_TAU = 90;
export const SPIN_DOWN_TAU = 230;
/** Rewind runs the reels backwards this many times faster than play. */
export const REWIND_FACTOR = 4;
/** Below this (degrees per ms, ~2°/s) a coasting reel has stopped. */
export const REST_SPEED = 0.002;
/** A frame longer than this (the app paused, a long hitch) counts as this long, so a reel never jumps. */
const MAX_STEP_MS = 64;

/** The speed the deck wants a reel at: a turn every `periodMs` playing, faster backwards rewinding, else still. */
export function reelTarget(periodMs: number, running: boolean, rewinding: boolean): number {
  'worklet';
  if (periodMs <= 0) return 0;
  if (rewinding) return (-REWIND_FACTOR * 360) / periodMs;
  return running ? 360 / periodMs : 0;
}

/** One frame of the motor: the reel's new speed after `dtMs`, easing from `speed` toward `target`. */
export function reelSpeedStep(speed: number, target: number, dtMs: number): number {
  'worklet';
  const dt = Math.min(Math.max(dtMs, 0), MAX_STEP_MS);
  // The motor drives (it's pulling the reel faster, or the other way); otherwise the reel only coasts.
  const driving = target !== 0 && (Math.sign(target) !== Math.sign(speed) || Math.abs(target) > Math.abs(speed));
  const tau = driving ? SPIN_UP_TAU : SPIN_DOWN_TAU;
  const next = target + (speed - target) * Math.exp(-dt / tau);
  return target === 0 && Math.abs(next) < REST_SPEED ? 0 : next;
}
