import type { ReactNode } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { mixHex, useTheme } from '../../theme';
import { Texture } from './Texture';

/** The pouch's leather, its stitching, and the brass of its rivets (drawing constants, like the rest of scrapbook/). */
const LEATHER = '#6B4A2E';
const LEATHER_DEEP = '#4A311C';
const STITCH = 'rgba(233, 205, 150, 0.72)';
const BRASS = 'radial-gradient(circle at 35% 30%, #F6E2A8 0%, #C9A256 45%, #7A5A26 100%)';

/** How much of the cassette stands out of the pouch's mouth. */
export const POUCH_SHOWING = 0.62;

/**
 * A stitched leather pouch holding a cassette, its top standing out of the mouth: the one pouch for a voice note on
 * Home's open diary and on the page you write on. Leather grain, a lit lip at the mouth with the cassette's shadow
 * falling into it, a stitched border, two brass rivets at the corners of the mouth.
 */
export function TapePouch({ width, cassetteHeight, children }: { width: number; cassetteHeight: number; children: ReactNode }) {
  const theme = useTheme();
  // Love view: the pouch is the diary's rose leather, a heart stitched on it.
  const cover = theme.couple ? theme.card.face : undefined;
  const leather = cover ?? LEATHER;
  const deep = cover ? mixHex(cover, '#000000', 0.35) : LEATHER_DEEP;
  const pouchH = cassetteHeight * (1 - POUCH_SHOWING) + width * 0.08;
  const rivet = Math.max(6, width * 0.035);
  return (
    <View style={{ width, height: cassetteHeight * POUCH_SHOWING + pouchH }}>
      {/* The cassette, standing in the pouch. */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' }}>{children}</View>
      <View style={{
        position: 'absolute', left: 0, right: 0, bottom: 0, height: pouchH, borderRadius: 7, borderTopLeftRadius: 4, borderTopRightRadius: 4,
        backgroundColor: leather, overflow: 'hidden', boxShadow: '0px 4px 8px rgba(40,25,10,0.4), 0px 1px 2px rgba(40,25,10,0.35)',
      }}>
        <Texture kind="leather" opacity={0.55} />
        {/* Light from above: the lip catches it, the cassette's shadow falls into the mouth, the foot curls away. */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 26%, rgba(255,255,255,0.07) 62%, rgba(0,0,0,0.28) 100%)' }} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 2, backgroundColor: 'rgba(255,236,200,0.22)' }} />
        {/* Stitching round the edge. */}
        <View style={{ position: 'absolute', left: 5, right: 5, top: 6, bottom: 5, borderRadius: 4, borderWidth: 1.2, borderStyle: 'dashed', borderColor: STITCH }} />
        {/* A tooled line under the mouth. */}
        <View style={{ position: 'absolute', left: 12, right: 12, top: pouchH * 0.34, height: 1, backgroundColor: deep, opacity: 0.6 }} />
        {cover ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: pouchH * 0.42, alignItems: 'center' }}>
            <Ionicons name="heart-outline" size={Math.round(pouchH * 0.34)} color={STITCH} />
          </View>
        ) : null}
      </View>
      {/* Brass rivets holding the mouth's corners. */}
      {[0, 1].map((side) => (
        <View key={side} style={{
          position: 'absolute', bottom: pouchH - rivet * 1.6, [side ? 'right' : 'left']: rivet * 0.7, width: rivet, height: rivet, borderRadius: rivet / 2,
          backgroundImage: BRASS, boxShadow: '0px 1px 1.5px rgba(0,0,0,0.5)',
        }} />
      ))}
    </View>
  );
}
