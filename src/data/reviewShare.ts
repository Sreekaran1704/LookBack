import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { overOurApp } from '../device/away';

const CACHE_AGE_MS = 24 * 60 * 60 * 1000;

export async function shareReviewPng(bytes: Uint8Array): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Image sharing is unavailable on this device.');
  const folder = new Directory(Paths.cache, 'year-review');
  folder.create({ intermediates: true, idempotent: true });
  // Give the receiving app time to read the export before removing old copies.
  for (const file of folder.list()) {
    if (file instanceof File && (file.modificationTime ?? Date.now()) < Date.now() - CACHE_AGE_MS) file.delete();
  }
  const file = new File(folder, `Lettersplus-${Crypto.randomUUID()}.png`);
  file.create();
  file.write(bytes);
  await overOurApp(() => Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png' }));
}
