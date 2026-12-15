import { useSyncExternalStore } from 'react';
import { settingsRepository } from '../data';

/**
 * Which hand the phone is held in (2026-12-14 review: support left- and right-handed people). Left-handed moves the
 * floating round buttons (the page search, the little portrait) to the bottom left, where a left thumb rests.
 * Read once at start; set from You → Settings.
 */
let left = false;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded) return;
  loaded = true;
  settingsRepository.getLeftHanded().then((on) => {
    if (on === left) return;
    left = on;
    listeners.forEach((l) => l());
  }, () => undefined);
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLeftHanded(): boolean {
  return useSyncExternalStore(subscribe, () => left);
}

export function setLeftHanded(on: boolean) {
  left = on;
  listeners.forEach((l) => l());
  void settingsRepository.setLeftHanded(on);
}
