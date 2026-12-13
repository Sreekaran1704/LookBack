import type { CassetteStyle } from '../theme/cassettes';
import type { Paper } from '../theme/papers';
import { cassetteSvg } from './cassetteSvg';
import { WidgetCard, WidgetPage, WidgetPhoto, WidgetTape } from './WidgetParts';
import { HAND, PRINT, envelopeSvg, widgetColors, widgetLayout, type WidgetSize } from './widgetDesign';

export interface PersonWidgetProps {
  personId: string | null;
  name: string | null;
  letter: {
    id: string;
    words: string;
    photo: string | null;
    voiceLabel: string | null;
    since: string;
    unread: boolean;
    day: string;
  } | null;
  paper: Paper;
  dark: boolean;
  cassette: CassetteStyle;
}

export function PersonWidget({ size, ...p }: PersonWidgetProps & { size: WidgetSize }) {
  const colors = widgetColors(p.paper, p.dark);
  const layout = widgetLayout(size);
  const { letter, name } = p;
  const open = letter
    ? { uri: `yearbook:///letter/${letter.id}`, label: name ? `Open the page from ${name}` : 'Open the shared page' }
    : p.personId
      ? { uri: `yearbook:///friend/${p.personId}`, label: name ? `View ${name}’s profile` : 'View profile' }
      : { uri: 'yearbook:///shared', label: 'Open Shared to choose your person' };
  const action = { ...open, text: letter ? 'Open page' : p.personId ? 'View profile' : 'Open Shared' };

  let body;
  if (!letter) {
    body = <WidgetPage colors={colors} layout={layout} words=""
      caption={p.personId ? 'Waiting for their first page' : 'Choose someone in Shared'} />;
  } else if (letter.photo) {
    body = <WidgetPhoto colors={colors} layout={layout} photo={letter.photo} words={letter.words} caption={letter.voiceLabel ?? undefined} />;
  } else if (letter.voiceLabel && !letter.words) {
    const tape = cassetteSvg({
      title: letter.day,
      line: '',
      detail: '',
      state: 'Default',
      letters: 0,
      played: 0.3,
      hand: HAND,
      print: PRINT,
      style: p.cassette,
    });
    body = <WidgetTape colors={colors} layout={layout} svg={tape} title={letter.voiceLabel} />;
  } else {
    body = <WidgetPage colors={colors} layout={layout} words={letter.words}
      caption={letter.voiceLabel ?? (letter.words ? undefined : 'Shared page')} />;
  }

  return (
    <WidgetCard colors={colors} layout={layout} title={name ? `From ${name}` : 'From your person'}
      meta={letter?.day} seal={envelopeSvg(letter?.unread ?? false)}
      open={open} action={action} status={letter ? (letter.unread ? `New · ${letter.since}` : letter.since) : undefined}>
      {body}
    </WidgetCard>
  );
}

export const PERSON_WIDGET = 'Person';
