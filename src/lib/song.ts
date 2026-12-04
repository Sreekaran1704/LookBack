/**
 * Songs in the chat (like sending a song on Snapchat): you search the catalog inside the app, pick a song and the part
 * of it you mean (5 to 30 seconds), and it goes to your friend as a card that plays right in the chat. Pure module (no React
 * Native imports), tested in __tests__/song.test.ts.
 *
 * The music comes from Apple's public song search (no account, no key): its title, artist, cover and an official
 * 30-second preview, the clips stores are licensed to play. Nothing of the song travels between the phones but the
 * catalog's own links, and a phone only ever plays links on Apple's servers, so a message can't make your phone fetch
 * some other address. The full song opens in YouTube Music.
 */

/** How much of a song a card plays unless you choose (and what songs from before the choice play). */
export const CLIP_MS = 10_000;
/** How long the catalog's previews are. */
export const PREVIEW_MS = 30_000;
/** The lengths you can send: from a quick 5 seconds to the whole 30-second preview. */
export const CLIP_CHOICES = [5_000, 10_000, 15_000, 20_000, 30_000] as const;

/** The nearest length on offer (anything unreadable is the usual ten seconds). */
export function snapClip(ms: unknown): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return CLIP_MS;
  return CLIP_CHOICES.reduce((best, c) => (Math.abs(c - ms) < Math.abs(best - ms) ? c : best), CLIP_CHOICES[0] as number);
}

/** The latest a clip this long can start inside the preview. */
export const lastStart = (clipMs: number = CLIP_MS) => PREVIEW_MS - snapClip(clipMs);
/** The longest line you can send with a song. */
export const LINE_MAX = 200;

export interface Song {
  /** The catalog's track id. */
  id: string;
  title: string;
  artist: string;
  /** Cover art (https, Apple's image servers). */
  art: string;
  /** The 30-second preview (https, Apple's audio servers). */
  preview: string;
  /** Where your clip starts inside the preview. */
  startMs: number;
  /** How long your clip is (one of CLIP_CHOICES). */
  clipMs: number;
  /** What you said with it ("this one's you"), or ''. */
  line: string;
}

const APPLE_HOST = /^([a-z0-9-]+\.)*(mzstatic\.com|apple\.com)$/i;

/** Only https links on Apple's servers (art and previews): anything else is refused. */
export function isCatalogUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 600) return false;
  const m = /^https:\/\/([^/:?#]+)(?:[/?#]|$)/i.exec(value);
  return !!m && APPLE_HOST.test(m[1]!);
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Snaps a start to whole seconds, early enough that a clip this long still fits in the preview. */
export function clampStart(ms: number, clipMs: number = CLIP_MS): number {
  if (!Number.isFinite(ms)) return 0;
  return Math.min(lastStart(clipMs), Math.max(0, Math.round(ms / 1000) * 1000));
}

/** A song from a message (or a backup): checked, or null. */
export function parseSong(raw: unknown): Song | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' || typeof r.id === 'number' ? String(r.id).slice(0, 40) : '';
  const title = text(r.title, 200);
  const artist = text(r.artist, 200);
  if (!id || !title || !isCatalogUrl(r.preview)) return null;
  const clipMs = snapClip(r.clipMs ?? CLIP_MS);
  return {
    id,
    title,
    artist,
    art: isCatalogUrl(r.art) ? r.art : '',
    preview: r.preview,
    startMs: clampStart(typeof r.startMs === 'number' ? r.startMs : 0, clipMs),
    clipMs,
    line: text(r.line, LINE_MAX),
  };
}

/** The catalog search for what you typed (songs only). */
export function searchUrl(term: string, country = 'US'): string {
  const q = encodeURIComponent(term.trim().slice(0, 100));
  return `https://itunes.apple.com/search?media=music&entity=song&limit=25&country=${encodeURIComponent(country)}&term=${q}`;
}

/**
 * The catalog stores searched together: India's has the film songs (Hindi, Telugu, Tamil, Malayalam…) that the US store
 * often lists without a preview, and the US store fills in the rest.
 */
export const SEARCH_STORES = ['IN', 'US'] as const;

/** Several stores' answers → one list, the first store's songs first, each song once (same id, or same title + artist). */
export function mergeSearches(answers: readonly unknown[]): Song[] {
  const out: Song[] = [];
  const seen = new Set<string>();
  for (const answer of answers) {
    for (const song of songsFromSearch(answer)) {
      const key = `${song.title}|${song.artist}`.toLowerCase();
      if (seen.has(song.id) || seen.has(key)) continue;
      seen.add(song.id);
      seen.add(key);
      out.push(song);
    }
  }
  return out;
}

/** The catalog's answer → songs you can send (the ones with a preview), at a bigger cover size. */
export function songsFromSearch(json: unknown): Song[] {
  const results = json && typeof json === 'object' && Array.isArray((json as { results?: unknown }).results) ? (json as { results: unknown[] }).results : [];
  const out: Song[] = [];
  const seen = new Set<string>();
  for (const item of results) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const art = typeof r.artworkUrl100 === 'string' ? r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.') : '';
    const song = parseSong({ id: r.trackId, title: r.trackName, artist: r.artistName, art, preview: r.previewUrl, startMs: 0, line: '' });
    if (!song || seen.has(song.id)) continue;
    seen.add(song.id);
    out.push(song);
  }
  return out;
}

/** Where to hear the whole song: YouTube Music, searched for it. */
export function fullSongUrl(song: Pick<Song, 'title' | 'artist'>): string {
  return `https://music.youtube.com/search?q=${encodeURIComponent(`${song.title} ${song.artist}`.trim())}`;
}

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

/** "0:12 – 0:22": which part of the preview. */
export function clipLabel(startMs: number, clipMs: number = CLIP_MS): string {
  const s = clampStart(startMs, clipMs);
  return `${clock(s)} – ${clock(s + snapClip(clipMs))}`;
}
