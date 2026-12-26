import { parsePhoneLog, type PhoneLog } from '../lib/phoneKeys';
import { readReport, type Seen } from '../lib/weather';
import { createChangeEmitter } from './changes';
import { getDb } from './db';
import { readBirthday } from '../lib/birthday';
import { parseCouple, type Couple } from '../lib/couple';
import { parsePortrait } from '../lib/portrait';
import { FIRST_LOOK, parseLook, type Look } from '../theme/papers';
import type { ReminderSettings, BackupInfo } from './types';

export const DEFAULT_REMINDER: ReminderSettings = { enabled: false, hour: 9, minute: 0 };

export const DEFAULT_WRITING_REMINDER: ReminderSettings = { enabled: false, hour: 20, minute: 0 };

const KEY_WRITING_REMINDER = 'writingReminder';
const KEY_REMINDER = 'reminder';
/** The page look ({ paper, tone }); was 'system' | 'light' | 'dark' before paper colors (parseLook reads both). */
const KEY_THEME = 'themeMode';
const KEY_PROFILE = 'profile';
const KEY_ONBOARDED = 'onboarded';
const KEY_BACKUP = 'backup';
const KEY_AUTO_ACCEPT = 'pagesArriveByThemselves';
const KEY_WIDGET_PERSON = 'widgetPerson';
const KEY_WIDGET_PEOPLE = 'widgetPeople';
const KEY_WHATS_NEW = 'whatsNewSeen';
const KEY_ADD_BACK_DISMISSED = 'addBackDismissed';
const KEY_LAUNCH_SOUND = 'launchSound';
const KEY_LEFT_HANDED = 'leftHanded';
const KEY_WINDOW_PLACE = 'windowPlace';
/** The last weather report for the diaries' window (weatherRepository), as JSON. */
const KEY_WEATHER_SEEN = 'weatherSeen';
const KEY_USERNAME = 'username';
const KEY_PROFILES_SEEN = 'profilesSeenAt';
const KEY_PHONE_LOG = 'phoneLog';
const KEY_TOLD_KEY = 'toldKey';
const KEY_SHOW_KEEPSAKES = 'showKeepsakes';
const KEY_VOICE_WORDS = 'voiceWords';
const KEY_VOICE_TEXT_DECLINED = 'voiceTextDeclined';
const KEY_LOVE_OPENED_ON = 'loveOpenedOn';
const KEY_CHAT_SAVE_HINT = 'chatSaveHintSeen';
/** Something was deleted that must leave Drive too: a backup is owed until one gets through. */
const KEY_BACKUP_OWED = 'backupOwed';
/** Couple mode (lib/couple.ts), as JSON. */
const KEY_COUPLE = 'couple';

const NO_BACKUP: BackupInfo = { account: null, lastBackupAt: null };

export interface Profile {
  /** What the bunny calls you ('' = not given). */
  name: string;
  /** Your portrait's code (`lib/portrait.ts`), or null until you make one. It goes with the pages you give. */
  portrait: string | null;
  birthday?: string;
  /**
   * When you last changed your name or portrait (ISO), so the Drive backup knows which copy is newer. '' = never by
   * hand (an empty profile, one from before this was kept, or one filled in for you from your Google name).
   */
  updatedAt: string;
}

export interface SettingsRepository {
  getReminder(): Promise<ReminderSettings>;
  setReminder(patch: Partial<ReminderSettings>): Promise<ReminderSettings>;
  getWritingReminder(): Promise<ReminderSettings>;
  setWritingReminder(patch: Partial<ReminderSettings>): Promise<void>;
  subscribeWritingReminder(listener: () => void): () => void;
  /**
   * A new paper, tone or cassette (not part of `subscribe`: everything listening there reloads and re-renders, which
   * made the day/night switch stall; the theme has its own store).
   */
  subscribeLook(listener: () => void): () => void;
  /** Your name or portrait was changed by hand (so the Drive copy should follow soon). */
  subscribeProfileEdits(listener: () => void): () => void;
  getLook(): Promise<Look>;
  setLook(look: Look): Promise<void>;
  getProfile(): Promise<Profile>;
  /**
   * Changes only the fields given (setting your name keeps your portrait, and the other way round) and stamps it as
   * changed now. `quiet`: keep the old stamp (a name filled in for you, not by you, mustn't beat your Drive copy).
   * Restoring from Drive passes `updatedAt` itself.
   */
  setProfile(patch: Partial<Profile>, options?: { quiet?: boolean }): Promise<void>;
  /** Whether the first-run questions (name, paper, reminder, backup) have been answered. */
  getOnboarded(): Promise<boolean>;
  setOnboarded(done: boolean): Promise<void>;
  getBackup(): Promise<BackupInfo>;
  /** Whether pages from your people come in without asking (on unless turned off). */
  getAutoAccept(): Promise<boolean>;
  setAutoAccept(on: boolean): Promise<void>;
  /** Whether the cassette clicks as the app opens (off unless turned on). */
  getLaunchSound(): Promise<boolean>;
  setLaunchSound(on: boolean): Promise<void>;
  /** Floating round buttons sit on the left instead of the right. */
  getLeftHanded(): Promise<boolean>;
  setLeftHanded(on: boolean): Promise<void>;
  /** Where the window's sky is seen from, to about 10 km, once the person allows it: only on this phone, never backed up. Null = the time zone's city. */
  getWindowPlace(): Promise<{ lat: number; lon: number } | null>;
  setWindowPlace(place: { lat: number; lon: number } | null): Promise<void>;
  /** The last weather report (weatherRepository): only on this phone, never backed up. */
  getWeatherSeen(): Promise<Seen | null>;
  setWeatherSeen(seen: Seen): Promise<void>;
  /** Your username (social/usernames.ts), as last claimed or read from the server; '' when you have none. */
  getUsername(): Promise<string>;
  setUsername(name: string): Promise<void>;
  /** The server time of the newest friend profile this phone has read (social/usernames.ts profilesOf), or ''. */
  /** When each friend moved to a new phone, and the keys they left behind (lib/phoneKeys.ts). */
  getPhoneLog(): Promise<PhoneLog>;
  setPhoneLog(log: PhoneLog): Promise<void>;
  /** The phone key this phone last put behind your username; '' = never. */
  getToldKey(): Promise<string>;
  setToldKey(key: string): Promise<void>;
  getProfilesSeenAt(): Promise<string>;
  setProfilesSeenAt(at: string): Promise<void>;
  /** Voice memories written out in words on the phone (ml/voiceWords.ts); off until the person turns it on. */
  getVoiceWords(): Promise<boolean>;
  setVoiceWords(on: boolean): Promise<void>;
  /** How many times the person said Not now to "Turn voice into text" when recording (asked until twice). */
  getVoiceTextDeclined(): Promise<number>;
  setVoiceTextDeclined(times: number): Promise<void>;
  /** The last day (local date) Love view's opening played: it plays once a day. */
  getLoveOpenedOn(): Promise<string | null>;
  setLoveOpenedOn(day: string): Promise<void>;
  /** The chat's one-time hint ("hold a message to react or save it to today's page") has been seen. */
  getChatSaveHintSeen(): Promise<boolean>;
  setChatSaveHintSeen(): Promise<void>;
  /** Private collection, stored separately from the profile shared with friends. */
  getCharms(): Promise<string | null>;
  setCharms(value: string): Promise<void>;
  /** Hide equipped accessories without losing the outfit. */
  getShowKeepsakes(): Promise<boolean>;
  setShowKeepsakes(on: boolean): Promise<void>;
  /** Whose pages the "From your person" widget shows (null: whoever gave you something last). */
  getWidgetPerson(): Promise<string | null>;
  /** Everyone's widget shows them from now on, whoever was picked for it. */
  setWidgetPerson(id: string | null): Promise<void>;
  /** Who was picked when a widget was put on the home screen, by the widget's own number. */
  getWidgetPeople(): Promise<Record<string, string>>;
  /** `null` once that widget is gone. */
  setWidgetFor(widgetId: number, id: string | null): Promise<void>;
  /** The last app version whose "What's new" was shown (null: never). */
  getWhatsNewSeen(): Promise<string | null>;
  setWhatsNewSeen(version: string): Promise<void>;
  /** People whose "added you · Add back" you answered Not now (account ids). */
  getAddBackDismissed(): Promise<ReadonlySet<string>>;
  dismissAddBack(id: string): Promise<void>;
  /** They asked again (a new request on the server): their request shows again. */
  undismissAddBack(id: string): Promise<void>;
  setBackup(patch: Partial<BackupInfo>): Promise<BackupInfo>;
  /** A deletion that must reach Drive is waiting for a backup to get through. */
  getBackupOwed(): Promise<boolean>;
  setBackupOwed(owed: boolean): Promise<void>;
  /** Couple mode on this phone (lib/couple.ts). Changes are told through `subscribeCouple` only. */
  getCouple(): Promise<Couple>;
  setCouple(couple: Couple): Promise<void>;
  subscribeCouple(listener: () => void): () => void;
  subscribe(listener: () => void): () => void;
}

function parseReminder(raw: string | null, fallback = DEFAULT_REMINDER): ReminderSettings {
  if (!raw) return fallback;
  try {
    const value = JSON.parse(raw) as Partial<ReminderSettings>;
    return {
      enabled: typeof value.enabled === 'boolean' ? value.enabled : fallback.enabled,
      hour: typeof value.hour === 'number' ? value.hour : fallback.hour,
      minute: typeof value.minute === 'number' ? value.minute : fallback.minute,
      ...(typeof value.keptTimeOn === 'string' ? { keptTimeOn: value.keptTimeOn } : {}),
    };
  } catch {
    return fallback;
  }
}

function createSqliteSettingsRepository(): SettingsRepository {
  const changes = createChangeEmitter();
  const writingReminderChanges = createChangeEmitter();
  const lookChanges = createChangeEmitter();
  /** Your name or portrait changed by hand (not filled in for you, not restored): it should reach Drive soon. */
  const profileEdits = createChangeEmitter();
  const coupleChanges = createChangeEmitter();

  async function read(key: string): Promise<string | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
    return row?.value ?? null;
  }

  async function write(key: string, value: string, emitter = changes): Promise<void> {
    const db = await getDb();
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
    emitter.emit();
  }

  async function widgetPeople(): Promise<Record<string, string>> {
    try {
      const all: unknown = JSON.parse((await read(KEY_WIDGET_PEOPLE)) || '{}');
      return all && typeof all === 'object' ? Object.fromEntries(Object.entries(all).filter((e): e is [string, string] => typeof e[1] === 'string')) : {};
    } catch {
      return {};
    }
  }

  async function getReminder(): Promise<ReminderSettings> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM settings WHERE key = ?',
      KEY_REMINDER,
    );
    return parseReminder(row?.value ?? null);
  }

  async function getWritingReminder(): Promise<ReminderSettings> {
    return parseReminder(await read(KEY_WRITING_REMINDER), DEFAULT_WRITING_REMINDER);
  }

  async function getBackup(): Promise<BackupInfo> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', KEY_BACKUP);
    if (!row) return NO_BACKUP;
    try {
      const value = JSON.parse(row.value) as Partial<BackupInfo>;
      return {
        account: typeof value.account === 'string' ? value.account : null,
        lastBackupAt: typeof value.lastBackupAt === 'string' ? value.lastBackupAt : null,
      };
    } catch {
      return NO_BACKUP;
    }
  }

  const repo: SettingsRepository = {
    getReminder,
    async setReminder(patch) {
      const db = await getDb();
      const next = { ...(await getReminder()), ...patch };
      await db.runAsync(
        'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
        KEY_REMINDER,
        JSON.stringify(next),
      );
      changes.emit();
      return next;
    },
    getWritingReminder,
    async setWritingReminder(patch) {
      await write(KEY_WRITING_REMINDER, JSON.stringify({ ...(await getWritingReminder()), ...patch }), writingReminderChanges);
    },
    subscribeWritingReminder: writingReminderChanges.subscribe,
    subscribeLook: lookChanges.subscribe,
    subscribeProfileEdits: profileEdits.subscribe,
    async getLook() {
      const saved = await read(KEY_THEME);
      if (saved || (await repo.getOnboarded())) return parseLook(saved);
      // Someone new: saved at once, so the paper they start on stays theirs even if they never touch the picker.
      const db = await getDb();
      await db.runAsync('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', KEY_THEME, JSON.stringify(FIRST_LOOK));
      return parseLook(await read(KEY_THEME));
    },
    async setLook(look) {
      await write(KEY_THEME, JSON.stringify(look), lookChanges);
    },
    async getProfile() {
      try {
        const value = JSON.parse((await read(KEY_PROFILE)) ?? '{}') as Partial<Profile>;
        return {
          name: typeof value.name === 'string' ? value.name : '',
          birthday: readBirthday(value.birthday),
          portrait: parsePortrait(value.portrait) ? (value.portrait as string) : null,
          updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
        };
      } catch {
        return { name: '', portrait: null, updatedAt: '' };
      }
    },
    async setProfile(patch, options) {
      const current = await repo.getProfile();
      const updatedAt = patch.updatedAt ?? (options?.quiet ? current.updatedAt : new Date().toISOString());
      await write(KEY_PROFILE, JSON.stringify({ ...current, ...patch, updatedAt }));
      if (!options?.quiet && patch.updatedAt === undefined) profileEdits.emit();
    },
    async getOnboarded() {
      return (await read(KEY_ONBOARDED)) === '1';
    },
    async setOnboarded(done) {
      await write(KEY_ONBOARDED, done ? '1' : '0');
    },
    getBackup,
    async getAutoAccept() {
      // Always on since 2026-12-14 (the switch was removed): pages from friends arrive by themselves.
      return true;
    },
    async setAutoAccept(on) {
      await write(KEY_AUTO_ACCEPT, on ? '1' : '0');
    },
    async getLaunchSound() {
      return (await read(KEY_LAUNCH_SOUND)) === '1';
    },
    async setLaunchSound(on) {
      await write(KEY_LAUNCH_SOUND, on ? '1' : '0');
    },
    async getLeftHanded() {
      return (await read(KEY_LEFT_HANDED)) === '1';
    },
    async setLeftHanded(on) {
      await write(KEY_LEFT_HANDED, on ? '1' : '0');
    },
    async getWindowPlace() {
      try {
        const place: unknown = JSON.parse((await read(KEY_WINDOW_PLACE)) || 'null');
        if (!place || typeof place !== 'object' || !('lat' in place) || !('lon' in place)) return null;
        return typeof place.lat === 'number' && typeof place.lon === 'number' ? { lat: place.lat, lon: place.lon } : null;
      } catch {
        return null;
      }
    },
    async setWindowPlace(place) {
      await write(KEY_WINDOW_PLACE, place ? JSON.stringify(place) : '');
    },
    async getWeatherSeen() {
      try {
        const seen = JSON.parse((await read(KEY_WEATHER_SEEN)) || 'null') as Partial<Seen> | null;
        const report = readReport({ current: seen?.report });
        return report && typeof seen?.at === 'number' && typeof seen.lat === 'number' && typeof seen.lon === 'number' ? { at: seen.at, lat: seen.lat, lon: seen.lon, report } : null;
      } catch {
        return null;
      }
    },
    async setWeatherSeen(seen) {
      await write(KEY_WEATHER_SEEN, JSON.stringify(seen));
    },
    async getUsername() {
      return (await read(KEY_USERNAME)) ?? '';
    },
    async setUsername(name) {
      if ((await read(KEY_USERNAME)) === name) return;
      await write(KEY_USERNAME, name);
    },
    async getPhoneLog() {
      return parsePhoneLog(await read(KEY_PHONE_LOG));
    },
    async setPhoneLog(log) {
      const db = await getDb();
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY_PHONE_LOG, JSON.stringify(log));
    },
    async getToldKey() {
      return (await read(KEY_TOLD_KEY)) ?? '';
    },
    async setToldKey(key) {
      const db = await getDb();
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY_TOLD_KEY, key);
    },
    async getProfilesSeenAt() {
      return (await read(KEY_PROFILES_SEEN)) ?? '';
    },
    async setProfilesSeenAt(at) {
      // Quietly: nothing on screen depends on it.
      const db = await getDb();
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY_PROFILES_SEEN, at);
    },
    async getVoiceTextDeclined() {
      return Number(await read(KEY_VOICE_TEXT_DECLINED)) || 0;
    },
    async setVoiceTextDeclined(times) {
      await write(KEY_VOICE_TEXT_DECLINED, String(times));
    },
    async getLoveOpenedOn() {
      return read(KEY_LOVE_OPENED_ON);
    },
    async setLoveOpenedOn(day) {
      await write(KEY_LOVE_OPENED_ON, day);
    },
    async getChatSaveHintSeen() {
      return (await read(KEY_CHAT_SAVE_HINT)) === '1';
    },
    async setChatSaveHintSeen() {
      await write(KEY_CHAT_SAVE_HINT, '1');
    },
    async getVoiceWords() {
      return (await read(KEY_VOICE_WORDS)) === '1';
    },
    async setVoiceWords(on) {
      await write(KEY_VOICE_WORDS, on ? '1' : '0');
    },
    getCharms: () => read('charms.v1'),
    setCharms: (value) => write('charms.v1', value),
    async getShowKeepsakes() {
      // Always on since 2026-12-14 (the switch was removed): worn charms show everywhere.
      return true;
    },
    async setShowKeepsakes(on) {
      await write(KEY_SHOW_KEEPSAKES, on ? '1' : '0');
    },
    async getBackupOwed() {
      return (await read(KEY_BACKUP_OWED)) === '1';
    },
    async setBackupOwed(owed) {
      // Quiet: nothing on screen shows it.
      const db = await getDb();
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY_BACKUP_OWED, owed ? '1' : '0');
    },
    async getCouple() {
      return parseCouple(await read(KEY_COUPLE));
    },
    async setCouple(couple) {
      await write(KEY_COUPLE, JSON.stringify(couple), coupleChanges);
    },
    subscribeCouple: coupleChanges.subscribe,
    async getWidgetPerson() {
      return (await read(KEY_WIDGET_PERSON)) || null;
    },
    async setWidgetPerson(id) {
      if (id) await write(KEY_WIDGET_PEOPLE, '{}');
      await write(KEY_WIDGET_PERSON, id ?? '');
    },
    getWidgetPeople: widgetPeople,
    async setWidgetFor(widgetId, id) {
      const all = await widgetPeople();
      if (id) all[widgetId] = id;
      else delete all[widgetId];
      await write(KEY_WIDGET_PEOPLE, JSON.stringify(all));
    },
    async getWhatsNewSeen() {
      return (await read(KEY_WHATS_NEW)) || null;
    },
    async setWhatsNewSeen(version) {
      // Quietly: nothing else depends on it, so reminders and widgets needn't rebuild.
      const db = await getDb();
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY_WHATS_NEW, version);
    },
    async getAddBackDismissed() {
      try {
        const ids: unknown = JSON.parse((await read(KEY_ADD_BACK_DISMISSED)) || '[]');
        return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []);
      } catch {
        return new Set<string>();
      }
    },
    async dismissAddBack(id) {
      const ids = [...(await repo.getAddBackDismissed()), id].slice(-200);
      // Quietly, like whatsNewSeen: nothing else depends on it.
      const db = await getDb();
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY_ADD_BACK_DISMISSED, JSON.stringify([...new Set(ids)]));
    },
    async undismissAddBack(id) {
      const ids = await repo.getAddBackDismissed();
      if (!ids.has(id)) return;
      const db = await getDb();
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY_ADD_BACK_DISMISSED, JSON.stringify([...ids].filter((x) => x !== id)));
    },
    async setBackup(patch) {
      const db = await getDb();
      const next = { ...(await getBackup()), ...patch };
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', KEY_BACKUP, JSON.stringify(next));
      changes.emit();
      return next;
    },
    subscribe: changes.subscribe,
  };
  return repo;
}

export const settingsRepository: SettingsRepository = createSqliteSettingsRepository();
