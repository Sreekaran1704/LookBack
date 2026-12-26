/** The pages the bar moves between. They live side by side under everything else, once. */
const BAR = ['/', '/years', '/shared', '/you'];
const pathOf = (to: unknown) => (typeof to === 'string' ? to : (to as { pathname?: string } | null)?.pathname ?? '').split('?')[0]!;

/**
 * Whether going `to` a page of the bar means going back down to it. From a page open over them, the router's `navigate` puts a second
 * set of all four on top instead (found 2026-12-25), which then has to be built and stays there unseen.
 */
export const backToBar = (move: string, front: string, to: unknown) => move === 'navigate' && BAR.includes(pathOf(to)) && !BAR.includes(front);
