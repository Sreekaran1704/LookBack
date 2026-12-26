/** Where a scrolling page goes so the line being written stays in sight: only as far as it must, and nowhere if it's already there. All on one axis, in dp. */
export function keepInSight({ offset, top, height, caret, line }: {
  /** How far the page is scrolled now. */
  offset: number;
  /** Where the page's window starts, and how tall it is. */
  top: number;
  height: number;
  /** The foot of the line being written, on the same axis as `top`. */
  caret: number;
  /** A line's height: the room kept past the caret, so the next line is never born hidden. */
  line: number;
}): number {
  const foot = top + height;
  if (caret + line > foot) return Math.max(0, offset + caret + line - foot);
  // (Two lines above it: the one before gives it its place.)
  if (caret - line * 2 < top) return Math.max(0, offset - (top - (caret - line * 2)));
  return offset;
}
