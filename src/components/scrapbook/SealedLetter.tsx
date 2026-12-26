import { View } from 'react-native';
import { useEnvelopeFit } from '../../hooks/useFit';
import { useTheme } from '../../theme';
import { ENVELOPE_RATIO, EnvelopeAddress, EnvelopeFlap, EnvelopeFoil, FLAP_RATIO } from './Envelope';
import { Texture } from './Texture';
import { WaxSeal } from './WaxSeal';

/** A letter from a friend, sealed: in the chat it is addressed (`name`, `line`), small on Chatter's list it is only the envelope. */
export function SealedLetter({ width, name, line }: { width: number; name?: string; line?: string }) {
  const theme = useTheme();
  const { colors } = theme;
  const fit = useEnvelopeFit(width);
  const [height, seal] = [width * ENVELOPE_RATIO, fit.seal * 1.25];
  return (
    <View style={{ width, height, borderRadius: fit.corner, backgroundColor: colors.paperWhite, boxShadow: theme.shadow(undefined, 1.4) }}>
      <Texture kind="paper" opacity={0.5} radius={fit.corner} />
      <EnvelopeFoil width={width} />
      {line ? <EnvelopeAddress width={width} name={name ?? ''} line={line} /> : null}
      <View style={{ position: 'absolute', top: 0 }}><EnvelopeFlap width={width} foil /></View>
      <View style={{ position: 'absolute', left: (width - seal) / 2, top: height * FLAP_RATIO - seal * 0.72 }}><WaxSeal size={seal} color={colors.wax} /></View>
    </View>
  );
}
