import { spacing } from './tokens';

/** The width (dp) the spacing was tuned on (OnePlus Nord 5: 1272 px at 3.5×). There, every gap is exactly its token. */
export const BASE_WIDTH_DP = 363;
/** Spacing never shrinks or grows past these: a tiny phone keeps room to breathe, a tablet doesn't float everything. */
export const MIN_SCALE = 0.85;
export const MAX_SCALE = 1.35;
/** Steps the scale snaps to, so a few pixels of difference doesn't make a new theme. */
const STEP = 0.05;

/** How much the page's gaps grow or shrink for a window this wide (dp), snapped to 5% steps. */
export function layoutScale(widthDp: number): number {
  if (!Number.isFinite(widthDp) || widthDp <= 0) return 1;
  const raw = Math.min(MAX_SCALE, Math.max(MIN_SCALE, widthDp / BASE_WIDTH_DP));
  return Math.round(raw / STEP) * STEP;
}

export type Spacing = { -readonly [K in keyof typeof spacing]: number };

/** Every spacing token at this scale, in whole dp (hairline steps like `xxs` never drop below 1). */
export function scaledSpacing(scale: number): Spacing {
  const out = {} as Spacing;
  for (const key of Object.keys(spacing) as (keyof typeof spacing)[]) {
    out[key] = Math.max(1, Math.round(spacing[key] * scale));
  }
  return out;
}
