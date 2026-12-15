/**
 * Spelling repair for scanned pages (feature 4): handwriting read by OCR comes out with near misses ("tegethert",
 * "moltple") and with wrong real words ("placing sore billboards"). Pure, tested in __tests__/spellFix.test.ts.
 *
 * It is a noisy-channel spell checker:
 *  - **Candidates.** For each word, the real words within a letter edit or two (Damerau-Levenshtein: a swap of two
 *    neighbouring letters is one edit). One edit away is found through SymSpell's delete index (every known word filed
 *    under itself with one letter deleted); two edits away by checking the known words of about the same length.
 *  - **Channel.** How likely the reader was to produce what it read from each candidate: a word it knows is most likely
 *    right, one edit is likelier than two.
 *  - **Language.** How likely each candidate is next to its neighbours: a bigram model from word-pair counts, with
 *    "stupid backoff" to the single-word count when a pair is unknown.
 *  - **Choice.** For each run of words (broken at sentence ends, line breaks, numbers and names), the most likely
 *    sequence of candidates under channel × language, found with the Viterbi algorithm.
 *
 * Never touched: abbreviations and names in capitals (DiD, CI), numbers, unknown words with no candidate near them,
 * and words of your own diary (added as known words, so "Anitha" stays Anitha).
 */

/** The packed word data in assets/words/en.json (see its `source`). */
export interface WordData {
  /** Most common first, space separated. */
  words: string;
  /** round(10·ln(count)) per word, base 36, space separated. */
  counts: string;
  /** "first.second.count" per pair, words as base-36 indexes, count as above. */
  pairs: string;
}

export interface Speller {
  id: Map<string, number>;
  words: string[];
  /** ln(count) per word id. */
  logCount: Float64Array;
  /** ln of all words' counts together. */
  logTotal: number;
  /** ln(count) of each known pair, keyed by pairKey. */
  pairs: Map<number, number>;
  /** Known words reached from each word with one letter deleted. */
  deletes: Map<string, string[]>;
  /** Known words by length, with each word's set of letters a–z as bits (a quick filter for the two-edit search). */
  byLength: Map<number, { words: string[]; letters: number[] }>;
}

/** Unknown words shorter than this are left alone: too many real words are one letter apart. */
export const MIN_LENGTH = 4;
/** Known words shorter than this are never swapped for another real word. */
const MIN_SWAP_LENGTH = 3;
/** Unknown words up to this long may be one edit off; longer ones two. */
const ONE_EDIT_UP_TO = 5;
/** Channel, as ln(probability): reading a known word as itself, a real word misread as another, one and two edits. */
const KEEP = 0;
// A real word is rarely misread as another real word: only strong context (e.g. "you rave multiple") may swap it.
const SWAP_REAL_WORD = Math.log(0.0001);
const ONE_EDIT = Math.log(0.1);
const TWO_EDITS = Math.log(0.01);
/** Stupid backoff: an unseen pair counts this much of the second word's own chance. */
const BACKOFF = Math.log(0.4);
/** Cache model: a word already read correctly elsewhere on the page is this much likelier (pages repeat their words). */
const ON_THE_PAGE = Math.log(20);
/** Candidates kept per word (nearest first, then most common). */
const MAX_CANDIDATES = 8;

const pairKey = (a: number, b: number) => a * 131_072 + b;

/** The letters a–z a word uses, as bits. One edit changes at most two of them, so two edits at most four. */
function letterBits(word: string): number {
  let bits = 0;
  for (let i = 0; i < word.length; i++) {
    const c = word.charCodeAt(i) - 97;
    if (c >= 0 && c < 26) bits |= 1 << c;
  }
  return bits;
}

function bitCount(n: number): number {
  let count = 0;
  for (let v = n; v; v &= v - 1) count++;
  return count;
}

function oneDeletes(word: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; i++) out.push(word.slice(0, i) + word.slice(i + 1));
  return out;
}

/** Builds the speller from the packed data; `extra` are words of your own, counted as fairly common words. */
export function makeSpeller(data: WordData, extra: readonly string[] = []): Speller {
  const words = data.words.split(' ');
  const counts = data.counts.split(' ').map((c) => parseInt(c, 36) / 10);
  const id = new Map<string, number>();
  words.forEach((w, i) => id.set(w, i));
  // Your own words count like the 2000th most common word: known and liked, but not above "the".
  const own = counts[Math.min(2000, counts.length - 1)] ?? 0;
  for (const raw of extra) {
    const w = raw.toLowerCase();
    if (!/^\p{L}+$/u.test(w) || id.has(w)) continue;
    id.set(w, words.length);
    words.push(w);
    counts.push(own);
  }
  const logCount = Float64Array.from(counts);
  const peak = Math.max(...counts);
  const logTotal = peak + Math.log(counts.reduce((sum, c) => sum + Math.exp(c - peak), 0));

  const pairs = new Map<number, number>();
  for (const pair of data.pairs.split(' ')) {
    const [a, b, c] = pair.split('.');
    if (a && b && c) pairs.set(pairKey(parseInt(a, 36), parseInt(b, 36)), parseInt(c, 36) / 10);
  }

  const deletes = new Map<string, string[]>();
  const byLength = new Map<number, { words: string[]; letters: number[] }>();
  for (const word of words) {
    let same = byLength.get(word.length);
    if (!same) byLength.set(word.length, (same = { words: [], letters: [] }));
    same.words.push(word);
    same.letters.push(letterBits(word));
    if (word.length < MIN_SWAP_LENGTH) continue;
    for (const d of new Set(oneDeletes(word))) {
      const list = deletes.get(d);
      if (list) list.push(word);
      else deletes.set(d, [word]);
    }
  }
  return { id, words, logCount, logTotal, pairs, deletes, byLength };
}

/** Damerau-Levenshtein distance (optimal string alignment), stopping early once it is past `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) rows[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = rows[i]![0]!;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2]![j - 2]! + 1);
      rows[i]![j] = v;
      best = Math.min(best, v);
    }
    if (best > max) return max + 1;
  }
  return rows[a.length]![b.length]!;
}

interface Candidate {
  word: string;
  /** The channel: ln(chance of reading the written word when this one was meant). */
  channel: number;
}

const remembered = new WeakMap<Speller, Map<string, Candidate[]>>();

/** The words a (lower-case) word may have been, with their channel scores; empty when it should be left alone. */
export function candidatesFor(word: string, speller: Speller): Candidate[] {
  let cache = remembered.get(speller);
  if (!cache) remembered.set(speller, (cache = new Map()));
  let out = cache.get(word);
  if (!out) cache.set(word, (out = findCandidates(word, speller)));
  return out;
}

function findCandidates(word: string, speller: Speller): Candidate[] {
  const known = speller.id.has(word);
  if (known && word.length < MIN_SWAP_LENGTH) return [{ word, channel: KEEP }];
  if (!known && word.length < MIN_LENGTH) return [];
  const max = known || word.length <= ONE_EDIT_UP_TO ? 1 : 2;
  const found = new Map<string, number>();
  if (known) found.set(word, 0);
  // One edit: the delete index (meets every insertion, deletion and substitution).
  for (const probe of [word, ...oneDeletes(word)]) {
    if (probe !== word && speller.id.has(probe) && probe.length >= MIN_SWAP_LENGTH) found.set(probe, 1);
    for (const w of speller.deletes.get(probe) ?? []) if (!found.has(w)) found.set(w, editDistance(word, w, max));
  }
  // Two edits: the known words of about the same length.
  if (max === 2) {
    const bits = letterBits(word);
    for (let len = word.length - 2; len <= word.length + 2; len++) {
      const same = speller.byLength.get(len);
      if (!same) continue;
      for (let k = 0; k < same.words.length; k++) {
        if (bitCount(bits ^ same.letters[k]!) > 4) continue;
        const w = same.words[k]!;
        if (found.has(w)) continue;
        const d = editDistance(word, w, 2);
        if (d <= 2) found.set(w, d);
      }
    }
  }
  const rank = (w: string) => speller.id.get(w) ?? Infinity;
  return [...found]
    .filter(([w, d]) => d <= max && (w === word || w.length >= MIN_SWAP_LENGTH))
    .sort((a, b) => a[1] - b[1] || rank(a[0]) - rank(b[0]))
    .slice(0, MAX_CANDIDATES)
    .map(([w, d]) => ({
      word: w,
      channel: d === 0 ? KEEP : known ? SWAP_REAL_WORD : d === 1 ? ONE_EDIT : TWO_EDITS,
    }));
}

/** ln P(word) on its own. */
const unigram = (s: Speller, w: number) => s.logCount[w]! - s.logTotal;

/** ln P(word | the word before), with stupid backoff. */
function bigram(s: Speller, before: number | null, w: number): number {
  if (before === null) return unigram(s, w);
  const pair = s.pairs.get(pairKey(before, w));
  return pair !== undefined ? pair - s.logCount[before]! : BACKOFF + unigram(s, w);
}

/**
 * The most likely words for a run of read words (Viterbi over channel × bigram), with words already on the page
 * (`page`) a little likelier.
 */
export function bestSequence(read: readonly string[], speller: Speller, page: ReadonlySet<string> = new Set()): string[] {
  // A word of the page within reach always stays in the running, even past the nearest-and-commonest few.
  const options = read.map((w) => {
    const found = candidatesFor(w, speller);
    if (speller.id.has(w) || !found.length) return found;
    const max = w.length <= ONE_EDIT_UP_TO ? 1 : 2;
    const extra = [...page]
      .filter((p) => !found.some((c) => c.word === p))
      .map((p) => ({ word: p, d: editDistance(w, p, max) }))
      .filter((c) => c.d <= max)
      .map((c) => ({ word: c.word, channel: c.d === 1 ? ONE_EDIT : TWO_EDITS }));
    return [...found, ...extra];
  });
  type Cell = { score: number; from: number };
  const table: Cell[][] = [];
  options.forEach((candidates, i) => {
    table.push(candidates.map((c) => {
      const w = speller.id.get(c.word)!;
      const cached = page.has(c.word) ? ON_THE_PAGE : 0;
      if (i === 0) return { score: c.channel + cached + bigram(speller, null, w), from: -1 };
      let best = { score: -Infinity, from: 0 };
      options[i - 1]!.forEach((prev, j) => {
        const score = table[i - 1]![j]!.score + bigram(speller, speller.id.get(prev.word)!, w);
        if (score > best.score) best = { score, from: j };
      });
      return { score: best.score + c.channel + (page.has(c.word) ? ON_THE_PAGE : 0), from: best.from };
    }));
  });
  const out: string[] = [];
  let at = table[table.length - 1]!.reduce((best, cell, j, row) => (cell.score > row[best]!.score ? j : best), 0);
  for (let i = table.length - 1; i >= 0; i--) {
    out.unshift(options[i]![at]!.word);
    at = table[i]![at]!.from;
  }
  return out;
}

/**
 * Repairs the words of a text, keeping its punctuation, spacing and line breaks. A word is only touched when it is all
 * lower case or capitalised at its first letter only (that capital is kept).
 */
export function fixSpelling(text: string, speller: Speller): string {
  const parts = text.split(/(\p{L}+)/u); // odd indexes are words
  const fixed = [...parts];
  // The page's own words that are real words (read right): its cache.
  const page = new Set(parts.filter((p, i) => i % 2 === 1 && p.length >= MIN_LENGTH).map((p) => p.toLowerCase()).filter((p) => speller.id.has(p)));
  let run: number[] = [];
  const flush = () => {
    if (run.length) {
      const best = bestSequence(run.map((i) => parts[i]!.toLowerCase()), speller, page);
      run.forEach((i, k) => {
        const was = parts[i]!;
        const now = best[k]!;
        fixed[i] = was[0] !== was[0]!.toLowerCase() ? now[0]!.toUpperCase() + now.slice(1) : now;
      });
    }
    run = [];
  };
  parts.forEach((part, i) => {
    if (i % 2 === 0) {
      // Between words: a sentence end, a line break or a number starts a new run.
      if (/[.!?\n\d]/.test(part)) flush();
      return;
    }
    const lower = part.toLowerCase();
    const plain = part.slice(1) === lower.slice(1);
    if (plain && candidatesFor(lower, speller).length) run.push(i);
    else flush(); // DiD, CI, or a word too far from any real word: kept, and it breaks the run
  });
  flush();
  return fixed.join('');
}
