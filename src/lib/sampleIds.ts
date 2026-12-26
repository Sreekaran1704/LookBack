/**
 * Sample data (Developer panel only) is marked by its id: entries and the sample friend start with `seed-`. Anything
 * with such an id stays on this phone: never sent to Lettersplus's server, a mailbox or Google Drive.
 * Pure module, tested in __tests__/sampleIds.test.ts.
 */
export const SAMPLE_PREFIX = 'seed-';

export function isSampleId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.toLowerCase().startsWith(SAMPLE_PREFIX);
}
