import { shelfPlaces } from '../lib/charmPlaces';
import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { resolvePhotoUri, type Entry } from '../data';
import { groupByYear, parseLocalDate } from '../lib/dates';
import { useTheme } from '../theme';
import { useBookFlight } from './BookFlight';
import { BookSpine, SPINE_WIDEST, spineSize } from './scrapbook/BookSpine';
import { Cupboard } from './scrapbook/Cupboard';
import { shelfFit } from '../theme/fit';
import { ShelfCharms } from './ShelfCharms';
import { useWindowSky } from '../hooks/useWindowSky';
import { spineLight, type Standing } from '../lib/windowLight';
import { useCharms } from '../hooks/useCharms';
import { DropIn } from './scrapbook/DropIn';

/**
 * Every year's diary standing in its case: this year's alone on the top shelf, the earlier ones below,
 * oldest left to newest right. Tapping a spine pulls the book out (BookFlight) and opens that year. Used on home and on
 * the Years page.
 */
export function YearsCupboard({ entries, today, width, dropFrom = 0, fillHeight = 0, love = false }: {
  entries: Entry[]; today: string; width: number; dropFrom?: number;
  /** Room the bookcase may fill: empty shelves (for the years to come) are added on top until it reaches it. */
  fillHeight?: number;
  /** Love view: the diaries hold only what the two of you wrote to each other. */
  love?: boolean;
}) {
  const theme = useTheme();
  const { colors, spacing, scrap, typography, sizes } = theme;
  const flight = useBookFlight();
  const years = useMemo(() => groupByYear(entries), [entries]);
  // The diary as it appears once pulled out (the flying cover), and the books on the shelves.
  const albumW = (width - spacing.xl) / scrap.collageColumns;
  const fit = useMemo(() => shelfFit(sizes.spineMax), [sizes.spineMax]);
  const shelfW = width - fit.frame * 2 - fit.inset * 2;
  const { placed } = useCharms();
  const ornaments = useMemo(() => placed.filter((a) => a.category === 0), [placed]);
  // Beside the widest a diary gets, with a breath between them.
  const beside = shelfW - sizes.spineMax * SPINE_WIDEST - fit.inset;
  const decorWidth = useMemo(() => shelfPlaces(ornaments.map((a) => a.design), beside, fit.ornamentGap, fit.ornament).width, [ornaments, beside, fit]);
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
      const w = spineSize(group.year, sizes.spineMax).width + fit.gap;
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
  }, [years, thisYear, sizes.spineMax, decorWidth, shelfW, fit]);
  // The page's free room becomes empty shelves above the diaries (years to come), so the bookcase stands tall from
  // the foot of the page and the diaries stay low, under the thumb (2026-12-15, the user's ask). At most three.
  const rowH = spacing.xl + sizes.spineMax + fit.stand + fit.board;
  const builtH = shelves.length * rowH + fit.frame * 2;
  // The empty shelves share the leftover room exactly (a little shorter or taller than a book's shelf), so the bookcase
  // reaches the title without making the page scroll.
  const leftover = fillHeight > 0 ? fillHeight - builtH - 2 : 0;
  const empties = leftover >= rowH * 0.5 ? Math.min(3, Math.max(1, Math.round(leftover / rowH))) : 0;
  const emptyRow = empties ? leftover / empties - fit.board : 0;
  // Books drop in in reading order, shelf by shelf.
  const shelfStart = shelves.map((_, r) => dropFrom + shelves.slice(0, r).reduce((n, shelf) => n + shelf.length, 0));

  // The case's back is a window: the shelves and the diaries are lit by the sky over the person now.
  const outside = useWindowSky();
  const [sky, setSky] = useState<[number, number, number] | null>(null);
  const onSpines = useMemo(() => spineLight(outside, sky), [outside, sky]);
  const rowMins = useMemo(() => [...Array.from({ length: empties }, () => emptyRow), ...shelves.map(() => spacing.xl + sizes.spineMax + fit.stand)], [empties, emptyRow, shelves, spacing.xl, sizes.spineMax, fit]);
  const standing = useMemo(() => shelves.flatMap((shelf, r) => {
    let left = fit.inset;
    return shelf.map((group): Standing => {
      const { width: w, height } = spineSize(group.year, sizes.spineMax);
      const at = { left, right: left + w, height: height - fit.stick, shelf: empties + r };
      left += w + fit.gap;
      return at;
    });
  }), [shelves, empties, sizes.spineMax, fit]);

  // The free part of every board, for the charms: right of its diaries.
  const rooms = useMemo(() => rowMins.map((height, r) => {
    const top = rowMins.slice(0, r).reduce((sum, h) => sum + h + fit.board, 0);
    const diaries = standing.filter((d) => d.shelf === r);
    return { from: diaries.length ? Math.max(...diaries.map((d) => d.right)) + fit.inset : fit.inset, to: width - fit.frame * 2 - fit.inset, foot: top + height - fit.stand, height };
  }), [rowMins, standing, fit, width]);

  if (years.length === 0) {
    return <Text style={[typography.caption, { color: colors.onDeskMuted }]}>{love ? 'Send each other a letter and this year gets its diary.' : 'Seal a letter and this year gets its diary.'}</Text>;
  }
  return (
    <Cupboard
      width={width}
      rowMins={rowMins}
      outside={outside}
      onSky={setSky}
      standing={standing}
      over={ornaments.length ? <ShelfCharms charms={ornaments} rooms={rooms} home={empties} width={width - fit.frame * 2} by={onSpines.by} /> : undefined}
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
                light={onSpines}
                onPress={(frame) => flight.fly({ year: group.year, count: group.entries.length, age, width: albumW, spineMax: sizes.spineMax, bookmark, diaryCharms, light: onSpines, frame })}
              />
            </DropIn>
          );
        }),
      )]}
    />
  );
}
