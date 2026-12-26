import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

/** Room around the content for shadows, tape and stickers that hang outside its box. */
const BLEED = 28;

/**
 * Draws its children once into a GPU texture, so scrolling and moving them is just moving a picture
 * instead of re-drawing blurred shadows and SVG every frame. The texture is padded (and pulled back
 * with a negative margin, so layout is unchanged) because a texture clips whatever hangs outside it.
 * Only for content that sits still: anything animating inside would re-draw the texture every frame.
 */
export function Raster({ children, style, enabled = true, fill = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; enabled?: boolean; /** Lies behind what's in its parent, exactly its size (a margin with `absoluteFill` can't go under twice `BLEED`: a one-line bubble's paper hung out under it). */ fill?: boolean }) {
  // The same view either way (only the texture flag changes), so turning it on and off never rebuilds what's inside.
  return (
    // box-none: the room around it is empty, and took the taps of whatever lay under it. collapsable={false}: a view with only layout styles is otherwise flattened away, and the texture with it.
    <View pointerEvents="box-none" collapsable={false} renderToHardwareTextureAndroid={enabled} shouldRasterizeIOS={enabled} style={[fill ? { position: 'absolute', left: -BLEED, top: -BLEED, right: -BLEED, bottom: -BLEED, padding: BLEED } : { margin: -BLEED, padding: BLEED }, style]}>
      {children}
    </View>
  );
}
