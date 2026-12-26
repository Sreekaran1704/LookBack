import { revealKeepsake } from '../components/KeepsakeReveal';
import { describe } from '../lib/charmCollection';
import { router } from '../lib/router';

/** Developer panel: the last step of sealing a letter, played on Home with a pretend charm: a plain day, the day a form arrives, a month's first letter, in turn. */
const PLAYS = [{ design: 12, written: 12, edition: 0 }, { design: 2, written: 14, edition: 1 }, { design: 0, written: 1, edition: 2 }, { design: 7, written: 21, edition: 3 }, { design: 19, written: 7, edition: 4 }] as const;
let turn = -1;
export function playCharmMoment(today: string) {
  turn = (turn + 1) % PLAYS.length;
  const { design, written, edition } = PLAYS[turn]!;
  const day = Number(today.slice(8));
  // Today is the last of them, whichever day of the month it is.
  const days = Array.from({ length: written }, (_, i) => day - written + 1 + i).filter((d) => d > 0);
  const item = describe({ key: today.slice(0, 7), design, edition, equipped: false, days });
  router.navigate('/');
  setTimeout(() => revealKeepsake(today, item), 900);
}
