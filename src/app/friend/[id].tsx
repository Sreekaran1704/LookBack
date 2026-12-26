import { ListGroup, ListRow } from '../../components/ListParts';
import { PinAndMute } from '../../components/PinAndMute';
import { removeWords } from '../../lib/farewells';
import { useCouple } from '../../hooks/useCouple';
import { FarewellSheet } from '../../components/FarewellSheet';
import { GestureDetector } from 'react-native-gesture-handler';
import { removeFriend } from '../../data/social/postman';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../lib/router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { InviteOnProfile } from '../../components/Couple';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { DiaryDock } from '../../components/DiaryDock';
import { PersonSeal } from '../../components/PersonSeal';
import { PressableScale } from '../../components/PressableScale';
import { ReportSheet } from '../../components/ReportSheet';
import { ActionRow, PageHeader, Panel, usePageContentStyle, useInkCard } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { addPersonWidget } from '../../widget';
import { settingsRepository } from '../../data';
import { sharingRepository } from '../../data/sharingRepository';
import { useAppOpen } from '../../hooks/useAppOpen';
import { useAllEntries } from '../../hooks/useData';
import { useGivenPages, usePeople, useReceivedLetters } from '../../hooks/useSharing';
import { formatDisplayDate } from '../../lib/dates';
import { groupByPerson } from '../../lib/sharedPeople';
import { useTheme, withAlpha } from '../../theme';

const BIG_SEAL = 140;

/**
 * A friend's profile, its own page (opened from their portrait at the top of your chat, growing out of it): their
 * portrait big, whether you're friends, the best-friend heart, Show on widget (with a note on what that does), Remove,
 * Block (and report, App Store rule 1.2),
 * and "Your memories together": only the pages you've given each other, no words.
 */
export default function FriendScreen() {
  const { id, x, y } = useLocalSearchParams<{ id: string; x?: string; y?: string }>();
  const open = useAppOpen({ x, y });
  const theme = useTheme();
  const bar = useInkCard();
  const { colors, typography, spacing } = theme;
  const content = usePageContentStyle({ thumbBar: true });
  const people = usePeople();
  const letters = useReceivedLetters();
  const given = useGivenPages(id);
  const { data: entries } = useAllEntries();
  const [removing, setRemoving] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [widgetNote, setWidgetNote] = useState(false);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const load = () => settingsRepository.getWidgetPerson().then((p) => setPinned(p === id), () => undefined);
    load();
    return settingsRepository.subscribe(load);
  }, [id]);

  const group = groupByPerson(people, letters).find((g) => g.id === id) ?? null;
  const person = group?.person ?? null;
  const name = group?.name ?? 'Someone';
  const best = !!person?.best;
  // Three across, filling the card's own width whatever the screen.
  const [gridW, setGridW] = useState(0);
  const tile = Math.floor((gridW - spacing.sm * 2) / 3);
  const couple = useCouple();

  // The memories you've given each other: pages only, newest first.
  const memories = [
    ...(group?.letters ?? []).map((l) => ({ key: `in-${l.id}`, at: l.receivedAt, date: l.memoryDate, photo: l.photoPath, voice: !!l.voicePath, open: () => router.push(`/letter/${l.id}`) })),
    ...given.map((g) => {
      const entry = entries?.find((e) => e.id === g.entryId) ?? null;
      return { key: `out-${g.id}`, at: g.givenAt, date: entry?.localDate ?? g.memoryDate, photo: entry?.photoPath ?? null, voice: !!entry?.voicePath, open: entry ? () => router.push(`/memory/${entry.id}`) : null };
    }),
    // A page you gave that isn't in your diary any more has nothing to show here (the chat still says it was sent).
  ].filter((m) => m.open).sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, open.scrimStyle]} />
    <GestureDetector gesture={open.swipe}>
    <Animated.View style={open.style} onLayout={open.onLayout} renderToHardwareTextureAndroid={open.layer} needsOffscreenAlphaCompositing={false}>
      <PaperBackground variant="dots" desk />
      <ScrollView contentContainerStyle={content}>
        <PageHeader title={name} subtitle={person?.friends ? undefined : person ? 'Waiting for them to add you back' : 'Not your friend any more'} accent={colors.gilt} buddy={false} />
        {group ? (
          <View style={{ alignItems: 'center' }}>
            {/* The film portrait is an SVG (painted on the CPU): a plain frame stands in until the page has opened. */}
            {open.ready ? <PersonSeal name={group.name} portrait={group.portrait} size={BIG_SEAL} hole={colors.desk} /> : <View style={{ width: (BIG_SEAL * 64) / 78, height: BIG_SEAL, borderRadius: 3, backgroundColor: colors.ink }} />}
            <View style={{ alignSelf: 'stretch' }}><InviteOnProfile id={id} name={name} onTalk={open.close} /></View>
          </View>
        ) : null}
        {person ? (
          // One row, like every other control strip in the diary: best friend · widget. Leaving someone waits at the foot of the page.
          <ActionRow actions={[
            { key: 'best', icon: best ? 'heart' : 'heart-outline', label: 'Best friend', active: best,
              accessibilityLabel: best ? 'Best friends. Tap to undo' : 'Make them your best friend', onPress: () => void sharingRepository.setBest(id, !best) },
            { key: 'widget', icon: 'apps-outline', label: pinned ? 'On widget' : 'Widget', active: pinned,
              accessibilityLabel: pinned ? 'On your widget. Tap to take them off' : 'Show them on your widget',
              onPress: () => {
                if (pinned) {
                  void settingsRepository.setWidgetPerson(null);
                  return;
                }
                void settingsRepository.setWidgetPerson(id);
                // Not on the home screen yet: the phone's own question puts it there. A home screen that can't ask gets told how.
                void addPersonWidget().then((asked) => { if (!asked) setWidgetNote(true); });
              } },
          ]} />
        ) : null}
        {open.ready ? (
          <Panel bar>
            <Text style={[typography.heading, { color: bar.ink, marginBottom: spacing.sm }]}>Your memories together</Text>
            {memories.length ? (
              <View onLayout={(e) => setGridW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {gridW > 0 && memories.map((m) => (
                  <PressableScale key={m.key} onPress={m.open ?? undefined} disabled={!m.open} accessibilityRole="button" accessibilityLabel={`The page from ${m.date ? formatDisplayDate(m.date) : 'that day'}`}>
                    {m.photo ? (
                      <Image source={{ uri: sharingRepository.fileUri(m.photo) }} style={{ width: tile, height: tile, borderRadius: 6 }} contentFit="cover" />
                    ) : (
                      <View style={{ width: tile, height: tile, borderRadius: 6, backgroundColor: withAlpha(bar.ink, 0.07), alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                        <Ionicons name={m.voice ? 'recording-outline' : 'document-text-outline'} size={30} color={bar.muted} />
                        <Text style={[typography.fine, { color: bar.muted, textAlign: 'center', alignSelf: 'stretch' }]}>{m.date ? formatDisplayDate(m.date) : ''}</Text>
                      </View>
                    )}
                  </PressableScale>
                ))}
              </View>
            ) : (
              <Text style={[typography.caption, { color: bar.muted }]}>{person?.friends ? `Open any letter and tap Give to send ${name} the first.` : 'Nothing passed between you.'}</Text>
            )}
          </Panel>
        ) : null}
        {person && open.ready ? (
          <PinAndMute person={person} />
        ) : null}
        {person && open.ready ? (
          <ListGroup>
            <ListRow icon="person-remove-outline" label={`Remove ${name}`} onPress={() => setRemoving(true)} />
            <ListRow icon="hand-left-outline" label="Block or report" onPress={() => setBlocking(true)} />
          </ListGroup>
        ) : null}
      </ScrollView>
      <DiaryDock actions={[{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: open.close }]} />
      <ConfirmSheet
        visible={widgetNote}
        single
        title={`${name} is on your home screen`}
        message={`Your friend widget now shows what ${name} says last, and you can answer it there. Not there yet? Hold your home screen and add it.`}
        confirmLabel="All right"
        cancelLabel="All right"
        onConfirm={() => setWidgetNote(false)}
        onCancel={() => setWidgetNote(false)}
      />
      <FarewellSheet
        visible={removing}
        words={removeWords(name, couple.status === 'together' && couple.partner === id)}
        icon="person-remove-outline"
        onConfirm={() => {
          setRemoving(false);
          void removeFriend(id).then(() => router.dismissTo('/shared'));
        }}
        onCancel={() => setRemoving(false)}
      />
      <ReportSheet visible={blocking} mode="block" personId={id} name={name} onClose={() => setBlocking(false)} onBlocked={() => router.dismissTo('/shared')} />
    </Animated.View>
    </GestureDetector>
    </>
  );
}
