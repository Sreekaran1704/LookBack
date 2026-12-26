import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { Keyboard, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type TextInput } from 'react-native';
import { keepInSight } from '../lib/keepInSight';

/**
 * Keeps the last line of a letter in sight while it's written: a long one opens where it was left off, and the page moves up under the words as they grow, only as far as they need
 * (the ruled sheet goes on under them). Correcting something further up leaves the page where it is.
 * `[page, field, typed, words, scroll]`: refs for the ScrollView and the text box, `typed` for every change, `words` for the text's height, `scroll` for the ScrollView itself.
 */
export function useWritingEnd(line: number) {
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const atEnd = useRef(true);
  const offset = useRef(0);
  const wordsTall = useRef(0);
  /** The words are being said, so they grow with the keyboard down. */
  const spoken = useRef(false);

  // Two frames on: Android runs a scroll before laying out what just grew or shrank, and would stop short.
  const follow = useCallback(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!atEnd.current || !wordsTall.current || !(Keyboard.isVisible() || spoken.current)) return;
      (page.current as unknown as ComponentRef<typeof TextInput> | null)?.measureInWindow((_x, top, _w, height) => {
        field.current?.measureInWindow((_fx, fieldTop) => {
          const to = keepInSight({ offset: offset.current, top, height, caret: fieldTop + wordsTall.current, line });
          if (Math.abs(to - offset.current) > 1) page.current?.scrollTo({ y: to, animated: false });
        });
      });
    }));
  }, [line]);
  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', follow);
    return () => up.remove();
  }, [follow]);

  const typed = useCallback((next: string, now: string, said = false) => { atEnd.current = said || next.startsWith(now); spoken.current = said; }, []);
  const words = useCallback((height: number) => { wordsTall.current = height; follow(); }, [follow]);
  const scroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = e.nativeEvent.contentOffset.y; }, []);
  return [page, field, typed, words, scroll, follow] as const;
}
