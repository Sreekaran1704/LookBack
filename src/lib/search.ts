import { isValidLocalDate, type LocalDate } from './dates';
import { monthName } from './yearSpread';

type Range = [number, number];
export interface SearchResult {
  kind: 'entry' | 'letter';
  id: string;
  localDate: LocalDate;
  snippet: string;
  ranges: Range[];
  photo: boolean;
  /** The page's photo (relative path) for a thumbnail, or null. */
  photoPath: string | null;
  voice: boolean;
  /** The page has written words (with or without a photo or voice). */
  words: boolean;
  person?: string;
  /** Found by what the page means, not its words (search by meaning, lib/semanticSearch.ts). */
  feels?: boolean;
}

export type SearchFilter = 'all' | 'words' | 'photos' | 'voice' | 'friends';

/**
 * Whether a result belongs under a filter. Words means "has words": a page with words and a photo shows under Words
 * and under Photos (it used to need no photo and no voice, so a matching written page with a photo hid from Words).
 */
export function matchesFilter(filter: SearchFilter, r: SearchResult): boolean {
  if (filter === 'photos') return r.photo;
  if (filter === 'voice') return r.voice;
  if (filter === 'friends') return !!r.person;
  if (filter === 'words') return r.words;
  return true;
}
type Media = { id: string; photoPath: string | null; voicePath: string | null; voiceTitle?: string | null; voiceText?: string | null };
type Sources = {
  entries: readonly (Media & { localDate: LocalDate; text: string; reply: string | null })[];
  letters: readonly (Media & { memoryDate: string; body: string; senderName: string })[];
  people: readonly { id: string; name: string }[];
  given?: readonly { entryId: string; personId: string }[];
};

const withoutAccents = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '');

export function normalize(value: string): string {
  return withoutAccents(value).toLowerCase().replace(/\s+/g, ' ').trim();
}

const months = Array.from({ length: 12 }, (_, index) => normalize(monthName(index + 1)));

/** Map normalized UTF-16 offsets back to the original string, including decomposed accents. */
function indexed(text: string) {
  const offsets: Range[] = [];
  let normalized = '';
  for (const match of text.matchAll(/\s+|\P{M}\p{M}*|\p{M}+/gu)) {
    const chunk = /^\s/u.test(match[0]) ? ' ' : withoutAccents(match[0]);
    normalized += chunk;
    for (let i = 0; i < chunk.length; i++) offsets.push([match.index, match.index + match[0].length]);
  }
  return { normalized: normalized.toLowerCase(), offsets };
}

export function excerpt(original: string, words: readonly string[]) {
  // Line breaks read as spaces in a one-glance snippet. Each whitespace character becomes one space, so offsets hold.
  const text = original.replace(/\s/g, ' ');
  const { normalized, offsets } = indexed(text);
  const hits: Range[] = [];
  for (const word of words) {
    for (let index = normalized.indexOf(word); index >= 0; index = normalized.indexOf(word, index + word.length)) {
      const start = offsets[index];
      const end = offsets[index + word.length - 1];
      if (start && end) hits.push([start[0], end[1]]);
    }
  }
  const ranges: Range[] = [];
  for (const hit of hits.sort((a, b) => a[0] - b[0])) {
    const last = ranges[ranges.length - 1];
    if (last && hit[0] <= last[1]) last[1] = Math.max(last[1], hit[1]);
    else ranges.push(hit);
  }
  const first = ranges[0]?.[0] ?? 0;
  let start = Math.max(0, Math.min(first - 20, text.length - 80));
  let end = Math.min(text.length, Math.max(start + 80, ranges[0]?.[1] ?? 0));
  // Keep emoji intact at the snippet edges.
  if (/[\uDC00-\uDFFF]/.test(text.charAt(start))) start--;
  if (/[\uDC00-\uDFFF]/.test(text.charAt(end))) end++;
  const prefix = start > 0 ? '…' : '';
  return {
    snippet: prefix + text.slice(start, end) + (end < text.length ? '…' : ''),
    ranges: ranges.filter(([from, to]) => from < end && to > start)
      .map(([from, to]): Range => [Math.max(from, start) - start + prefix.length, Math.min(to, end) - start + prefix.length]),
  };
}

export function searchPages(query: string, { entries, letters, people, given = [] }: Sources): SearchResult[] {
  const phrase = normalize(query);
  if (!phrase) return [];
  const tokens = phrase.split(' ');
  const dateFilters = tokens.filter((word) => months.includes(word) || /^\d{4}$/.test(word));
  const words = tokens.filter((word) => !dateFilters.includes(word));
  const names = new Map(people.filter((person) => normalize(person.name) === phrase).map((person) => [person.id, person.name]));
  const givenNames = new Map(given.flatMap(({ entryId, personId }) => {
    const name = names.get(personId);
    return name ? [[entryId, name] as const] : [];
  }));
  const results: SearchResult[] = [];

  function add(kind: SearchResult['kind'], page: Media, localDate: LocalDate, fields: string[], written: boolean, person?: string, matchedGift = false) {
    if (!isValidLocalDate(localDate)) return;
    const dateMatches = dateFilters.every((word) => word === localDate.slice(0, 4) || word === months[Number(localDate.slice(5, 7)) - 1]);
    if (!dateMatches && !matchedGift) return;
    const normalized = fields.map(normalize);
    if (!matchedGift && !words.every((word) => normalized.some((field) => field.includes(word)))) return;
    const firstMatchedField = normalized.findIndex((field) => words.some((word) => field.includes(word)));
    const source = fields[firstMatchedField] ?? fields.find((field) => field.trim()) ?? (page.photoPath ? 'A photo you kept' : page.voicePath ? 'A voice note you kept' : 'A page you kept');
    results.push({
      kind, id: page.id, localDate, photo: Boolean(page.photoPath), photoPath: page.photoPath, voice: Boolean(page.voicePath), words: written, person,
      ...excerpt(source.trim(), words),
    });
  }

  for (const entry of entries) {
    const givenTo = givenNames.get(entry.id);
    add('entry', entry, entry.localDate, [entry.text, entry.reply ?? '', entry.voiceTitle ?? '', entry.voiceText ?? ''], !!(entry.text.trim() || entry.reply?.trim() || entry.voiceText?.trim()), givenTo, givenTo !== undefined);
  }
  for (const letter of letters) {
    add('letter', letter, letter.memoryDate, [letter.body, letter.voiceTitle ?? '', letter.senderName], !!letter.body.trim(), letter.senderName);
  }
  return results.sort((a, b) => b.localDate.localeCompare(a.localDate));
}
