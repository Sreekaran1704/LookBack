/**
 * The on-phone models' files (ExecuTorch keeps each download in its own cache, by URL). Every model here is free to use
 * and runs on the phone; nothing a person writes, records or photographs is sent anywhere. Telemetry is off.
 */
import { File } from 'expo-file-system';
import { download, getResourceCachePath, models, setTelemetryEnabled } from 'react-native-executorch';

setTelemetryEnabled(false);

export const VOICE_MODEL = models.speechToText.WHISPER.SMALL.DEFAULT;
export const MEANING_MODEL = models.textEmbeddings.MULTI_QA_MPNET_BASE_DOT_V1.DEFAULT;

/** The files a model is made of, where they live once downloaded. */
function cachedFiles(model: unknown): File[] {
  const urls = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === 'string' && /^https?:\/\//.test(v)) urls.add(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(model);
  return [...urls].map((url) => {
    const path = getResourceCachePath(url);
    return new File(path.startsWith('file://') ? path : `file://${path}`);
  });
}

/** True when every file of the model is on the phone. */
export function isDownloaded(model: unknown): boolean {
  const files = cachedFiles(model);
  return files.length > 0 && files.every((f) => f.exists);
}

/** Downloads the model (only what's missing); progress 0–1. `signal` stops it (its partial bytes stay, see removeModel). */
export function fetchModel<T>(model: T, onProgress?: (progress: number) => void, signal?: AbortSignal): Promise<T> {
  return download(model, { onProgress, signal });
}

/**
 * Deletes the model's files from the phone, with what a stopped download left beside them (ExecuTorch keeps the bytes
 * of an interrupted download as `<file>.partial` and `<file>.chunk`, to resume later).
 */
export function removeModel(model: unknown): void {
  for (const file of cachedFiles(model)) {
    for (const f of [file, new File(`${file.uri}.partial`), new File(`${file.uri}.chunk`)]) {
      try {
        if (f.exists) f.delete();
      } catch {
        // Already gone.
      }
    }
  }
}
