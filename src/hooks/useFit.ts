import type { TextStyle } from 'react-native';
import { useTheme } from '../theme';
import { addressFit, comicFit, peekFit, diaryFit, envelopeFit, letterPageFit, textScale } from '../theme/fit';
import { useWindowDimensions } from './useWindowDimensions';

/** The phone's text size, as drawn pages use it. */
export function useTextScale(): number {
  return textScale(useWindowDimensions().fontScale);
}

/** How tall one line of each of these styles is together, at the phone's text size (a picture as tall as its words). */
export function useLinesHeight(...styles: readonly TextStyle[]): number {
  return styles.reduce((sum, s) => sum + (s.lineHeight ?? 0), 0) * useTextScale();
}

/** A type style at the phone's text size, for words on drawn lines (with `allowFontScaling={false}`, so words and lines grow together). */
export function useDrawnType(style: TextStyle): { fontSize: number; lineHeight: number } {
  const text = useTextScale();
  return { fontSize: (style.fontSize ?? 0) * text, lineHeight: Math.round((style.lineHeight ?? 0) * text) };
}

/** Home's open diary at this width: its ruled lines, its hand and its date. */
export function useDiaryFit(width: number) {
  const { spacing } = useTheme();
  return diaryFit(width, useWindowDimensions().fontScale, spacing.md, spacing.xs);
}

export function useLetterPageFit(width: number) {
  return letterPageFit(width, useWindowDimensions().fontScale);
}

/** The letter addressed to you, this wide. */
export function useAddressFit(width: number) {
  return addressFit(width, useWindowDimensions().fontScale);
}

/** A sealed envelope this wide. */
export function useEnvelopeFit(width: number) {
  return envelopeFit(width, useWindowDimensions().fontScale);
}

/** Chatter's comic panel on a column this wide, its words starting at `column`, for this many letters. */
export function useComicFit(width: number, column: number, letters: number) {
  return comicFit(width, column, useWindowDimensions().fontScale, letters);
}

/** The two people leaning over the friends' card on Chatter, on a column this wide. */
export function usePeekFit(width: number) {
  return peekFit(width, useWindowDimensions().fontScale);
}
