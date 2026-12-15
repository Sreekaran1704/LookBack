import { cupboardTarget } from './keepsakeTargets';
import { useMemo } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { resolvePhotoUri, type Entry } from '../data';
import { groupByYear, parseLocalDate, yearProgress } from '../lib/dates';
import { useTheme } from '../theme';
import { useBookFlight } from './BookFlight';
import { BookSpine, spineSize } from './scrapbook/BookSpine';
import { BOOK_GAP, CROWN_H, CUPBOARD_FOOT, CUPBOARD_FRAME, Cupboard, SHELF_BOARD, SHELF_INSET } from './scrapbook/Cupboard';
import { CharmArt } from './CharmArt';
import { monthName } from '../lib/yearSpread';
import { useCharms } from '../hooks/useCharms';
import { PressableScale } from './PressableScale';
import { DropIn } from './scrapbook/DropIn';

/**
 * Every year's diary standing in the wooden cupboard: this year's alone on the top shelf, the earlier ones below,
 * oldest left to newest right. Tapping a spine pulls the book out (BookFlight) and opens that year. Used on home and on
 * the Years page.
 */
export function YearsCupboard({ entries, today, width, dropFrom = 0, fillHeight = 0 }: {
  entries: Entry[]; today: string; width: number; dropFrom?: number;
  /** Room the bookcase may fill: empty shelves (for the years to come) are added on top until it reaches it. */
  fillHeight?: number;
}) {
  const theme = useTheme();
  const { colors, spacing, scrap, typography, sizes } = theme;
  const flight = useBookFlight();
  const years = useMemo(() => groupByYear(entries), [entries]);
  // The diary as it appears once pulled out (the flying cover), and the books on the shelves.
  const albumW = (width - spacing.xl) / scrap.collageColumns;
  const shelfW = width - CUPBOARD_FRAME * 2 - SHELF_INSET * 2;
  const { placed } = useCharms();
  const ornaments = placed.filter((a) => a.category === 0);
  const ornamentSize = Math.min(68, Math.max(22, (shelfW - sizes.spineMax * 0.45 - 20) / Math.max(1, ornaments.length) - 8));
  const decorWidth = ornaments.length * (ornamentSize + 8);
  const thisYear = parseLocalDate(today).year;
  // This year's diary stands on the top shelf by itself (the one you're writing in, with the clock beside it); every
  // earlier year shares the shelves under it, oldest on the left, as many to a shelf as fit (five or six).
  const shelves = useMemo(() => {
    const current = years.filter((group) => group.year >= thisYear);
    const older = years.filter((group) => group.year < thisYear).reverse();
    const out: (typeof years)[] = current.length ? [current] : [];
    let used = 0;
    let room = 0;
    for (const group of older) {
      const w = spineSize(group.year, sizes.spineMax).width + BOOK_GAP;
      if (out.length === 0 || used + w > room) {
        out.push([]);
        used = 0;
        // With no diary for this year yet, the clock shares the first shelf.
        room = shelfW - (out.length === 1 ? decorWidth : 0);
      }
      out[out.length - 1]?.push(group);
      used += w;
    }
    return out;
  }, [years, thisYear, sizes.spineMax, decorWidth, shelfW]);
  // The page's free room becomes empty shelves above the diaries (years to come), so the bookcase stands tall from
  // the foot of the page and the diaries stay low, under the thumb (2026-12-15, the user's ask). At most three.
  const rowH = spacing.xl + sizes.spineMax + SHELF_BOARD;
  const builtH = CROWN_H + shelves.length * rowH + CUPBOARD_FOOT;
  // The empty shelves share the leftover room exactly (a little shorter or taller than a book's shelf), so the bookcase
  // reaches the title without making the page scroll.
  const leftover = fillHeight > 0 ? fillHeight - builtH - 2 : 0;
  const empties = leftover >= rowH * 0.5 ? Math.min(3, Math.max(1, Math.round(leftover / rowH))) : 0;
  const emptyRow = empties ? leftover / empties - SHELF_BOARD : 0;
  // Books drop in in reading order, shelf by shelf.
  const shelfStart = shelves.map((_, r) => dropFrom + shelves.slice(0, r).reduce((n, shelf) => n + shelf.length, 0));

  if (years.length === 0) {
    return <Text style={[typography.caption, { color: colors.onDeskMuted }]}>Nothing here yet. Add today&apos;s moment.</Text>;
  }
  return (
    <Cupboard
      width={width}
      decorShelf={empties}
      rowMins={[...Array.from({ length: empties }, () => emptyRow), ...shelves.map(() => spacing.xl + sizes.spineMax)]}
      decor={ornaments.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 7, paddingBottom: 3 }}>
          {ornaments.map((item, index) => (
            <PressableScale key={`${item.year}-${item.month}`} accessibilityRole="button" accessibilityLabel={`${monthName(item.month)}'s ${item.title}, ${item.progress} of ${item.goal} days. See your keepsakes`}
              onPress={() => router.navigate('/keepsakes')}>
              <View ref={index === 0 ? cupboardTarget : undefined} collapsable={false}>
                <CharmArt item={item} size={ornamentSize} />
              </View>
            </PressableScale>
          ))}
        </View>
      ) : undefined}
      shelves={[...Array.from({ length: empties }, () => []), ...shelves.map((shelf, r) =>
        shelf.map((group, i) => {
          const photo = group.entries.find((entry) => entry.photoPath)?.photoPath;
          const bookmark = photo ? resolvePhotoUri(photo) : undefined;
          const diaryCharms = placed.filter((item) => item.category === 1);
          const age = parseLocalDate(today).year - group.year;
          return (
            <DropIn key={group.year} index={(shelfStart[r] ?? dropFrom) + i}>
              <BookSpine
                year={group.year}
                bookmark={bookmark}
                diaryCharms={diaryCharms}
                count={group.entries.length}
                age={age}
                maxHeight={sizes.spineMax}
                hidden={flight.flying === group.year}
                fill={age > 0 ? 1 : yearProgress(today)}
                onPress={(frame) => flight.fly({ year: group.year, count: group.entries.length, age, width: albumW, spineMax: sizes.spineMax, bookmark, diaryCharms, frame })}
              />
            </DropIn>
          );
        }),
      )]}
    />
  );
}
