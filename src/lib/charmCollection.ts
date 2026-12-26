import { daysInMonth, isValidLocalDate } from './dates';
import { names, editions, evolution, groups } from './charmDesigns';

export type Award = { key: string; design: number; edition: number; days: number[]; equipped: boolean; spot?: Spot };
/** Where a shelf charm was put by hand: which shelf, counted from this year's diary's (-1 is the one over it), and its middle as a share of the case's width. */
export type Spot = { shelf: number; x: number };
export type Collection = { seed: number; awards: Award[]; equippedAt?: number };

export function describe(award: Award) {
  const year = Number(award.key.slice(0, 4)),
    month = Number(award.key.slice(5));
  const goal = daysInMonth(year, month),
    progress = award.days.length;
  const milestones = [1, 7, 14, 21, goal];
  const stage = milestones.filter((n) => progress >= n).length - 1;
  const category = Math.floor(award.design / 6);
  return {
    ...award,
    year,
    month,
    goal,
    progress,
    stage,
    category,
    milestones,
    kind: groups[category]!,
    title: names[award.design]!,
    finish: editions[award.edition]!,
    details: evolution[award.design]!,
  };
}
export type Charm = ReturnType<typeof describe>;

export function loadCollection(raw: string | null): Collection {
  if (raw === null) return { seed: Math.floor(Math.random() * 0xffffffff), awards: [] };
  const data: Collection = JSON.parse(raw);
  if (
    !Number.isInteger(data.seed) ||
    (data.equippedAt !== undefined && !Number.isSafeInteger(data.equippedAt)) ||
    !Array.isArray(data.awards) ||
    new Set(data.awards.map((a) => a.key)).size !== data.awards.length ||
    !data.awards.every(
      (a) =>
        isValidLocalDate(a.key + '-01') &&
        Number.isInteger(a.design) &&
        names[a.design] &&
        Number.isInteger(a.edition) &&
        editions[a.edition] &&
        typeof a.equipped === 'boolean' &&
        Array.isArray(a.days) &&
        a.days.length &&
        new Set(a.days).size === a.days.length &&
        a.days.every((d) => Number.isInteger(d) && isValidLocalDate(a.key + '-' + String(d).padStart(2, '0'))),
    )
  )
    throw new Error('Invalid charm collection');
  // A place that can't be read only means the charm finds its own.
  return { ...data, awards: data.awards.map(({ spot, ...a }) => (spot && Number.isInteger(spot.shelf) && spot.x >= 0 && spot.x <= 1 ? { ...a, spot: { shelf: spot.shelf, x: spot.x } } : a)) };
}

// Shuffle each set of 24 independently. Rotate the colour of each design once per set.
function draw(seed: number, index: number) {
  const round = Math.floor(index / names.length);
  let state = seed ^ Math.imul(round + 1, 0x9e3779b1);
  const deck = names.map((_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 4294967296) * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  const design = deck[index % deck.length]!;
  return { design, edition: ((seed >>> (design % 24)) + round) % editions.length };
}

export function reconcile(collection: Collection, dates: readonly string[], today: string): Collection {
  const months = new Map<string, Set<number>>();
  for (const date of dates) {
    if (date > today || !isValidLocalDate(date)) continue;
    const key = date.slice(0, 7);
    if (!months.has(key)) months.set(key, new Set());
    months.get(key)!.add(Number(date.slice(8)));
  }
  const awards = collection.awards.slice();
  const existing = new Map(awards.map((a, i) => [a.key, i]));
  let changed = false;
  for (const key of [...months.keys()].sort()) {
    const index = existing.get(key);
    const days = [...months.get(key)!].sort((a, b) => a - b);
    if (index === undefined) {
      awards.push({ key, days, ...draw(collection.seed, awards.length), equipped: false });
      changed = true;
    } else if (key === today.slice(0, 7)) {
      const old = awards[index]!;
      const merged = [...new Set([...old.days, ...days])].sort((a, b) => a - b);
      if (merged.length !== old.days.length) {
        awards[index] = { ...old, days: merged };
        changed = true;
      }
    }
  }
  return changed ? { ...collection, awards } : collection;
}

export function toggleCharm(collection: Collection, key: string): Collection {
  const selected = collection.awards.find((a) => a.key === key);
  if (!selected) return collection;
  // The same thing from another month takes over its place.
  const spot = collection.awards.find((a) => a !== selected && a.equipped && a.design === selected.design)?.spot ?? selected.spot;
  return {
    ...collection,
    equippedAt: Date.now(),
    awards: collection.awards.map((a) =>
      a === selected ? { ...a, equipped: !a.equipped, ...(spot ? { spot } : {}) } : a.design === selected.design ? { ...a, equipped: false } : a,
    ),
  };
}

/** Shelf charms put somewhere by hand. */
export function placeCharms(collection: Collection, spots: Readonly<Record<string, Spot>>): Collection {
  return { ...collection, equippedAt: Date.now(), awards: collection.awards.map((a) => (spots[a.key] ? { ...a, spot: spots[a.key] } : a)) };
}

// Preserve the original draw order across devices. Add any months written offline
// after the backed-up deck, and keep the most recently chosen outfit.
export function mergeCharms(local: Collection, remote: Collection): Collection {
  const incoming = new Map(local.awards.map((a) => [a.key, a]));
  const keys = new Set(remote.awards.map((a) => a.key));
  const newer = (local.equippedAt ?? 0) > (remote.equippedAt ?? 0) ? local : remote;
  const worn = new Set(newer.awards.filter((a) => a.equipped).map((a) => a.key));
  const spots = new Map(newer.awards.map((a) => [a.key, a.spot]));
  const slots = new Set<number>();
  const awards = remote.awards.map((a) => {
    const days = [...new Set([...a.days, ...(incoming.get(a.key)?.days ?? [])])].sort((a, b) => a - b);
    return { ...a, days };
  });
  for (const a of local.awards) if (!keys.has(a.key)) awards.push({ ...a, ...draw(remote.seed, awards.length) });
  for (const a of awards) {
    a.equipped = worn.has(a.key) && !slots.has(a.design);
    if (a.equipped) slots.add(a.design);
    const spot = spots.get(a.key) ?? a.spot;
    if (spot) a.spot = spot;
  }
  return { seed: remote.seed, awards, equippedAt: newer.equippedAt };
}

/**
 * Where this month's charm stands on `today`: days written of the month's, days still open to write (today counts
 * while it's unwritten), and the next form's day count (null once the last is reached), with how many more pages it
 * needs and whether there are still enough days left to reach it.
 */
export function charmProgress(item: Charm, today: string) {
  const day = today.slice(0, 7) === item.key ? Number(today.slice(8)) : item.goal + 1;
  const writtenToday = item.days.includes(day);
  const daysLeft = Math.max(0, item.goal - day + (writtenToday ? 0 : 1));
  const next = item.milestones.find((m) => m > item.progress) ?? null;
  const toNext = next === null ? 0 : next - item.progress;
  return { written: item.progress, goal: item.goal, daysLeft, next, toNext, reachable: next !== null && toNext <= daysLeft };
}

/**
 * What there is to say about a charm today, once, in our own words: what today's letter brought, what is coming and how many letters away it is, or (a past
 * month, or no longer within reach) what it became. `note` is the quieter line, when there is one.
 */
export function charmNews(item: Charm, today: string): { main: string; note: string | null } {
  const { next, toNext, reachable } = charmProgress(item, today);
  const here = item.details[item.stage]!;
  const wroteToday = today.slice(0, 7) === item.key && item.days.includes(Number(today.slice(8)));
  if (wroteToday && item.milestones[item.stage] === item.progress) return { main: here, note: item.progress === 1 ? 'with this month’s first letter' : `earned with ${item.progress} letters` };
  if (next !== null && reachable) return { main: `${item.details[item.stage + 1]!} ${toNext === 1 ? 'with your next letter' : `in ${toNext} letters`}`, note: null };
  return { main: here, note: item.stage === 4 ? 'complete' : `${item.progress} of ${item.goal} letters` };
}
