import { Canvas, Fill, Shader, type SkRuntimeEffect, type Uniforms } from '@shopify/react-native-skia';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { FINENESS } from '../lib/tornName';

/** The torn paper over the whole screen (startup, Love view's opening): drawn smaller than it stands (`FINENESS`) and enlarged. `children`: its pictures. */
export function TornSheet({ width, height, paper, uniforms, children }: { width: number; height: number; paper: SkRuntimeEffect; uniforms: Readonly<{ value: Uniforms }>; children: ReactNode }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: width * FINENESS, height: height * FINENESS, transformOrigin: 'top left', transform: [{ scale: 1 / FINENESS }] }}>
      <Canvas style={{ flex: 1 }}>
        <Fill><Shader source={paper} uniforms={uniforms as SharedValue<Uniforms>}>{children}</Shader></Fill>
      </Canvas>
    </View>
  );
}
