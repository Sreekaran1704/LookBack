import type { Entry } from '../data';
import { parseLocalDate, toLocalDate } from './dates';

export const SAMPLE_MEMORY_ID = 'anniversary-example';
export const SAMPLE_PHOTO: number = require('../../assets/sample/apartment.jpg');
export const SAMPLE_AUDIO: number = require('../../assets/sample/apartment.m4a');

export function sampleMemory(today: string): Entry {
  const { year, month, day } = parseLocalDate(today);
  const lastDay = new Date(year - 1, month, 0).getDate();
  const date = new Date(year - 1, month - 1, Math.min(day, lastDay), 12);
  return {
    id: SAMPLE_MEMORY_ID, localDate: toLocalDate(date),
    text: 'Packed the blue mug last. Even our voices sounded different in the empty apartment.',
    photoPath: null, voicePath: null, voiceTitle: 'The empty apartment', voiceMs: 6110, voiceWave: null,
    createdAt: date.toISOString(), updatedAt: date.toISOString(),
    objectType: null, tapePattern: null, sticker: null, stickerColor: null, tapeColor: null,
    reply: null, repliedAt: null,
  };
}
