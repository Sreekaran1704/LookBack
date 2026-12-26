import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, withSpring } from 'react-native-reanimated';
import { toggleHaptic } from '../lib/haptics';
import { control, useTheme, withAlpha } from '../theme';
import type { IconName } from './Buttons';
import { ThreadStitches, WashIn } from './PaperTabs';
import { PressableScale } from './PressableScale';
import { HAND_TAIL } from './Screen';

/**
 * Controls made the same way as the paper covers: fine ink and gilt lines, solid ink for what is chosen or main,
 * thin line drawings and printed labels. (They sit on paper cards, so they use the ink
 * colors.) The names are kept from when these were hardware, so callers carry on.
 */

export interface SwitchOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}


/** The two-way switch's track: recessed into the card, with a solid ink thumb inset from its edge. */
const SWITCH_INSET = 3;

/**
 * A choice between two (Day · Night), made quiet like the paper samples above it: a track pressed into the card (a
 * faint ink tint, a hairline edge, an inner shadow) and a solid thumb in the accent that slides under the chosen one, its label in
 * the accent's own lettering. No stitching, wash or tilt. Tap either to choose it.
 */
export function SlideSwitch<T extends string>({ options, value, onChange }: { options: readonly [SwitchOption<T>, SwitchOption<T>]; value: T; onChange: (value: T) => void }) {
  const { typography, colors, motion, lit } = useTheme();
  const knob = colors.fill;
  const knobInk = colors.onFill;
  const reduceMotion = useReducedMotion();
  const [w, setW] = useState(0);
  const on = options[1].value === value ? 1 : 0;
  const at = useSharedValue(on);
  useEffect(() => {
    at.set(reduceMotion ? withTiming(on, { duration: 0 }) : withSpring(on, motion.lift));
  }, [on, at, reduceMotion, motion.lift]);
  const half = (w - SWITCH_INSET * 2) / 2;
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * half }] }));
  const radius = control.radius;
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      style={[
        styles.track,
        {
          borderRadius: radius,
          backgroundColor: withAlpha(colors.cardInk, 0.06),
          borderColor: withAlpha(colors.cardInk, 0.16),
          boxShadow: `inset 0px 1px 3px ${withAlpha(colors.shadowBase, 0.14)}`,
        },
      ]}
    >
      {w > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: SWITCH_INSET,
              top: SWITCH_INSET,
              bottom: SWITCH_INSET,
              width: half,
              borderRadius: Math.max(2, radius - SWITCH_INSET),
              backgroundColor: knob,
              ...lit(),
            },
            thumbStyle,
          ]}
        />
      ) : null}
      {options.map((o, i) => {
        const chosen = i === on;
        const ink = chosen ? knobInk : colors.cardMuted;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              if (chosen) return;
              toggleHaptic(i === 1);
              onChange(o.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: chosen }}
            accessibilityLabel={o.label}
            style={styles.place}
          >
            {o.icon ? <Ionicons name={o.icon} size={16} color={ink} /> : null}
            <Text style={[typography.label, { color: ink, paddingRight: 0 }]}>{`${o.label} `}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * A thing to do: a printed label and a small ink drawing in a stitched frame. The main one is solid
 * wine; one that takes something away is in red ink on a red wash. (Kept stitched: the person preferred these.)
 */
export function HardwareButton({ label, icon, onPress, tone = 'plain', disabled = false, busy = false, grow = false }: { label: string; icon?: IconName; onPress: () => void; tone?: 'plain' | 'primary' | 'danger'; disabled?: boolean; busy?: boolean; grow?: boolean }) {
  const { typography, colors, states: { accent: s } } = useTheme();
  const off = disabled && !busy;
  const ink = tone === 'danger' ? colors.warn : tone === 'primary' ? (off ? s.onOff : s.onRest) : colors.cardInk;
  const wash = tone === 'primary' ? (off ? s.off : busy ? s.working : s.rest) : tone === 'danger' ? colors.warn : null;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || busy}
      fadeOff={off && tone !== 'primary'}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      style={[styles.frame, { flex: grow ? 1 : undefined, backgroundColor: colors.panel, paddingHorizontal: 14 }]}
    >
      <ThreadStitches />
      {wash ? <WashIn color={wash} marker={tone === 'danger'} solid={tone === 'primary'} pressed={tone === 'primary' ? s.pressed : undefined} /> : null}
      <View style={styles.place}>
        {busy ? <ActivityIndicator size="small" color={ink} /> : icon ? <Ionicons name={icon} size={18} color={ink} /> : null}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[typography.small, { flexShrink: 1, color: ink, fontWeight: '700', paddingRight: 0 }]}>
          {/* The tail: Android under-measures the label and would drop its last word ("Back up now"). */}
          {label}{HAND_TAIL}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  track: { height: control.height, flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth * 2 },
  frame: { height: control.height, borderRadius: control.radius, flexDirection: 'row', alignItems: 'center', boxShadow: '0px 1px 3px rgba(60,40,20,0.2)' },
  place: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, alignSelf: 'stretch' },
});
