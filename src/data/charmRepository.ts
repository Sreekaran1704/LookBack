import { createChangeEmitter } from './changes';
import { settingsRepository } from './settingsRepository';
import { loadCollection, mergeCharms, placeCharms, reconcile, toggleCharm, type Collection, type Spot } from '../lib/charmCollection';
import { toLocalDate } from '../lib/dates';

const changes = createChangeEmitter();
const edits = createChangeEmitter();
let snapshot: { collection?: Collection; error: boolean } = { error: false };
let queue = Promise.resolve();

// Serialize journal saves, equip taps and Drive restores through the same writer.
function update(change: (c: Collection) => Collection, manual = false) {
  const result = queue.then(async () => {
    const current = snapshot.collection ?? loadCollection(await settingsRepository.getCharms());
    const next = change(current);
    if (next !== current) await settingsRepository.setCharms(JSON.stringify(next));
    if (next !== snapshot.collection || snapshot.error) {
      snapshot = { collection: next, error: false };
      changes.emit();
      if (manual) edits.emit();
    }
    return next;
  });
  queue = result.then(
    () => {},
    () => {
      snapshot = { ...snapshot, error: true };
      changes.emit();
    },
  );
  return result;
}
export const charmRepository = {
  subscribe: changes.subscribe,
  subscribeEdits: edits.subscribe,
  snapshot: () => snapshot,
  refresh: (dates: string[], today: string) => update((c) => reconcile(c, dates, today)),
  toggle: (key: string) => update((c) => toggleCharm(c, key), true),
  place: (spots: Record<string, Spot>) => update((c) => placeCharms(c, spots), true),
  sync: (dates: string[], remote?: Collection) =>
    update((c) => reconcile(remote ? mergeCharms(c, remote) : c, dates, toLocalDate())),
};
