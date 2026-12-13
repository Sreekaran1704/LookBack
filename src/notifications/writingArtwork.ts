import { Directory, File, Paths } from 'expo-file-system';
import { encodePortrait, portraitFor } from '../lib/portrait';
import type { Profile } from '../data';
import type { WritingExpression } from './writingPlanner';

const FOLDER = 'writing-portraits';

export function writingPortrait(profile: Profile) {
  return portraitFor(profile.portrait, profile.name);
}

export function writingPortraitFile(portrait: ReturnType<typeof writingPortrait>, face: WritingExpression) {
  return new File(Paths.document, FOLDER, `${encodePortrait(portrait)}-${face}.png`);
}

export async function saveWritingPortrait(file: File, png: string) {
  new Directory(Paths.document, FOLDER).create({ idempotent: true, intermediates: true });
  await file.write(png, { encoding: 'base64' });
}

export function pruneWritingPortraits(portrait: ReturnType<typeof writingPortrait>) {
  const prefix = `${encodePortrait(portrait)}-`;
  const folder = new Directory(Paths.document, FOLDER);
  for (const file of folder.list()) {
    if (file instanceof File && !file.name.startsWith(prefix)) file.delete();
  }
}
