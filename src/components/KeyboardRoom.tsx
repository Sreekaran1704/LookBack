import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { Keyboard, KeyboardAvoidingView, Platform, View, type LayoutRectangle, type ViewProps } from 'react-native';

/** The keyboard's height the last time it was up (null until then), for pages that fit themselves above it. */
let lastKeyboard: number | null = null;
/** Before the keyboard has ever been up: about this share of the screen. */
const USUAL_SHARE = 0.36;
export function keyboardRoom(screenHeight: number): number {
  return lastKeyboard ?? screenHeight * USUAL_SHARE;
}

/**
 * Makes room for the keyboard at the foot of a page or a sheet. Use this, never React Native's `KeyboardAvoidingView`:
 * on Android that one only listens for the keyboard arriving, so a page opened while the keyboard is already up (from a
 * chat, from another page's text box) never hears of it and its buttons stay hidden underneath.
 */
export function KeyboardRoom({ style, onLayout, ...rest }: ViewProps) {
  const [bottom, setBottom] = useState(0);
  const frame = useRef<LayoutRectangle | null>(null);
  const android = Platform.OS === 'android';

  const fit = () => {
    const keyboard = Keyboard.metrics();
    const f = frame.current;
    const covered = keyboard && f ? Math.max(0, f.y + f.height - keyboard.screenY) : 0;
    if (covered) lastKeyboard = covered;
    setBottom(covered);
  };
  useEffect(() => {
    if (!android) return;
    const show = Keyboard.addListener('keyboardDidShow', fit);
    const hide = Keyboard.addListener('keyboardDidHide', () => setBottom(0));
    return () => { show.remove(); hide.remove(); };
  }, [android]);

  if (!android) return <KeyboardAvoidingView behavior="padding" style={style} onLayout={onLayout} {...rest} />;
  return (
    <View {...rest} style={[style, { paddingBottom: bottom }]}
      onLayout={(e) => { frame.current = e.nativeEvent.layout; fit(); onLayout?.(e); }} />
  );
}

/** Long enough for any keyboard to have started coming up. */
const NO_KEYBOARD_MS = 900;
/**
 * How much of a page's foot the keyboard covers, for something that opens the keyboard itself: from the first frame it answers with the height the keyboard is about
 * to have, so what stands on it can go straight there. Corrected when the keyboard arrives; 0 when none comes (a hardware keyboard) or it's put down.
 */
export function useKeyboardFoot(): { covered: number; onLayout: ViewProps['onLayout'] } {
  const { height } = useWindowDimensions();
  const [covered, setCovered] = useState(() => keyboardRoom(height));
  const frame = useRef<LayoutRectangle | null>(null);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      const f = frame.current;
      const over = Math.max(0, (f ? f.y + f.height : height) - e.endCoordinates.screenY);
      if (over) lastKeyboard = over;
      setCovered(over);
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setCovered(0));
    const none = setTimeout(() => { if (!Keyboard.isVisible()) setCovered(0); }, NO_KEYBOARD_MS);
    return () => { show.remove(); hide.remove(); clearTimeout(none); };
  }, [height]);
  return { covered, onLayout: (e) => { frame.current = e.nativeEvent.layout; } };
}
