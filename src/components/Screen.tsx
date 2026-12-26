import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { grain, mixHex, useTheme, withAlpha } from '../theme';
import { Texture } from './scrapbook/Texture';
import { PaperTabs, Stitches, WashIn, useBarPaper } from './PaperTabs';
import { Raster } from './scrapbook/Raster';
import type { IconName } from './Buttons';
import { ComposerIcon } from './ComposerIcons';
import { PressableScale } from './PressableScale';
import { useNavBarSpace } from './NavBar';
import { Buddy, type BuddyMood } from './scrapbook/Buddy';

const FLOWER = '✿';
/** The emblem beside a page's title is at most this big. */
const EMBLEM_MAX = 0.78;
/** The tooled rule under a section heading: its little diamond. */
const RULE_DIAMOND = 6;

/**
 * Android draws text clipped just inside its padding, and Caveat's last letter leans past the box
 * ("da|y", "Toda|y" lost the top of the y). A trailing space gives the last glyph room inside the clip.
 */
export const HAND_TAIL = ' ';

/**
 * A shared serif title with an optional compact count.
 */
export function ScreenTitle({ title, count, hint }: { title: string; count?: number | string; accent?: string; hint?: string }) {
  const { colors, typography, spacing, sizes } = useTheme();
  const { width: windowW } = useWindowDimensions();
  // Title, count and the buttons share one line, so narrow phones get a smaller title rather than a wrapped one.
  const titleStyle = windowW < sizes.narrowWindow ? typography.titleNarrow : typography.title;
  return (
    <View style={[styles.titleRow, { gap: spacing.md }]} accessibilityRole="header">
      <Text style={[titleStyle, styles.emboss, { color: colors.giltBright }]} numberOfLines={1} textBreakStrategy="simple" accessibilityLabel={hint ? `${title}, ${hint}` : undefined}>
        {title}
        {HAND_TAIL}
      </Text>
      {count !== undefined ? (
        <View style={{ borderWidth: 1, borderColor: colors.gilt, borderRadius: 3, paddingHorizontal: spacing.sm, paddingVertical: 2 }}>
          <Text numberOfLines={1} textBreakStrategy="simple" style={[typography.stamp, { color: colors.giltBright }]}>
            {count}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** A quiet printed rule, shared by section headings. */
export function GiltRule({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.ruleRow, style]} pointerEvents="none">
      <View style={{ width: RULE_DIAMOND, height: RULE_DIAMOND, backgroundColor: colors.gilt, transform: [{ rotate: '45deg' }] }} />
      <View style={{ flex: 1, height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.gilt, opacity: 0.7 }} />
    </View>
  );
}

/** Serif section heading and a small supporting detail over a printed rule. */
export function SectionHeader({ title, detail }: { title: string; detail?: string; accent?: string }) {
  const { colors, typography, spacing } = useTheme();
  return (
    <View style={{ marginBottom: spacing.lg, gap: spacing.xs }}>
      <View style={[styles.sectionRow, { gap: spacing.sm }]}>
        <Text numberOfLines={1} textBreakStrategy="simple" style={[typography.heading, styles.emboss, { color: colors.onDesk }]}>
          {title}
          {HAND_TAIL}
        </Text>
        {detail ? (
          // flex: 1 + right-aligned, so Android never under-measures a shrink-wrapped label.
          <Text numberOfLines={1} style={[typography.caption, { color: colors.onDeskMuted, flex: 1, textAlign: 'right' }]}>
            {detail}
          </Text>
        ) : null}
      </View>
      <GiltRule />
    </View>
  );
}

/**
 * The padding every page's scroll content uses, so titles start at the same height and sections are
 * spaced the same on every page: the status bar plus a little, the gutter at the sides, room for the bar
 * at the foot, and one gap between sections. Pass `withNavBar: false` on pages without the bar.
 */
export function usePageContentStyle({ withNavBar = true, gap = true, thumbBar = false }: { withNavBar?: boolean; gap?: boolean; thumbBar?: boolean } = {}): ViewStyle {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const navSpace = useNavBarSpace();
  return {
    paddingTop: insets.top + spacing.lg,
    // With an action bar under the page, the bar (and the room for the nav bar) is below the scroll view.
    paddingBottom: thumbBar ? spacing.xl : withNavBar ? navSpace : insets.bottom + spacing.xxxl * 2,
    paddingHorizontal: spacing.gutter + spacing.xs,
    // At least the screen's height, so a short page's content can fill it.
    flexGrow: 1,
    ...(gap ? { gap: spacing.xxl } : null),
  };
}

interface PageHeaderProps {
  title: string;
  /** What the page does, for screen readers only: "Flashback, your past years". */
  hint?: string;
  count?: number | string;
  /** A printed line under the title ("hi, Sree"). */
  subtitle?: string;
  /** Kept for callers; the diary's chrome is gilt on every page. */
  accent: string;
  buddyAccent?: string;
  /** The emblem beside the title; leave it out with `buddy={false}` (a page with its own emblem nearby). */
  buddy?: boolean;
  buddyMood?: BuddyMood;
  bump?: number | string;
  /** Kept for callers (the bunny used to peek over a wall here). */
  wall?: boolean;
  /** Something of the page's own at the top right beside the title instead of the bunny (a chat's portrait). */
  emblem?: ReactNode;
  /** Buttons above the title (back, close, actions), in a `TopBar` row. */
  left?: ReactNode;
  right?: ReactNode;
}

/**
 * The top of every page, built the same way everywhere: an optional row of buttons, then the gilt title (with
 * its count), one printed line under it, and the diary's emblem on the right, as tall as the title block.
 */
export function PageHeader({ title, hint, count, subtitle, buddy = false, buddyMood = 'happy', bump, left, right, emblem: own }: PageHeaderProps) {
  const { colors, typography, spacing, sizes } = useTheme();
  const [textH, setTextH] = useState(0);
  const onTextLayout = (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    if (Math.abs(h - textH) > 1) setTextH(h);
  };
  const emblem = textH > 0 ? Math.min(textH, sizes.buddy * EMBLEM_MAX) : 0;
  const line = subtitle?.endsWith(FLOWER) ? subtitle.slice(0, -FLOWER.length).trimEnd() : subtitle;
  return (
    <View>
      {left || right ? <TopBar left={left} right={right} /> : null}
      <View style={[styles.headerRow, { gap: spacing.md }]}>
        <View style={{ flex: 1 }} onLayout={onTextLayout}>
          <ScreenTitle title={title} count={Number(count) === 1 ? undefined : count} hint={hint} />
          {/* Full width, so Android never under-measures a shrink-wrapped label. */}
          {line ? <Text style={[typography.caption, { color: colors.onDeskMuted, marginTop: spacing.xs }]}>{line}</Text> : null}
        </View>
        {own ?? (buddy && emblem > 0 ? <Buddy mood={buddyMood === 'peek' ? 'happy' : buddyMood} size={emblem} bump={bump} tappable /> : null)}
      </View>
    </View>
  );
}

/** One button in a page's action bar. */
export interface BarAction {
  key: string;
  /** An Ionicons name, or 'speak' (Speak to type's own drawing, `ComposerIcon`). */
  icon: IconName | 'speak';
  label: string;
  onPress: () => void;
  /** The page's main action (save): a filled capsule in this color (an `ActionRow` is pale paper, so wine there). */
  primary?: string;
  /** Icon color (e.g. the year's color for play). */
  tint?: string;
  /** Shown as switched on (its sheet is open, it is recording…). */
  active?: boolean;
  disabled?: boolean;
  /** Working on it: softer, with a turning wheel, not switched off. */
  busy?: boolean;
  accessibilityLabel?: string;
}

/**
 * A page's own buttons at the foot of the screen, where the thumb is, in the manner of One UI's bottom
 * bars: one rounded paper bar of equal places, each an icon with a short handwritten label under it,
 * the main action a filled capsule, a switched-on one sitting on a soft highlight. It is part of the
 * page's column (put it after the ScrollView, which gets `flex: 1`), so it never covers the page:
 * the page ends just above it. On bar pages it leaves room for the bar below; elsewhere it rides up
 * with the keyboard.
 */
export function ActionBar({ actions, withNavBar = true }: { actions: readonly BarAction[]; withNavBar?: boolean }) {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const navSpace = useNavBarSpace();
  // The page's buttons are index tabs on its bottom edge, like the main pages' tabs.
  return <PaperTabs items={actions} bottomInset={withNavBar ? navSpace - spacing.lg : insets.bottom} />;
}

/** Height of a place in an action row: a button and its label. */
export function useActionRowHeight(): number {
  // The same height as the bar: an icon over a label, inside the stitching.
  const { control } = useTheme();
  return control.height + control.stitchInset * 2;
}

/**
 * A row of buttons on a stitched slip (the voice strip on the writing page, the tape deck), made like the bar and every
 * other control: cream card paper, stitched, equal places of a small ink drawing and a printed label, the switched-on one
 * and the main action on the highlighter wash. Anything in `lead` comes before the buttons (the waveform, the cassette).
 */
export function ActionRow({ actions, lead, style }: { actions: readonly BarAction[]; lead?: ReactNode; style?: StyleProp<ViewStyle>; tapes?: boolean }) {
  const theme = useTheme();
  const { sizes, typography, colors, control } = theme;
  const slotH = useActionRowHeight();
  const ink = colors.cardInk;
  const muted = colors.cardMuted;
  return (
    <View style={style}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderRadius: control.radius, padding: control.stitchInset, boxShadow: theme.shadow(undefined, 1) }}>
        <Texture kind="paper" opacity={grain(0.5, theme.dark)} radius={control.radius} />
        <Stitches />
        {lead}
        {actions.map((a) => {
          const on = a.active || !!a.primary;
          // The row is pale paper in both tones, so its main action is always wine.
          // Off, it loses the accent instead of fading (the same rule as PaperTabs and Hardware).
          const off = !!a.primary && !!a.disabled && !a.busy;
          const s = theme.states.accent;
          const fg = off ? muted : a.primary ? s.onRest : a.tint && !on ? a.tint : on ? ink : muted;
          return (
            <PressableScale
              key={a.key}
              haptic={!['play', 'rewind', 'stop'].includes(a.key)}
              love={!!a.primary}
              onPress={a.onPress}
              disabled={a.disabled || a.busy}
              fadeOff={!a.primary}
              accessibilityRole="button"
              accessibilityLabel={a.accessibilityLabel ?? a.label}
              accessibilityState={{ disabled: a.disabled, selected: a.active, busy: a.busy }}
              style={{ flex: 1 }}
            >
              <View style={{ height: slotH - control.stitchInset * 2, ...(a.active && {
                transform: [{ translateY: 1.5 }], borderRadius: control.radius,
                boxShadow: 'inset 0px 2px 4px rgba(30,18,7,0.24)',
              }), alignItems: 'center', justifyContent: 'center' }}>
                {on ? <WashIn color={a.primary ? (off ? s.off : a.busy ? s.working : s.rest) : ink} solid={!!a.primary} pressed={a.primary ? s.pressed : undefined} /> : null}
                {a.busy ? <ActivityIndicator size="small" color={fg} /> : a.icon === 'speak'
                  ? <View style={{ height: sizes.icon - 2, justifyContent: 'center' }}><ComposerIcon name="speak" color={fg} size={sizes.icon - 2} /></View>
                  : <Ionicons name={on ? (a.icon.replace('-outline', '') as IconName) : a.icon} size={sizes.icon - 2} color={fg} />}
                {/* Full width + centred, so Android never under-measures a shrink-wrapped label. */}
                <Text numberOfLines={1} style={[typography.fine, { marginTop: 3, color: off ? muted : a.primary ? s.onRest : on ? ink : muted, fontWeight: on ? '700' : '600', alignSelf: 'stretch', textAlign: 'center', paddingRight: 0 }]}>
                  {a.label}
                </Text>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** Row of floating buttons (and optionally the title) at the top of a screen. */
export function TopBar({ left, right }: { left?: ReactNode; right?: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.topBar, { marginBottom: spacing.lg, gap: spacing.md }]}>
      <View style={[styles.cluster, { gap: spacing.md, flexShrink: 1 }]}>{left}</View>
      <View style={[styles.cluster, { gap: spacing.md }]}>{right}</View>
    </View>
  );
}

interface PanelProps {
  children: ReactNode;
  /** Kept for callers (cards used to be taped and stickered by seed and accent). */
  seed?: string;
  accent?: string;
  accent2?: string;
  paper?: string;
  sticker?: boolean;
  /** Makes it a `DeskCard` (Home and friends only). */
  desk?: boolean;
  /** Made like the bottom bar (Home's tiles, Chat). */
  bar?: boolean;
  /** One sheet, without the page peeking out behind it. */
  single?: boolean;
  /** Drawn as a still texture (default). Off while something inside it moves, e.g. a cassette's reels turning. */
  raster?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * A card: a stack of diary pages, with a red margin, fibres and a soft paper edge. With `desk`, it is a `DeskCard`
 * instead (the page's own colour, lifted): that look is for Home and your friends; settings stay on paper.
 */
export function Panel({ children, paper, desk, bar, single, raster = true, style }: PanelProps) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  if (bar) {
    return <BarCard style={[{ paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, paddingBottom: spacing.md }, style]}>{children}</BarCard>;
  }
  if (desk) {
    return <DeskCard style={[{ paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, paddingBottom: spacing.md }, style]}>{children}</DeskCard>;
  }
  const shape = { borderTopLeftRadius: 2, borderBottomLeftRadius: 2, borderTopRightRadius: 7, borderBottomRightRadius: 7 };
  return (
    <Raster enabled={raster}>
      <View>
        {single ? null : <View style={[StyleSheet.absoluteFill, shape, { backgroundColor: mixHex(paper ?? colors.panel, '#000000', 0.14), transform: [{ translateX: 3 }, { translateY: 3 }], opacity: 0.75 }]} />}
        <View style={[shape, { paddingLeft: spacing.gutter + spacing.sm, paddingRight: spacing.gutter, paddingTop: spacing.lg, paddingBottom: spacing.md }, style]}>
          {/* The sheet itself (paper, shadow, grain). While the card isn't one texture (something inside it moves),
              the sheet still is: its shadow, with uneven corners, was re-masked in software every frame (~10 ms). */}
          <Raster enabled={!raster} fill>
            <View pointerEvents="none" style={[shape, { flex: 1, backgroundColor: paper ?? colors.panel, boxShadow: theme.shadow(undefined, 1) }]}>
              <Texture kind="paper" radius={7} opacity={grain(0.35, theme.dark && !paper)} />
            </View>
          </Raster>
          {children}
        </View>
      </View>
    </Raster>
  );
}

export const DESK_RULE_INSET = 5;

/**
 * A card bound in leather like the diaries and the cupboard: a partner colour for the chosen paper (`theme.card`:
 * cognac on navy, oxblood on ivory…), the leather grain, a gold line tooled just inside the edge, light catching its
 * top edge and a soft deep shadow under it. Text on it uses `theme.card.ink` / `inkMuted` / `gilt`. Still, so it's a
 * texture. For Home and Chat; settings stay on paper.
 */
export function DeskCard({ children, style, raster = true, radius = 18 }: { children: ReactNode; style?: StyleProp<ViewStyle>; raster?: boolean; radius?: number }) {
  const theme = useTheme();
  const { card } = theme;
  return (
    <Raster enabled={raster}>
      <View style={[{
        borderRadius: radius, backgroundColor: card.face, overflow: 'hidden',
        borderWidth: 1, borderColor: withAlpha('#000000', 0.45),
        boxShadow: `${theme.shadow(undefined, 1.4)}, inset 0px 1px 0px ${withAlpha('#FFFFFF', 0.14)}, inset 0px -3px 8px ${withAlpha('#000000', 0.3)}`,
      }, style]}>
        <Texture kind="leather" radius={radius} opacity={0.5} />
        {/* Light falling from the top left across the leather. */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(160deg, ${withAlpha('#FFFFFF', 0.1)} 0%, ${withAlpha('#FFFFFF', 0)} 45%, ${withAlpha('#000000', 0.18)} 100%)` }]} />
        {/* The tooled gold line, like the border pressed into the diaries' covers. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: DESK_RULE_INSET, right: DESK_RULE_INSET, top: DESK_RULE_INSET, bottom: DESK_RULE_INSET, borderRadius: radius - DESK_RULE_INSET, borderWidth: 1, borderColor: withAlpha(card.gilt, 0.55) }} />
        {children}
      </View>
    </Raster>
  );
}

/**
 * Made like the bottom bar (the user's pick for Home's tiles, Chat, Charms and the round search / Add friend buttons):
 * the bar's own paper (`useBarPaper()`: a brighter sheet of the paper by day, the lamp-lit deep shade by night), its
 * grain, the fine gilt rule just inside the edge and the bar's shadow. Text uses `useInkCard()`'s `ink` / `muted` /
 * `accent` (the bar's ink); small icons sit on a `BarBadge`. Still, so it's a texture.
 */
export function useInkCard(): { bg: string; ink: string; muted: string; accent: string; texture: number } {
  const bar = useBarPaper();
  return { bg: bar.bg, ink: bar.ink, muted: bar.muted, accent: bar.ink, texture: bar.texture };
}

/** How much lighter than the bar a card is by lamplight, so it stands off the dark page. */
const CARD_LIFT_NIGHT = 0.07;

/** A bar card's face (Chat's friend rows): lifted off the page, a fine gilt rim, a soft gilt glow and a lit top edge. */
export function barCardFace(theme: ReturnType<typeof useTheme>, bg: string): ViewStyle {
  return {
    backgroundColor: theme.dark ? mixHex(bg, '#FFFFFF', CARD_LIFT_NIGHT) : bg,
    borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(theme.colors.gilt, theme.dark ? 0.35 : 0.3),
    boxShadow: `${theme.shadow(undefined, theme.dark ? 1.4 : 1.8)}, 0px 0px 18px ${withAlpha(theme.colors.gilt, theme.dark ? 0.22 : 0.16)}, inset 0px 1px 0px ${withAlpha('#FFFFFF', theme.dark ? 0.12 : 0.7)}`,
  };
}

/** The sheet you write or speak on at the foot of a page: the bar's own corners, a step lighter than it, no metal rim. (The chat's box, the notes in its place, the recorder.) */
export function writingSheet(theme: ReturnType<typeof useTheme>): ViewStyle {
  const { colors, control } = theme;
  return { borderRadius: control.radius, backgroundColor: colors.raised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardLine, boxShadow: theme.shadow(undefined, 1.4) };
}

export function BarCard({ children, style, raster = true, radius = 18 }: { children: ReactNode; style?: StyleProp<ViewStyle>; raster?: boolean; radius?: number }) {
  const theme = useTheme();
  const card = useInkCard();
  return (
    <Raster enabled={raster}>
      <View style={[{
        // Lifted off the page so each card reads on its own: a touch lighter than the bar by lamplight, a soft glow of
        // the gilt behind it, a lit top edge, and a fine rim.
        borderRadius: radius, overflow: 'hidden', ...barCardFace(theme, card.bg),
      }, style]}>
        <Texture kind="paper" opacity={card.texture} radius={radius} />
        <Stitches radius={radius} />
        {children}
      </View>
    </Raster>
  );
}

/** A round button made like the bar's Write button: the bar's paper and grain, the gilt rule, a soft shadow. */
export function BarButton({ size, children }: { size: number; children?: ReactNode }) {
  const theme = useTheme();
  const card = useInkCard();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: card.bg, alignItems: 'center', justifyContent: 'center', boxShadow: theme.shadow(undefined, 1.6) }}>
      <Texture kind="paper" opacity={card.texture} radius={size / 2} />
      <Stitches radius={size / 2} />
      {children}
    </View>
  );
}

/** Where a labelled bar button sits along the foot of a page (absolute: `left` from the page's left edge). */
export interface BarSlot {
  left: number;
  width: number;
  height: number;
}

/**
 * A labelled capsule made like `BarButton` (the bar's paper, grain, stitches and shadow): an icon and a short word, for
 * actions that sit side by side at the foot of a page (Chat's Search and Add friend), where a round icon alone left
 * people guessing.
 */
export function BarCapsule({ width, height, icon, label, children }: { width: number; height: number; icon: IconName; label: string; children?: ReactNode }) {
  const theme = useTheme();
  const card = useInkCard();
  const { spacing } = theme;
  return (
    <View style={{ width, height, borderRadius: height / 2, backgroundColor: card.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: spacing.sm, paddingHorizontal: spacing.md, boxShadow: theme.shadow(undefined, 1.6) }}>
      <Texture kind="paper" opacity={card.texture} radius={height / 2} />
      <Stitches radius={height / 2} />
      <CapsuleFace icon={icon} label={label}>{children}</CapsuleFace>
    </View>
  );
}

/** What a labelled capsule says, without its paper (Search's fades off as the capsule stretches into the bar). */
export function CapsuleFace({ icon, label, children }: { icon: IconName; label: string; children?: ReactNode }) {
  const card = useInkCard();
  const { typography, spacing, sizes } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
      {children ?? <Ionicons name={icon} size={sizes.icon - 4} color={card.ink} />}
      {/* The tail: Android under-measures the hand and would drop the end of the word. */}
      <Text numberOfLines={1} style={[typography.small, { color: card.ink, fontWeight: '700', flexShrink: 1 }]}>{label}{HAND_TAIL}</Text>
    </View>
  );
}

/** An icon disc on a bar card: the bar's soft gilt wash with a fine gilt ring. */
export function BarBadge({ children, size, style }: { children?: ReactNode; size: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{
      width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
      backgroundColor: withAlpha(colors.gilt, 0.14), borderWidth: StyleSheet.hairlineWidth * 2, borderColor: withAlpha(colors.gilt, 0.6),
    }, style]}>
      {children}
    </View>
  );
}

/** Something small on a desk card (an icon disc, a marker): a disc pressed into the leather with a fine gold ring. */
export function DeskBadge({ children, size, fill, style }: { children?: ReactNode; size: number; fill?: string; style?: StyleProp<ViewStyle> }) {
  const { card } = useTheme();
  return (
    <View style={[{
      width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
      backgroundColor: fill ?? mixHex(card.face, '#000000', 0.25), borderWidth: 1, borderColor: withAlpha(card.gilt, 0.75),
      boxShadow: `inset 0px 1px 3px ${withAlpha('#000000', 0.5)}, 0px 1px 0px ${withAlpha('#FFFFFF', 0.12)}`,
    }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  /** Lettering pressed into the leather: a dark edge under it and a faint lit edge. */
  emboss: { textShadowColor: 'rgba(0, 0, 0, 0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  ruleRow: { flexDirection: 'row', alignItems: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  cluster: { flexDirection: 'row', alignItems: 'center' },
});
