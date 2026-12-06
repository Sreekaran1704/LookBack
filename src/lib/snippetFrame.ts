/**
 * Where a saved chat picture sits on the photo it becomes. Today's page shows its photo cropped to fill: square on a
 * polaroid, 4:5 (taller than wide) on a taped photo, 4:3 (wider than tall) tucked into a diary page. So the card is laid,
 * whole, on a square sheet of paper, inside a safe box that survives all three: 4:5 cuts 10% off each side, 4:3 12.5%
 * off the top and bottom, and a little more is kept as a margin.
 */
export const SNIPPET_SAFE_W = 0.76;
export const SNIPPET_SAFE_H = 0.72;

export interface SnippetFrame {
  /** The square sheet's side, in pixels. */
  size: number;
  /** Where the card is drawn on it. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The square sheet for a card `cardW` × `cardH` pixels: big enough to keep the card at its own size, centred. */
export function snippetFrame(cardW: number, cardH: number): SnippetFrame {
  const w = Math.max(1, cardW);
  const h = Math.max(1, cardH);
  // The smallest square whose safe box holds the card unshrunk.
  const size = Math.ceil(Math.max(w / SNIPPET_SAFE_W, h / SNIPPET_SAFE_H));
  return { size, x: (size - w) / 2, y: (size - h) / 2, width: w, height: h };
}
