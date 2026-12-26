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
/** Names as they are said: "Sam", "Sam and Noor", "Sam, Noor and Ravi". */
export function namesTogether(names: readonly string[]): string {
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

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

/** The "@na" being typed at the end of the words (what follows the last @, no spaces), or null. */
export function typingMention(text: string): { start: number; query: string } | null {
  const m = /(^|\s)@([^\s@]{0,24})$/u.exec(text);
  if (!m) return null;
  return { start: m.index + (m[1] ?? '').length, query: m[2] ?? '' };
}

/** Friends whose name (or any word of it) starts with what's typed after the @, not already mentioned; at most 5. */
export function mentionSuggestions<T extends Mention>(friends: readonly T[], query: string, mentioned: readonly Mention[]): T[] {
  const q = query.trim().toLocaleLowerCase();
  const taken = new Set(mentioned.map((m) => m.id));
  return friends
    .filter((f) => !taken.has(f.id))
    .filter((f) => !q || f.name.toLocaleLowerCase().split(/\s+/u).some((w) => w.startsWith(q)) || f.name.toLocaleLowerCase().startsWith(q))
    .slice(0, 5);
}

/** The words with the "@na" being typed swapped for the friend's name and a space, ready to keep writing. */
export function completeMention(text: string, start: number, name: string): string {
  return `${text.slice(0, start)}${name} `;
}

/**
 * Friends written out in full after an @ and finished with a space or a stop ("@Anitha "), so they can be added
 * without picking: each found friend once, and the text with those @s taken off ("Anitha ").
 */
export function finishedMentions<T extends Mention>(text: string, friends: readonly T[]): { text: string; found: T[] } {
  let out = text;
  const found: T[] = [];
  // Longest names first, so "@Anitha Rao" wins over "@Anitha".
  for (const f of [...friends].sort((a, b) => b.name.length - a.name.length)) {
    const name = f.name.trim();
    if (!name) continue;
    const re = new RegExp(`(^|\\s)@(${name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')})(?=[\\s.,!?;:])`, 'giu');
    if (!re.test(out)) continue;
    out = out.replace(re, (_all, lead: string, typed: string) => `${lead}${typed}`);
    found.push(f);
  }
  return { text: out, found };
}
