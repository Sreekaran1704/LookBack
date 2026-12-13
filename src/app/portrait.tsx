import { router } from 'expo-router';
import { memo, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BirthdaySheet } from '../components/BirthdaySheet';
import { birthdayLabel } from '../lib/birthday';
import { usePortraitFace } from '../components/PortraitBuddy';
import { PortraitChoices } from '../components/PortraitChoices';
import { PressableScale } from '../components/PressableScale';
import { FilmPortrait } from '../components/scrapbook/FilmPortrait';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { useStatusPill } from '../components/StatusPill';
import { settingsRepository } from '../data';
import { tellFriendsAboutMe } from '../data/social/postman';
import { useProfile } from '../hooks/useData';
import { useFriendNumber } from '../hooks/useSharing';
import { encodePortrait, portraitFor, randomPortrait, type Portrait } from '../lib/portrait';
import { useTheme } from '../theme';

function PortraitScreen() {
  const { colors, typography, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height, scale } = useWindowDimensions();
  const available = height - insets.top - insets.bottom;
  const landscape = width > height && available < 540;
  const size = Math.round(Math.min(326, landscape ? width * 0.36 : width * 0.79, available * (landscape ? 0.52 : 0.37)));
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
      statusPill.show('Couldn’t save your portrait. Try again.');
      return;
    }
    tellFriendsAboutMe();
    statusPill.show('Your portrait is saved');
    router.back();
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom + 8, paddingHorizontal: Math.max(10, insets.left, insets.right) }}>
      <PaperBackground variant="dots" desk />
      {picking && <BirthdaySheet birthday={birthday} onClose={() => setPicking(false)} onSet={value => {
        setBirthdayEdit(value);
        setPicking(false);
        // Kept the moment it's set (not only with the portrait); the profile change backs it up to Drive.
        settingsRepository.setProfile({ birthday: value ?? undefined }).catch(() => statusPill.show('Couldn’t save your birthday. Try again.'));
      }} />}
      <View style={styles.page}>
        <View style={styles.header}>
          <PressableScale accessibilityRole="button" disabled={saving} onPress={() => router.back()} style={styles.action}>
            <Text style={[typography.label, { color: colors.onDesk }]}>Back</Text>
          </PressableScale>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[typography.heading, styles.title, { color: colors.onDesk }]}>Your portrait</Text>
          <PressableScale accessibilityRole="button" disabled={!history.length || saving} onPress={() => setHistory(items => items.slice(0, -1))} style={styles.action}>
            <Text style={[typography.label, { color: colors.onDesk }]}>Undo</Text>
          </PressableScale>
        </View>
        <View style={{ flex: 1, flexDirection: landscape ? 'row' : 'column' }} pointerEvents={saving ? 'none' : 'auto'}>
          <View style={[styles.stage, landscape && { width: '40%' }]}>
            <Animated.View accessible accessibilityRole="image" accessibilityLabel="Your portrait stamp" style={[styles.print, { height: size }, stampStyle]}>
              <View pointerEvents="none" collapsable={false} style={{ width: printSize * 70 / 78, height: printSize, flexShrink: 0, transform: [{ scale: size / printSize }] }}>
                {draft && <FilmPortrait portrait={draft} size={printSize} face={face} tilted name={profile?.name} birthday={birthday} frame={friendNumber} paintedArt />}
              </View>
            </Animated.View>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
              <PressableScale accessibilityRole="button" disabled={!draft} onPress={() => edit(randomPortrait())} style={[styles.shuffle, { borderColor: colors.onDesk }]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.label, { color: colors.onDesk }]}>✧  Surprise me</Text>
              </PressableScale>
              <PressableScale accessibilityRole="button" accessibilityLabel={birthday ? `Edit birthday, ${birthdayLabel(birthday)}` : 'Add birthday'}
                disabled={!draft} onPress={() => setPicking(true)} style={[styles.shuffle, { borderColor: colors.onDesk }]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.label, { color: colors.onDesk }]}>{birthdayLabel(birthday) ?? '+ Birthday'}</Text>
              </PressableScale>
            </View>
          </View>
          <View style={[styles.panel, { backgroundColor: colors.panel, boxShadow: shadow(undefined, 1) }]}>
            {draft && <PortraitChoices pinned value={draft} onChange={edit} />}
            <PressableScale accessibilityRole="button" disabled={!draft || saving} onPress={save} style={styles.save}>
              <Text style={[typography.label, { color: '#FFF7E4' }]}>{saving ? 'Saving…' : 'Save portrait'}</Text>
            </PressableScale>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  title: { flex: 1, textAlign: 'center' },
  action: { minWidth: 62, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  stage: { alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  print: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  shuffle: { borderRadius: 24, borderWidth: 1, flexShrink: 1, paddingHorizontal: 13, minHeight: 44, justifyContent: 'center' },
  panel: { flex: 1, borderRadius: 24, paddingHorizontal: 14, paddingBottom: 14 },
  save: { backgroundColor: '#182D40', minHeight: 52, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
});

export default memo(PortraitScreen);
