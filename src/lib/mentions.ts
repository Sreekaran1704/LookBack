/**
 * Friends mentioned on a page ("with Anitha and Ravi"). Kept on the entry as their id and name, so the name still
 * reads right if they're removed later. Pure (no React Native), tested in __tests__/mentions.test.ts.
 */
export interface Mention {
  id: string;
  name: string;
}

/** The most friends one page can mention. */
export const MAX_MENTIONS = 8;

/** Mentions as stored (JSON), or null for none. */
export function encodeMentions(list: readonly Mention[] | null | undefined): string | null {
  return list && list.length ? JSON.stringify(list.slice(0, MAX_MENTIONS).map(({ id, name }) => ({ id, name }))) : null;
}

/** Mentions read back from storage or a backup: anything malformed is dropped, duplicates kept once. */
export function parseMentions(raw: unknown): Mention[] {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: Mention[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const { id, name } = item as { id?: unknown; name?: unknown };
    if (typeof id !== 'string' || !id || typeof name !== 'string' || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: name.trim() || 'a friend' });
    if (out.length === MAX_MENTIONS) break;
  }
  return out;
}

/** "with Anitha", "with Anitha and Ravi", "with Anitha, Ravi and Sam", "with Anitha, Ravi and 3 more"; '' for none. */
export function mentionLine(list: readonly Mention[]): string {
  const names = list.map((m) => m.name);
  if (names.length === 0) return '';
  if (names.length === 1) return `with ${names[0]}`;
  if (names.length <= 3) return `with ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `with ${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

/** Adds or takes away one friend. */
export function toggleMention(list: readonly Mention[], person: Mention): Mention[] {
  if (list.some((m) => m.id === person.id)) return list.filter((m) => m.id !== person.id);
  return list.length >= MAX_MENTIONS ? [...list] : [...list, { id: person.id, name: person.name }];
}
