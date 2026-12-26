import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { LaterPicture } from '../../components/CapsuleLetters';
import { CharmInRow } from '../../components/KeepsakeReveal';
import { useLoveRows } from '../../components/Couple';
import { ListGroup, ListRow, PICTURE } from '../../components/ListParts';
import { useNavScroll } from '../../components/NavBar';
import { usePageContentStyle } from '../../components/Screen';
import { Cassette } from '../../components/scrapbook/Cassette';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { YourLetter } from '../../components/YourLetter';
import { useAccount } from '../../hooks/useAccount';
import { useCapsules } from '../../hooks/useCapsules';
import { useCharms } from '../../hooks/useCharms';
import { useToday } from '../../hooks/useData';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import { charmNews } from '../../lib/charmCollection';
import { parseLocalDate } from '../../lib/dates';
import { router } from '../../lib/router';
import { monthName } from '../../lib/yearSpread';
import { laterNow, yourThings, type Thing } from '../../lib/yourThings';
import { useLook, useTheme } from '../../theme';

/**
 * You: a letter addressed to you (your character is its stamp), then what is yours, each shown as the thing itself and in the order it is used
 * (`lib/yourThings.ts`), and Settings at the foot, always in the same place. A line under a name says only what is new; Look says Day or Night, or nobody
 * would know the light is changed in there.
 */
function YouScreen() {
  const { colors, sizes, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const pageContent = usePageContentStyle();
  const onScroll = useNavScroll();
  const today = useToday();
  const { account, words } = useAccount();
  const { items, ready } = useCharms();
  const month = today.slice(0, 7);
  const charm = items.find((c) => c.key === month);
  const shown = charm ?? items[0];
  const { look } = useLook();
  const later = laterNow(useCapsules(), today);
  const love = useLoveRows(!!account?.findable);
  const picture = (icon: 'settings-outline' | 'diamond-outline') => <Ionicons name={icon} size={sizes.icon + 4} color={colors.cardInk} />;

  const things: Record<Thing, ReactNode> = {
    glitter: (
      <ListRow key="glitter" label="Glitter" hint="your charms" onPress={() => router.push('/keepsakes')}
        picture={shown ? <CharmInRow item={shown} size={PICTURE} /> : picture('diamond-outline')}
        sub={charm ? charmNews(charm, today).main : ready ? `${monthName(parseLocalDate(today).month)}’s comes with your next letter` : undefined} />
    ),
    look: <ListRow key="look" label="Look" hint="your paper, light and cassette" value={look.tone === 'dark' ? 'Night' : 'Day'} picture={<Cassette width={PICTURE} title="Lettersplus" />} onPress={() => router.push('/look')} />,
    later: <ListRow key="later" label="Later" hint="letters to your future self" sub={later.line} picture={<LaterPicture width={PICTURE} />} onPress={() => router.push(later.href as never)} />,
    love: love.rows,
  };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={pageContent} onScroll={onScroll} scrollEventThrottle={16}>
        <YourLetter width={width - (spacing.gutter + spacing.xs) * 2} sharing={!!account?.findable} />
        <ListGroup pictured>
          {yourThings({ letterHere: later.here, love: !account?.findable && !account?.available ? null : love.live ? 'live' : 'none' }).map((t) => things[t])}
        </ListGroup>
        <ListGroup pictured>
          {/* A backup you turned off is a choice, said quietly; one that stopped by itself is a problem. */}
          <ListRow label="Settings" picture={picture('settings-outline')} value={words?.nudge} wrong={words?.risk && words.action === 'copy'} onPress={() => router.push('/settings')} />
        </ListGroup>
      </Animated.ScrollView>
      {love.sheets}
    </View>
  );
}

// Memoised, ignoring props, like the other bar pages: the page slider re-renders every page when the route changes.
export default memo(YouScreen, () => true);
