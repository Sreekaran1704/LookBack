/**
 * Scan a page, on the phone (feature 4): Google's document scanner finds, crops and flattens the paper page, then
 * PP-OCRv6 (free, runs on the phone through ExecuTorch) reads it. The model (~22 MB) is downloaded once, the first time
 * a page is scanned; after that nothing leaves the phone. Turning what was read into words is pure, in lib/scanText.ts.
 */
import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import DocumentScanner, { ScanDocumentResponseStatus } from 'react-native-document-scanner-plugin';
import { createPaddleOcr, models, type cv } from 'react-native-executorch';
import { entriesRepository } from '../data';
import { MIN_CONFIDENCE, textFromScan } from '../lib/scanText';
import { fixSpelling, makeSpeller, type Speller } from '../lib/spellFix';
import { fetchModel } from './models';


const MODEL = models.ocr.PADDLE.PPOCRV6_SMALL.DEFAULT;
/** The scan is read at full sharpness up to this long side (small handwriting needs every pixel; ~48 MB at most). */
const READ_SIDE = 4000;

/** The words, and where on the page they were found (corners as shares of its sides, "x,y x,y …"). */
export interface ScanRead { words: string; marks: string[] }

export type ScanStep = { kind: 'downloading'; progress: number } | { kind: 'reading' };

async function pixels(uri: string): Promise<cv.ImageBuffer> {
  const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (!image) throw new Error('The scan could not be opened.');
  const scale = Math.min(1, READ_SIDE / Math.max(image.width(), image.height()));
  const width = Math.round(image.width() * scale);
  const height = Math.round(image.height() * scale);
  let source = image;
  if (scale < 1) {
    const surface = Skia.Surface.MakeOffscreen(width, height) ?? Skia.Surface.Make(width, height);
    if (!surface) throw new Error('The scan could not be read.');
    surface.getCanvas().drawImageRect(image, Skia.XYWHRect(0, 0, image.width(), image.height()), Skia.XYWHRect(0, 0, width, height), Skia.Paint());
    surface.flush();
    source = surface.makeImageSnapshot();
  }
  const data = source.readPixels(0, 0, { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
  if (!(data instanceof Uint8Array)) throw new Error('The scan could not be read.');
  return { data, width, height, format: 'rgba', layout: 'hwc' };
}

let speller: Promise<Speller> | null = null;

/**
 * The spelling repairer: the 40,000 most common English words and 100,000 word pairs with their counts
 * (assets/words/en.json, from SymSpell, MIT)
 * plus every word of your own diary and the friends you've mentioned, so your names and words are never "fixed".
 * Built once, the first time a page is scanned.
 */
function loadSpeller(): Promise<Speller> {
  speller ??= (async () => {
    const [{ default: data }, entries] = await Promise.all([import('../../assets/words/en.json'), entriesRepository.getAll()]);
    const own = entries.flatMap((e) => [e.text, ...(e.mentions ?? []).map((m) => m.name)]).join(' ').match(/\p{L}+/gu) ?? [];
    return makeSpeller(data, own);
  })().catch((error: unknown) => {
    speller = null;
    throw error;
  });
  return speller;
}

/** Opens Google's scanner; the cropped page's file, or null when the person backs out of it. */
export async function openScanner(): Promise<string | null> {
  const scan = await DocumentScanner.scanDocument({ maxNumDocuments: 1, croppedImageQuality: 90 });
  return scan.status === ScanDocumentResponseStatus.Cancel ? null : (scan.scannedImages?.[0] ?? null);
}

/** Reads a scanned page (downloading the reader the first time). */
export async function readScan(uri: string, onStep: (step: ScanStep) => void): Promise<ScanRead> {
  const spelling = loadSpeller();
  const local = await fetchModel(MODEL, (progress) => onStep({ kind: 'downloading', progress }));
  onStep({ kind: 'reading' });
  const ocr = await createPaddleOcr(local);
  try {
    const started = Date.now();
    const page = await pixels(uri);
    const pieces = await ocr.recognizeCharacters(page);
    const read = textFromScan(pieces);
    const readAt = Date.now();
    const fixed = fixSpelling(read, await spelling);
    console.log('SCAN', JSON.stringify({ readMs: readAt - started, spellMs: Date.now() - readAt, words: read.split(/\s+/).length }));
    return { words: fixed, marks: pieces.filter((p) => p.confidence >= MIN_CONFIDENCE).map((p) => p.quad.map((c) => `${(c.x / page.width).toFixed(4)},${(c.y / page.height).toFixed(4)}`).join(' ')) };
  } finally {
    ocr.dispose();
  }
}
