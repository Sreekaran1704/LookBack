/**
 * Scan a page (feature 4, docs/plan-ai-features.md): turns what the OCR model read off a scanned paper page into the
 * words of a diary page. Pure, tested in __tests__/scanText.test.ts; the scanning and reading happen in ml/scan.ts.
 *
 * The model gives pieces of text with their corners in no promised order. They are put back in reading order (rows top
 * to bottom, pieces left to right within a row), page numbers and specks dropped, the lines of a paragraph joined
 * (a word split with a hyphen at a line's end is joined back), and a bigger gap between rows starts a new paragraph.
 * A line that was ended on purpose stays its own line: one ending a sentence (". ! ?"), or one stopping well short of
 * the page's widest line (a heading, a list, a short line of a poem).
 */

export interface ScanPoint {
  x: number;
  y: number;
}

export interface ScanPiece {
  text: string;
  confidence: number;
  quad: readonly [ScanPoint, ScanPoint, ScanPoint, ScanPoint];
}

/** Pieces read less surely than this are left out (they are usually smudges or margin doodles). */
export const MIN_CONFIDENCE = 0.5;
/** A gap between rows this many times the usual one starts a new paragraph. */
const PARAGRAPH_GAP = 1.7;
/** A line narrower than this share of the widest one ends where it does on purpose. */
const SHORT_LINE = 0.72;
/** A line this much taller than the usual one is a heading; a heading has at most this many words. */
const HEADING_TALLER = 1.25;
const HEADING_MAX_WORDS = 8;

interface Box {
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  centreY: number;
}

const EAST_ASIAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

/**
 * The reader knows Chinese too, so a scribble on an English page can come out as "圆". When the page (`context`, the
 * text itself by default) is mostly Latin letters those characters are dropped; a Chinese, Japanese or Korean page
 * keeps them.
 */
export function dropStrayScript(text: string, context = text): string {
  const eastAsian = context.match(EAST_ASIAN)?.length ?? 0;
  const latin = context.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return eastAsian && latin >= eastAsian ? text.replace(EAST_ASIAN, '') : text;
}

const boxOf = (piece: ScanPiece, page: string): Box => {
  const xs = piece.quad.map((p) => p.x);
  const ys = piece.quad.map((p) => p.y);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  return { text: dropStrayScript(piece.text, page).trim().replace(/\s+/g, ' '), left: Math.min(...xs), right: Math.max(...xs), top, bottom, centreY: (top + bottom) / 2 };
};

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/** Noise: a page number ("12", "- 3 -", "p. 4") or a piece with no letter or digit in it. */
export function isNoise(text: string): boolean {
  const t = text.trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return true;
  return /^[-–—(.\s]*(p\.?|page)?\s*\d{1,3}\s*[-–—).\s]*$/i.test(t);
}

/** The words of a scanned page, in reading order, paragraphs on their own lines. Empty when nothing was read. */
export function textFromScan(pieces: readonly ScanPiece[]): string {
  const kept = pieces.filter((p) => p.confidence >= MIN_CONFIDENCE && !isNoise(p.text));
  const page = kept.map((p) => p.text).join(' ');
  const boxes = kept
    .map((p) => boxOf(p, page))
    .filter((b) => b.text.length > 0 && !isNoise(b.text))
    .sort((a, b) => a.centreY - b.centreY);
  if (!boxes.length) return '';

  // Rows: a piece joins the row above when its middle lies within that row's height.
  const rows: Box[][] = [];
  for (const box of boxes) {
    const row = rows[rows.length - 1];
    const last = row?.[row.length - 1];
    if (row && last) {
      const top = Math.min(...row.map((b) => b.top));
      const bottom = Math.max(...row.map((b) => b.bottom));
      if (box.centreY >= top && box.centreY <= bottom) {
        row.push(box);
        continue;
      }
    }
    rows.push([box]);
  }
  const lines = rows.map((row) => {
    const sorted = [...row].sort((a, b) => a.left - b.left);
    return {
      text: sorted.map((b) => b.text).join(' '),
      centreY: median(row.map((b) => b.centreY)),
      left: Math.min(...row.map((b) => b.left)),
      right: Math.max(...row.map((b) => b.right)),
      height: Math.max(...row.map((b) => b.bottom)) - Math.min(...row.map((b) => b.top)),
    };
  });
  const usualHeight = median(lines.map((l) => l.height));
  const pageLeft = Math.min(...lines.map((l) => l.left));
  const widest = Math.max(...lines.map((l) => l.right - pageLeft));
  /** Whether the line ended where the writer meant it to (so the next starts a new line, not runs on). */
  const endedOnPurpose = (line: (typeof lines)[number]) =>
    /[.!?…]['"”’)]*$/u.test(line.text) || isHeading(line.text, line.height, usualHeight)
    || (widest > 0 && !/[-,]$/.test(line.text) && line.right - pageLeft < widest * SHORT_LINE);

  const gaps = lines.slice(1).map((line, i) => line.centreY - lines[i]!.centreY);
  const usual = median(gaps);
  const paragraphs: string[] = [];
  let current = '';
  lines.forEach((line, i) => {
    const breaks = i > 0 && usual > 0 && gaps[i - 1]! > usual * PARAGRAPH_GAP;
    if (breaks && current) {
      paragraphs.push(current);
      current = '';
    }
    const before = lines[i - 1];
    if (!current) current = line.text;
    else if (before && endedOnPurpose(before)) current = `${current}\n${line.text}`;
    else if (/\p{L}-$/u.test(current) && /^\p{Ll}/u.test(line.text)) current = current.slice(0, -1) + line.text;
    else current = `${current} ${line.text}`;
  });
  if (current) paragraphs.push(current);
  return paragraphs.join('\n');
}

/**
 * A heading keeps its own line even when it runs the page's width (the review's heading merged with the first
 * sentence): written bigger than the usual line, or a short line with no closing stop that is in capitals or Title Case.
 */
function isHeading(text: string, height: number, usualHeight: number): boolean {
  if (usualHeight > 0 && height >= usualHeight * HEADING_TALLER) return true;
  if (/[.!?…,;:-]['"”’)]*$/u.test(text)) return false;
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > HEADING_MAX_WORDS) return false;
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (letters.length >= 3 && letters === letters.toUpperCase()) return true;
  const long = words.filter((w) => /^\p{L}{4,}/u.test(w));
  return long.length > 0 && long.every((w) => /^\p{Lu}/u.test(w));
}

/** Puts scanned words into a page that may already have some: after them, on a new line. */
export function addScannedWords(existing: string, scanned: string): string {
  const before = existing.trimEnd();
  if (!scanned) return existing;
  return before ? `${before}\n${scanned}` : scanned;
}

/**
 * Whether a scan review's Keep can go: a choice with words (photo and text, text only) needs the page read and some
 * words in the box; photo only is always fine. (A review cleared the words with "Text only" chosen and Keep stayed on.)
 */
export function scanKeepReady(keep: 'both' | 'text' | 'photo', read: boolean, words: string): boolean {
  return keep === 'photo' || (read && words.trim().length > 0);
}
