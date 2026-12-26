import { capsuleDate, daysUntil, type Capsule } from './capsule';
import type { LocalDate } from './dates';

/**
 * What stands on You under your own letter, and in which order. The order follows how each thing is used, not how grand it is, and hardly ever changes, so the
 * hand learns it: Glitter (new with every letter), Look (now and then, for fun), Later (nothing to do until a letter's day), Love letters (one decision, once).
 * Two things move up, because then they are what someone comes for: a sealed letter whose day has come, and Love letters once there are two of you (its view is
 * switched whenever somebody is near). Settings is not in here: it keeps its place at the foot, by the thumb. (Pure, tested.)
 */
export type Thing = 'glitter' | 'look' | 'later' | 'love';

export function yourThings({ letterHere, love }: { letterHere: boolean; /** null: writing to friends isn't in this version. Signed out it still stands here, and says how to begin. */ love: 'none' | 'live' | null }): Thing[] {
  const order: Thing[] = [];
  if (letterHere) order.push('later');
  if (love === 'live') order.push('love');
  order.push('glitter', 'look');
  if (!letterHere) order.push('later');
  if (love === 'none') order.push('love');
  return order;
}

/** Later, as it stands today: where its row goes, and the one line worth saying (nothing while nothing is sealed). */
export function laterNow(capsules: readonly Pick<Capsule, 'id' | 'opensOn' | 'openedAt'>[], today: LocalDate): { here: boolean; line?: string; href: string } {
  const unread = capsules.filter((c) => !c.openedAt).sort((a, b) => a.opensOn.localeCompare(b.opensOn));
  const arrived = unread.filter((c) => c.opensOn <= today);
  if (arrived[0]) return { here: true, line: arrived.length > 1 ? `${arrived.length} letters are here` : 'Your letter is here', href: `/capsule/${arrived[0].id}` };
  const next = unread[0];
  if (next) return { here: false, line: daysUntil(next, today) === 1 ? 'Opens tomorrow' : `Opens ${capsuleDate(next.opensOn)}`, href: '/future' };
  // Letters already read still have a page of their own; with none at all there is only one thing to do.
  return { here: false, href: capsules.length ? '/future' : '/capsule/new' };
}
