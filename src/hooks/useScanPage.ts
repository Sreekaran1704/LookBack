import { useRef, useState } from 'react';
import { Alert } from 'react-native';
import { overOurApp } from '../device/away';
import { openScanner, readScan } from '../ml/scan';

/** What a scan review is showing: the page, and how far reading it has got. */
export interface ScanReviewState {
  uri: string;
  /** Downloading the page reader (0–1), reading, or done. */
  step: { kind: 'downloading'; progress: number } | { kind: 'reading' } | { kind: 'read'; words: string };
}

/** How a scanned page is kept. */
export type ScanKeep = 'both' | 'text' | 'photo';

export interface ScanReviewProps {
  state: ScanReviewState | null;
  onKeep: (keep: ScanKeep, words: string) => void;
  onCancel: () => void;
}

/**
 * Scan a paper page (feature 4), the same on today's page and on a letter to future you. Google's document scanner
 * crops and flattens it, then the scan review (`ScanReview`, given `review`) opens at once: the whole page while the
 * reader reads it on the phone, then the words to check, and how to keep it (photo and text, text only, photo only).
 * Nothing is added to the page until Keep; Cancel drops the scan.
 */
export function useScanPage({ onKeep }: { onKeep: (kept: { photo: string | null; words: string }) => void }) {
  const [state, setState] = useState<ScanReviewState | null>(null);
  const [scanning, setScanning] = useState(false);
  /** The scan being reviewed: a reading that finishes after Cancel (or a newer scan) is ignored. */
  const current = useRef(0);

  async function scan() {
    if (scanning) return;
    setScanning(true);
    const id = ++current.current;
    try {
      const uri = await overOurApp(openScanner);
      if (!uri) return;
      setState({ uri, step: { kind: 'reading' } });
      let shown = -1;
      const words = await readScan(uri, (step) => {
        if (current.current !== id) return;
        if (step.kind === 'reading') setState({ uri, step });
        else if (Math.floor(step.progress * 10) !== shown) {
          shown = Math.floor(step.progress * 10);
          setState({ uri, step: { kind: 'downloading', progress: shown / 10 } });
        }
      }).catch(() => {
        if (current.current === id) Alert.alert('Couldn’t read the words', 'Check your connection the first time (the page reader is downloaded once). The scan can still be kept as a photo.');
        return '';
      });
      if (current.current === id) setState({ uri, step: { kind: 'read', words } });
    } catch {
      Alert.alert('Couldn’t scan the page', 'Try again in a moment.');
    } finally {
      setScanning(false);
    }
  }

  const review: ScanReviewProps = {
    state,
    onKeep: (keep, words) => {
      if (!state) return;
      current.current += 1;
      onKeep({ photo: keep === 'text' ? null : state.uri, words: keep === 'photo' ? '' : words.trim() });
      setState(null);
    },
    onCancel: () => {
      current.current += 1;
      setState(null);
    },
  };
  return { scan, scanning, review };
}
