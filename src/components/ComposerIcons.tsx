import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * The message box's icons, drawn as one set (Ionicons' note, bars and mic came in three weights): one pen, round ends, and one part of each inked in, so they read at a glance.
 * `speak` is a voice running into a pen that writes it down (no "Aa": the user's call), so it can't be taken for `voice`, which keeps the recording itself; every page uses this one. `send` is a letter folded into a plane.
 */
export type ComposerIconName = 'song' | 'later' | 'speak' | 'voice' | 'send' | 'done' | 'discard' | 'close';

/** All drawn on a 24 grid with this pen. */
const PEN = 1.7;

export function ComposerIcon({ name, color, size }: { name: ComposerIconName; color: string; size: number }) {
  const line = { stroke: color, strokeWidth: PEN, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'song' ? (
        <>
          <Path d="M9 17.6V6.3L19 4v11.4" {...line} />
          <Path d="M9 9.9l10-2.3" {...line} />
          <Circle cx={6.6} cy={17.7} r={2.7} fill={color} />
          <Circle cx={16.6} cy={15.5} r={2.7} fill={color} />
        </>
      ) : name === 'later' ? (
        <>
          <Circle cx={12} cy={12} r={8.6} {...line} />
          <Path d="M12 7.2V12l3.4 2.1" {...line} />
          <Circle cx={12} cy={12} r={1.4} fill={color} />
        </>
      ) : name === 'speak' ? (
        <>
          <Path d="M1.8 13v4M5.2 9.8v10.4M8.6 12.6v5" {...line} />
          <Path d="M12.1 20l1-4.6L19.2 4a1.7 1.7 0 0 1 2.9 1.7L16 17.1z" {...line} />
          <Path d="M12.1 20l1-4.6 2.9 1.7z" fill={color} stroke={color} strokeWidth={PEN * 0.7} strokeLinejoin="round" />
        </>
      ) : name === 'voice' ? (
        <>
          <Rect x={8.7} y={2.8} width={6.6} height={11.4} rx={3.3} fill={color} />
          <Path d="M5.4 11.4a6.6 6.6 0 0 0 13.2 0M12 18v3.2" {...line} />
        </>
      ) : name === 'send' ? (
        <>
          <Path d="M20.6 3.6L3.4 10.4l6.9 3.1z" fill={color} stroke={color} strokeWidth={PEN * 0.7} strokeLinejoin="round" />
          <Path d="M20.6 3.6l-7 17-3.3-7.1z" {...line} />
        </>
      ) : name === 'done' ? (
        <Path d="M5 12.8l4.6 4.6L19.2 7" {...line} strokeWidth={PEN * 1.3} />
      ) : name === 'discard' ? (
        <>
          <Path d="M4.4 6.6h15.2M9.4 6.4V4.6c0-.6.4-1 1-1h3.2c.6 0 1 .4 1 1v1.8" {...line} />
          <Path d="M6.4 9.4l.9 10c.1.8.6 1.2 1.3 1.2h6.8c.7 0 1.2-.4 1.3-1.2l.9-10z" fill={color} />
        </>
      ) : (
        <Path d="M6.4 6.4l11.2 11.2M17.6 6.4L6.4 17.6" {...line} />
      )}
    </Svg>
  );
}
