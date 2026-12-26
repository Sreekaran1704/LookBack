/**
 * The Love letters envelope, open and seen from its back, in shares of its width. The same shapes are modelled in
 * `scripts/blender/love-envelope.py`; change both. Pure.
 */
export const ENVELOPE = {
  /** The raised flap over the pocket, and the pocket. */
  flap: 0.3, pocket: 0.58,
  /** The pictures reach this far past the envelope (its shadow): dp on a 331 dp envelope. */
  pad: 14 / 331, over: 2 / 331,
  /** The letter in it: how far in from the sides and down from the flap's top. */
  letterSide: 0.12, letterTop: 0.055,
  /** Where the pocket's edges meet the letter's sides (full lines of words stay above it), and the middle of the wax seal. */
  mouth: 0.064, seal: 0.262, sealSize: 0.125,
} as const;

/** Where the lining is glued in, a border of the envelope's own paper left round it. */
export function liningPath(w: number): string {
  const f = ENVELOPE.flap * w;
  const edge = 0.021 * w;
  const lean = 0.035 * w;
  const round = 0.062 * w;
  const foot = f + 0.42 * w;
  return `M${edge} ${foot} L${edge} ${f} L${lean + edge - 0.004 * w} ${edge + round} Q${lean + edge} ${edge} ${lean + edge + round} ${edge}`
    + ` L${w - lean - edge - round} ${edge} Q${w - lean - edge} ${edge} ${w - lean - edge + 0.004 * w} ${edge + round} L${w - edge} ${f} L${w - edge} ${foot} Z`;
}
