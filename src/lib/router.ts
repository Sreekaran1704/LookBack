import { router as raw } from 'expo-router';
import { backToBar } from './barPages';
import { whenRouterReady } from './whenRouterReady';

/**
 * The app's `router`: use this one, never expo-router's own. Expo's throws for a moment whenever the root waits for a page
 * (a chat being built ahead, a link opening), and a tap landing in that moment closed the app. Here the tap waits for the
 * router instead; a second tap meanwhile takes the first one's place, so two pages never open for one wait.
 */
type Router = typeof raw;
let waiting: (() => void) | null = null;
/**
 * Expo's shared `router` can also be left unbound for good: it is bound in a layout effect, which React undoes while the root
 * waits for a page and now and then doesn't redo. Every tap that opens a page was then dead until a restart (found 2026-12-23).
 * The one from `useRouter()` talks to the same queue directly, so `RouterKeeper` (root layout) hands it over and it is used first.
 */
let kept: Router | null = null;
export const keepRouter = (own: Router) => { kept = own; };
const now = () => kept ?? raw;
/** The page in front, told by `RouterKeeper`. */
let front = '/';
export const keepFront = (path: string) => { front = path; };
type Moves = 'push' | 'navigate' | 'replace' | 'back' | 'dismissTo' | 'setParams';

function patient<K extends Moves>(move: K): Router[K] {
  return ((...args: unknown[]) => {
    if (move !== 'setParams') waiting?.();
    const cancel = whenRouterReady(() => (now()[backToBar(move, front, args[0]) ? 'dismissTo' : move] as (...a: unknown[]) => void)(...args));
    if (move !== 'setParams') waiting = cancel;
  }) as Router[K];
}

export const router = {
  push: patient('push'),
  navigate: patient('navigate'),
  replace: patient('replace'),
  back: patient('back'),
  dismissTo: patient('dismissTo'),
  setParams: patient('setParams'),
  /** Building a page ahead: the caller wraps it in `whenRouterReady` itself, to cancel it on the way out. */
  prefetch: ((...args: Parameters<Router['prefetch']>) => now().prefetch(...args)) as Router['prefetch'],
};
