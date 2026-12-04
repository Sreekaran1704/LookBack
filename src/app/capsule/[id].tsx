import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { CapsuleEnvelope } from '../../components/CapsuleLetters';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { ActionBar, PageFooter, PageHeader, usePageContentStyle, type BarAction } from '../../components/Screen';
import { PaperBackground } from '../../components/scrapbook/PaperBackground';
import { ScrapObject } from '../../components/scrapbook/ScrapObject';
import { capsulesRepository, resolveVoiceUri } from '../../data';
import { useAfterTransition } from '../../hooks/useAfterTransition';
import { useCapsule } from '../../hooks/useCapsules';
import { useToday } from '../../hooks/useData';
import { useVoicePlayback } from '../../hooks/useVoicePlayback';
import { capsuleDate, capsulePage, isOpen, sealedLabel } from '../../lib/capsule';
import { useTheme } from '../../theme';

export default function ReadCapsuleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday();
  const { width } = useWindowDimensions();
  const { colors, spacing, typography, motion } = useTheme();
  const content = usePageContentStyle({ thumbBar: true });
  const ready = useAfterTransition(motion.screenFallbackMs);
  const [asking, setAsking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const capsule = useCapsule(id);
  const due = !!capsule && isOpen(capsule, today);
  const readable = ready && due;
  const voice = useVoicePlayback(readable && capsule?.voicePath ? resolveVoiceUri(capsule.voicePath) : null);
  const opened = capsule?.openedAt;
  useEffect(() => {
    if (readable && !opened) void capsulesRepository.markOpened(id).catch(() => undefined);
  }, [readable, opened, id]);

  async function remove() {
    setAsking(false);
    setRemoving(true);
    try {
      await capsulesRepository.remove(id);
      router.back();
    } catch (error) {
      setRemoving(false);
      Alert.alert('Your letter could not be removed', error instanceof Error ? error.message : String(error));
    }
  }

  const actions: BarAction[] = [{ key: 'back', label: 'Back', icon: 'chevron-back', onPress: () => router.back() }];
  if (capsule) actions.push({ key: 'delete', label: 'Delete', icon: 'trash-outline', disabled: removing, onPress: () => setAsking(true) });
  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <ScrollView contentContainerStyle={content}>
        <PageHeader title={due ? 'From your past self' : 'A sealed letter'} accent={colors.gilt} buddy={false}
          subtitle={capsule ? `Sealed on ${capsuleDate(capsule.writtenOn)}` : capsule === null ? 'This letter is no longer here.' : undefined} />
        {capsule && readable ? (
          <Animated.View entering={FadeIn.duration(motion.imageFadeMs)} style={{ alignItems: 'center' }}>
            <ScrapObject entry={capsulePage(capsule)} voicePlayer={voice} width={width - spacing.xxxl} />
          </Animated.View>
        ) : capsule ? (
          <View style={{ alignItems: 'center', gap: spacing.md }}>
            <CapsuleEnvelope />
            {!due ? <Text style={[typography.caption, { color: colors.onDesk }]}>{sealedLabel(capsule, today)}</Text> : null}
          </View>
        ) : null}
        <PageFooter label="a letter to yourself" />
      </ScrollView>
      <ActionBar withNavBar={false} actions={actions} />
      <ConfirmSheet visible={asking} title="Let this letter go?" message="This removes the letter and anything tucked inside."
        confirmLabel="Delete" confirmIcon="trash-outline" onCancel={() => setAsking(false)} onConfirm={() => void remove()} />
    </View>
  );
}
