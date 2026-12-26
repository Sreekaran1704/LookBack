import type { Capsule } from '../lib/capsule';
import { addDays, shiftYears, toLocalDate } from '../lib/dates';

/**
 * Pretend letters for looking at Later in every state. They live in memory only and never pass through `capsulesRepository`, so no backup, reminder or real
 * letter knows of them; a restart forgets them.
 */
type NewLetter = { opensOn: string; text: string; photoUri: string | null; voice: { uri: string; wave: number[]; ms: number } | null };
const STATES = ['Your real letters', 'Pretending: one is here, three wait, two are read', 'Pretending: one waits', 'Pretending: none at all'] as const;
let at = 0;
let letters: Capsule[] | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

function letter(id: string, writtenOn: string, opensOn: string, text: string, opened = false): Capsule {
  const at = `${writtenOn}T18:00:00.000Z`;
  return { id: `pretend-${id}`, writtenOn, opensOn, text, photoPath: null, voicePath: null, voiceWave: null, voiceMs: null, openedAt: opened ? at : null, createdAt: at, updatedAt: at };
}

export function nextLater(): string {
  at = (at + 1) % STATES.length;
  const today = toLocalDate(new Date());
  const waiting = [
    letter('soon', addDays(today, -40), addDays(today, 10), 'Did the trip happen?'),
    letter('year', today, shiftYears(today, 1), 'A year from now.'),
    letter('far', today, shiftYears(today, 5), 'Five years on.'),
  ];
  letters = [null, [
    letter('here', shiftYears(today, -1), today, 'Dear future me,\nyou were so nervous about the move. I hope the kitchen has the yellow light by now, and that you still call home on Sundays.'),
    ...waiting,
    letter('read-1', shiftYears(today, -2), shiftYears(today, -1), 'Keep the blue notebook.', true),
    letter('read-2', shiftYears(today, -3), addDays(today, -30), 'You wanted to learn to swim. Did you?', true),
  ], waiting.slice(0, 1), []][at]!;
  tell();
  return STATES[at]!;
}

export const pretendLater = () => letters;
export function subscribeLater(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function pretendCreate(input: NewLetter): Capsule {
  const made = { ...letter(String(Date.now()), toLocalDate(new Date()), input.opensOn, input.text.trim()), createdAt: new Date().toISOString() };
  letters = [...(letters ?? []), made];
  tell();
  return made;
}
export function pretendOpen(id: string) {
  letters = letters?.map((c) => (c.id === id ? { ...c, openedAt: new Date().toISOString() } : c)) ?? null;
  tell();
}
export function pretendRemove(id: string) {
  letters = letters?.filter((c) => c.id !== id) ?? null;
  tell();
}
