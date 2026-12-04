import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useToday } from '../hooks/useData';
import { useCapsules } from '../hooks/useCapsules';
import { capsuleDate, daysUntil, sealedLabel, type Capsule } from '../lib/capsule';
import { useTheme } from '../theme';
import { withAlpha } from '../theme/yearColors';
import { ActionRow, CardTitle, Help } from './CardParts';
import { PressableScale } from './PressableScale';
import { Raster } from './scrapbook/Raster';
import { Texture } from './scrapbook/Texture';
import { Panel } from './Screen';

/**
 * A sealed letter: a cream envelope with its top flap folded shut and a wax seal (a heart pressed into it) where the
 * flap meets. `stamping` presses the seal on with a little thud of a spring, as when you seal one.
 */
export function CapsuleEnvelope({ stamping = false, width }: { stamping?: boolean; width?: number }) {
  const theme = useTheme();
  const { colors, sizes, radii } = theme;
  const reduced = useReducedMotion();
  const w = width ?? sizes.albumHeight * 1.2;
  const h = w * 0.62;
  const seal = w * 0.22;
  return (
    <View accessible={false} style={{ width: w, height: h, transform: [{ rotate: '-2deg' }] }}>
      <View style={{ width: w, height: h, borderRadius: radii.paper, backgroundColor: colors.paperWhite, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.gilt, overflow: 'hidden', boxShadow: theme.shadow(undefined, 2) }}>
        <Texture kind="paper" opacity={0.5} radius={radii.paper} />
        {/* The bottom flaps' folds, meeting in the middle. */}
        <View style={{ position: 'absolute', left: -w * 0.1, bottom: -h * 0.62, width: w * 0.72, height: w * 0.72, transform: [{ rotate: '45deg' }], borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.gilt, 0.6) }} />
        <View style={{ position: 'absolute', right: -w * 0.1, bottom: -h * 0.62, width: w * 0.72, height: w * 0.72, transform: [{ rotate: '45deg' }], borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.gilt, 0.6) }} />
        {/* The top flap, closed over them. */}
        <View style={{ position: 'absolute', alignSelf: 'center', left: w / 2 - w * 0.36, top: -w * 0.42, width: w * 0.72, height: w * 0.72, transform: [{ rotate: '45deg' }], backgroundColor: colors.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.gilt }} />
      </View>
      <Animated.View entering={stamping && !reduced ? ZoomIn.delay(250).springify().damping(9).mass(0.8) : undefined}
        style={{
          position: 'absolute', left: w / 2 - seal / 2, top: h * 0.6 - seal / 2, width: seal, height: seal, borderRadius: seal,
          backgroundColor: colors.wax, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 2px 5px rgba(0,0,0,0.35)',
          backgroundImage: 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 60%)',
        }}>
        <Ionicons name="heart" size={seal * 0.45} color={withAlpha(colors.paperWhite, 0.7)} />
      </Animated.View>
    </View>
  );
}

export function CapsuleArrival({ capsule }: { capsule: Capsule }) {
  const { spacing, typography, colors } = useTheme();
  const label = `A letter you sealed on ${capsuleDate(capsule.writtenOn)}`;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${label}. Open it`}
      style={{ gap: spacing.sm, paddingVertical: spacing.md }} onPress={() => router.push(`/capsule/${capsule.id}`)}>
      <CapsuleEnvelope />
      <Text style={[typography.caption, { color: colors.onDesk, textAlign: 'center' }]}>{label}</Text>
    </PressableScale>
  );
}

export function FutureLettersCard() {
  const capsules = useCapsules();
  const today = useToday();
  return (
    <Panel seed="future-letters">
      <CardTitle icon="mail-outline" title="Letters to your future self" />
      {capsules.length === 0 ? <Help>Save a few words for a day still to come.</Help> : null}
      {capsules.map((capsule) => (
        <ActionRow key={capsule.id} divider
          label={`${capsuleDate(capsule.writtenOn)} · ${capsule.openedAt && capsule.opensOn <= today ? 'opened' : sealedLabel(capsule, today)}`}
          onPress={() => router.push(`/capsule/${capsule.id}`)}
        />
      ))}
      <ActionRow label="Write one" divider={capsules.length > 0} onPress={() => router.push('/capsule/new')} />
    </Panel>
  );
}

/** How many sealed envelopes Home shows in a row before "and N more". */
const HOME_ENVELOPES = 3;

/**
 * Home's invitation to write to your future self, so nobody has to find it in a settings card: a sealed envelope with
 * a gilt wax seal and one clear button, then (once some are written) the sealed ones in a row, each counting down to
 * its day. A texture: nothing inside moves.
 */
export function FutureLettersHome({ accent }: { accent: string }) {
  const theme = useTheme();
  const { colors, spacing, typography, radii, sizes } = theme;
  const today = useToday();
  const sealed = useCapsules().filter((c) => c.opensOn > today);
  const soonest = sealed[0];
  return (
    <Raster>
      <View style={{ borderRadius: radii.card, backgroundColor: colors.panel, padding: spacing.lg, gap: spacing.md, boxShadow: theme.shadow(undefined, 1), overflow: 'hidden' }}>
        <Texture kind="paper" opacity={0.4} radius={radii.card} />
        {sealed.length === 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
            <MiniEnvelope accent={accent} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={[typography.heading, { color: colors.ink }]}>{'Dear future me '}</Text>
              <Text style={[typography.caption, { color: colors.inkMuted }]}>Write a letter, seal it, and pick the day it opens. Next year, or on your birthday.</Text>
            </View>
          </View>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.caption, { color: colors.inkMuted }]}>
              {soonest ? `${sealed.length} sealed · the next one ${sealedLabel(soonest, today)}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              {sealed.slice(0, HOME_ENVELOPES).map((c) => (
                <PressableScale key={c.id} accessibilityRole="button" accessibilityLabel={`A sealed letter, ${sealedLabel(c, today)}`}
                  style={{ flex: 1, alignItems: 'center', gap: spacing.xs }} onPress={() => router.push(`/capsule/${c.id}`)}>
                  <MiniEnvelope accent={accent} small />
                  <Text numberOfLines={1} style={[typography.small, { color: colors.ink, alignSelf: 'stretch', textAlign: 'center' }]}>
                    {daysUntil(c, today) === 1 ? 'tomorrow' : `${daysUntil(c, today)} days`}
                  </Text>
                </PressableScale>
              ))}
              {sealed.length > HOME_ENVELOPES ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={[typography.small, { color: colors.inkMuted }]}>{`+${sealed.length - HOME_ENVELOPES} more`}</Text>
                </View>
              ) : null}
            </View>
          </View>
        )}
        <PressableScale accessibilityRole="button" accessibilityLabel="Write a letter to your future self" onPress={() => router.push('/capsule/new')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: sizes.pillHeight, borderRadius: radii.pill, backgroundColor: colors.wax }}>
            <Ionicons name="create-outline" size={sizes.icon} color={colors.paperWhite} />
            <Text style={[typography.label, { color: colors.paperWhite }]}>{sealed.length ? 'Write another' : 'Write to future me'}</Text>
          </View>
        </PressableScale>
      </View>
    </Raster>
  );
}

/** A small cream envelope: the flap's fold lines, and a wax seal pressed where they meet. */
export function MiniEnvelope({ accent, small = false }: { accent: string; small?: boolean }) {
  const { colors, sizes, radii } = useTheme();
  const w = small ? sizes.buddySmall + 8 : sizes.buddy;
  const h = w * 0.66;
  const seal = w * 0.3;
  return (
    <View style={{ width: w, height: h, borderRadius: radii.paper, backgroundColor: colors.paperWhite, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.gilt, overflow: 'hidden', alignItems: 'center' }}>
      {/* The flap: two folds meeting in the middle. */}
      <View style={{ position: 'absolute', top: -h * 0.42, width: w * 0.74, height: w * 0.74, transform: [{ rotate: '45deg' }], borderWidth: StyleSheet.hairlineWidth, borderColor: colors.gilt, backgroundColor: colors.paper }} />
      <View style={{ position: 'absolute', top: h * 0.5 - seal / 2, width: seal, height: seal, borderRadius: seal, backgroundColor: colors.wax, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: accent }}>
        <Ionicons name="heart" size={seal * 0.5} color={colors.paperWhite} />
      </View>
    </View>
  );
}
