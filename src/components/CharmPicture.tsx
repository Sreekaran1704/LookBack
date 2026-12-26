import { Image } from 'expo-image';
import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Charm } from '../lib/charmCollection';
import { dye } from '../lib/charmPlaces';
import { CHARM_PICTURES } from '../theme/charmPictures';
import { litBy } from '../lib/windowLight';

/**
 * A charm modelled in Blender (`scripts/blender/charms.py`) in the box it is given. What wears the edition's color is kept as light and shade only, over that
 * very shape dyed, so one picture serves all five editions. `by`: the light it stands in (the window behind the shelves), laid on its own outline.
 * Never kept on disk by expo-image, which knows a picture only by its name (see Hardcover).
 */
export const CharmPicture = memo(function CharmPicture({ item, picture = item.design, by, children }: {
  item: Charm; picture?: number; by?: readonly number[]; children?: ReactNode;
}) {
  const art = CHARM_PICTURES[picture]?.[item.stage];
  if (!art) return null;
  const color = dye(item.edition);
  // Light can only be laid over a picture as shade: how much darker than plain daylight, in that light's own color.
  const dim = by ? Math.max(0, 1 - Math.max(...by)) : 0;
  const shade = by ? litBy('#4A4440', by) : null;
  const fill = [StyleSheet.absoluteFill, { width: '100%', height: '100%' }] as const;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image cachePolicy="memory" source={art.tint} tintColor={by ? litBy(color, by) : color} contentFit="fill" style={fill} />
      <Image cachePolicy="memory" source={art.light} contentFit="fill" style={fill} />
      {shade ? <Image cachePolicy="memory" source={art.light} tintColor={shade} contentFit="fill" style={[...fill, { opacity: Math.min(0.42, dim * 0.8 + 0.06) }]} /> : null}
      {children}
    </View>
  );
});
