/**
 * Search by meaning (feature 2), the pure part: what a page is "about" for the sentence model, how query and page
 * vectors are compared, which pages count as a hit, and how those join the word search. Tested in
 * __tests__/semanticSearch.test.ts; the model and the index live in ml/meaning.ts and data/meaningIndexRepository.ts.
 *
 * Scores are cosine similarity. The sentence model (multi-qa-mpnet) scores every diary page 0.25–0.45 against almost
 * any everyday query, so an absolute score says little ("my cat" 0.41 on a page with no cat, "filming a video" 0.50 on
 * the page about it). What tells them apart is whether a page **stands out** from the rest of your pages: measured on
 * the phone (14 pages, 2026-12-14), unrelated queries' best page sat 0.05–0.09 above the median page, real ones
 * 0.12–0.21. So a hit must be STAND_OUT above the median, clear a floor, and be near the best page.
 */
import { hashString } from './seeded';
import { excerpt, type SearchResult } from './search';

/** A hit must score at least this. */
export const MIN_SCORE = 0.4;
/** …and this much above the median page for the query. */
export const STAND_OUT = 0.11;
/** With fewer pages than this the median says little: a hit must score FEW_PAGES_SCORE instead. */
export const FEW_PAGES = 5;
export const FEW_PAGES_SCORE = 0.5;
/** …and be within this of the best page. */
export const NEAR_BEST = 0.08;
/** At most this many meaning hits are added. */
export const MAX_HITS = 5;
/** Pages with fewer words than this say too little to be found by meaning ("g" matched "good food" in the trial). */
export const MIN_WORDS = 3;

export interface MeaningPage {
  id: string;
  localDate: string;
  text: string;
  voiceText?: string | null;
  reply?: string | null;
  mentions?: readonly { name: string }[];
  photoPath: string | null;
  voicePath: string | null;
}

/** What the model reads for a page: its words, what was said on its tape, a note back to it, and who it was with. */
export function meaningText(page: MeaningPage): string {
  const parts = [page.text, page.voiceText ?? '', page.reply ?? ''].map((p) => p.trim()).filter(Boolean);
  const names = (page.mentions ?? []).map((m) => m.name).filter(Boolean);
  if (names.length) parts.push(`With ${names.join(', ')}.`);
  return parts.join('\n');
}

/** A page worth indexing (enough words). */
export const worthIndexing = (text: string) => text.split(/\s+/).filter(Boolean).length >= MIN_WORDS;

/** A short fingerprint of the text a vector was made from, so a changed page is read again. */
export const sourceKey = (text: string) => `${hashString(text).toString(36)}.${text.length}`;

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** The pages that mean what the query means, best first. Only `allowed` ids count (the year being searched). */
export function meaningHits(
  query: ArrayLike<number>,
  vectors: readonly { id: string; vector: ArrayLike<number> }[],
  allowed?: ReadonlySet<string>,
): { id: string; score: number }[] {
  const scored = vectors
    .filter((v) => !allowed || allowed.has(v.id))
    .map((v) => ({ id: v.id, score: cosine(query, v.vector) }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0]?.score ?? 0;
  const floor = scored.length < FEW_PAGES
    ? FEW_PAGES_SCORE
    : Math.max(MIN_SCORE, median(scored.map((s) => s.score)) + STAND_OUT);
  return scored.filter((s) => s.score >= floor && s.score >= best - NEAR_BEST).slice(0, MAX_HITS);
}

function median(sorted: readonly number[]): number {
  const mid = sorted.length / 2;
  return Number.isInteger(mid) ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[Math.floor(mid)]!;
}

/**
 * The search results: every word hit first (they're exact), then the meaning hits that aren't already there, marked
 * `feels`, in order of meaning.
 */
export function blendResults(words: readonly SearchResult[], hits: readonly { id: string }[], pages: ReadonlyMap<string, MeaningPage>): SearchResult[] {
  const seen = new Set(words.filter((w) => w.kind === 'entry').map((w) => w.id));
  const extra: SearchResult[] = [];
  for (const { id } of hits) {
    const page = pages.get(id);
    if (!page || seen.has(id)) continue;
    const source = [page.text, page.voiceText ?? ''].find((t) => t.trim()) ?? '';
    extra.push({
      kind: 'entry', id, localDate: page.localDate, ...excerpt(source.trim(), []),
      photo: !!page.photoPath, photoPath: page.photoPath, voice: !!page.voicePath, words: !!source.trim(), feels: true,
    });
  }
  return [...words, ...extra];
}
