import { resolvePhotoUri } from '../data';
import type { ScanReviewState } from '../hooks/useScanPage';
import { generateSeedPhoto } from './seedPhotos';

const WORDS = 'Things to tell Amma\n\nThe jasmine by the gate finaly opened. The neighbour asked about her again.';
const STEPS: ScanReviewState['step'][] = [{ kind: 'downloading', progress: 0.4 }, { kind: 'reading' }, { kind: 'read', words: WORDS, marks: ['0.1,0.1 0.6,0.09 0.6,0.15 0.1,0.16', '0.1,0.3 0.9,0.28 0.9,0.35 0.1,0.37', '0.1,0.5 0.8,0.48 0.8,0.55 0.1,0.57'] }, { kind: 'read', words: '' }];

/** Every moment of a scan review, on a painted page: nothing is scanned or kept. */
export function pretendScan(at: number): ScanReviewState | null {
  const step = STEPS[at];
  const page = step && generateSeedPhoto('pretend-write', 3);
  return page ? { uri: resolvePhotoUri(page), step } : null;
}
