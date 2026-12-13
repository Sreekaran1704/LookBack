import { useIsFocused } from 'expo-router';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

/**
 * Whether the page this is on is the one being shown. The bar's pages stay built while hidden (so
 * switching is instant), and anything that animates forever (the bunny's bob) pauses while its page
 * is hidden: otherwise hidden pages keep the phone repainting behind the visible one.
 */
const PageActiveContext = createContext(true);

export function usePageActive(): boolean {
  return useContext(PageActiveContext);
}

/**
 * The same, as a shared value for worklets. Reading it doesn't re-render: Home's scroll handler used the plain value,
 * so opening anything on top (a letter) re-rendered the whole of Home first, ~600 ms before the new page could show.
 */
const PageActiveValueContext = createContext<SharedValue<boolean> | null>(null);

export function usePageActiveValue(): SharedValue<boolean> {
  const always = useSharedValue(true);
  return useContext(PageActiveValueContext) ?? always;
}

function Provide({ active, children }: { active: boolean; children: ReactNode }) {
  const value = useSharedValue(active);
  useEffect(() => { value.set(active); }, [active, value]);
  return (
    <PageActiveValueContext.Provider value={value}>
      <PageActiveContext.Provider value={active}>{children}</PageActiveContext.Provider>
    </PageActiveValueContext.Provider>
  );
}

/** Wraps a navigator screen; must be inside the navigator (it asks the screen whether it is focused). */
export function PageActiveGate({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  return <Provide active={focused}>{children}</Provide>;
}

/** For navigators that know which page is in front themselves (the bar's page slider). */
export function PageActiveProvider({ active, children }: { active: boolean; children: ReactNode }) {
  return <Provide active={active}>{children}</Provide>;
}
