/**
 * Runs a slow job one at a time. Asked again while it runs, it runs once more afterwards, however often it was asked, so what it leaves behind is always the newest and an older,
 * slower run can never land on top of it. Resolves once a run that started after the asking has ended.
 */
export function latestRun(job: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let next: Promise<void> | null = null;
  const start = (): Promise<void> => {
    const run = job().finally(() => { if (running === run) running = null; });
    running = run;
    return run;
  };
  return () => {
    if (!running) return start();
    next ??= running.catch(() => undefined).then(() => { next = null; return start(); });
    return next;
  };
}
