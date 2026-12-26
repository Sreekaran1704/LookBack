import { Image } from 'expo-image';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useToday } from '../hooks/useData';
import { useLetterPageFit, usePeekFit } from '../hooks/useFit';
import { describe as describeCharm } from '../lib/charmCollection';
import type { Said } from '../lib/chatter';
import { WORN } from '../lib/charmWorn';
import { daysInMonth, formatMonthDay, parseLocalDate, toLocalDate } from '../lib/dates';
import { SAMPLE_PHOTO } from '../lib/sampleMemory';
import { placeOf, skyAt } from '../lib/sky';
import type { WhatsNewPicture } from '../lib/whatsNew';
import { seasonOf, spineLight, windowState, type Standing } from '../lib/windowLight';
import { PAPER_CHOICES, useTheme } from '../theme';
import { ENVELOPE } from '../theme/envelope';
import { paperEnvelopeFit, shelfFit } from '../theme/fit';
import { LaterBack, LaterEnvelope, LaterFront } from './CapsuleLetters';
import { LoveSample } from './Couple';
import { CharmInPlace } from './KeepsakeReveal';
import { PageActiveProvider } from './PageActive';
import { Fingers, PeekStage } from './PeekTalk';
import { PaperStationery } from './Pickers';
import { BookSpine, spineSize } from './scrapbook/BookSpine';
import { Cassette } from './scrapbook/Cassette';
import { Cupboard } from './scrapbook/Cupboard';
import { ENVELOPE_RATIO, LETTER_RATIO } from './scrapbook/Envelope';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';

/**
 * The things standing in the "What's inside" cards: each one the app's own, never a drawing of it, so a card can't go out of date. All of them stand on the
 * card's top edge with a little of their foot behind it (`Foot`), and are as big as the room over the card lets them be.
 */
interface Room { width: number; height: number }

export const InsidePicture = memo(function InsidePicture({ kind, active, ...room }: Room & { kind: WhatsNewPicture; /** The card in front: only it moves. */ active: boolean }) {
  switch (kind) {
    case 'names': return <NewNames {...room} />;
    case 'same-day': return <CameBack {...room} />;
    case 'recording': return <ThreeWays {...room} active={active} />;
    case 'capsule': return <Sealed {...room} />;
    case 'shelf': return <Shelf {...room} active={active} />;
    case 'people': return <Friend {...room} />;
    case 'mailbox': return <LoveLetter {...room} />;
    case 'papers': return <Papers {...room} />;
    case 'keepsake': return <Charm {...room} />;
  }
});

/** What lies over the card's edge, in front of it: only the friends' fingers. */
export function InsideEdge({ kind, width }: { kind: WhatsNewPicture; width: number }) {
  const fit = usePeekFit(width * FRIENDS);
  if (kind !== 'people') return null;
  return <><Fingers who={NOOR} fit={fit} top={0} /><Fingers who={IVO} fit={fit} top={0} right /></>;
}

/** Stands on the edge, this much of its foot behind the card. */
const Foot = ({ hidden, children }: { hidden: number; children: ReactNode }) => <View style={{ marginBottom: -hidden }}>{children}</View>;

/** A letter's paper with its rules, and words in somebody's hand on them. */
function Sheet({ width, height, words, children }: Room & { words: string; children?: ReactNode }) {
  const theme = useTheme();
  const { colors, radii, typography } = theme;
  const { hand, line } = useLetterPageFit(width);
  const pad = width * 0.07;
  return (
    <View style={{ width, height, borderRadius: radii.paper, backgroundColor: colors.paperWhite, boxShadow: theme.shadow(undefined, 1.4) }}>
      <Texture kind="paper" opacity={0.5} radius={radii.paper} />
      {Array.from({ length: Math.max(0, Math.floor((height - pad) / line)) }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: pad, right: pad, top: pad * 0.6 + (i + 0.86) * line, height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.ruleLine }} />
      ))}
      <Text allowFontScaling={false} style={[typography.hand, { position: 'absolute', left: pad, right: pad, top: pad * 0.6, color: colors.inkBlue, fontSize: hand, lineHeight: line }]}>{`${words} `}</Text>
      {children}
    </View>
  );
}

/** The notice a house leaves when its rooms get new names: what each was, and what it says now. */
const SIGNS = [['Years', 'Flashback'], ['Chat', 'Chatter'], ['Charms', 'Glitter'], ['Future me', 'Later'], ['Streak', 'Stamps']] as const;
function NewNames({ width, height }: Room) {
  const theme = useTheme();
  const { colors, radii, typography } = theme;
  const w = width * 0.76;
  const line = Math.min(height * 0.17, w * 0.135);
  const text = { fontSize: line * 0.52, lineHeight: line, paddingRight: 0 };
  return (
    <Foot hidden={line * 0.3}>
      <Raster>
        <View style={{ width: w, padding: line * 0.5, paddingBottom: line * 0.5, borderRadius: radii.paper, backgroundColor: colors.paperWhite, boxShadow: theme.shadow(undefined, 1.4) }}>
          <Texture kind="paper" opacity={0.5} radius={radii.paper} />
          {SIGNS.map(([was, now], i) => (
            <View key={now} style={{ flexDirection: 'row', borderTopWidth: i ? StyleSheet.hairlineWidth * 2 : 0, borderTopColor: colors.ruleLine }}>
              <Text allowFontScaling={false} style={[typography.small, text, { flex: 1, color: colors.inkMuted, textDecorationLine: 'line-through' }]}>{was}</Text>
              <Text allowFontScaling={false} style={[typography.cardTitle, text, { flex: 1.2, fontSize: line * 0.62, color: colors.ink }]}>{now}</Text>
            </View>
          ))}
        </View>
      </Raster>
    </Foot>
  );
}

/** Last year's letter, back and open: your stamp and postmark on the envelope, the first lines standing out of it. */
function CameBack({ width, height }: Room) {
  const today = useToday();
  const open = useSharedValue(1);
  const w = Math.min(width * 0.86, height * 0.98);
  const [pocket, out] = [w * ENVELOPE_RATIO, w * 0.33];
  const letter = w * LETTER_RATIO;
  const { year } = parseLocalDate(today);
  return (
    <Foot hidden={0}>
      <Raster>
        <View style={{ width: w, height: pocket + out }}>
          <View style={styles.foot}><LaterBack width={w} flap={open} /></View>
          <View style={{ position: 'absolute', left: (w - letter) / 2, top: 0 }}><Sheet width={letter} height={out + pocket * 0.8} words="It rained all day and nobody minded. I hope you still walk home the long way." /></View>
          <View style={styles.foot}><LaterFront width={w} flap={open} line={`to open on ${formatMonthDay(today)}`} arrived={{ writtenOn: `${year - 1}${today.slice(4)}`, on: today }} /></View>
        </View>
      </Raster>
    </Foot>
  );
}

/** Words, a photo and a voice on one letter. */
function ThreeWays({ width, height, active }: Room & { active: boolean }) {
  const theme = useTheme();
  const { colors } = theme;
  const w = width * 0.74;
  const [photo, tape] = [w * 0.44, w * 0.62];
  return (
    <Foot hidden={0}>
      <View style={{ width: w, height: height * 0.95 }}>
        <Raster>
          <Sheet width={w} height={height * 0.95} words="The whole flat smells of cardamom. First night here.">
            <View style={{ position: 'absolute', left: -w * 0.06, bottom: height * 0.12, padding: photo * 0.04, backgroundColor: colors.paperWhite, boxShadow: theme.shadow(undefined, 1), transform: [{ rotate: '-4deg' }] }}>
              <Image source={SAMPLE_PHOTO} contentFit="cover" style={{ width: photo, height: photo * 0.75 }} />
            </View>
          </Sheet>
        </Raster>
        <View style={{ position: 'absolute', right: -w * 0.13, bottom: height * 0.06, transform: [{ rotate: '3deg' }] }}>
          <Cassette width={tape} title="Lettersplus" played={0.3} spinning={active} />
        </View>
      </View>
    </Foot>
  );
}

/** A letter to later, shut with its clock. */
function Sealed({ width, height }: Room) {
  const today = parseLocalDate(useToday());
  const w = Math.min(width * 0.9, (height * 0.94) / ENVELOPE_RATIO);
  // Half a year on: near enough to picture, far enough to have forgotten.
  const opensOn = toLocalDate(new Date(today.year, today.month + 5, Math.min(today.day, 28)));
  return <Foot hidden={0}><LaterEnvelope width={w} opensOn={opensOn} /></Foot>;
}

/** Flashback's case, one shelf of it, with the sky over this phone's own time zone behind (no asking where you are, no weather fetched). */
const PAGES = [148, 291, 206];
function Shelf({ width, height, active }: Room & { active: boolean }) {
  const { sizes, spacing } = useTheme();
  const thisYear = parseLocalDate(useToday()).year;
  const fit = shelfFit(sizes.spineMax);
  const [outside] = useState(() => {
    const now = new Date();
    const place = placeOf(Intl.DateTimeFormat().resolvedOptions().timeZone, -now.getTimezoneOffset());
    return windowState(skyAt(now, place), place.lat, undefined, seasonOf(now, place.lat));
  });
  const [sky, setSky] = useState<[number, number, number] | null>(null);
  const light = useMemo(() => spineLight(outside, sky), [outside, sky]);
  const row = spacing.xl + sizes.spineMax + fit.stand;
  const total = row + fit.board + fit.frame * 2;
  const k = Math.min(1, (height * 0.98) / total);
  // As wide as the card once it has been made to fit.
  const w = Math.round((width * 0.94) / k);
  const years = useMemo(() => [thisYear - 2, thisYear - 1, thisYear], [thisYear]);
  const rows = useMemo(() => [row], [row]);
  const standing = useMemo(() => {
    let left = fit.inset;
    return years.map((year): Standing => {
      const spine = spineSize(year, sizes.spineMax);
      const at = { left, right: left + spine.width, height: spine.height - fit.stick, shelf: 0 };
      left += spine.width + fit.gap;
      return at;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [years, sizes.spineMax]);
  return (
    <Foot hidden={fit.frame * k}>
      <PageActiveProvider active={active}>
        <View style={{ width: w * k, height: total * k }}>
          <View style={{ position: 'absolute', left: 0, top: 0, transformOrigin: 'top left', transform: [{ scale: k }] }}>
            <Cupboard width={w} rowMins={rows} outside={outside} onSky={setSky} standing={standing}
              shelves={[years.map((year, i) => <BookSpine key={year} year={year} count={PAGES[i]!} age={thisYear - year} maxHeight={sizes.spineMax} light={light} />)]} />
          </View>
        </View>
      </PageActiveProvider>
    </Foot>
  );
}

/** Chatter as it is: a friend leaning over the card's own edge to talk, you ducked behind it, listening. */
const NOOR = { id: 'inside-noor', name: 'Noor', portrait: null };
const IVO = { name: 'Ivo', portrait: null };
const SAID: Said[] = [{ mine: false, own: true, words: 'I read your letter twice on the train', brief: '', reply: null, thing: null, icon: null, state: '', at: null, unread: 0 }];
/** Here the two of them are what the card is about, so they come larger than on Chatter. */
const FRIENDS = 1.45;
const nothing = () => undefined;
const Friend = ({ width }: Room) => <View style={{ width }}><PeekStage width={width} size={FRIENDS} them={NOOR} you={IVO} said={SAID} when={() => ''} onOpen={nothing} /></View>;

/** Their letter in its open envelope, in the paper Love letters would give you. */
function LoveLetter({ width, height }: Room) {
  const w = Math.min(width * 0.84, (height * 0.98) / (ENVELOPE.flap + ENVELOPE.pocket));
  return (
    <Foot hidden={w * 0.03}>
      <LoveSample width={w} />
    </Foot>
  );
}

/** The five papers as envelopes filed one behind another, the first to be offered in front, in the light this page isn't in: that tells them apart from it, and shows there are two. */
function Papers({ width, height }: Room) {
  const { dark } = useTheme();
  const last = PAPER_CHOICES.length - 1;
  const w = Math.min(width * 0.74, height * 0.98);
  const fit = paperEnvelopeFit(w, 1);
  const step = Math.min(fit.height * 0.3, (height * 0.95 - fit.height) / last);
  return (
    <Foot hidden={fit.height * 0.08}>
      <View style={{ width: w, height: fit.height + step * last }}>
        {PAPER_CHOICES.map((p, i) => (
          <View key={p.name} style={{ position: 'absolute', left: 0, bottom: i * step, zIndex: last - i, transform: [{ rotate: `${(i % 2 ? 1 : -1) * i * 0.6}deg` }, { scale: 1 - i * 0.025 }] }}>
            <PaperStationery paper={p.name} tone={dark ? 'light' : 'dark'} fit={fit} />
          </View>
        ))}
      </View>
    </Foot>
  );
}

/** This month's charm, finished, on you. */
function Charm({ width, height }: Room) {
  const { year, month } = parseLocalDate(useToday());
  const item = useMemo(() => describeCharm({
    key: `${year}-${String(month).padStart(2, '0')}`, days: Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1), design: WORN.necklace, edition: 1, equipped: false,
  }), [year, month]);
  const size = Math.min(height * 0.96, width);
  return <Foot hidden={size * 0.05}><Raster><CharmInPlace item={item} size={size} alone /></Raster></Foot>;
}

const styles = StyleSheet.create({ foot: { position: 'absolute', left: 0, bottom: 0 } });
