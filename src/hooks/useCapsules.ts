import { useEffect, useState } from 'react';
import { capsulesRepository } from '../data/capsulesRepository';
import type { Capsule } from '../lib/capsule';

const EMPTY: Capsule[] = [];

export function useCapsule(id: string): Capsule | null | undefined {
  const [result, setResult] = useState<{ id: string; capsule: Capsule | null }>();
  useEffect(() => {
    let latest = 0;
    const load = () => {
      const version = ++latest;
      void capsulesRepository.getById(id).then((capsule) => {
        if (version === latest) setResult({ id, capsule });
      }, () => {
        if (version === latest) setResult({ id, capsule: null });
      });
    };
    const unsubscribe = capsulesRepository.subscribe(load);
    load();
    return () => { latest++; unsubscribe(); };
  }, [id]);
  return result?.id === id ? result?.capsule : undefined;
}

export function useCapsules(): readonly Capsule[] {
  const [capsules, setCapsules] = useState(EMPTY);
  useEffect(() => {
    let latest = 0;
    const load = () => {
      const version = ++latest;
      void capsulesRepository.list().then((items) => {
        if (version === latest) setCapsules(items);
      }, () => undefined);
    };
    const unsubscribe = capsulesRepository.subscribe(load);
    load();
    return () => { latest++; unsubscribe(); };
  }, []);
  return capsules;
}
