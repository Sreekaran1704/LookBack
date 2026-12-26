/** The deck's order (top first) after what's in it changed: what is still there keeps its place, what has just come goes to the back. */
export function deckOrder(kept: readonly string[], now: readonly string[]): string[] {
  return [...kept.filter((k) => now.includes(k)), ...now.filter((k) => !kept.includes(k))];
}
