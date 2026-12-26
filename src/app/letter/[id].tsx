import { File, Paths } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../lib/router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { DiaryDock } from '../../components/DiaryDock';
import { PageHeader, usePageContentStyle } from '../../components/Screen';
import { DiaryPage } from '../../components/scrapbook/DiaryPage';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { LiftedCassette, TapeRecorder, useCassetteLift } from '../../components/scrapbook/TapeRecorder';
import { sharingRepository } from '../../data/sharingRepository';
import { useReceivedLetter } from '../../hooks/useSharing';
import { useTapeDeck } from '../../hooks/useTapeDeck';
import { useVoicePlayback } from '../../hooks/useVoicePlayback';
import { formatDiaryDate, formatDiaryDateShort, formatDisplayDate, toLocalDate } from '../../lib/dates';
import { useTheme } from '../../theme';

const uriOf = (path: string | null) => (path ? new File(Paths.document, path).uri : null);

/** A page someone gave you, read from this phone (it came from theirs directly, or sealed through the mailbox). */
export default function LetterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography, spacing } = useTheme();
  const content = usePageContentStyle({ thumbBar: true });
  const letter = useReceivedLetter(id);
  const [cardW, setCardW] = useState(300);
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    if (letter && !letter.openedAt) void sharingRepository.markOpened(letter.id);
  }, [letter]);
  const photo = uriOf(letter?.photoPath ?? null);
  const voice = uriOf(letter?.voicePath ?? null);
  const player = useVoicePlayback(voice);
  const deck = useTapeDeck(player);
  const lift = useCassetteLift(deck);
  const label = letter?.voiceTitle || 'Something for you';
  const voiceOnly = !!voice && !letter?.body && !photo;
  const reached = letter ? toLocalDate(new Date(letter.receivedAt)) : '';
  return (
    <View style={{ flex: 1 }}>
      <PaperBackground desk />
      <ScrollView contentContainerStyle={content}>
        <PageHeader
          title={letter ? `From ${letter.senderName}` : 'A page for you'}
          subtitle={letter === null ? 'It isn’t on this phone any more' : ''}
          accent={colors.gilt}
          buddy={false}
        />
        {letter ? (
          <>
            {/* The same page a letter of your own is written on (`DiaryPage`), so its date is said once, on the page. */}
            <View style={{ gap: spacing.md }} onLayout={(e) => setCardW(e.nativeEvent.layout.width)}>
              {/* Only a voice: the cassette is the letter, tucked into its page (tap it to listen), not a strip on an empty one. */}
              {letter.body || photo || voice ? <DiaryPage sheet={!voice} width={cardW} text={letter.body} uri={photo} voice={voiceOnly ? { ms: letter.voiceMs, title: letter.voiceTitle, player: player ?? undefined } : undefined} date={formatDiaryDate(letter.memoryDate)} shortDate={formatDiaryDateShort(letter.memoryDate)} /> : null}
              {reached === letter.memoryDate ? null : <Text style={[typography.caption, { color: colors.onDeskMuted }]}>Reached you {formatDisplayDate(reached)}</Text>}
            </View>
            {voice && player && !voiceOnly ? <TapeRecorder width={cardW} player={player} label={label} deck={deck} lift={lift} /> : null}
          </>
        ) : null}
      </ScrollView>
      <DiaryDock
        actions={[
          { key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() },
          ...(letter ? [{ key: 'remove', label: 'Delete', icon: 'trash-outline' as const, onPress: () => setRemoving(true) }] : []),
        ]}
      />
      {voice && player && !voiceOnly ? <LiftedCassette lift={lift} label={label} player={player} deck={deck} /> : null}
      <ConfirmSheet
        visible={removing}
        title={`Delete what ${letter?.senderName ?? 'they'} sent you?`}
        message="It’s gone for good. To read it again, you’d have to ask them for it."
        danger confirmLabel="Delete"
        confirmIcon="trash-outline"
        onConfirm={() => {
          setRemoving(false);
          void sharingRepository.removeLetter(id).then(() => router.back());
        }}
        onCancel={() => setRemoving(false)}
      />
    </View>
  );
}
