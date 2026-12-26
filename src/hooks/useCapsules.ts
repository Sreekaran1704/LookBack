import { useEffect, useState } from 'react';
import { capsulesRepository } from '../data/capsulesRepository';
import { pretendCreate, pretendLater, pretendOpen, pretendRemove, subscribeLater } from '../dev/laterDemo';
import type { Capsule } from '../lib/capsule';

/** The letters as last read, so a page has them in its first frame. */
let known: readonly Capsule[] = [];

function useLetters<T>(load: () => Promise<T>, first: T, key = ''): T {
  const [result, setResult] = useState<{ key: string; value: T }>({ key, value: first });
  useEffect(() => {
    let latest = 0;
    const read = () => {
      const version = ++latest;
      void load().then((value) => { if (version === latest) setResult({ key, value }); }, () => undefined);
    };
    const stops = [capsulesRepository.subscribe(read), subscribeLater(read)];
    read();
    return () => { latest++; stops.forEach((stop) => stop()); };
    // `load` is made anew on every draw; what it reads is named by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return result.key === key ? result.value : first;
}

/** One letter: undefined while it's being read, null when it isn't there. */
export function useCapsule(id: string): Capsule | null | undefined {
  return useLetters<Capsule | null | undefined>(
    async () => (pretendLater() ? pretendLater()!.find((c) => c.id === id) ?? null : capsulesRepository.getById(id).catch(() => null)),
    (pretendLater() ?? known).find((c) => c.id === id), id,
  );
}

export function useCapsules(): readonly Capsule[] {
  return useLetters<readonly Capsule[]>(async () => pretendLater() ?? (known = await capsulesRepository.list()), pretendLater() ?? known);
}

/** What can be done to a letter for later (the developer panel's pretend letters stay in memory). */
export const laterActions = {
  create: async (input: Parameters<typeof capsulesRepository.create>[0]) => (pretendLater() ? pretendCreate(input as Parameters<typeof pretendCreate>[0]) : capsulesRepository.create(input)),
  open: async (id: string): Promise<void> => { if (pretendLater()) pretendOpen(id); else await capsulesRepository.markOpened(id); },
  remove: async (id: string): Promise<void> => { if (pretendLater()) pretendRemove(id); else await capsulesRepository.remove(id); },
};
