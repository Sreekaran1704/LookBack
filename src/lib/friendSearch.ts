/** A friend found by a search, with where the typed letters sit in their name (for the highlighter). */
export interface FriendMatch<T> {
  item: T;
  ranges: [number, number][];
}

/** Lower case, accents taken off, so "anita" finds "Anitá". Keeps the string's length, so ranges map back. */
function fold(text: string): string {
  return [...text].map((ch) => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().slice(0, 1) || ch).join('');
}

/**
 * Friends whose name holds every typed word, best first: a name that starts with the query, then one with a word that
 * starts with it, then any other match; within each, by name. An empty query keeps everyone (by name).
 */
export function searchFriends<T extends { name: string }>(query: string, people: readonly T[]): FriendMatch<T>[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const byName = (a: { item: T }, b: { item: T }) => a.item.name.localeCompare(b.item.name);
  if (words.length === 0) return people.map((item) => ({ item, ranges: [] as [number, number][] })).sort(byName);
  const found: (FriendMatch<T> & { rank: number })[] = [];
  for (const item of people) {
    const name = fold(item.name);
    const ranges: [number, number][] = [];
    let rank = 0;
    let ok = true;
    for (const word of words) {
      // Prefer the word where a name's word begins ("an" in "Sri Anitha" is Anitha, not the "an" inside another word).
      const starts = [...name.matchAll(/(^|\s)(\S)/g)].map((m) => (m.index ?? 0) + (m[1] ?? '').length);
      const atStart = starts.find((s) => name.startsWith(word, s));
      const at = atStart ?? name.indexOf(word);
      if (at < 0) { ok = false; break; }
      ranges.push([at, at + word.length]);
      rank = Math.max(rank, at === 0 ? 0 : atStart !== undefined ? 1 : 2);
    }
    if (ok) found.push({ item, ranges: ranges.sort((a, b) => a[0] - b[0]), rank });
  }
  return found.sort((a, b) => a.rank - b.rank || byName(a, b)).map(({ item, ranges }) => ({ item, ranges }));
}
