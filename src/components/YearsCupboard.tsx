import { useMemo } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { resolvePhotoUri, type Entry } from '../data';
import { groupByYear, parseLocalDate, yearProgress } from '../lib/dates';
import { useTheme } from '../theme';
import { useBookFlight } from './BookFlight';
import { BookSpine, spineSize } from './scrapbook/BookSpine';
import { BOOK_GAP, CUPBOARD_FRAME, Cupboard, SHELF_INSET } from './scrapbook/Cupboard';
import { MemoryKeepsake } from './MemoryKeepsake';
import { monthName } from '../lib/yearSpread';
import { monthlyKeepsakes } from '../lib/memoryKeepsakes';
import { PressableScale } from './PressableScale';
import { DropIn } from './scrapbook/DropIn';

/**
 * Every year's diary standing in the wooden cupboard, oldest left to newest right, the bunny as a
 * bookend. Tapping a spine pulls the book out (BookFlight) and opens that year. Used on home and on
 * the Years page.
 */
export function YearsCupboard({ entries, today, width, dropFrom = 0 }: { entries: Entry[]; today: string; width: number; dropFrom?: number }) {
  const theme = useTheme();
  const { colors, spacing, scrap, typography, sizes } = theme;
  const flight = useBookFlight();
  const years = useMemo(() => groupByYear(entries), [entries]);
  // The diary as it appears once pulled out (the flying cover), and the books on the shelves.
  const albumW = (width - spacing.xl) / scrap.collageColumns;
  const shelfW = width - CUPBOARD_FRAME * 2 - SHELF_INSET * 2;
  const placed = useMemo(() => monthlyKeepsakes(entries.map((entry) => entry.localDate), today)
    .filter((item) => item.placed), [entries, today]);
  const ornaments = placed.filter((item) => item.kind === 'cupboard').slice(0, shelfW >= 180 ? 2 : 1);
  // Big enough that the clock draws a mark for every day (MemoryKeepsake's detail starts at 56).
  const ornamentSize = 68;
  const decorWidth = ornaments.length * (ornamentSize + 12);
  // Oldest on the left, newest on the right, as you would shelve them; a shelf fills before the next.
  const shelves = useMemo(() => {
    const out: (typeof years)[] = [[]];
    let used = 0;
    for (const group of [...years].reverse()) {
      const w = spineSize(group.year, sizes.spineMax).width + BOOK_GAP;
      if (used + w > shelfW - decorWidth && (out[out.length - 1]?.length ?? 0) > 0) {
        out.push([]);
        used = 0;
      }
      out[out.length - 1]?.push(group);
      used += w;
    }
    return out;
  }, [years, sizes.spineMax, decorWidth, shelfW]);

  if (years.length === 0) {
    return <Text style={[typography.caption, { color: colors.onDeskMuted }]}>Nothing here yet. Add today&apos;s moment.</Text>;
  }
  return (
    <Cupboard
      width={width}
      decor={ornaments.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 7, paddingBottom: 3 }}>
          {ornaments.map((item) => (
            <PressableScale key={`${item.year}-${item.month}`} accessibilityRole="button" accessibilityLabel={`${monthName(item.month)}'s ${item.title}, ${item.progress} of ${item.goal} days. See your keepsakes`}
              onPress={() => router.navigate('/keepsakes')}>
              <MemoryKeepsake item={item} size={ornamentSize} />
            </PressableScale>
          ))}
        </View>
      ) : undefined}
      shelves={shelves.map((shelf) =>
        shelf.map((group, i) => {
          const photo = group.entries.find((entry) => entry.photoPath)?.photoPath;
          const bookmark = photo ? resolvePhotoUri(photo) : undefined;
          const diaryCharms = placed.filter((item) => item.kind === 'diary' && item.year === group.year).slice(0, 4);
          const age = parseLocalDate(today).year - group.year;
          return (
            <DropIn key={group.year} index={i + dropFrom}>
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
      )}
    />
  );
}
