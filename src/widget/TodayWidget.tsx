import { OPENING } from '../lib/letterWords';
import type { CassetteStyle } from '../theme/cassettes';
import type { Paper } from '../theme/papers';
import { cassetteSvg } from './cassetteSvg';
import { WidgetCard, WidgetPage, WidgetPhoto, WidgetTape } from './WidgetParts';
import { widgetColors, widgetLayout, type WidgetSize } from './widgetDesign';

export interface TodayWidgetProps {
  kind: 'empty' | 'words' | 'photo' | 'voice';
  entryId: string | null;
  words: string;
  photo: string | null;
  voiceLabel: string | null;
  dateLabel: string;
  weekday: string;
  letters: number;
  streak: number;
  yearProgress: number;
  paper: Paper;
  dark: boolean;
  cassette: CassetteStyle;
}

const ENTRY = 'yearbook:///entry';
const ON_THIS_DAY = { uri: 'yearbook:///', label: 'Open the letters that came back today' };

export function TodayWidget({ size, ...p }: TodayWidgetProps & { size: WidgetSize }) {
  const colors = widgetColors(p.paper, p.dark);
  const layout = widgetLayout(size);
  const writing = { uri: ENTRY, label: p.entryId ? "Edit today's letter" : "Write today's letter", text: p.entryId ? 'Edit today' : 'Write today' };
  const open = p.entryId
    ? { uri: `yearbook:///memory/${p.entryId}`, label: "Open today's letter" }
    : writing;
  const status = p.letters > 0
    ? (p.letters === 1 ? 'A letter came back' : `${p.letters} letters came back`)
    : p.streak > 1 ? `${p.streak} days in a row` : undefined;

  let body;
  if (p.kind === 'photo' && p.photo) {
    body = <WidgetPhoto colors={colors} layout={layout} photo={p.photo} words={p.words} caption={p.voiceLabel ?? undefined} />;
  } else if (p.kind === 'words' || p.kind === 'photo') {
    body = <WidgetPage colors={colors} layout={layout} words={p.words} caption={p.words ? undefined : 'Page saved'} />;
  } else {
    const tape = cassetteSvg({
      played: p.yearProgress,
      style: p.cassette,
      night: p.dark,
    });
    body = (
      <WidgetTape colors={colors} layout={layout} svg={tape}
        title={p.voiceLabel ?? OPENING.hello}
        caption={p.words || (p.entryId ? undefined : OPENING.line)} />
    );
  }

  return (
    <WidgetCard colors={colors} layout={layout} title="Today" meta={`${p.weekday.slice(0, 3)}, ${p.dateLabel}`}
      open={open} action={writing} status={status} statusLink={p.letters > 0 ? ON_THIS_DAY : undefined}>
      {body}
    </WidgetCard>
  );
}

export const TODAY_WIDGET = 'Today';
