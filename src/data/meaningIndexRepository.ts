/**
 * Search by meaning's index (feature 2): one sentence vector per page, kept on the phone only (`entry_vectors`, db v19)
 * and rebuilt from the pages whenever they change (ml/meaningIndex.ts). Never backed up: Drive gets the pages, and the
 * vectors follow from them.
 */
import { getDb } from './db';

export interface PageVector {
  id: string;
  /** Key of the text the vector was made from (lib/semanticSearch `sourceKey`). */
  source: string;
  vector: Float32Array;
}

export interface MeaningIndexRepository {
  getAll(): Promise<PageVector[]>;
  put(id: string, source: string, vector: Float32Array): Promise<void>;
  /** Removes the vectors of pages no longer here (or no longer worth indexing). */
  removeExcept(ids: ReadonlySet<string>): Promise<void>;
  clear(): Promise<void>;
}

function createMeaningIndexRepository(): MeaningIndexRepository {
  return {
    async getAll() {
      const db = await getDb();
      const rows = await db.getAllAsync<{ id: string; source: string; vector: Uint8Array }>('SELECT id, source, vector FROM entry_vectors');
      return rows.map((r) => {
        // Copy into an aligned buffer: the blob's bytes may start at any offset.
        const bytes = new Uint8Array(r.vector);
        return { id: r.id, source: r.source, vector: new Float32Array(bytes.buffer, 0, bytes.byteLength / 4) };
      });
    },
    async put(id, source, vector) {
      const db = await getDb();
      const bytes = new Uint8Array(vector.buffer.slice(vector.byteOffset, vector.byteOffset + vector.byteLength));
      await db.runAsync('INSERT OR REPLACE INTO entry_vectors (id, source, vector) VALUES (?, ?, ?)', id, source, bytes);
    },
    async removeExcept(ids) {
      const db = await getDb();
      const rows = await db.getAllAsync<{ id: string }>('SELECT id FROM entry_vectors');
      for (const { id } of rows) if (!ids.has(id)) await db.runAsync('DELETE FROM entry_vectors WHERE id = ?', id);
    },
    async clear() {
      const db = await getDb();
      await db.runAsync('DELETE FROM entry_vectors');
    },
  };
}

export const meaningIndexRepository = createMeaningIndexRepository();
