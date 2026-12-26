import Ionicons from '@expo/vector-icons/Ionicons';
import { CharmLayer } from '../components/CharmArt';
import { router } from '../lib/router';
import { memo, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '../hooks/useWindowDimensions';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BirthdaySheet } from '../components/BirthdaySheet';
import { DiaryDock } from '../components/DiaryDock';
import { birthdayLabel } from '../lib/birthday';
import { usePortraitFace } from '../components/PortraitBuddy';
import { PortraitChoices } from '../components/PortraitChoices';
import { PressableScale } from '../components/PressableScale';
import { FilmPortrait } from '../components/scrapbook/FilmPortrait';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { useStatusPill } from '../components/StatusPill';
import { settingsRepository } from '../data';
import { tellFriendsAboutMe } from '../data/social/postman';
import { useAfterTransition } from '../hooks/useAfterTransition';
import { useProfile } from '../hooks/useData';
import { useFriendNumber } from '../hooks/useSharing';
import { encodePortrait, portraitFor, randomPortrait, type Portrait } from '../lib/portrait';
import { useTheme } from '../theme';

function PortraitScreen() {
  const { colors, spacing, typography, shadow, motion } = useTheme();
  const arrived = useAfterTransition(motion.screenFallbackMs);
  const insets = useSafeAreaInsets();
  const { width, height, scale } = useWindowDimensions();
  const available = height - insets.top - insets.bottom;
  const landscape = width > height && available < 540;
  const size = Math.round(Math.min(326, landscape ? width * 0.36 : width * 0.79, available * (landscape ? 0.52 : 0.35)));
  // Android's SvgView caches a bitmap at layout size. Supersample only the editor,
  // keeping its backing bitmap under ~5 MiB on typical phones.
  const printSize = Platform.OS === 'android'
    ? Math.max(size, Math.min(size * 2, Math.floor(1200 / scale)))
    : size;
  const statusPill = useStatusPill();
  const { data: profile } = useProfile();
  const friendNumber = useFriendNumber();
  const [history, setHistory] = useState<Portrait[]>([]);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [birthdayEdit, setBirthdayEdit] = useState<string | null>();
  const birthday = birthdayEdit === undefined ? profile?.birthday : birthdayEdit ?? undefined;
  const original = useMemo(() => profile ? portraitFor(profile.portrait, profile.name) : null, [profile]);
  const draft = history.at(-1) ?? original;
  const edit = (next: Portrait) => setHistory(previous => [...previous.slice(-49), next]);
  const { face, tick } = usePortraitFace(draft);
  const reduced = useReducedMotion();
  const lift = useSharedValue(0);
  useEffect(() => {
    if (!tick || reduced) return;
    lift.set(withSequence(withTiming(1, { duration: 105 }), withTiming(0, { duration: 215 })));
  }, [tick, reduced, lift]);
  const stampStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -4 * lift.get() }, { rotate: `${-lift.get() * 3}deg` }],
  }));
  const save = async () => {
    if (!draft || saving) return;
    setSaving(true);
    try {
      await settingsRepository.setProfile({ portrait: encodePortrait(draft), birthday });
    } catch {
      setSaving(false);
      statusPill.show('Couldn’t save your character. Try again.');
      return;
    }
    tellFriendsAboutMe();
    statusPill.show('Your character is saved');
    router.back();
  };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      {picking && <BirthdaySheet birthday={birthday} onClose={() => setPicking(false)} onSet={value => {
        setBirthdayEdit(value);
        setPicking(false);
        // Kept the moment it's set (not only with the portrait); the profile change backs it up to Drive.
        settingsRepository.setProfile({ birthday: value ?? undefined }).catch(() => statusPill.show('Couldn’t save your birthday. Try again.'));
      }} />}
      <View style={[styles.page, { paddingTop: insets.top, paddingBottom: 8, paddingHorizontal: Math.max(10, insets.left, insets.right) }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[typography.heading, styles.title, { color: colors.onDesk }]}>Your character</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel={birthday ? `Change your birthday, ${birthdayLabel(birthday)}` : 'Add your birthday'}
            disabled={!draft} onPress={() => setPicking(true)} style={[styles.birthday, { gap: spacing.xs, paddingHorizontal: spacing.md, borderColor: colors.onDeskMuted }]}>
            <Ionicons name="calendar-outline" size={16} color={colors.onDesk} />
            <Text numberOfLines={1} style={[typography.labelSmall, { color: colors.onDesk }]}>{birthdayLabel(birthday) ?? 'Birthday'}</Text>
          </PressableScale>
        </View>
        <View style={{ flex: 1, flexDirection: landscape ? 'row' : 'column' }} pointerEvents={saving ? 'none' : 'auto'}>
          <View style={[styles.stage, landscape && { width: '40%' }]}>
            <Animated.View accessible accessibilityRole="image" accessibilityLabel="Your character" style={[styles.print, { height: size }, stampStyle]}>
              <View pointerEvents="none" collapsable={false} style={{ width: printSize * 70 / 78, height: printSize, flexShrink: 0, transform: [{ scale: size / printSize }] }}>
                {draft && <FilmPortrait portrait={draft} size={printSize} face={face} tilted name={profile?.name} birthday={birthday} frame={friendNumber} paintedArt />}
                {draft && <CharmLayer category={2} width={(printSize * 70) / 78} height={printSize} tilted person={draft} />}
              </View>
            </Animated.View>
          </View>
          <View style={[styles.panel, { backgroundColor: colors.panel, boxShadow: shadow(undefined, 1) }]}>
            {/* Built once the page has arrived: a hundred pictures and labels stopped it halfway in. */}
            {draft && arrived && <Animated.View entering={reduced ? undefined : FadeIn.duration(motion.tabFadeMs)} style={{ flex: 1 }}><PortraitChoices pinned value={draft} onChange={edit} /></Animated.View>}
          </View>
        </View>
      </View>
      {/* One-handed, like every other page: Back · Undo · Surprise · Save at the foot. */}
      <DiaryDock actions={[
        { key: 'back', label: 'Back', icon: 'chevron-back', disabled: saving, onPress: () => router.back() },
        { key: 'undo', label: 'Undo', icon: 'arrow-undo-outline', disabled: !history.length || saving, onPress: () => setHistory(items => items.slice(0, -1)) },
        { key: 'surprise', label: 'Surprise', accessibilityLabel: 'Surprise me: a whole new character', icon: 'shuffle', disabled: !draft || saving, onPress: () => edit(randomPortrait()) },
        { key: 'save', label: saving ? 'Saving' : 'Save', icon: 'checkmark', primary: colors.primary, disabled: !draft, busy: saving, onPress: () => void save() },
      ]} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 6 },
  title: { flex: 1 },
  stage: { alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  print: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  birthday: { flexDirection: 'row', alignItems: 'center', borderRadius: 24, borderWidth: StyleSheet.hairlineWidth * 2, minHeight: 44 },
  panel: { flex: 1, borderRadius: 24, paddingHorizontal: 14, paddingBottom: 14 },
});

export default memo(PortraitScreen);
