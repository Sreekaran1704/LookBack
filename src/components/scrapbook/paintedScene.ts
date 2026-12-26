import { Skia, type SkCanvas, type SkImage } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { PixelRatio } from 'react-native';

/** Paintings and the pictures they were made from, kept while the app runs (a few: Chatter shows one at a time). */
const painted = new Map<string, string>();
const fetched = new Map<string, SkImage>();
const KEEP = 12;
function keep<T>(map: Map<string, T>, key: string, value: T) {
  if (map.size >= KEEP) map.delete(map.keys().next().value as string);
  map.set(key, value);
}

async function picture(url: string): Promise<SkImage | null> {
  const known = fetched.get(url);
  if (known) return known;
  try {
    const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(url));
    if (image) keep(fetched, url, image);
    return image;
  } catch {
    return null;
  }
}

type Draw = (c: SkCanvas, art: SkImage | null, scale: number) => boolean;

/** Paints it now, or hands back the painting made before; 'none' when it can't be. `plain`: without the graphics chip, for a widget drawn while the app is closed. */
export async function paintScene(id: string, width: number, height: number, url: string | null, draw: Draw, plain = false): Promise<string> {
  const known = painted.get(id);
  if (known) return known;
  const art = url ? await picture(url) : null;
  let made = 'none';
  try {
    const scale = PixelRatio.get();
    const [w, h] = [Math.ceil(width * scale), Math.ceil(height * scale)];
    const surface = (plain ? null : Skia.Surface.MakeOffscreen(w, h)) ?? Skia.Surface.Make(w, h);
    if (surface) {
      const c = surface.getCanvas();
      c.scale(scale, scale);
      if (draw(c, art, scale)) {
        surface.flush();
        made = `data:image/png;base64,${(surface.makeImageSnapshot().makeNonTextureImage() ?? surface.makeImageSnapshot()).encodeToBase64()}`;
      }
    }
  } catch {
    made = 'none';
  }
  // One whose picture couldn't be read (offline) is tried again next time.
  if (made !== 'none' && (art || !url)) keep(painted, id, made);
  return made;
}

/**
 * Something painted once by Skia into a still picture, so scrolling and swiping past it cost nothing. `url`: a picture it is made from; `draw` gets null when that can't be read
 * and answers false if it has nothing to show then. Returns null while it's being painted, 'none' when it can't be.
 */
export function usePainted(key: string, width: number, height: number, url: string | null, draw: Draw): string | null {
  const id = `${key}|${Math.round(width)}|${Math.round(height)}`;
  const [done, setDone] = useState<{ id: string; uri: string } | null>(null);
  const uri = painted.get(id) ?? (done?.id === id ? done.uri : null);
  useEffect(() => {
    if (uri || width <= 0 || height <= 0) return;
    let alive = true;
    void paintScene(id, width, height, url, draw).then((made) => { if (alive) setDone({ id, uri: made }); });
    return () => { alive = false; };
    // `draw` is what `id` names.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, uri, url]);
  return uri;
}
