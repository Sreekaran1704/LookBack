/** What a page you gave can be doing (`GivenState` in the sharing repository). */
export type SentState = 'waiting' | 'sealed' | 'kept' | 'declined' | 'returned';

/**
 * A page you gave, in one word like Snapchat: no step-by-step sending. On its way (or back for a later try) is Sent,
 * sealed in their box is Delivered (it's theirs the moment they open the app), kept is Opened.
 */
export function sentWord(state: SentState): 'Sent' | 'Delivered' | 'Opened' | 'Not now' {
  return state === 'kept' ? 'Opened' : state === 'sealed' ? 'Delivered' : state === 'declined' ? 'Not now' : 'Sent';
}

/** The newest of the pages given to someone (by when it was given), or null. */
export function latestGiven<T extends { givenAt: string }>(pages: readonly T[]): T | null {
  let best: T | null = null;
  for (const p of pages) if (!best || p.givenAt > best.givenAt) best = p;
  return best;
}
