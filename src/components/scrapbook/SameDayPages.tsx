import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from '../../lib/router';
import { Text, View } from 'react-native';
import { resolvePhotoUri } from '../../data';
import { useReceivedLetters } from '../../hooks/useSharing';
import { lettersForDate, sameDayNames } from '../../lib/sameDay';
import { useTheme } from '../../theme';
import { PersonSeal } from '../PersonSeal';
import { PressableScale } from '../PressableScale';
import { SectionHeader } from '../Screen';
import { Raster } from './Raster';
import { Texture } from './Texture';

export function SameDayPages({ date }: { date: string }) {
  const { colors, spacing, typography, sizes, radii } = useTheme();
  const letters = lettersForDate(date, useReceivedLetters());
  const names = sameDayNames(letters);
  if (!names) return null;
  return (
    <View style={{ gap: spacing.md, marginTop: spacing.xxl }}>
      {/* The heading's own foot room would part "wrote too" from it: the line sits right under the rule. */}
      <View style={{ marginBottom: -spacing.lg + spacing.xs }}>
        <SectionHeader title="On this day" />
      </View>
      <Text style={[typography.caption, { color: colors.onDeskMuted, alignSelf: 'stretch' }]}>{names} wrote too.</Text>
      {letters.map((letter) => (
        <PressableScale key={letter.id} accessibilityRole="button" accessibilityLabel={`Open the page from ${letter.senderName}`}
          onPress={() => router.push(`/letter/${letter.id}`)}>
          <Raster>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
              padding: spacing.md, borderRadius: radii.paper, backgroundColor: colors.paper }}>
              <Texture kind="paper" radius={radii.paper} />
              <View>
                <PersonSeal name={letter.senderName} portrait={letter.senderPortrait} hole={colors.paper} size={sizes.circleButton} />
              </View>
              {letter.photoPath ? <Image source={resolvePhotoUri(letter.photoPath)} contentFit="cover"
                style={{ width: sizes.circleButton, aspectRatio: 1, borderRadius: radii.paper }} /> : null}
              <Text numberOfLines={2} style={[typography.body, { flex: 1, color: colors.inkBlue }]}>
                {letter.body || letter.voiceTitle || (letter.voicePath ? 'A little voice note' : 'A photo they kept')}
              </Text>
              {letter.voicePath ? <Ionicons name="mic-outline" size={sizes.iconSmall} color={colors.sepia} /> : null}
              <Ionicons name="chevron-forward" size={sizes.iconSmall} color={colors.inkMuted} />
            </View>
          </Raster>
        </PressableScale>
      ))}
    </View>
  );
}
