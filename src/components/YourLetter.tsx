import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import Svg, { Path } from 'react-native-svg';
import { Text, TextInput, View } from 'react-native';
import { settingsRepository } from '../data';
import { tellFriendsAboutMe } from '../data/social/postman';
import { useAddressFit } from '../hooks/useFit';
import { useProfile } from '../hooks/useData';
import { useFriendNumber } from '../hooks/useSharing';
import { router } from '../lib/router';
import { useTheme, withAlpha } from '../theme';
import { nameOnLine, penStroke, strokeUnder } from '../theme/fit';
import { UsernameSheet } from './FriendSheets';
import { PersonSeal } from './PersonSeal';
import { PressableScale } from './PressableScale';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';
import { useAccountUsername } from './UsernameField';

/**
 * Who you are, as everything here is addressed: a letter to you. Your character is its stamp (tap: the character maker), your name is signed beside it in your own
 * hand with one stroke of the pen under it (tap: write it anew), and below stands the username friends find you by. Nothing is over the name: a postmark with its
 * waves and two ruled lines were louder than it (2026-12-25, the user). Your birthday is on the stamp in the character maker. The stamp says Lettersplus where a stamp names its post:
 * your name is said once, on the line.
 */
export function YourLetter({ width, sharing }: { width: number; /** Signed in, so friends can find you by a username. */ sharing: boolean }) {
  const theme = useTheme();
  const { colors, radii, typography } = theme;
  const fit = useAddressFit(width);
  const { data: profile } = useProfile();
  const friendNumber = useFriendNumber();
  const name = profile?.name ?? '';
  // Plain words until tapped: a text box on a bar page takes the focus whenever the page appears.
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    const next = draft?.trim();
    setDraft(null);
    if (next !== undefined && next !== name) settingsRepository.setProfile({ name: next }).then(tellFriendsAboutMe, () => undefined);
  };
  const hand = [typography.handLarge, { color: colors.inkBlue, fontSize: fit.name, lineHeight: fit.nameLine }];
  const written = nameOnLine(name || 'Your name', fit.name, fit.address);
  const stroke = draft === null ? strokeUnder(name || 'Your name', written, fit.address - fit.handle * 1.3) : fit.address;
  return (
    <View style={{ width, height: fit.height }}>
      <Raster fill>
        <View style={{ width, height: fit.height, borderRadius: radii.paper, backgroundColor: colors.paperWhite, boxShadow: theme.shadow(undefined, 2) }}>
          <Texture kind="paper" opacity={0.5} radius={radii.paper} />
          <View style={{ position: 'absolute', left: fit.rule, right: fit.rule, top: fit.rule, bottom: fit.rule, borderWidth: 1, borderColor: withAlpha(colors.gilt, 0.75) }} />
        </View>
      </Raster>
      <PressableScale onPress={() => router.push('/portrait')} accessibilityRole="button" accessibilityLabel="Your character. Tap to change it"
        style={{ position: 'absolute', right: fit.side, top: fit.side }}>
        <PersonSeal name={name || 'you'} caption="Lettersplus" portrait={profile?.portrait ?? null} size={fit.stamp} personal frame={friendNumber} />
      </PressableScale>
      <View style={{ position: 'absolute', left: fit.side, top: fit.side, height: fit.stamp, width: fit.address, justifyContent: 'center' }}>
        {draft !== null ? (
          <TextInput cursorColor={colors.inkBlue} value={draft} onChangeText={setDraft} onBlur={save} onSubmitEditing={save} autoFocus allowFontScaling={false} placeholder="Your name"
            placeholderTextColor={colors.inkMuted} returnKeyType="done" maxLength={24} style={[...hand, { height: fit.nameLine, padding: 0 }]} accessibilityLabel="Your name" />
        ) : (
          <PressableScale onPress={() => setDraft(name)} accessibilityRole="button" accessibilityLabel={name ? `Your name, ${name}. Tap to change it` : 'Write your name'} hitSlop={{ top: 12 }}>
            {/* However small a long name is written, it stands on its stroke. */}
            <View style={{ height: fit.nameLine, justifyContent: 'flex-end' }}>
              <Text allowFontScaling={false} numberOfLines={1} style={[...hand, { fontSize: written, lineHeight: (written * fit.nameLine) / fit.name }, name ? null : { color: colors.inkMuted }]}>{`${name || 'Your name'} `}</Text>
            </View>
            <PenStroke width={stroke} height={fit.stroke} color={name ? colors.inkBlue : colors.inkMuted}>
              <Ionicons name="pencil" size={fit.handle * 0.85} color={colors.inkMuted} />
            </PenStroke>
          </PressableScale>
        )}
        {draft !== null ? <PenStroke width={stroke} height={fit.stroke} color={colors.inkBlue} /> : null}
        <Handle sharing={sharing} size={fit.handle} line={fit.handleLine} />
      </View>
    </View>
  );
}

/** One stroke of the pen under your name, out and back; what is given stands where the pen was lifted. */
function PenStroke({ width, height, color, children }: { width: number; height: number; color: string; children?: ReactNode }) {
  return (
    <View style={{ height, flexDirection: 'row', alignItems: 'center', gap: height * 0.3 }}>
      <Svg width={width} height={height}><Path d={penStroke(width, height)} fill={color} /></Svg>
      {children}
    </View>
  );
}

/** Under it: your username, as friends type it. It is for good, so it can only be tapped while there is none. Signed out, the line stays empty. */
function Handle({ sharing, size, line }: { sharing: boolean; size: number; line: number }) {
  const { colors, typography } = useTheme();
  const { name, looking } = useAccountUsername();
  const [picking, setPicking] = useState(false);
  const print = [typography.caption, { fontSize: size, lineHeight: line, color: colors.inkMuted }];
  if (!sharing || name || looking) return <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={print}>{sharing && name ? `@${name} ` : ' '}</Text>;
  return (
    <>
      <PressableScale onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel="Pick the username friends find you by" hitSlop={{ bottom: 14 }}>
        <Text allowFontScaling={false} numberOfLines={1} style={[...print, { color: colors.ink, textDecorationLine: 'underline' }]}>Pick a username </Text>
      </PressableScale>
      <UsernameSheet visible={picking} onClose={() => setPicking(false)} />
    </>
  );
}
