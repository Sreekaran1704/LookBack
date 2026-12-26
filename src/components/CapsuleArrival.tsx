import { useRef } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { capsuleDate, type Capsule } from '../lib/capsule';
import { router } from '../lib/router';
import { useTheme } from '../theme';
import { LaterEnvelope, useLaterWidth } from './CapsuleLetters';
import { LATER_AWAY, useAwayStyle, type ViewRef } from './LaterStage';
import { PressableScale } from './PressableScale';

/** A letter whose day has come, on Home and at the top of Later. A tap takes it from here and opens it. */
export function CapsuleArrival({ capsule }: { capsule: Capsule }) {
  const { spacing, typography, colors } = useTheme();
  const width = useLaterWidth();
  const place = useRef<ViewRef>(null);
  const away = useAwayStyle(capsule.id);
  const label = `You sealed this on ${capsuleDate(capsule.writtenOn)}`;
  const open = () => place.current?.measureInWindow((x, y, w, h) => {
    LATER_AWAY.set(capsule.id);
    router.push({ pathname: '/capsule/[id]', params: { id: capsule.id, x: String(x), y: String(y), w: String(w), h: String(h) } });
  });
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${label}. Open it`} style={{ gap: spacing.md, paddingVertical: spacing.md, alignItems: 'center' }} onPress={open}>
      <Animated.View style={away}>
        <View ref={place} collapsable={false}><LaterEnvelope width={width} opensOn={capsule.opensOn} arrived={{ writtenOn: capsule.writtenOn, on: capsule.opensOn }} /></View>
      </Animated.View>
      <Text style={[typography.caption, { color: colors.onDesk, textAlign: 'center', alignSelf: 'stretch' }]}>{label}</Text>
    </PressableScale>
  );
}
