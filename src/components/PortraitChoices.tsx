import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { selectHaptic } from '../lib/haptics';
import { offeredOptions, PORTRAIT_OPTIONS, PORTRAIT_SECTIONS, PORTRAIT_TABS, type Portrait, type PortraitPart, type PortraitZoom } from '../lib/portrait';
import { useTheme, withAlpha } from '../theme';
import { PressableScale } from './PressableScale';
import { Panel } from './Screen';
import { PORTRAIT_SWATCHES, PortraitPart as PartPicture } from './scrapbook/FilmPortrait';

const SWATCH = 34;
/** A choice's picture, and the tab's own little picture. */
const TILE = 62;
const TAB_PIC = 34;

/**
 * The portrait maker's choices on a paper card, in a few tabs (Face · Eyes · Hair · Style) so it's a short list at a
 * time: one sideways row per part, every option open to everyone. Used by the portrait page and the first run's
 * portrait step.
 */
export function PortraitChoices({ value, onChange }: { value: Portrait; onChange: (next: Portrait) => void }) {
  const { spacing } = useTheme();
  const [tab, setTab] = useState(PORTRAIT_TABS[0]!.key);
  const parts = PORTRAIT_TABS.find((t) => t.key === tab)?.parts ?? [];
  return (
    <Panel single>
      <View style={{ marginBottom: spacing.sm }}>
        <PartTabs value={tab} onChange={setTab} portrait={value} />
      </View>
      {PORTRAIT_SECTIONS.filter((s) => parts.includes(s.part)).map(({ part, label, zoom, swatch }) => (
        <OptionRow
          key={part}
          part={part}
          label={label}
          zoom={zoom}
          swatch={!!swatch}
          portrait={value}
          value={value[part]}
          onPick={(i) => {
            selectHaptic();
            onChange({ ...value, [part]: i });
          }}
        />
      ))}
    </Panel>
  );
}

/**
 * The maker's tabs: four equal places in a row, each a little round picture of you looking at that area (your whole
 * face, your eyes, your hair, your clothes) over a short label; the chosen one is a filled ink tab exactly its own size.
 */
function PartTabs({ value, onChange, portrait }: { value: string; onChange: (key: string) => void; portrait: Portrait }) {
  const { colors, typography, spacing } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: withAlpha(colors.ink, 0.06), borderColor: withAlpha(colors.ink, 0.15) }]}>
      {PORTRAIT_TABS.map((t) => {
        const on = t.key === value;
        return (
          <PressableScale
            key={t.key}
            onPress={() => {
              if (on) return;
              selectHaptic();
              onChange(t.key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            style={{ flex: 1 }}
          >
            <View style={[styles.tab, { backgroundColor: on ? colors.ink : 'transparent', paddingVertical: spacing.xs }]}>
              <View style={[styles.tabPic, { borderColor: on ? colors.panel : withAlpha(colors.ink, 0.2) }]}>
                <PartPicture portrait={portrait} zoom={t.zoom} size={TAB_PIC} />
              </View>
              <Text numberOfLines={1} style={[typography.label, { color: on ? colors.panel : colors.ink, fontSize: 16, lineHeight: 20, textAlign: 'center', alignSelf: 'stretch' }]}>
                {`${t.label} `}
              </Text>
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

/**
 * One part's choices as a sideways row. It keeps its chosen option in view: placed there when it opens, and slid
 * to it when it changes (Surprise me) and is off to one side.
 */
function OptionRow({ part, label, zoom, swatch, portrait, value, onPick }: {
  part: PortraitPart; label: string; zoom: PortraitZoom; swatch: boolean; portrait: Portrait; value: number; onPick: (i: number) => void;
}) {
  const { colors, spacing, typography } = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  const items = useRef<{ x: number; w: number }[]>([]);
  const view = useRef({ x: 0, w: 0 });
  const placed = useRef(false);
  const reveal = (animated: boolean) => {
    const item = items.current[value];
    const { x, w } = view.current;
    if (!item || !w) return;
    if (item.x >= x && item.x + item.w <= x + w) return;
    scroller.current?.scrollTo({ x: Math.max(0, item.x - spacing.lg), animated });
  };
  useEffect(() => {
    if (placed.current) reveal(true);
    // Only when the choice changes; `reveal` reads the latest positions from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <View style={{ paddingVertical: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
        <Text style={[typography.stamp, { color: colors.ink, letterSpacing: 1.6 }]}>{label.toUpperCase()}</Text>
        {/* The chosen one's name, quietly: the pictures say what it is. */}
        {swatch ? null : <Text numberOfLines={1} style={[typography.caption, { color: colors.inkMuted, flex: 1 }]}>{`${PORTRAIT_OPTIONS[part][value] ?? ''} `}</Text>}
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          view.current.x = e.nativeEvent.contentOffset.x;
        }}
        onLayout={(e) => {
          view.current.w = e.nativeEvent.layout.width;
        }}
        contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.sm, paddingRight: spacing.lg }}
      >
        {offeredOptions(part).map((i) => {
          const option = PORTRAIT_OPTIONS[part][i]!;
          const chosen = value === i;
          const color = swatch ? PORTRAIT_SWATCHES[part]?.[i] : undefined;
          return (
            <PressableScale
              key={option}
              onPress={() => onPick(i)}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                items.current[i] = { x, w: width };
                if (i === value && !placed.current) {
                  placed.current = true;
                  requestAnimationFrame(() => reveal(false));
                }
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: chosen }}
              accessibilityLabel={`${label} ${option}`}
            >
              {color ? (
                <View style={[styles.swatchRing, { borderColor: chosen ? colors.ink : 'transparent' }]}>
                  <View style={[styles.swatch, { backgroundColor: color, borderColor: withAlpha(colors.ink, 0.25) }]} />
                </View>
              ) : (
                <View style={[styles.tileRing, { borderColor: chosen ? colors.ink : 'transparent' }]}>
                  <View style={[styles.tile, { borderColor: withAlpha(colors.ink, chosen ? 0.4 : 0.18) }]}>
                    <PartPicture portrait={{ ...portrait, [part]: i }} zoom={zoom} size={TILE} />
                  </View>
                </View>
              )}
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth * 2 },
  tab: { alignItems: 'center', justifyContent: 'center', borderRadius: 10, minHeight: 64, gap: 2 },
  tabPic: { width: TAB_PIC + 4, height: TAB_PIC + 4, borderRadius: (TAB_PIC + 4) / 2, borderWidth: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  tileRing: { padding: 3, borderRadius: 16, borderWidth: 2 },
  tile: { width: TILE, height: TILE, borderRadius: 12, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  swatchRing: { padding: 3, borderRadius: SWATCH, borderWidth: 1.5 },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: SWATCH / 2, borderWidth: StyleSheet.hairlineWidth * 2 },
});

