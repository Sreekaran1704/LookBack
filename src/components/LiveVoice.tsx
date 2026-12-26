import { Canvas, createPicture, Picture, Skia, StrokeCap } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { useTheme } from '../theme';
import { METER_MS, type VoiceRecording } from './VoiceRecorder';

/** One reading's place, and its line (dp). */
const SLOT = 5.5;
const LINE = 3;
/** The red point where the sound comes in: at rest, and how much a loud voice swells it. */
const POINT = 4;
const SWELL = 5;
/** Readings it stays behind, so the next one has nearly always come. */
const LATE = 2;

/**
 * Your voice as it's heard: each reading comes in at the red point on the right and runs off to the left, tall where you were loud, on a fine line for what isn't said yet.
 * It is drawn on the UI thread by its place in the recording, so it glides; nothing in React changes while you speak.
 */
export function LiveVoice({ rec, width, height }: { rec: VoiceRecording; width: number; height: number }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const head = useSharedValue(0);
  const begun = useSharedValue(0);
  const heard = useSharedValue<{ from: number; levels: number[] }>({ from: 0, levels: [] });
  const room = Math.ceil(width / SLOT) + 2;
  useEffect(() => {
    const read = () => {
      const { levels, elapsed } = rec.meter.get();
      const from = Math.max(0, levels.length - room);
      heard.set({ from, levels: levels.slice(from) });
      if (reduce) head.set(levels.length);
      else if (levels.length && !begun.get()) begun.set(Date.now() - elapsed);
    };
    read();
    return rec.meter.subscribe(read);
  }, [rec.meter, room, reduce, head, heard, begun]);
  // It runs by the clock, on the UI thread: a busy phone may hand over a reading late, but the line never stops for it.
  useFrameCallback(() => {
    if (!reduce && begun.get()) head.set((Date.now() - begun.get()) / METER_MS - LATE);
  });
  const kit = useMemo(() => {
    const paint = (color: string) => { const p = Skia.Paint(); p.setAntiAlias(true); p.setColor(Skia.Color(color)); return p; };
    const [ink, rule] = [paint(colors.cardInk), paint(colors.cardLine)];
    ink.setStrokeWidth(LINE);
    ink.setStrokeCap(StrokeCap.Round);
    rule.setStrokeWidth(1);
    return { ink, rule, point: paint(colors.warn), glow: paint(colors.warn), bounds: Skia.XYWHRect(0, 0, width, height) };
  }, [colors, width, height]);
  const picture = useDerivedValue(() => {
    const at = head.get();
    const { from, levels } = heard.get();
    const [end, middle] = [width - POINT - SWELL, height / 2];
    return createPicture((canvas) => {
      canvas.drawLine(0, middle, end, middle, kit.rule);
      let now = 0;
      for (let i = 0; i < levels.length; i++) {
        const age = at - (from + i);
        if (age <= 0) break;
        const x = end - age * SLOT;
        if (x < 0) continue;
        // It grows out of the point, and fades as it leaves on the left.
        const level = levels[i]!;
        const tall = Math.max(0.5, (level * (height - LINE) * Math.min(1, age / 2)) / 2);
        kit.ink.setAlphaf(Math.min(1, 0.25 + x / (width * 0.4)));
        canvas.drawLine(x, middle - tall, x, middle + tall, kit.ink);
        now = level;
      }
      kit.glow.setAlphaf(0.25);
      canvas.drawCircle(end, middle, POINT + SWELL * now, kit.glow);
      canvas.drawCircle(end, middle, POINT, kit.point);
    }, kit.bounds);
  });
  return <Canvas style={{ width, height }}><Picture picture={picture} /></Canvas>;
}
