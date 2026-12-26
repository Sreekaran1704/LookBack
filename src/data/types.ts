import type { Mention } from '../lib/mentions';
import type { LocalDate } from '../lib/dates';

export interface Entry {
  id: string;
  /** Local calendar day, 'YYYY-MM-DD'. */
  localDate: LocalDate;
  text: string;
  /**
   * Photo path RELATIVE to the app's document directory (e.g. 'photos/abc.jpg').
   * Resolve with resolvePhotoUri() before rendering. Stored in the photo_uri column.
   */
  photoPath: string | null;
  /** ISO 8601 instants, used for ordering and future sync. */
  createdAt: string;
  updatedAt: string;
  /** Optional scrapbook style. null = derived from the id seed (see lib/seeded.ts). */
  objectType: string | null;
  tapePattern: string | null;
  /** A sticker kind, 'none' for no sticker, or null for the seeded default. */
  sticker: string | null;
  /** Style palette names (see theme/yearColors STYLE_PALETTES). null = the entry's year color. */
  stickerColor: string | null;
  tapeColor: string | null;
  /**
   * A voice note: its path RELATIVE to the document directory ('voices/<uuid>.m4a'; resolve with
   * resolveVoiceUri()), its waveform (bars 0–1, measured while recording) and its length in ms.
   */
  voicePath: string | null;
  voiceWave: number[] | null;
  voiceMs: number | null;
  /** What you wrote back to your past self when this memory came back (sepia, under the original), and when. */
  /** Optional handwritten cassette label; older entries have none. */
  voiceTitle?: string | null;
  /** The voice memory written out in words (on the phone, by Whisper), or null until it has been. */
  voiceText?: string | null;
  /** Friends mentioned on this page ("with Anitha"). */
  mentions?: Mention[];
  /** Never stored: the name on a partner's letter shown among yours in Love view (lib/loveLetters.ts). */
  from?: string;
  reply: string | null;
  repliedAt: string | null;
}

export interface EntryStyle {
  objectType: string | null;
  tapePattern: string | null;
  sticker: string | null;
  stickerColor: string | null;
  tapeColor: string | null;
}

export type PhotoChange =
  | { kind: 'keep' }
  | { kind: 'remove' }
  /** sourceUri is a temporary picker/camera URI; it will be copied into app storage. */
  | { kind: 'set'; sourceUri: string };

export type VoiceChange =
  | { kind: 'keep' }
  | { kind: 'remove' }
  /** sourceUri is the recorder's temporary file; it will be copied into app storage. */
  | { kind: 'set'; sourceUri: string; wave: number[]; ms: number };

export interface SaveEntryInput {
  /** Id to use when this creates a new entry (so a live preview matches what gets saved). Ignored on update. */
  id?: string;
  localDate: LocalDate;
  text: string;
  photo: PhotoChange;
  /** Left out = keep the current voice note. */
  voice?: VoiceChange;
  /** Fields left out keep their current value. */
  style?: Partial<EntryStyle>;
  /** Friends mentioned on the page; left out = keep the current ones. */
  mentions?: Mention[];
}

export interface BackupInfo {
  /** Email of the Google account the backup goes to, or null when not connected. */
  account: string | null;
  /** ISO instant of the last successful backup. */
  lastBackupAt: string | null;
}

export interface ReminderSettings {
  enabled: boolean;
  hour: number;
  minute: number;
  /** Write reminder only: the day you said "Keep it" to a better time (it stays quiet a month after). */
  keptTimeOn?: string | null;
}
