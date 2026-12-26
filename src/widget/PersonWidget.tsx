import { FlexWidget, ImageWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { PEN, type Drawn } from '../components/ComicPanel';
import type { TalkLine } from '../lib/chatter';
import type { CassetteStyle } from '../theme/cassettes';
import { COMIC_ON_INK, type ComicInk } from '../theme/comic';
import { cassetteSvg } from './cassetteSvg';
import type { WidgetFit, WidgetThing } from './comicThing';
import { hex } from './WidgetParts';
import { HAND, LABEL, PLAIN } from './widgetDesign';

/** One of the two at the foot, already painted. */
export interface WidgetFigure extends Drawn { picture: string | null }

export interface PersonWidgetProps {
  width: number;
  height: number;
  fit: WidgetFit;
  ink: ComicInk;
  /** Nobody to show yet: you alone, and what to do about it. */
  them: (WidgetFigure & { id: string }) | null;
  you: WidgetFigure;
  theirs: TalkLine | null;
  yours: TalkLine | null;
  thing: WidgetThing | null;
  when: string;
  /** They can be written to. */
  open: boolean;
  dark: boolean;
  cassette: CassetteStyle;
}

type PngUri = `data:image${string}`;
const ROUND = 22;

/**
 * "From your person": Chatter's comic card on the home screen. What they said last stands over them at the left, your answer beside you at the right, in pencil until there is one.
 * A tap on your balloon opens the box to write in (WriteBackBox: Android has no text box in a widget); anywhere else opens the chat.
 */
export function PersonWidget(p: PersonWidgetProps) {
  const { width, fit, ink, them, you, theirs, yours, thing } = p;
  const { side, rise, tall } = fit;
  if (!them) return <Nobody {...p} />;
  const answers = theirs?.reply ? `${theirs.reply.by === 'me' ? 'You' : them.name}: ${theirs.reply.text || 'a message'}` : '';
  const name = (
    <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center' }}>
      <TextWidget text={`${them.name} `} maxLines={1} truncate="END" style={{ fontFamily: LABEL, fontSize: 20, color: hex(ink.ink) }} />
      {p.when ? <TextWidget text={` ${p.when}  `} maxLines={1} style={{ fontFamily: PLAIN, fontSize: 13, color: hex(ink.quiet) }} /> : null}
      {theirs?.unread ? <Count n={theirs.unread} ink={ink} /> : null}
    </FlexWidget>
  );
  const chat = { uri: `yearbook:///person/${them.id}` };
  return (
    <OverlapWidget clickAction="OPEN_URI" clickActionData={chat} accessibilityLabel={[them.name, theirs?.state, theirs?.words, answers, p.when].filter(Boolean).join(', ')} style={{ width: 'match_parent', height: 'match_parent' }}>
      <Sheet {...p} />
      {thing ? <ImageWidget image={thing.picture as PngUri} imageWidth={Math.floor(width)} imageHeight={thing.height} /> : null}
      {thing?.cassette ? (
        <SvgWidget svg={cassetteSvg({ played: 0.4, style: p.cassette, night: p.dark })}
          style={{ width: Math.round(thing.cassette.width), height: Math.round(thing.cassette.height), marginLeft: Math.round(thing.cassette.left), rotation: -4 }} />
      ) : null}
      <FlexWidget style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', paddingTop: rise, paddingHorizontal: PEN, paddingBottom: PEN }}>
        <FlexWidget style={{ width: 'match_parent', height: Math.floor(tall), flexDirection: 'column', paddingTop: 6 * fit.k, paddingRight: side, paddingLeft: thing ? thing.left + side * 0.8 : side }}>
          {name}
          {thing ? (
            <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>
              <TextWidget text={`${thing.sent} `} maxLines={2} truncate="END" style={{ fontFamily: PLAIN, fontSize: 13, color: hex(ink.quiet) }} />
              {thing.caption ? <TextWidget text={`${thing.caption} `} maxLines={fit.lines > 2 ? 2 : 1} truncate="END" style={{ fontFamily: PLAIN, fontSize: 16, color: hex(ink.ink) }} /> : null}
            </FlexWidget>
          ) : theirs ? (
            // At the foot of the room, so the tail ends at the one who says it however tall the card is.
            <FlexWidget style={{ width: 'match_parent', height: 0, flex: 1, flexDirection: 'column', justifyContent: 'flex-end', marginTop: 2, paddingRight: fit.you * 0.5 }}>
              <FlexWidget style={{ flexDirection: 'column', borderRadius: fit.round, borderWidth: PEN, borderColor: hex(ink.ink), backgroundColor: hex(ink.bubble), paddingHorizontal: fit.pad, paddingVertical: fit.pad * 0.35 }}>
                {answers && fit.lines > 2 ? <TextWidget text={`${answers} `} maxLines={1} truncate="END" style={{ fontFamily: PLAIN, fontSize: 13, color: hex(ink.quiet) }} /> : null}
                <TextWidget text={`${theirs.words} `} maxLines={Math.max(1, fit.lines - (answers && fit.lines > 2 ? 1 : 0))} truncate="END" style={{ fontFamily: theirs.own ? HAND : PLAIN, fontSize: theirs.own ? fit.hand : 17, color: hex(ink.ink) }} />
              </FlexWidget>
              <Tail way="down" size={fit.tail} face={ink.bubble} line={ink.ink} pen={PEN} at={Math.round(fit.them * 0.42)} />
            </FlexWidget>
          ) : null}
        </FlexWidget>
        <FlexWidget style={{ width: 'match_parent', flex: 1, flexDirection: 'row', alignItems: 'flex-end' }}>
          <Figure who={them} size={fit.them} left />
          <FlexWidget style={{ width: 0, flex: 1, height: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginLeft: 6 }}>
            {p.open || yours ? <Yours {...p} them={them} /> : null}
          </FlexWidget>
          <Figure who={you} size={fit.you} />
        </FlexWidget>
      </FlexWidget>
    </OverlapWidget>
  );
}

/** Your balloon: what you said since, or the line waiting for it. */
function Yours(p: PersonWidgetProps & { them: { id: string; name: string } }) {
  const { fit, ink, yours, theirs, them, open } = p;
  // You've answered and can say more: both balloons, one line each.
  if (yours && open) return <Both {...p} yours={yours} />;
  const line = yours ? ink.ink : ink.pencil;
  const face = yours ? ink.yours : ink.paper;
  const pen = yours ? PEN : PEN * 0.75;
  const write = open ? { clickAction: 'OPEN_URI' as const, clickActionData: { uri: `yearbookwrite://${them.id}` }, accessibilityLabel: yours ? `You: ${yours.words}, ${yours.state}. Write more` : `Write back to ${them.name}` } : {};
  return (
    <FlexWidget {...write} style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end' }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        <FlexWidget style={{ width: yours ? 'wrap_content' : Math.round(Math.max(90, fit.them * 1.25)), borderRadius: fit.round, borderWidth: pen, borderColor: hex(line), backgroundColor: hex(face), paddingHorizontal: fit.pad, paddingVertical: fit.pad * 0.4, flexDirection: 'column' }}>
          {yours ? <TextWidget text={`${yours.words} `} maxLines={fit.mineLines} truncate="END" style={{ fontFamily: yours.own ? HAND : PLAIN, fontSize: yours.own ? 18 : 15, color: hex(ink.ink) }} />
            : <TextWidget text={theirs ? 'Write back ' : 'Go first '} maxLines={1} style={{ fontFamily: PLAIN, fontSize: 17, color: hex(ink.quiet) }} />}
        </FlexWidget>
        <Tail way="right" size={fit.tail} face={face} line={line} pen={pen} />
      </FlexWidget>
      {yours?.state ? <TextWidget text={`${yours.state} `} style={{ fontFamily: PLAIN, fontSize: 13, color: hex(ink.quiet), marginRight: fit.tail + fit.pad }} /> : null}
    </FlexWidget>
  );
}

/** What you said last, over the line to say more on. How it's getting on is told only where there's height for it. */
function Both({ fit, ink, yours, them }: PersonWidgetProps & { yours: NonNullable<PersonWidgetProps['yours']>; them: { id: string; name: string } }) {
  const balloon = { borderRadius: fit.round, paddingHorizontal: fit.pad, paddingVertical: fit.pad * 0.25, flexDirection: 'column' } as const;
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: `yearbookwrite://${them.id}` }} accessibilityLabel={`You: ${yours.words}, ${yours.state}. Say more to ${them.name}`} style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end' }}>
      <FlexWidget style={{ ...balloon, marginRight: fit.tail, borderWidth: PEN, borderColor: hex(ink.ink), backgroundColor: hex(ink.yours) }}>
        <TextWidget text={`${yours.words} `} maxLines={1} truncate="END" style={{ fontFamily: yours.own ? HAND : PLAIN, fontSize: yours.own ? 18 : 15, color: hex(ink.ink) }} />
      </FlexWidget>
      {yours.state && fit.mineLines > 1 ? <TextWidget text={`${yours.state} `} style={{ fontFamily: PLAIN, fontSize: 12, color: hex(ink.quiet), marginRight: fit.tail + fit.pad }} /> : null}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
        <FlexWidget style={{ ...balloon, borderWidth: PEN * 0.75, borderColor: hex(ink.pencil), backgroundColor: hex(ink.paper) }}>
          <TextWidget text="Say more " maxLines={1} style={{ fontFamily: PLAIN, fontSize: 16, color: hex(ink.quiet) }} />
        </FlexWidget>
        <Tail way="right" size={fit.tail} face={ink.paper} line={ink.pencil} pen={PEN * 0.75} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** Nobody picked, or they've gone: you alone, on your own side. */
function Nobody(p: PersonWidgetProps) {
  const { fit, ink, you } = p;
  return (
    <OverlapWidget clickAction="OPEN_URI" clickActionData={{ uri: 'yearbook:///shared' }} accessibilityLabel="Nobody to write to yet. Open Chatter" style={{ width: 'match_parent', height: 'match_parent' }}>
      <Sheet {...p} />
      <FlexWidget style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'row', alignItems: 'flex-end', padding: PEN }}>
        <FlexWidget style={{ width: 0, flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'center', paddingLeft: fit.side }}>
          <TextWidget text="Who would you write to? " maxLines={2} style={{ fontFamily: LABEL, fontSize: 20, color: hex(ink.ink) }} />
          <TextWidget text="Add a friend in Chatter, and they'll stand here. " maxLines={3} truncate="END" style={{ fontFamily: PLAIN, fontSize: 15, color: hex(ink.quiet) }} />
        </FlexWidget>
        <Figure who={you} size={fit.them} />
      </FlexWidget>
    </OverlapWidget>
  );
}

/** The comic paper, a little lower than the widget's top when something stands out over it. */
function Sheet({ fit, ink }: PersonWidgetProps) {
  return <FlexWidget style={{ width: 'match_parent', height: 'match_parent', marginTop: Math.round(fit.rise), borderRadius: ROUND, borderWidth: PEN, borderColor: hex(ink.ink), backgroundColor: hex(ink.paper) }} />;
}

function Figure({ who, size, left = false }: { who: WidgetFigure; size: number; left?: boolean }) {
  if (!who.picture) return null;
  // Cut off by the sheet's edge, and by its corner.
  return <ImageWidget image={who.picture as PngUri} imageWidth={size} imageHeight={size} style={left ? { borderBottomLeftRadius: ROUND - PEN } : { borderBottomRightRadius: ROUND - PEN }} />;
}

/** The balloon's tail, laid over its outline so the two run into each other. */
function Tail({ way, size, face, line, pen, at = 0 }: { way: 'down' | 'right'; size: number; face: string; line: string; pen: number; at?: number }) {
  const s = Math.round(size);
  const d = way === 'down' ? 'M2 0Q5 11 4 19Q14 11 16 0' : 'M0 2Q8 10 19 15Q8 18 0 14';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="${s}" height="${s}"><path d="${d}Z" fill="${face}"/><path d="${d}" fill="none" stroke="${line}" stroke-width="${((pen * 20) / s).toFixed(2)}" stroke-linejoin="round"/></svg>`;
  return <SvgWidget svg={svg} style={{ width: s, height: s, ...(way === 'down' ? { marginLeft: at, marginTop: -pen * 1.15 } : { marginLeft: -pen * 1.15 }) }} />;
}

function Count({ n, ink }: { n: number; ink: ComicInk }) {
  const text = n > 99 ? '99+' : String(n);
  const s = 20;
  return (
    <FlexWidget style={{ height: s, width: text.length > 1 ? s + text.length * 5 : s, borderRadius: s / 2, backgroundColor: hex(ink.ink), alignItems: 'center', justifyContent: 'center' }}>
      <TextWidget text={text} allowFontScaling={false} style={{ fontFamily: PLAIN, fontSize: 13, color: hex(COMIC_ON_INK) }} />
    </FlexWidget>
  );
}

export const PERSON_WIDGET = 'Person';
