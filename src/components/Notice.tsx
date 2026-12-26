import { useSyncExternalStore } from 'react';
import { Linking } from 'react-native';
import { overOurApp } from '../device/away';
import { problemFor, type Problem, type ProblemName } from '../lib/problems';
import { ConfirmSheet } from './ConfirmSheet';

/** One notice at a time, from anywhere (hooks and data code too): `tellProblem('camera')`. The host sits at the root. */
let shown: Problem | null = null;
const listeners = new Set<() => void>();
const set = (next: Problem | null) => {
  shown = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function tell(problem: Problem) { set(problem); }
export function tellProblem(name: ProblemName, error?: unknown) { set(problemFor(name, error)); }

export function NoticeHost() {
  const problem = useSyncExternalStore(subscribe, () => shown);
  if (!problem) return null;
  const close = () => set(null);
  return (
    <ConfirmSheet visible title={problem.title} message={problem.message} single={!problem.settings}
      cancelLabel={problem.settings ? 'Not now' : 'All right'} confirmLabel="Open settings" confirmIcon="settings-outline"
      onCancel={close}
      onConfirm={() => { close(); overOurApp(() => Linking.openSettings()).catch(() => undefined); }} />
  );
}
