/**
 * An on-phone model feature (voice in words, search by meaning): off until the person turns it on, then the model is
 * downloaded once and a worker does its job in the background while the app is open (a few seconds after start and
 * after any page changes). Turning it off stops the worker and deletes the model. The row in You (`ModelFeatureRow`)
 * shows the download's progress and how much work is left.
 *
 * Only in front: once Lettersplus leaves the screen the work stops after the page in hand and the model is freed (Whisper
 * is ~510 MB; Google Play limits background memory, 1 GB on a 4 GB phone), and it picks up again on coming back.
 */
import { AppState } from 'react-native';
import { entriesRepository } from '../data';
import { hideDownload, showDownload } from '../notifications/live';
import { fetchModel, isDownloaded, removeModel } from './models';

export interface FeatureState {
  /** Download progress 0–1 while the model is being fetched, else null. */
  downloading: number | null;
  /** Pages still to do in this run. */
  left: number;
}

export interface ModelFeature {
  getState(): FeatureState;
  subscribe(listener: () => void): () => void;
  /** On, and the model is on the phone. */
  ready(): Promise<boolean>;
  /** Downloads the model (progress in the state), then runs. Throws if the download fails. */
  turnOn(): Promise<void>;
  /** Stops (a download too), deletes the model and any partial download from the phone, then `afterOff` (the words already written stay). */
  turnOff(): Promise<void>;
  /** Does whatever is waiting; one run at a time. */
  run(): Promise<void>;
  /** Started once by the root layout. */
  startWorker(): () => void;
}

/** After the app starts or a page changes, wait this long before starting (so it never competes with a save or a slide). */
const SETTLE_MS = 4000;

export function createModelFeature(options: {
  name: string;
  model: unknown;
  isOn(): Promise<boolean>;
  setOn(on: boolean): Promise<void>;
  /** The work: `left(n)` reports what's left, `stopped()` says to stop early. */
  work(left: (n: number) => void, stopped: () => boolean): Promise<void>;
  afterOff?(): Promise<void>;
  /** A built-in feature (always on): whether the model may be downloaded now, quietly (e.g. only on Wi-Fi). */
  mayDownload?(): Promise<boolean>;
  /**
   * The download the person asked for (turnOn) shows a progress bar in the notifications: what it is and how big.
   * Quiet downloads (`mayDownload`) show none.
   */
  notice?: { what: string; size: string };
}): ModelFeature {
  let state: FeatureState = { downloading: null, left: 0 };
  const listeners = new Set<() => void>();
  const set = (next: Partial<FeatureState>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };
  let running: Promise<void> | null = null;
  let stopped = false;
  /** The download the person started (turnOn), so turning off can stop it before deleting the files. */
  let downloading: { abort: AbortController; done: Promise<unknown> } | null = null;

  const ready = async () => (await options.isOn()) && isDownloaded(options.model);
  const inFront = () => AppState.currentState === 'active';

  function run(): Promise<void> {
    if (running) return running;
    stopped = false;
    running = (async () => {
      if (options.mayDownload && (await options.isOn()) && !isDownloaded(options.model) && (await options.mayDownload())) {
        await fetchModel(options.model);
      }
      if (!inFront() || !(await ready())) return;
      await options.work((n) => set({ left: n }), () => stopped || !inFront());
    })()
      .catch((error: unknown) => console.warn(`[${options.name}] run failed`, error))
      .finally(() => {
        set({ left: 0 });
        running = null;
      });
    return running;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    ready,
    async turnOn() {
      await options.setOn(true);
      set({ downloading: 0 });
      const notice = options.notice;
      const tag = `download-${options.name}`;
      if (notice) showDownload(tag, notice.what, notice.size, { progress: 0 });
      try {
        const abort = new AbortController();
        const done = fetchModel(options.model, (progress) => {
          set({ downloading: progress });
          if (notice) showDownload(tag, notice.what, notice.size, { progress });
        }, abort.signal);
        downloading = { abort, done };
        await done;
      } catch (error) {
        // Turned off while it was downloading (that stops it): no error, just the bar taken away.
        if (!(await options.isOn())) {
          if (notice) hideDownload(tag);
          return;
        }
        if (notice) showDownload(tag, notice.what, notice.size, 'failed');
        throw error;
      } finally {
        downloading = null;
        set({ downloading: null });
      }
      // Turned off just as the last bytes came in: nothing of it stays on the phone.
      if (!(await options.isOn())) {
        if (notice) hideDownload(tag);
        removeModel(options.model);
        return;
      }
      if (notice) showDownload(tag, notice.what, notice.size, 'done');
      void run();
    },
    async turnOff() {
      stopped = true;
      await options.setOn(false);
      // A download still running stops first, so it can't write the model back after it's deleted.
      const inFlight = downloading;
      inFlight?.abort.abort();
      await inFlight?.done.catch(() => undefined);
      await running;
      removeModel(options.model);
      await options.afterOff?.();
      set({ left: 0 });
    },
    run,
    startWorker() {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const later = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => void run(), SETTLE_MS);
      };
      later();
      const unsubscribe = entriesRepository.subscribe(later);
      // Back in front: carry on with what a trip away stopped (the run itself skips while away).
      const appState = AppState.addEventListener('change', (next) => {
        if (next === 'active') later();
      });
      return () => {
        if (timer) clearTimeout(timer);
        unsubscribe();
        appState.remove();
      };
    },
  };
}
