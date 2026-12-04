import type { Tombstone } from '../lib/backup';
import type { Capsule } from '../lib/capsule';
import { isValidLocalDate, toLocalDate, type LocalDate } from '../lib/dates';
import { parseWave } from '../lib/voice';
import { createChangeEmitter } from './changes';
import { getDb } from './db';
import { newEntryId } from './entriesRepository';
import { deletePhoto, importPhoto } from './photoStore';
import { deleteVoice, importVoice } from './voiceStore';

interface CapsuleInput {
  opensOn: LocalDate;
  text: string;
  photoUri?: string | null;
  voice?: { uri: string; wave: number[]; ms: number } | null;
}

interface CapsuleRow {
  id: string;
  written_on: string;
  opens_on: string;
  text: string;
  photo_path: string | null;
  voice_path: string | null;
  voice_wave: string | null;
  voice_ms: number | null;
  opened_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CapsulesRepository {
  list(): Promise<Capsule[]>;
  getById(id: string): Promise<Capsule | null>;
  create(input: CapsuleInput): Promise<Capsule>;
  markOpened(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  listDeleted(): Promise<Tombstone[]>;
  applyBackup(capsules: readonly Capsule[], deleted: readonly Tombstone[]): Promise<void>;
  subscribe(listener: () => void): () => void;
}

function fromRow(row: CapsuleRow): Capsule {
  return {
    id: row.id, writtenOn: row.written_on, opensOn: row.opens_on, text: row.text,
    photoPath: row.photo_path, voicePath: row.voice_path, voiceWave: parseWave(row.voice_wave), voiceMs: row.voice_ms,
    openedAt: row.opened_at, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

type DB = Awaited<ReturnType<typeof getDb>>;

async function store(db: DB, capsule: Capsule) {
  await db.runAsync(
    `INSERT INTO capsules (id, written_on, opens_on, text, photo_path, voice_path, voice_wave, voice_ms, opened_at, created_at, updated_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM deleted_capsules WHERE id = ? AND deleted_at >= ?)
      ON CONFLICT (id) DO UPDATE SET written_on = excluded.written_on, opens_on = excluded.opens_on,
        text = excluded.text, photo_path = excluded.photo_path, voice_path = excluded.voice_path,
        voice_wave = excluded.voice_wave, voice_ms = excluded.voice_ms, opened_at = excluded.opened_at,
        created_at = excluded.created_at, updated_at = excluded.updated_at
      WHERE excluded.updated_at > capsules.updated_at`,
    capsule.id, capsule.writtenOn, capsule.opensOn, capsule.text, capsule.photoPath, capsule.voicePath,
    capsule.voiceWave ? JSON.stringify(capsule.voiceWave) : null, capsule.voiceMs, capsule.openedAt,
    capsule.createdAt, capsule.updatedAt, capsule.id, capsule.updatedAt,
  );
}

async function recordDeleted(db: DB, { id, deletedAt }: Tombstone) {
  await db.runAsync(`INSERT INTO deleted_capsules (id, deleted_at) VALUES (?, ?)
    ON CONFLICT (id) DO UPDATE SET deleted_at = max(deleted_at, excluded.deleted_at)`, id, deletedAt);
  await db.runAsync('DELETE FROM capsules WHERE id = ? AND updated_at <= (SELECT deleted_at FROM deleted_capsules WHERE id = ?)', id, id);
}

function removeFiles(capsule: Pick<Capsule, 'photoPath' | 'voicePath'>) {
  if (capsule.photoPath) deletePhoto(capsule.photoPath);
  if (capsule.voicePath) deleteVoice(capsule.voicePath);
}

const changes = createChangeEmitter();
let pending: Promise<unknown> = Promise.resolve();
function write<T>(operation: () => Promise<T>): Promise<T> {
  const next = pending.then(operation);
  pending = next.catch(() => undefined);
  return next;
}

export const capsulesRepository: CapsulesRepository = {
  subscribe: changes.subscribe,
  async list() {
    const db = await getDb();
    return (await db.getAllAsync<CapsuleRow>('SELECT * FROM capsules ORDER BY opens_on, created_at, id')).map(fromRow);
  },
  async getById(id) {
    const db = await getDb();
    const row = await db.getFirstAsync<CapsuleRow>('SELECT * FROM capsules WHERE id = ?', id);
    return row ? fromRow(row) : null;
  },
  async create(input) {
    const now = new Date();
    const writtenOn = toLocalDate(now);
    if (!isValidLocalDate(input.opensOn) || input.opensOn <= writtenOn) throw new Error('Pick tomorrow or a later day.');
    const text = input.text.trim();
    if (!text && !input.photoUri && !input.voice) throw new Error('Give your letter a little something first.');
    const capsule: Capsule = {
      id: newEntryId(), writtenOn, opensOn: input.opensOn, text, photoPath: null, voicePath: null,
      voiceWave: input.voice?.wave ?? null, voiceMs: input.voice?.ms ?? null, openedAt: null,
      createdAt: now.toISOString(), updatedAt: now.toISOString(),
    };
    try {
      if (input.photoUri) capsule.photoPath = await importPhoto(input.photoUri);
      if (input.voice) capsule.voicePath = await importVoice(input.voice.uri);
      await write(async () => store(await getDb(), capsule));
    } catch (error) {
      removeFiles(capsule);
      throw error;
    }
    changes.emit();
    return capsule;
  },
  async markOpened(id) {
    const changed = await write(async () => {
      const db = await getDb();
      const now = new Date();
      const at = now.toISOString();
      const result = await db.runAsync(
        'UPDATE capsules SET opened_at = ?, updated_at = max(?, updated_at) WHERE id = ? AND opens_on <= ? AND opened_at IS NULL',
        at, at, id, toLocalDate(now),
      );
      return result.changes !== 0;
    });
    if (changed) changes.emit();
  },
  async remove(id) {
    await write(async () => {
      const db = await getDb();
      const capsule = await capsulesRepository.getById(id);
      if (!capsule) return;
      const now = new Date().toISOString();
      await db.withExclusiveTransactionAsync(async (txn) => {
        await recordDeleted(txn, { id, deletedAt: now > capsule.updatedAt ? now : capsule.updatedAt });
      });
      removeFiles(capsule);
    });
    changes.emit();
  },
  async listDeleted() {
    const db = await getDb();
    return db.getAllAsync<Tombstone>('SELECT id, deleted_at AS deletedAt FROM deleted_capsules');
  },
  async applyBackup(capsules, deleted) {
    if (!capsules.length && !deleted.length) return;
    await write(async () => {
      const db = await getDb();
      const removed: Capsule[] = [];
      await db.withExclusiveTransactionAsync(async (txn) => {
        for (const tombstone of deleted) {
          const row = await txn.getFirstAsync<CapsuleRow>('SELECT * FROM capsules WHERE id = ? AND updated_at <= ?', tombstone.id, tombstone.deletedAt);
          if (row) removed.push(fromRow(row));
          await recordDeleted(txn, tombstone);
        }
        for (const capsule of capsules) await store(txn, capsule);
      });
      for (const capsule of removed) {
        const replacement = await capsulesRepository.getById(capsule.id);
        removeFiles({
          photoPath: capsule.photoPath !== replacement?.photoPath ? capsule.photoPath : null,
          voicePath: capsule.voicePath !== replacement?.voicePath ? capsule.voicePath : null,
        });
      }
    });
    changes.emit();
  },
};
