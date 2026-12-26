/**
 * Marks the moments Lettersplus itself puts another screen over its own: Google / Apple sign-in, the photo picker, the
 * camera, a share sheet, a permission prompt, a link. Android reports those as the app going to the background, but
 * the person hasn't left, so nothing may happen that only belongs to leaving. Above all the launcher icon must not
 * switch then (device/appIcon.ts): switching away from the icon the app was opened from closes the app, which is
 * what made the first Google sign-in after an install throw you out.
 */
let away = 0;
/** After the other screen closes, the app takes a moment to report itself active again. */
const SETTLE_MS = 2000;

/** Runs `open` (which shows another app's screen over Lettersplus) with the guard up, until a moment after it ends. */
export async function overOurApp<T>(open: () => Promise<T>): Promise<T> {
  away += 1;
  try {
    return await open();
  } finally {
    setTimeout(() => {
      away = Math.max(0, away - 1);
    }, SETTLE_MS);
  }
}

/** True while Lettersplus has another screen open over itself (so going to the background isn't the person leaving). */
export function isOverOurApp(): boolean {
  return away > 0;
}
