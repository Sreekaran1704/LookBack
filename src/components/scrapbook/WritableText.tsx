import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import { Text, TextInput, type StyleProp, type TextStyle } from 'react-native';
import { useTheme, withAlpha } from '../../theme';
import { afterCalmFrames } from '../calmFrames';

/** The longest a page waits for calm frames before focusing its text box anyway. */
const FOCUS_CALM_MAX_MS = 300;

/** What a scrapbook object needs to be written on directly (the writing page). */
export interface NoteEditor {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** Room for at least this many lines, ruled and ready before anything is written. */
  minLines?: number;
  autoFocus?: boolean;
  /**
   * Focus once this turns true, as soon as frames come on time (a page that has just slid in): focusing during the slide
   * opened the keyboard and resized the page mid-motion, a 200 ms frame.
   */
  focusWhen?: boolean;
  onFocus?: () => void;
  /** The text box itself, and how tall the words in it are (`useWritingEnd`). */
  field?: RefObject<ComponentRef<typeof TextInput> | null>;
  onWordsHeight?: (height: number) => void;
  accessibilityLabel: string;
}

interface Props {
  text: string;
  style: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** When given, the words are a text box in exactly the same style: you write on the paper itself. */
  editor?: NoteEditor;
  /** Focus as soon as it appears (the polaroid's back, when the words move there mid-sentence). */
  focusOnMount?: boolean;
  /** The text box is at least this tall, so a tap anywhere on the empty page writes. */
  minHeight?: number;
  /** Already sized for the phone's text size (words on ruled lines, `theme/fit.ts`): don't scale it again. */
  sized?: boolean;
}

/** Words on a scrapbook object: plain text, or the same words as a text box while writing. */
export function WritableText({ text, style, numberOfLines, editor, focusOnMount = false, minHeight = 0, sized = false }: Props) {
  const { colors } = useTheme();
  const own = useRef<ComponentRef<typeof TextInput>>(null);
  const input = editor?.field ?? own;

  useEffect(() => {
    if (!editor || !focusOnMount) return;
    // After the flip has started, so the keyboard moves straight to this side.
    const t = setTimeout(() => input.current?.focus(), 60);
    return () => clearTimeout(t);
    // Only when this side appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const focusWhen = !!editor?.focusWhen;
  const focusedOnce = useRef(false);
  useEffect(() => {
    if (!focusWhen || focusedOnce.current) return;
    return afterCalmFrames(() => {
      focusedOnce.current = true;
      input.current?.focus();
    }, FOCUS_CALM_MAX_MS);
  }, [focusWhen, input]);

  if (!editor) {
    return (
      <Text allowFontScaling={!sized} style={style} numberOfLines={numberOfLines}>
        {text}
      </Text>
    );
  }
  return (
    <TextInput
      ref={input}
      allowFontScaling={!sized}
      value={editor.value}
      onChangeText={editor.onChangeText}
      placeholder={editor.placeholder}
      placeholderTextColor={colors.inkMuted}
      cursorColor={colors.inkBlue}
      selectionColor={withAlpha(colors.inkBlue, 0.3)}
      selectionHandleColor={colors.inkBlue}
      autoFocus={editor.autoFocus}
      onFocus={editor.onFocus}
      onContentSizeChange={editor.onWordsHeight ? (e) => editor.onWordsHeight?.(e.nativeEvent.contentSize.height) : undefined}
      multiline
      scrollEnabled={false}
      textAlignVertical="top"
      accessibilityLabel={editor.accessibilityLabel}
      // No box of its own: the paper underneath is the field. Android pads text boxes and adds font padding; take both away so it lines up with the saved text.
      style={[style, { padding: 0, margin: 0, includeFontPadding: false, minHeight }]}
    />
  );
}
