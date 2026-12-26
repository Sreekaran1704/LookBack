import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSwipeBack } from '../hooks/useSwipeBack';
import { usePictureWhileMoving } from './Covered';
import { useTheme } from '../theme';

/** Where a swipe may start: the left part of the page (a horizontal list further right can still be scrolled back). */
const START_SHARE = 0.4;

const SwipedContext = createContext<{ current: boolean }>({ current: false });

/** True once a swipe has taken this page away (so a page can skip its own closing animation). */
export function useSwipedBack(): { current: boolean } {
  return useContext(SwipedContext);
}

/** A page that goes back in its own way (writing, first run): still one picture while it moves. */
export function MovingPage({ children }: { children: ReactNode }) {
  const picture = usePictureWhileMoving();
  return <Animated.View collapsable={false} animatedProps={picture} style={{ flex: 1 }}>{children}</Animated.View>;
}

/**
 * Every page you open into goes back like a chat app: swipe right and the page follows the finger while the page
 * behind lightens into view (`useSwipeBack`). Put round each pushed screen by the root stack's `screenLayout`; the
 * screen's own container is transparent, so the page behind really shows.
 */
export function SwipeBackLayout({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const back = useSwipeBack(true, START_SHARE);
  const picture = usePictureWhileMoving();
  return (
    <SwipedContext.Provider value={back.swiped}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, back.scrimStyle]} />
      <GestureDetector gesture={back.gesture}>
        <Animated.View collapsable={false} animatedProps={picture} style={back.style}>{children}</Animated.View>
      </GestureDetector>
    </SwipedContext.Provider>
  );
}
