/** A message found by the chat search: who it's with, a short piece around the match, and where the match sits in it. */
export interface MessageMatch {
  id: string;
  personId: string;
  name: string;
  at: string;
  mine: boolean;
  excerpt: string;
  ranges: [number, number][];
}

/** How much of a message shows around what was found. */
export const EXCERPT_CHARS = 70;
/** Fewer letters than this find too much to be useful. */
export const MIN_QUERY = 2;
export const MAX_MESSAGES = 30;

/** Lower case, accents taken off, the same length as the text (so a range maps back). */
function fold(text: string): string {
  return [...text].map((ch) => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().slice(0, 1) || ch).join('');
}

/**
 * Text messages holding every typed word (any order, accents and case ignored), newest first, at most `MAX_MESSAGES`.
 * Each comes with a piece of the message around its first match ("…" where it was cut) and the matches' ranges in
 * that piece, for the highlighter.
 */
export function searchMessages(
  query: string,
  messages: readonly { id: string; personId: string; mine: boolean; body: string; at: string }[],
  nameOf: (personId: string) => string,
): MessageMatch[] {
  const words = fold(query.trim()).split(/\s+/).filter(Boolean);
  if (!words.length || query.trim().length < MIN_QUERY) return [];
  const found: MessageMatch[] = [];
  for (const m of messages) {
    const text = m.body.replace(/\s+/g, ' ').trim();
    const folded = fold(text);
    const at = words.map((w) => folded.indexOf(w));
    if (at.some((i) => i < 0)) continue;
    const first = Math.min(...at);
    const start = first > EXCERPT_CHARS / 3 ? text.lastIndexOf(' ', first - Math.floor(EXCERPT_CHARS / 4)) + 1 : 0;
    const end = Math.min(text.length, start + EXCERPT_CHARS);
    const lead = start > 0 ? '…' : '';
    const excerpt = lead + text.slice(start, end) + (end < text.length ? '…' : '');
    const ranges = words
      .map((w, i): [number, number] => [at[i]! - start + lead.length, at[i]! - start + lead.length + w.length])
      .filter(([a, b]) => a >= lead.length && b <= lead.length + (end - start))
      .sort((a, b) => a[0] - b[0]);
    found.push({ id: m.id, personId: m.personId, name: nameOf(m.personId), at: m.at, mine: m.mine, excerpt, ranges });
  }
  return found.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, MAX_MESSAGES);
}
