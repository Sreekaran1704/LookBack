import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Modal } from './AppColumn';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useCharms } from '../hooks/useCharms';
import { useProfile, useShowKeepsakes, useToday } from '../hooks/useData';
import { describe, type Charm } from '../lib/charmCollection';
import { names, editions } from '../lib/charmDesigns';
import { crops } from '../lib/charmArtwork';
import { monthName } from '../lib/yearSpread';
import { useTheme } from '../theme';
import { GOLD, GOLD_LIGHT, ENAMELS } from '../theme/keepsake';
import { PillButton } from './Buttons';
import { CharmArt, CharmLayer } from './CharmArt';
import { CharmUpgrade } from './CharmUpgrade';
import { HAND_TAIL, Panel, useInkCard } from './Screen';
import { AlbumStack } from './scrapbook/AlbumStack';
import { Cassette } from './scrapbook/Cassette';
import { FilmPortrait } from './scrapbook/FilmPortrait';
import { Confetti } from './scrapbook/Confetti';
import { sheetIn } from './transitions';
import { charmLandHaptic, rewardHaptic } from '../lib/haptics';

const listeners = new Set<(date: string) => void>();
const CONFETTI = [GOLD_LIGHT, GOLD, ...ENAMELS.slice(0, 3)];
/** After a new page (once its return stamp has rested): the charm you're making this month and how far it has come. */
export function revealKeepsake(date: string) {
  listeners.forEach((listener) => listener(date));
}

export function KeepsakeRevealHost() {
  const [date, setDate] = useState<string | null>(null);
  const { items } = useCharms();
  useEffect(() => {
    listeners.add(setDate);
    return () => {
      listeners.delete(setDate);
    };
  }, []);
  const item = items.find((a) => a.key === date?.slice(0, 7) && a.days.includes(Number(date?.slice(8))));
  if (!date || !item) return null;
  return <CharmDetail item={item} reveal onDone={() => setDate(null)} />;
}

/**
 * A charm where it lives, fitted to a size × size box: worn on your portrait, set on a cassette, on the diary's cover,
 * or standing on the shelf (with whatever else you have placed there), the way 1.7.0's keepsakes were drawn.
 */
export function CharmInPlace({ item, size, alone = false }: { item: Charm; size: number; alone?: boolean }) {
  const { portrait, items } = useCharms();
  const { data: profile } = useProfile();
  const { sizes, cassette } = useTheme();
  const preview = alone ? [item] : [...items.filter((a) => a.equipped && a.design !== item.design), item];
  let body: ReactNode;
  if (item.category === 2)
    body = (
      <View>
        <FilmPortrait portrait={portrait} name={profile?.name} birthday={profile?.birthday} size={size} />
        <CharmLayer category={2} width={(size * 64) / 72} height={size} items={preview} />
      </View>
    );
  else if (item.category === 3)
    body = (
      <View>
        <Cassette width={size} title="LookBack" style={cassette} />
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
    body = (
      <View style={{ width: size, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', borderBottomWidth: Math.max(3, size * 0.035), borderColor: SHELF }}>
        {shelf.map((a) => (
          <CharmArt key={a.key} item={a} size={(size * 0.9) / shelf.length} box={crops[a.design]} />
        ))}
      </View>
    );
  }
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>{body}</View>;
}

/** The walnut shelf a shelf charm stands on (a drawing colour, like the cupboard's wood). */
const SHELF = '#925630';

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

/**
 * How many more days written bring this month's charm to its next form ("next in 4 days"), without showing what it
 * becomes: that stays a surprise. Null once it is in its final form.
 */
export function untilNext(item: Charm): string | null {
  const next = item.milestones[item.stage + 1];
  if (next === undefined) return null;
  const left = Math.max(1, next - item.progress);
  return 'next in ' + left + (left === 1 ? ' day' : ' days');
}

/** Whether today's page is in this month's charm (`today` is YYYY-MM-DD). */
export const writtenToday = (item: Charm, today: string) =>
  today.slice(0, 7) === item.key && item.days.includes(Number(today.slice(8)));

/**
 * The countdown under this month's charm, shown once today's page is written: on most days the next form in a dashed
 * gilt ring kept for it and "7 days to go" (then 6, 5…); on the day a form arrives, that form in a full gilt ring and
 * "You earned · Gem settings"; from the next day it counts down to the one after. Nothing once it is final and the
 * last form wasn't earned today.
 */
export function CharmNext({ item, ink, accent }: { item: Charm; ink: string; /** The number and form's color: the title color, unless it lies on a dark veil. */ accent?: string }) {
  const { typography, spacing, colors } = useTheme();
  const strong = accent ?? colors.giltBright;
  // Callers show this only once today is written, so a milestone reached is one reached today.
  const earned = item.milestones[item.stage] === item.progress;
  const at = item.milestones[item.stage + 1];
  if (!earned && at === undefined) return null;
  const left = at === undefined ? 0 : Math.max(1, at - item.progress);
  const shown = earned ? item : charmAt(item, item.stage + 1);
  const name = item.details[earned ? item.stage : item.stage + 1]!;
  return (
    <View
      accessibilityLabel={earned ? 'You earned ' + name : left + (left === 1 ? ' day' : ' days') + ' to go'}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', gap: spacing.md, marginTop: spacing.xs }}
    >
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          borderWidth: 1.5,
          borderStyle: earned ? 'solid' : 'dashed',
          borderColor: colors.gilt,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CharmArt item={shown} size={58} box={crops[item.design]} />
      </View>
      {earned ? (
        <View>
          <Text style={[typography.stamp, { color: strong }]}>{'YOU EARNED' + HAND_TAIL}</Text>
          <Text style={[typography.label, { color: ink }]}>{name + HAND_TAIL}</Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {/* No trailing space after the number (it opened a wide gap): a little padding keeps the italic's tip. */}
          <Text style={[typography.title, { color: strong, fontSize: 46, lineHeight: 52, fontVariant: ['lining-nums'], paddingRight: 4 }]}>
            {String(left)}
          </Text>
          <View style={{ flexShrink: 1 }}>
            <Text style={[typography.stamp, { color: ink }]}>{(left === 1 ? 'DAY TO GO' : 'DAYS TO GO') + HAND_TAIL}</Text>
            {/* What those days unlock, so the number means something. */}
            <Text style={[typography.label, { color: strong }]}>{`to ${name}` + HAND_TAIL}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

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
            <CharmArt item={charmAt(item, i)} size={step - 10} box={crops[item.design]} />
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
  const possible = item.progress + item.goal - Number(today.slice(8)) + (item.days.includes(Number(today.slice(8))) ? 0 : 1);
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
  const next = item.milestones[item.stage + 1];
  const replacement = items.find((a) => a.equipped && a.design === item.design && a.key !== item.key);
  const label = ['Place on shelf', 'Attach to diary', 'Wear on portrait', 'Add to cassettes'][item.category]!;
  const equip = () => {
    toggle(item.key);
    // Putting it on shows it where it lives; taking it off goes back to the close-up.
    setStage(item.stage);
    setInPlace(!item.equipped);
  };
  // After saving a page: the Duolingo-style upgrade (your charm now → its next form, days to go, Continue).
  if (upgrading) return <CharmUpgrade item={item} charmAt={charmAt} onDone={onDone} />;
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
                    : item.progress + (item.progress === 1 ? ' day' : ' days') + ' written' +
                      (current && next && next <= possible && !writtenToday(item, today)
                        ? ' · ' + untilNext(item)
                        : item.stage === 4
                          ? ' · final edition'
                          : '')}
            </Text>
            {!preview && current && writtenToday(item, today) ? <CharmNext item={item} ink={bar.ink} /> : null}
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
      {burst > 0 ? <Confetti colors={CONFETTI} burstKey={burst} /> : null}
    </Modal>
  );
}
