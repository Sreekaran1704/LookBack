import type { ReceivedLetter } from '../data/sharingRepository';
import type { Dated, LocalDate } from './dates';

export function lettersForDate(date: LocalDate, letters: readonly ReceivedLetter[]): ReceivedLetter[] {
  return letters.filter((letter) => letter.memoryDate === date);
}

export function sameDayPairs(entries: readonly Dated[], letters: readonly ReceivedLetter[]): Map<LocalDate, ReceivedLetter[]> {
  const ownDates = new Set(entries.map((entry) => entry.localDate));
  const pairs = new Map<LocalDate, ReceivedLetter[]>();
  for (const letter of letters) {
    const date = letter.memoryDate;
    if (!ownDates.has(date)) continue;
    const group = pairs.get(date);
    if (group) group.push(letter);
    else pairs.set(date, [letter]);
  }
  return pairs;
}

export function sameDayNames(letters: readonly Pick<ReceivedLetter, 'senderId' | 'senderName'>[]): string {
  const names = [...new Map(letters.map((letter) => [letter.senderId, letter.senderName])).values()];
  if (names.length < 2) return names[0] ?? '';
  if (names.length === 2) return names.join(' and ');
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}
