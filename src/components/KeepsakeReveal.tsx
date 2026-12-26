import { useEffect, useState, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { PixelRatio, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Modal } from './AppColumn';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { wornWindow } from '../lib/charmWorn';
import { useCharms } from '../hooks/useCharms';
import { useProfile, useShowKeepsakes, useToday } from '../hooks/useData';
import { charmNews, describe, type Charm } from '../lib/charmCollection';
import { names, editions } from '../lib/charmDesigns';
import { SHELF_FOOT } from '../lib/charmPlaces';
import { monthName } from '../lib/yearSpread';
import { useTheme } from '../theme';
import { PillButton } from './Buttons';
import { CharmArt, CharmLayer, dressedFor } from './CharmArt';
import { CharmUpgrade } from './CharmUpgrade';
import { HAND_TAIL, Panel, useInkCard } from './Screen';
import { AlbumStack } from './scrapbook/AlbumStack';
import { Cassette } from './scrapbook/Cassette';
import { FilmPortrait } from './scrapbook/FilmPortrait';
import { portraitWindowUri } from './scrapbook/portraitImage';
import { Confetti } from './scrapbook/Confetti';
import { sheetIn } from './transitions';
import { charmLandHaptic, rewardHaptic } from '../lib/haptics';

interface Reveal { date: string; /** A pretend charm (developer panel). */ item?: Charm }
const listeners = new Set<(reveal: Reveal) => void>();
/** After a new page (once its return stamp has rested): the charm you're making this month and how far it has come. */
export function revealKeepsake(date: string, item?: Charm) {
  listeners.forEach((listener) => listener({ date, item }));
}

export function KeepsakeRevealHost() {
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const date = reveal?.date;
  const { items } = useCharms();
  useEffect(() => {
    listeners.add(setReveal);
    return () => {
      listeners.delete(setReveal);
    };
  }, []);
  const item = reveal?.item ?? items.find((a) => a.key === date?.slice(0, 7) && a.days.includes(Number(date?.slice(8))));
  if (!date || !item) return null;
  return <CharmDetail item={item} reveal onDone={() => setReveal(null)} />;
}

/** A close look that still says who's wearing it. */
export const WITH_FACE = 40;

/** A charm on its thing, small enough for a row: a character's is looked at up close (the neck, the eyes…), so your whole face isn't said twice on one page. */
export function CharmInRow({ item, size, around }: { item: Charm; size: number; /** How much of them is in the picture (`WITH_FACE`: from the eyes to the chest). */ around?: number }) {
  const { radii } = useTheme();
  const { portrait } = useCharms();
  if (item.category !== 2) return <CharmInPlace item={item} size={size} alone />;
  const [x, y, side] = wornWindow(item.design, around);
  const unit = size / (side * 0.95);
  const uri = portraitWindowUri(dressedFor(portrait, [item]), [x, y, side], Math.round(size * PixelRatio.get()));
  return (
    <View style={{ width: size, height: size, borderRadius: radii.paper, overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} cachePolicy="memory" style={StyleSheet.absoluteFill} /> : null}
      <View style={{ position: 'absolute', left: -(1.6 + 0.95 * x) * unit, top: -(4.5 + 0.95 * y) * unit }}><CharmLayer category={2} width={64 * unit} height={72 * unit} items={[item]} /></View>
    </View>
  );
}

/**
 * A charm where it lives, fitted to a size × size box: worn on your portrait, set on a cassette, on the diary's cover,
 * or standing on the shelf (with whatever else you have placed there), the way 1.7.0's keepsakes were drawn.
 */
export function CharmInPlace({ item, size, alone = false }: { item: Charm; size: number; alone?: boolean }) {
  const { portrait, items } = useCharms();
  const { data: profile } = useProfile();
  const { sizes, cassette, shelf: wood } = useTheme();
  const preview = alone ? [item] : [...items.filter((a) => a.equipped && a.design !== item.design), item];
  let body: ReactNode;
  if (item.category === 2)
    body = (
      <View>
        <FilmPortrait portrait={dressedFor(portrait, preview)} name={profile?.name} birthday={profile?.birthday} size={size} paintedArt />
        <CharmLayer category={2} width={(size * 64) / 72} height={size} items={preview} />
      </View>
    );
  else if (item.category === 3)
    body = (
      <View>
        <Cassette width={size} title="Lettersplus" style={cassette} />
        <CharmLayer category={3} width={size} height={size * 0.63} items={preview} />
      </View>
    );
  else if (item.category === 1) {
    // The diary is drawn at its own height and shrunk to fit.
    const h = sizes.albumHeight - 3 * sizes.albumPageEdge;
    const w = h * 0.72;
    const k = size / sizes.albumHeight;
    body = (
      <View style={{ width: (w + 3 * sizes.albumPageEdge) * k, height: size }}>
        <View style={{ position: 'absolute', left: 0, top: 0, transformOrigin: 'top left', transform: [{ scale: k }] }}>
          <AlbumStack width={w + 3 * sizes.albumPageEdge} count={item.progress} year={item.year} coverUri={null} showLabel={false} coverOnly />
          <CharmLayer category={1} width={w} height={h} items={preview} />
        </View>
      </View>
    );
  } else {
    const shelf = preview.filter((a) => a.category === 0);
    const [board, each] = [size * 0.045, (size * 0.95) / shelf.length];
    // Each stands with its foot on the board, a little behind its front edge.
    body = (
      <View style={{ width: size }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginBottom: -each * SHELF_FOOT * 0.6, zIndex: 1 }}>
          {shelf.map((a) => <CharmArt key={a.key} item={a} size={each} />)}
        </View>
        <View style={{ height: board, backgroundColor: wood.board, borderTopWidth: 1, borderTopColor: wood.lit, backgroundImage: `linear-gradient(180deg, ${wood.clear} 35%, ${wood.under} 100%)` }} />
      </View>
    );
  }
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>{body}</View>;
}

// Developer builds can inspect every drawing without writing pages or changing inventory.
const featured = [9, 22, 17];
const designs = [...featured, ...names.map((_, i) => i).filter((i) => !featured.includes(i))];
export function CharmPreview({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [edition, setEdition] = useState(1);
  const item = describe({
    key: '2026-12',
    design: designs[index]!,
    edition,
    equipped: false,
    days: Array.from({ length: 31 }, (_, i) => i + 1),
  });
  return (
    <CharmDetail
      item={item}
      onDone={onDone}
      preview={{
        index,
        move: (step) => setIndex((index + designs.length + step) % designs.length),
        recolour: () => setEdition((edition + 1) % editions.length),
      }}
    />
  );
}

/** A charm as it looks at step `i` of its evolution (0 = first, 4 = final). */
export function charmAt(item: Charm, i: number): Charm {
  return i === item.stage ? item : describe({ ...item, days: Array.from({ length: item.milestones[i]! }, (_, d) => d + 1) });
}

/** Whether today's page is in this month's charm (`today` is YYYY-MM-DD). */
export const writtenToday = (item: Charm, today: string) =>
  today.slice(0, 7) === item.key && item.days.includes(Number(today.slice(8)));

/**
 * The charm's evolution, first step to final, as a row of small rounds: the ones you've earned lit, the ones to come
 * faint in a dashed ring, the one shown ringed in gilt. Any of them can be looked at.
 */
export function CharmSteps({ item, stage, onPick, all = false, ink }: { item: Charm; stage: number; onPick: (i: number) => void; all?: boolean; ink?: string }) {
  const { spacing, colors } = useTheme();
  const bar = useInkCard();
  const { width } = useWindowDimensions();
  const step = Math.min(56, (width - spacing.gutter * 2 - spacing.lg * 2) / 5 - spacing.xs);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
      {item.milestones.map((days, i) => {
        const earned = all || i <= item.stage;
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={item.details[i] + (earned ? '' : ', at ' + days + ' days')}
            accessibilityState={{ selected: i === stage }}
            onPress={() => onPick(i)}
            style={{
              width: step,
              height: step,
              borderRadius: step / 2,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: i === stage ? 1.5 : 1,
              borderColor: i === stage ? colors.gilt : (ink ?? bar.muted),
              borderStyle: earned ? 'solid' : 'dashed',
              opacity: earned ? 1 : 0.45,
            }}
          >
            <CharmArt item={charmAt(item, i)} size={step - 10} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Android under-measures the diary faces in a centred, content-sized column: give the line the card's width. */
const CENTRED = { alignSelf: 'stretch', textAlign: 'center' } as const;

export function CharmDetail({
  item,
  onDone,
  reveal = false,
  preview,
}: {
  item: Charm;
  onDone: () => void;
  reveal?: boolean;
  preview?: { index: number; move: (step: number) => void; recolour: () => void };
}) {
  const { typography, spacing, colors } = useTheme();
  const { toggle, items } = useCharms();
  const show = useShowKeepsakes();
  const today = useToday();
  const current = today.slice(0, 7) === item.key;
  const bar = useInkCard();
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const size = Math.min(226, width - 112, height * 0.33);
  const [inPlace, setInPlace] = useState(false);
  const [stage, setStage] = useState(item.stage);
  const [burst, setBurst] = useState(0);
  const milestone = item.milestones.includes(item.progress);
  const upgrading = reveal && !preview && current && writtenToday(item, today);
  useEffect(() => {
    if (!reveal || upgrading) return;
    // Felt with the motion: the charm settling as its zoom lands (~360 ms of 420), and on a milestone three rising
    // knocks, the last with the confetti's burst.
    const timers = [setTimeout(milestone ? rewardHaptic : charmLandHaptic, reduce ? 0 : milestone ? 300 : 360)];
    if (!reduce && milestone) timers.push(setTimeout(() => setBurst(1), 400));
    return () => timers.forEach(clearTimeout);
  }, [reduce, reveal, milestone, upgrading]);
  // Any step of the way can be looked at, the ones still to come too: the strip is the charm's whole evolution.
  const example = charmAt(item, stage);
  const news = charmNews(item, today);
  const replacement = items.find((a) => a.equipped && a.design === item.design && a.key !== item.key);
  const label = ['Place on shelf', 'Attach to diary', 'Wear on character', 'Add to cassettes'][item.category]!;
  const equip = () => {
    toggle(item.key);
    // Putting it on shows it where it lives; taking it off goes back to the close-up.
    setStage(item.stage);
    setInPlace(!item.equipped);
  };
  // After sealing a letter: today's part is set into it, and it goes back to its place.
  if (upgrading) return <CharmUpgrade item={item} today={today} onDone={onDone} />;
  return (
    <Modal visible transparent animationType={reduce ? 'none' : 'fade'} onRequestClose={onDone}>
      <ScrollView
        style={{ backgroundColor: colors.scrim }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.gutter, paddingVertical: 48 }}
      >
        <Animated.View entering={sheetIn(reduce)}>
          <Panel bar style={{ gap: spacing.sm, alignItems: 'center', paddingVertical: spacing.lg }}>
            <Text style={[typography.stamp, CENTRED, { color: bar.muted }]}>
              {preview ? 'PREVIEW ' + (preview.index + 1) + ' / ' + designs.length : monthName(item.month).toUpperCase() + ' ' + item.year}
            </Text>
            <Text style={[typography.heading, CENTRED, { color: bar.ink }]}>
              {item.finish} {item.title.toLowerCase()}
              {HAND_TAIL}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={inPlace ? 'See close-up' : 'Preview on ' + item.kind.toLowerCase()}
              onPress={() => setInPlace((v) => !v)}
              style={{ alignItems: 'center', alignSelf: 'stretch' }}
            >
              <Animated.View
                key={stage + String(inPlace)}
                entering={reduce ? undefined : FadeIn.duration(280)}
                style={{
                  height: size + 22,
                  justifyContent: 'center',
                }}
              >
                {inPlace ? <CharmInPlace item={example} size={size} /> : <CharmArt item={example} size={size} />}
              </Animated.View>
              <Text style={[typography.small, CENTRED, { color: bar.muted, textDecorationLine: 'underline', paddingVertical: 7 }]}>
                {inPlace ? 'See close-up' : 'Preview on ' + item.kind.toLowerCase()}
              </Text>
            </Pressable>
            <Text style={[typography.label, CENTRED, { color: bar.ink }]}>{example.details[stage]}</Text>
            <Text style={[typography.caption, CENTRED, { color: bar.muted }]}>
              {preview
                ? 'Stage ' + (stage + 1) + ' of 5'
                : stage < item.stage
                  ? 'Earned at ' + item.milestones[stage] + (item.milestones[stage] === 1 ? ' day' : ' days')
                  : stage > item.stage
                    ? 'At ' + item.milestones[stage] + ' days'
                    : news.note ?? news.main}
            </Text>
            {/* The steps to come stay a surprise; only the developer preview walks through them. */}
            {preview ? <CharmSteps item={item} stage={stage} all onPick={(i) => { setStage(i); setInPlace(false); }} /> : null}
            {!preview && replacement && (
              <Text style={[typography.small, CENTRED, { color: bar.muted }]}>
                Replaces the {replacement.finish.toLowerCase()} edition
              </Text>
            )}
            {!preview && !show && (
              <Text style={[typography.small, CENTRED, { color: bar.muted }]}>Display is off in You → Show charms</Text>
            )}
            {preview ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
                {['Previous', 'Colour', 'Next'].map((name, i) => (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    onPress={() => (i === 1 ? preview.recolour() : preview.move(i - 1))}
                    style={{ padding: 12 }}
                  >
                    <Text style={[typography.label, { color: bar.ink }]}>{name}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignSelf: 'stretch', gap: spacing.md, marginTop: spacing.sm }}>
                <PillButton label={reveal && !item.equipped ? 'Later' : 'Done'} grow onPress={onDone} />
                <PillButton label={item.equipped ? 'Take off' : label} tone="dark" grow onPress={equip} />
              </View>
            )}
          </Panel>
        </Animated.View>
      </ScrollView>
      {burst > 0 ? <Confetti colors={[colors.primary, colors.gilt, colors.paperWhite]} burstKey={burst} /> : null}
    </Modal>
  );
}
