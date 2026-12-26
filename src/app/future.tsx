import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { PillButton } from '../components/Buttons';
import { LaterEnvelope, useLaterWidth } from '../components/CapsuleLetters';
import { CapsuleArrival } from '../components/CapsuleArrival';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { DiaryDock } from '../components/DiaryDock';
import { useLaidDown, type Rect } from '../components/LaterStage';
import { letterNotDeleted } from '../components/LetterSheets';
import { ListGroup, ListRow, SectionLabel } from '../components/ListParts';
import { PressableScale } from '../components/PressableScale';
import { PageHeader, usePageContentStyle } from '../components/Screen';
import { ENVELOPE_RATIO } from '../components/scrapbook/Envelope';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { Sheet, SheetActions } from '../components/Sheet';
import { laterActions, useCapsules } from '../hooks/useCapsules';
import { useToday } from '../hooks/useData';
import { useEnvelopeFit } from '../hooks/useFit';
import { capsuleDate, deleteLaterWords, LATER, sortLater, waitWords, type Capsule } from '../lib/capsule';
import { router } from '../lib/router';
import { useTheme } from '../theme';

/** One envelope of the pile. A new one comes over from where it was sealed (`from`) and slips in at its own place: under those that open sooner. */
function Waiting({ capsule, top, width, from, onPress }: { capsule: Capsule; top: number; width: number; from: Rect | null; onPress: () => void }) {
  const { place, style } = useLaidDown(from);
  return (
    <View ref={place} collapsable={false} style={{ position: 'absolute', top, alignSelf: 'center' }}>
      <Animated.View style={style}>
        <PressableScale accessibilityRole="button" accessibilityLabel={LATER.sealedUntil(capsule.opensOn)} onPress={onPress}><LaterEnvelope width={width} opensOn={capsule.opensOn} /></PressableScale>
      </Animated.View>
    </View>
  );
}

/** Letters sealed for a day to come: one that has arrived leads, the rest lie in a pile in the order they'll open, and the ones already read are listed. */
export default function LaterScreen() {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const today = useToday();
  const content = usePageContentStyle({ thumbBar: true });
  const { sealed, x, y, w, h } = useLocalSearchParams<{ sealed?: string; x?: string; y?: string; w?: string; h?: string }>();
  const { arrived, waiting, read } = sortLater(useCapsules(), today);
  const width = useLaterWidth();
  const fit = useEnvelopeFit(width);
  const height = width * ENVELOPE_RATIO;
  /** What shows of an envelope under the pile: the day it opens. */
  const peek = fit.dayLine + fit.foot + fit.k * 5;
  const [picked, setPicked] = useState<Capsule | null>(null);
  const [asking, setAsking] = useState(false);
  const from = useMemo(() => (w ? { x: Number(x), y: Number(y), width: Number(w), height: Number(h) } : null), [x, y, w, h]);
  const none = !arrived.length && !waiting.length && !read.length;
  const close = () => { setPicked(null); setAsking(false); };
  const words = picked ? deleteLaterWords(picked, today) : null;
  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <Animated.ScrollView contentContainerStyle={[content, { flexGrow: 1 }]}>
        <PageHeader title="Later" hint="letters to your future self" accent={colors.gilt} buddy={false} />
        {arrived.length ? <View>{arrived.map((c) => <CapsuleArrival key={c.id} capsule={c} />)}</View> : null}
        {waiting[0] ? (
          // An envelope on its way here passes over the list below.
          <View style={{ zIndex: 1 }}>
            <SectionLabel title={arrived.length ? 'Still sealed' : 'Opens next'} detail={waitWords(waiting[0], today)} />
            <View style={{ height: height + (waiting.length - 1) * peek, marginTop: spacing.sm }}>
              {/* The last to open lies at the bottom, so it's drawn first. */}
              {waiting.map((c, i) => <Waiting key={c.id} capsule={c} top={i * peek} width={width} from={c.id === sealed ? from : null} onPress={() => setPicked(c)} />).reverse()}
            </View>
          </View>
        ) : null}
        {none ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingBottom: spacing.xxxl }}>
            <LaterEnvelope width={width} />
            <Text style={[typography.print, { color: colors.onDesk, textAlign: 'center', alignSelf: 'stretch' }]}>{LATER.promise}</Text>
          </View>
        ) : null}
        {read.length ? (
          <ListGroup title="Opened" plain>
            {read.map((c) => <ListRow key={c.id} label={capsuleDate(c.writtenOn)} sub={c.text.split('\n').find((l) => l.trim()) ?? (c.photoPath ? 'A photo' : 'A voice note')} onPress={() => router.push(`/capsule/${c.id}`)} />)}
          </ListGroup>
        ) : null}
      </Animated.ScrollView>
      <DiaryDock actions={[
        { key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() },
        { key: 'write', label: 'Write', accessibilityLabel: 'Write a letter for a day to come', icon: 'create-outline', primary: colors.primary, onPress: () => router.push('/capsule/new') },
      ]} />
      {picked && !asking ? (
        <Sheet visible title={LATER.sealedUntil(picked.opensOn)} onClose={close}>
          <Text style={[typography.caption, { color: colors.cardMuted }]}>{`${waitWords(picked, today)}. You sealed it on ${capsuleDate(picked.writtenOn)}, and it stays shut until its day.`}</Text>
          <PillButton label="Delete it unread" icon="trash-outline" onPress={() => setAsking(true)} />
          <SheetActions onCancel={close} cancelLabel={LATER.leave} />
        </Sheet>
      ) : null}
      {picked && words ? (
        <ConfirmSheet visible={asking} title={words.title} message={words.message} danger confirmLabel={words.confirm} confirmIcon="trash-outline" cancelLabel={LATER.leave} onCancel={close}
          onConfirm={() => { close(); laterActions.remove(picked.id).catch(letterNotDeleted); }} />
      ) : null}
    </View>
  );
}
