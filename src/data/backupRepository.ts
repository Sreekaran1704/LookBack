import { charmRepository } from './charmRepository';
import { BACKUP_FOLDER, createDriveStore } from './backup/driveStore';
import {
  chooseGoogleAccount,
  getAccessToken,
  googleConfigured,
  refreshAccessToken,
  restoreGoogleAccount,
} from './backup/googleAuth';
import { File, Paths } from 'expo-file-system';
import { capsulesRepository } from './capsulesRepository';
import { entriesRepository } from './entriesRepository';
import { sharingRepository } from './sharingRepository';
import { listPhotoNames, readPhotoBytes, writePhotoBytes } from './photoStore';
import { settingsRepository } from './settingsRepository';
import { VOICE_DIR, listVoiceNames, writeVoiceBytes } from './voiceStore';
import {
  LOCAL_ONLY_PREFIX,
  MANIFEST_NAME,
  buildManifest,
  mergeProfile,
  entryFiles,
  mergeCapsules,
  mergeEntries,
  parseManifest,
  photoName,
  planPhotos,
} from '../lib/backup';
import { historySince } from '../lib/friendship';
import { parseCouple, type Couple } from '../lib/couple';
import { restoreCouple } from './social/couple';
import { SHARED_MANIFEST_NAME, mergeShared, parseShared, sharedFileName, withoutSamples } from '../lib/sharedBackup';
import { isSampleId } from '../lib/sampleIds';

export interface BackupStatus {
  /** False when this build has no Google client id, so backup cannot be offered. */
  available: boolean;
  account: string | null;
  lastBackupAt: string | null;
  /** Name of the folder in the person's Drive. */
  folder: string;
}

export interface BackupResult {
  /** Entries that came down to this phone. */
  restored: number;
  /** Photos sent to / fetched from Drive. */
  photosUploaded: number;
  photosDownloaded: number;
  total: number;
}

/**
 * Private backup to the person's own Google Drive. The rest of the app only sees this interface;
 * Drive, sign-in and the file system stay behind it.
 */
export interface BackupRepository {
  getStatus(): Promise<BackupStatus>;
  /** Two-way sync: brings down what the phone is missing, sends up what Drive is missing. */
  syncNow(): Promise<BackupResult>;
  /** Syncs quietly if connected and the last backup is older than a day. Never throws. */
  syncIfDue(): Promise<void>;
  /**
   * Syncs quietly a few seconds from now if connected, whatever the last backup's age (your portrait or name just
   * changed, so a reinstall straight after still gets them back). Calls close together become one. Never throws.
   */
  syncSoon(): void;
  /**
   * Syncs now if connected (no Google sheet). True once Drive matches the phone, or when there's no Drive to update;
   * false if it couldn't be reached (try again later). Never throws.
   */
  syncNowQuietly(): Promise<boolean>;
  /**
   * Something shared was deleted (a message, a couple's or two friends' history): back up a few seconds from now so it
   * leaves Drive at once, not at the next daily backup, and again on every app open until one gets through. Never throws.
   */
  syncUrgently(): void;
}

const AUTO_SYNC_EVERY_MS = 20 * 60 * 60 * 1000;
/** How long syncSoon waits, so a few quick changes go up as one backup. */
const SYNC_SOON_MS = 4000;
const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', webp: 'image/webp', m4a: 'audio/mp4', mp4: 'audio/mp4', '3gp': 'audio/3gpp', aac: 'audio/aac' };
const mimeOf = (name: string) => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

function createBackupRepository(): BackupRepository {
  const drive = createDriveStore({ get: getAccessToken, refresh: refreshAccessToken });
  let running: Promise<BackupResult> | null = null;

  async function sync(): Promise<BackupResult> {
    // Tapped "Back up now" but Google signed this phone out (e.g. after a reinstall): ask once, here.
    if (!restoreGoogleAccount()) {
      const account = await chooseGoogleAccount();
      if (!account) throw new Error('Pick your Google account to back up.');
      await settingsRepository.setBackup({ account });
    }
    const folder = await drive.ensureFolder();
    // A folder another phone's older app still uses: kept in step both ways, so its pages come here and a deletion
    // leaves it too. Trouble there never stops the real backup (tombstones stay, so the next backup tries again).
    let restored = 0;
    let photosDownloaded = 0;
    for (const id of folder.older) {
      try {
        const old = await syncFolder(id);
        restored += old.restored;
        photosDownloaded += old.photosDownloaded;
      } catch (error) {
        console.warn('[backup] older folder skipped', error);
      }
    }
    const result = await syncFolder(folder.id);
    await settingsRepository.setBackup({ lastBackupAt: new Date().toISOString() });
    return { ...result, restored: result.restored + restored, photosDownloaded: result.photosDownloaded + photosDownloaded };
  }

  async function syncFolder(folderId: string): Promise<BackupResult> {
    const remoteFiles = await drive.list(folderId);
    const remoteByName = new Map(remoteFiles.map((f) => [f.name, f]));
    const manifestFile = remoteByName.get(MANIFEST_NAME);
    const remote = manifestFile ? parseManifest(await drive.readText(manifestFile.id)) : null;

    const local = (await entriesRepository.getAll()).filter((e) => !e.id.startsWith(LOCAL_ONLY_PREFIX));
    const plan = mergeEntries(local, remote?.entries ?? [], await entriesRepository.listDeleted(), remote?.deleted ?? []);
    const capsulePlan = mergeCapsules(
      await capsulesRepository.list(), remote?.capsules ?? [],
      await capsulesRepository.listDeleted(), remote?.deletedCapsules ?? [],
    );
    const localProfile = await settingsRepository.getProfile();
    const profilePlan = mergeProfile(localProfile, remote?.profile);
    const kept = [...plan.merged, ...capsulePlan.merged];
    const photos = planPhotos(kept, new Set([...listPhotoNames(), ...listVoiceNames()]), new Set(remoteByName.keys()));

    // Bring photos and voice notes down before the entries that show them.
    for (const path of photos.download) {
      const file = remoteByName.get(photoName(path));
      if (!file) continue;
      const bytes = await drive.readBytes(file.id);
      if (path.startsWith(`${VOICE_DIR}/`)) writeVoiceBytes(photoName(path), bytes);
      else writePhotoBytes(photoName(path), bytes);
    }
    // A local accessory storage failure should not prevent backing up the diary.
    const charms = await charmRepository.sync(plan.merged.map(e => e.localDate), remote?.charms).catch(() => remote?.charms);
    const charmsChanged = !!charms?.awards.length && JSON.stringify(charms) !== JSON.stringify(remote?.charms);
    await entriesRepository.recordDeleted(plan.newLocalTombstones);
    for (const id of plan.removeLocal) await entriesRepository.remove(id, { remember: false });
    for (const entry of plan.writeLocal) await entriesRepository.insertRaw(entry);

    await capsulesRepository.applyBackup(capsulePlan.writeLocal, capsulePlan.newLocalTombstones);
    // A reinstall (or a portrait changed on another phone) gets your name and portrait back.
    if (profilePlan.writeLocal) {
      const { name, portrait, birthday, updatedAt } = profilePlan.writeLocal;
      await settingsRepository.setProfile({ name, portrait, birthday, updatedAt });
    }

    // Send photos and voice notes up before the manifest that refers to them, so a backup is never half-written.
    for (const path of photos.upload) {
      await drive.write(folderId, photoName(path), await readPhotoBytes(path), mimeOf(path));
    }
    if (charmsChanged || plan.remoteChanged || capsulePlan.remoteChanged || profilePlan.remoteChanged || !manifestFile) {
      const manifest = buildManifest(plan.merged, new Date().toISOString(), plan.deleted, {
        capsules: capsulePlan.merged, deleted: capsulePlan.deleted, profile: profilePlan.merged, charms,
      });
      await drive.write(folderId, MANIFEST_NAME, JSON.stringify(manifest), 'application/json', manifestFile?.id);
    }
    // Only after the manifest stops pointing at them: photos of deleted memories leave the Drive too.
    const keptFiles = new Set(kept.flatMap(entryFiles));
    for (const path of new Set([...plan.orphanPhotos, ...capsulePlan.orphanPhotos])) {
      if (keptFiles.has(path)) continue;
      const file = remoteByName.get(photoName(path));
      if (file) await drive.remove(file.id);
    }

    await syncShared(folderId, remoteByName);

    return {
      restored: plan.writeLocal.length,
      photosUploaded: photos.upload.length,
      photosDownloaded: photos.download.length,
      total: plan.merged.length,
    };
  }

  /**
   * Shared pages (given to you and by you) and your people, in `shared.json` plus their files, in the same private
   * folder: they live only on the phones and in each person's own Drive, never on Lettersplus's server.
   */
  async function syncShared(folderId: string, remoteByName: Map<string, { id: string; name: string }>) {
    const file = remoteByName.get(SHARED_MANIFEST_NAME);
    let remote = null;
    let remoteText: string | null = null;
    try {
      remoteText = file ? await drive.readText(file.id) : null;
      remote = remoteText ? parseShared(remoteText) : null;
    } catch {
      remote = null; // A damaged copy is rewritten from the phone.
    }
    // Couple mode rides beside the shared pages (`couple`, outside parseShared's fields): the later change wins.
    let remoteCouple: Couple | null = null;
    try {
      const raw = remote && remoteText ? (JSON.parse(remoteText) as { couple?: unknown }).couple : undefined;
      remoteCouple = raw ? parseCouple(JSON.stringify(raw)) : null;
    } catch {
      remoteCouple = null;
    }
    const couple = await restoreCouple(remoteCouple);
    const letters = await sharingRepository.letters();
    const plan = mergeShared(
      withoutSamples({
        exportedAt: '',
        letters,
        given: await sharingRepository.given(),
        people: await sharingRepository.people(),
        removed: await sharingRepository.removedLetters(),
        messages: (await sharingRepository.allMessages()).map((m) => ({ id: m.id, personId: m.personId, mine: m.mine, kind: m.kind === 'voice' || m.kind === 'song' || m.kind === 'sticker' || m.kind === 'gif' || m.kind === 'image' ? m.kind : 'text', body: m.body, voicePath: m.voicePath, voiceMs: m.voiceMs, voiceWave: m.voiceWave, at: m.at, ...(m.reply ? { reply: m.reply } : {}) })),
        reactions: await sharingRepository.reactions(),
      }),
      remote,
      new Date().toISOString(),
    );
    // Down: each missing page's files first, then the page.
    for (const l of plan.lettersToPhone) {
      const fetch = async (path: string | null) => {
        const name = path ? sharedFileName(path) : null;
        const remoteFile = name ? remoteByName.get(name) : undefined;
        if (!path || !remoteFile) return null;
        const target = sharingRepository.letterFile(l.id, path.split('/').pop()!);
        target.file.write(await drive.readBytes(remoteFile.id));
        return target.path;
      };
      const photoPath = await fetch(l.photoPath);
      const voicePath = await fetch(l.voicePath);
      await sharingRepository.restoreLetter({ ...l, photoPath, voicePath });
    }
    for (const id of plan.removeOnPhone) await sharingRepository.removeLetter(id);
    // Messages back from Drive (a voice message's recording first), and reactions.
    for (const m of plan.messagesToPhone) {
      let voicePath: string | null = null;
      const name = m.voicePath ? sharedFileName(m.voicePath) : null;
      const remoteFile = name ? remoteByName.get(name) : undefined;
      if (m.voicePath && remoteFile) {
        const ext = m.voicePath.split('.').pop() ?? 'm4a';
        const target = sharingRepository.chatFile(m.id, ext);
        target.file.write(await drive.readBytes(remoteFile.id));
        voicePath = target.path;
      }
      await sharingRepository.addMessage({ ...m, voicePath, state: m.mine ? 'delivered' : 'read' });
    }
    for (const r of plan.reactionsToPhone) await sharingRepository.setReaction(r);
    for (const id of plan.messagesRemoveOnPhone) await sharingRepository.deleteMessage(id);
    for (const p of plan.peopleToPhone) await sharingRepository.restorePerson(p);
    for (const g of plan.givenToPhone) {
      const state = (['waiting', 'sealed', 'kept', 'declined', 'returned'] as const).find((s) => s === g.state) ?? 'waiting';
      await sharingRepository.restoreGiven({ ...g, state });
    }
    // Friends who both removed each other started over: what came back from Drive from before goes again.
    const cutOff = new Map<string, string>();
    for (const p of await sharingRepository.people()) {
      const since = historySince(p.myCut, p.theirCut);
      if (!since) continue;
      cutOff.set(p.id, since);
      await sharingRepository.purgeHistory(p.id, since);
    }
    // …and leaves Drive's copy too.
    if (cutOff.size) {
      const kept = (person: string, at: string) => !cutOff.has(person) || at >= cutOff.get(person)!;
      const before = plan.manifest.letters.length + plan.manifest.given.length;
      plan.manifest.removed = [...new Set([...plan.manifest.removed, ...plan.manifest.letters.filter((l) => !kept(l.senderId, l.receivedAt)).map((l) => l.id)])].sort();
      plan.manifest.letters = plan.manifest.letters.filter((l) => kept(l.senderId, l.receivedAt));
      plan.manifest.given = plan.manifest.given.filter((g) => kept(g.personId, g.givenAt));
      plan.manifest.messages = plan.manifest.messages.filter((m) => kept(m.personId, m.at));
      if (plan.manifest.letters.length + plan.manifest.given.length !== before) plan.driveChanged = true;
    }
    // Up: files before the manifest that names them.
    for (const path of plan.messagesToDrive.map((m) => m.voicePath)) {
      const name = path ? sharedFileName(path) : null;
      if (!path || !name || remoteByName.has(name)) continue;
      const local = new File(Paths.document, path);
      if (local.exists) await drive.write(folderId, name, await local.bytes(), mimeOf(path));
    }
    for (const l of plan.lettersToDrive) {
      for (const path of [l.photoPath, l.voicePath]) {
        const name = path ? sharedFileName(path) : null;
        if (!path || !name || remoteByName.has(name)) continue;
        const local = new File(Paths.document, path);
        if (!local.exists) continue;
        await drive.write(folderId, name, await local.bytes(), mimeOf(path));
      }
    }
    // A couple with the sample friend stays on this phone, like the sample friend's pages (`withoutSamples`).
    const coupleOut = couple.updatedAt && !isSampleId(couple.partner) ? couple : null;
    if (JSON.stringify(coupleOut) !== JSON.stringify(remoteCouple)) plan.driveChanged = true;
    if (plan.driveChanged) await drive.write(folderId, SHARED_MANIFEST_NAME, JSON.stringify({ ...plan.manifest, ...(coupleOut ? { couple: coupleOut } : {}) }), 'application/json', file?.id);
    // Only after the manifest stops naming them: the files of pages thrown away leave Drive too.
    const gone = new Set(plan.manifest.removed);
    let filesRemoved = 0;
    for (const f of remoteByName.values()) {
      // A page's photo / voice, or a deleted message's recording or keyboard picture.
      const m = /^shared-(.+)-(?:photo|voice)\.[a-z0-9]+$/.exec(f.name) ?? /^chat-(.+)\.[a-z0-9]+$/.exec(f.name);
      if (m && gone.has(m[1]!)) {
        await drive.remove(f.id);
        filesRemoved++;
      }
    }
    // Log line (no contents): how much of Drive's shared copy there is and what left it.
    console.log('BACKUP', JSON.stringify({ messages: plan.manifest.messages.length, given: plan.manifest.given.length, removed: plan.manifest.removed.length, wrote: plan.driveChanged, filesRemoved }));
  }

  function syncNow(): Promise<BackupResult> {
    // One sync at a time: a second tap joins the one in flight.
    running ??= sync().finally(() => {
      running = null;
    });
    return running;
  }

  let soon: ReturnType<typeof setTimeout> | null = null;
  let owedTimer: ReturnType<typeof setTimeout> | null = null;
  /** The owed backup: done once Drive matches the phone (or there's no Drive). */
  async function syncOwed(): Promise<void> {
    const ok = await syncQuietly();
    console.log('BACKUP', JSON.stringify({ owed: true, ok }));
    if (ok) await settingsRepository.setBackupOwed(false).catch(() => undefined);
  }
  async function syncQuietly(): Promise<boolean> {
    try {
      const info = await settingsRepository.getBackup();
      if (!googleConfigured || !info.account) return true;
      // Never show a Google sheet here: no saved session means wait for "Back up now".
      if (!restoreGoogleAccount()) return false;
      // A backup already under way may have read the phone before the latest change (a couple's end): let it finish,
      // then run one that includes it.
      if (running) await running.catch(() => undefined);
      await syncNow();
      return true;
    } catch (error) {
      console.warn('[backup] quiet backup failed', error);
      return false;
    }
  }

  return {
    async getStatus() {
      const info = await settingsRepository.getBackup();
      return { available: googleConfigured, account: info.account, lastBackupAt: info.lastBackupAt, folder: BACKUP_FOLDER };
    },


    syncNow,

    async syncIfDue() {
      // A deletion still owed to Drive goes first, whatever the last backup's age.
      if (await settingsRepository.getBackupOwed().catch(() => false)) {
        await syncOwed();
        return;
      }
      try {
        const info = await settingsRepository.getBackup();
        if (info.lastBackupAt && Date.now() - new Date(info.lastBackupAt).getTime() < AUTO_SYNC_EVERY_MS) return;
      } catch {
        return;
      }
      await syncQuietly();
    },

    syncSoon() {
      if (soon) clearTimeout(soon);
      soon = setTimeout(() => {
        soon = null;
        void syncQuietly();
      }, SYNC_SOON_MS);
    },

    syncNowQuietly: syncQuietly,

    syncUrgently() {
      void settingsRepository.setBackupOwed(true).catch(() => undefined);
      if (owedTimer) clearTimeout(owedTimer);
      owedTimer = setTimeout(() => {
        owedTimer = null;
        void syncOwed();
      }, SYNC_SOON_MS);
    },
  };
}

export const backupRepository: BackupRepository = createBackupRepository();
