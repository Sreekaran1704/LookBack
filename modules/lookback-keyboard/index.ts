import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/** A picture the keyboard sent (a Gboard sticker or GIF), copied into the app's cache. */
export interface KeyboardPicture {
  /** file:// in the cache. */
  uri: string;
  mime: string;
  width: number;
  height: number;
  bytes: number;
}

interface LookBackKeyboardModule {
  acceptFocused(): void;
  addListener(event: 'onPicture', listener: (picture: KeyboardPicture) => void): { remove(): void };
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<LookBackKeyboardModule>('LookBackKeyboard') : null;

/** This build can take stickers and GIFs from the keyboard (Android with the module built in). */
export const keyboardPicturesSupported = native !== null;

/** The text box that has focus now takes stickers and GIFs from the keyboard. Call it when the box is focused. */
export function acceptKeyboardPictures(): void {
  try {
    native?.acceptFocused();
  } catch {
    // An older build without the module: the keyboard just won't offer them.
  }
}

/** Called with each picture the keyboard sends to a box that takes them. */
export function onKeyboardPicture(listener: (picture: KeyboardPicture) => void): () => void {
  if (!native) return () => undefined;
  const sub = native.addListener('onPicture', listener);
  return () => sub.remove();
}
