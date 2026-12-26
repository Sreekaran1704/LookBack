import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { LaterEnvelope } from '../../components/CapsuleLetters';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { LATER_AWAY, LaterStage, measureIn, useLaterRest, type Rect, type ViewRef } from '../../components/LaterStage';
import { letterNotDeleted } from '../../components/LetterSheets';
import { PressableScale } from '../../components/PressableScale';
import { ActionBar, PageHeader, usePageContentStyle, type BarAction } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { ScrapObject } from '../../components/scrapbook/ScrapObject';
import { resolveVoiceUri } from '../../data';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { laterActions, useCapsule } from '../../hooks/useCapsules';
import { useToday } from '../../hooks/useData';
import { useVoicePlayback } from '../../hooks/useVoicePlayback';
import { useWindowDimensions } from '../../hooks/useWindowDimensions';
import { capsuleDate, capsulePage, deleteLaterWords, isOpen, LATER, waitWords } from '../../lib/capsule';
import { router } from '../../lib/router';
import { useTheme } from '../../theme';

/**
 * One letter for later. Sealed: its envelope and how long it still has. Here and unread: tapped on Home or Later (`x`, `y`, `w`, `h` say where it lay), its
 * envelope comes over and opens; reached any other way, it waits here for your tap. Read: the letter.
 */
export default function ReadCapsuleScreen() {
  const { id, x, y, w, h } = useLocalSearchParams<{ id: string; x?: string; y?: string; w?: string; h?: string }>();
  const today = useToday();
  const { width } = useWindowDimensions();
  const { colors, spacing, typography, motion } = useTheme();
  const content = usePageContentStyle({ thumbBar: true });
  const ready = useAfterTransition(w ? 0 : motion.screenFallbackMs);
  const reduced = useReducedMotion();
  const navigation = useNavigation();
  const rest = useLaterRest();
  const root = useRef<ViewRef>(null);
  const place = useRef<ViewRef>(null);
  const [asking, setAsking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const capsule = useCapsule(id);
  const due = !!capsule && isOpen(capsule, today);
  /** The page's own place and where the envelope lay, once it's on its way out. */
  const [opening, setOpening] = useState<{ letter: Rect; from: Rect | null } | null>(null);
  const [out, setOut] = useState(false);
  const reading = due && (out || !!capsule?.openedAt) && !opening;
  const sealedHere = !!capsule && !reading && !opening;
  const voice = useVoicePlayback(ready && reading && capsule?.voicePath ? resolveVoiceUri(capsule.voicePath) : null);
  const page = useMemo(() => (capsule ? capsulePage(capsule) : null), [capsule]);
  const pageW = width - (spacing.gutter + spacing.xs) * 2;

  const open = (from: Rect | null) => measureIn(root.current, place.current, (letter) => (letter ? setOpening({ letter, from }) : setOut(true)));
  const flown = useRef(false);
  const flies = !!w && due && !capsule?.openedAt;
  useEffect(() => {
    if (!flies || !ready || flown.current) return;
    flown.current = true;
    root.current?.measureInWindow((rx, ry) => open({ x: Number(x) - rx, y: Number(y) - ry, width: Number(w), height: Number(h) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flies, ready]);
  useEffect(() => {
    // It came from its place, but goes back like any page: by then the letter has left its envelope.
    if (w) navigation.setOptions({ animation: 'slide_from_right' } as never);
    return () => LATER_AWAY.set('');
  }, [w, navigation]);

  function opened() {
    setOpening(null);
    setOut(true);
    void laterActions.open(id).catch(() => undefined);
  }

  async function remove() {
    setAsking(false);
    setRemoving(true);
    try {
      await laterActions.remove(id);
      router.back();
    } catch {
      setRemoving(false);
      letterNotDeleted();
    }
  }

  const actions: BarAction[] = [{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }];
  if (capsule && !opening) actions.push({ key: 'delete', label: 'Delete', icon: 'trash-outline', disabled: removing, onPress: () => setAsking(true) });
  // A letter read is answered by writing the next one.
  if (reading) actions.push({ key: 'write', label: 'Write', icon: 'create-outline', primary: colors.primary, accessibilityLabel: 'Write the next letter for later', onPress: () => router.replace('/capsule/new') });
  const words = capsule ? deleteLaterWords(capsule, today) : null;
  const arrived = capsule && due ? { writtenOn: capsule.writtenOn, on: capsule.opensOn } : undefined;
  const envelope = capsule ? <LaterEnvelope width={rest.width} opensOn={capsule.opensOn} arrived={arrived} /> : null;
  return (
    <View ref={root} collapsable={false} style={{ flex: 1 }}>
      <Animated.View entering={w ? FadeIn.duration(motion.imageFadeMs) : undefined} style={StyleSheet.absoluteFill}><PaperBackground variant="dots" desk /></Animated.View>
      <ScrollView scrollEnabled={reading} contentContainerStyle={content}>
        {capsule === null ? <PageHeader title="This letter is gone" subtitle="It was deleted, here or on another phone." accent={colors.gilt} buddy={false} /> : null}
        {capsule && due ? (
          // Laid out from the start, so the letter knows where it will lie.
          <View style={reading ? null : styles.away} pointerEvents={reading ? 'auto' : 'none'}>
            <PageHeader title="From your past self" accent={colors.gilt} buddy={false} subtitle={`Sealed on ${capsuleDate(capsule.writtenOn)}`} />
            <View ref={place} collapsable={false} style={{ alignSelf: 'center', marginTop: spacing.xl }}>
              {page ? <ScrapObject entry={page} voicePlayer={voice} width={pageW} /> : null}
            </View>
          </View>
        ) : null}
      </ScrollView>
      {sealedHere && !flies ? (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <View style={{ position: 'absolute', left: rest.x, top: rest.y }}>
            {due ? <PressableScale accessibilityRole="button" accessibilityLabel={`A letter you sealed on ${capsuleDate(capsule.writtenOn)}. Open it`} onPress={() => open(null)}>{envelope}</PressableScale> : envelope}
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', left: spacing.gutter, right: spacing.gutter, top: rest.y + rest.height + spacing.xl, gap: spacing.xs }}>
            <Text style={[typography.heading, { color: colors.onDesk, textAlign: 'center' }]}>{due ? 'Tap to open it' : waitWords(capsule, today)} </Text>
            <Text style={[typography.caption, { color: colors.onDeskMuted, textAlign: 'center' }]}>{`You sealed it on ${capsuleDate(capsule.writtenOn)}`}</Text>
          </View>
        </View>
      ) : null}
      {opening && page && capsule ? (
        <LaterStage way="open" letter={opening.letter} from={opening.from} opensOn={capsule.opensOn} arrived={arrived} onDone={opened}>
          <ScrapObject entry={page} width={pageW} raster={false} />
        </LaterStage>
      ) : null}
      <Animated.View entering={w && !reduced ? FadeIn.duration(motion.imageFadeMs) : undefined}><ActionBar withNavBar={false} actions={actions} /></Animated.View>
      {words ? <ConfirmSheet visible={asking} title={words.title} message={words.message} danger confirmLabel={words.confirm} confirmIcon="trash-outline" cancelLabel={due ? 'Keep it' : LATER.leave}
        onCancel={() => setAsking(false)} onConfirm={() => void remove()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ away: { opacity: 0 } });
