import type { ReactNode } from 'react';
import type { Farewell } from '../lib/farewells';
import type { IconName } from './Buttons';
import { ConfirmSheet } from './ConfirmSheet';

/** Asks one of `lib/farewells`: the button that ends it is red, the other keeps things as they are. */
export function FarewellSheet({ visible, words, icon, onConfirm, onCancel, children }: { visible: boolean; words: Farewell; icon?: IconName; onConfirm: () => void; onCancel: () => void; children?: ReactNode }) {
  return (
    <ConfirmSheet visible={visible} title={words.title} message={words.message} danger confirmLabel={words.confirm} cancelLabel={words.cancel}
      confirmIcon={icon} onConfirm={onConfirm} onCancel={onCancel}>{children}</ConfirmSheet>
  );
}
