import { useMemo } from 'react';
import { useWindowDimensions as useRealWindow, type ScaledSize } from 'react-native';
import { columnWidth } from '../theme/layout';

/**
 * The window as the app lays itself out in it: on a phone the window itself; on an open foldable or a tablet the
 * phone-sized column in the middle (`columnWidth`, drawn by `AppColumn`). Every page uses this, never React Native's
 * own `useWindowDimensions`, so pages sized from the width keep their phone layout on any screen.
 */
export function useWindowDimensions(): ScaledSize {
  const real = useRealWindow();
  return useMemo(() => ({ ...real, width: columnWidth(real.width) }), [real]);
}

/** The whole window, for the few things that cover all of it (the column itself, what sits beside it). */
export const useFullWindow = useRealWindow;
