import { rpc } from './repository';

/** Why someone is being reported (the server only accepts these). */
export type ReportReason = 'hurtful' | 'sexual' | 'spam' | 'other';

export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'hurtful', label: 'Hurtful or bullying' },
  { id: 'sexual', label: 'Sexual or violent' },
  { id: 'spam', label: 'Spam or a stranger' },
  { id: 'other', label: 'Something else' },
];

/**
 * Tells Lettersplus's developer about someone (App Store rule 1.2). Pages and messages are sealed end to end, so the
 * server has never seen them: the report carries only the reason and the words of the messages you picked, if any.
 */
export async function reportPerson(personId: string, reason: ReportReason, excerpt: string | null): Promise<void> {
  await rpc('report_person', { p_person: personId.toLowerCase(), p_reason: reason, p_excerpt: excerpt ?? '' });
}
