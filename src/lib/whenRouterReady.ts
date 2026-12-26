/**
 * Runs something that changes page (or builds one ahead) once expo-router can take it. Its `router` throws before the
 * first render, and again for a moment whenever the app's root waits for a page to load (a link opening one, say): a
 * timer or a notification tap landing in that moment closed the app. So it is tried again shortly, and given up quietly.
 * Pure (no React Native imports), tested in __tests__/whenRouterReady.test.ts.
 */
const EVERY_MS = 100;
const GIVE_UP_AFTER = 100;

const notReady = (error: unknown) => error instanceof Error && error.message.includes('imperative router is unavailable');

/** Returns a cancel, for effects. An error that isn't about the router being away is thrown as usual. */
export function whenRouterReady(action: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let tries = 0;
  const attempt = () => {
    timer = null;
    try {
      action();
    } catch (error) {
      if (!notReady(error)) throw error;
      tries += 1;
      if (tries < GIVE_UP_AFTER) timer = setTimeout(attempt, EVERY_MS);
      else console.warn('[router] never became ready');
    }
  };
  attempt();
  return () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
}
