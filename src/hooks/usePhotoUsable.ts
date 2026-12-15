import { useState } from 'react';
import { photoExists } from '../data';

/** Photos that turned out not to decode this run (Nov 20's: the file is there but unreadable). */
const broken = new Set<string>();

/**
 * Whether a memory's photo can be drawn: the file is on the phone, not empty, and hasn't failed to decode. Pass
 * `fail` to the image's onError: the memory is then drawn as if it had no photo (a voice memory shows its cassette),
 * here and everywhere else it appears afterwards, never a "Tap to retry photo" box.
 */
export function usePhotoUsable(path: string | null | undefined) {
  const [, setFailed] = useState(0);
  const usable = !!path && !broken.has(path) && photoExists(path);
  const fail = () => {
    if (!path) return;
    broken.add(path);
    setFailed((n) => n + 1);
  };
  return { usable, fail };
}
