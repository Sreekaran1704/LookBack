/** Frames in a row that must arrive on time, how far apart counts as on time, and the most it waits. */
const CALM_FRAMES = 3;
const CALM_GAP_MS = 20;

/**
 * Runs `then` once frames come on time again (after a heavy mount or first draw), or after `maxMs` at most, so a motion
 * starts on a quiet thread (`frames` of them: a page still being built has short breaks too) instead of with a long frame in its first steps. Returns a cancel function.
 */
export function afterCalmFrames(then: () => void, maxMs: number, frames = CALM_FRAMES): () => void {
  let calm = 0;
  let first = 0;
  let last = 0;
  let id = 0;
  const step = (now: number) => {
    if (!first) first = now;
    else calm = now - last < CALM_GAP_MS ? calm + 1 : 0;
    last = now;
    if (calm >= frames || now - first > maxMs) { then(); return; }
    id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  return () => cancelAnimationFrame(id);
}
