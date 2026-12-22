import type { ReactNode } from 'react';
import { Modal as NativeModal, View, type ModalProps } from 'react-native';
import { useFullWindow } from '../hooks/useWindowDimensions';
import { columnWidth, useTheme } from '../theme';

/**
 * The app on any screen: the whole window on a phone; on an open foldable or a tablet a phone-sized column in the
 * middle (`columnWidth`), the desk running out to the edges. The tree is the same at every width, so folding or
 * turning the phone only changes a width (nothing is rebuilt).
 */
export function AppColumn({ children }: { children: ReactNode }) {
  const { width } = useFullWindow();
  const { colors } = useTheme();
  const col = columnWidth(width);
  return (
    <View style={{ flex: 1, alignItems: 'center', backgroundColor: colors.desk }}>
      <View style={{ flex: 1, width: col, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

/**
 * React Native's `Modal`, its content laid out in the same column as the app (a modal is a window of its own, the
 * whole screen wide). Beside the column a see-through modal dims the page, a solid one shows the desk.
 */
export function Modal({ children, ...props }: ModalProps) {
  const { width } = useFullWindow();
  const { colors } = useTheme();
  const col = columnWidth(width);
  const side = col < width ? <View pointerEvents="none" style={{ flex: 1, backgroundColor: props.transparent ? colors.scrim : colors.desk }} /> : null;
  return (
    <NativeModal {...props}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {side}
        <View style={{ flex: col < width ? undefined : 1, width: col }}>{children}</View>
        {side}
      </View>
    </NativeModal>
  );
}
