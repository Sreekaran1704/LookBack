import * as SQLite from 'expo-sqlite';

const DATABASE_NAME = 'yearbook.db';

/**
 * Ordered migrations. Index i upgrades from user_version i to i + 1.
 * Only ever append; never edit a shipped migration.
 */
const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY NOT NULL,
    local_date TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    photo_uri TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_entries_local_date ON entries (local_date);
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  // v2: optional scrapbook style. NULL means "derive from the entry id seed".
  `
  ALTER TABLE entries ADD COLUMN object_type TEXT;
  ALTER TABLE entries ADD COLUMN tape_pattern TEXT;
  ALTER TABLE entries ADD COLUMN sticker TEXT;
  `,
  // v3: chosen colors for the sticker and the tape (a style palette name). NULL = the year's color.
  `
  ALTER TABLE entries ADD COLUMN sticker_color TEXT;
  ALTER TABLE entries ADD COLUMN tape_color TEXT;
  `,
  // v4: memories the person deleted, so a Drive sync doesn't bring them back.
  `
  CREATE TABLE IF NOT EXISTS deleted_entries (
    id TEXT PRIMARY KEY NOT NULL,
    deleted_at TEXT NOT NULL
  );
  `,
  // v5: a voice note: its file (relative to the document directory), its waveform (JSON, 0–1 bars) and length.
  `
  ALTER TABLE entries ADD COLUMN voice_uri TEXT;
  ALTER TABLE entries ADD COLUMN voice_wave TEXT;
  ALTER TABLE entries ADD COLUMN voice_ms INTEGER;
  `,
  // v6: a reply to your past self, written when the memory came back a year (or more) later, and when it was written.
  `
  ALTER TABLE entries ADD COLUMN reply TEXT;
  ALTER TABLE entries ADD COLUMN replied_at TEXT;
  `,
  // v7: the words the person writes on their cassette.
  `ALTER TABLE entries ADD COLUMN voice_title TEXT;`,
  // v8: giving memories phone to phone (Blip style). Everything stays on the phone: the people you've added (their
  // account id and name), the memories people gave you (files in received/<id>/), and the gifts still waiting to go.
  `
  CREATE TABLE IF NOT EXISTS people (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    added_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS received_letters (
    id TEXT PRIMARY KEY NOT NULL,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    memory_date TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    voice_title TEXT,
    voice_ms INTEGER,
    photo_path TEXT,
    voice_path TEXT,
    received_at TEXT NOT NULL,
    opened_at TEXT
  );
  CREATE TABLE IF NOT EXISTS outbox (
    id TEXT PRIMARY KEY NOT NULL,
    entry_id TEXT NOT NULL,
    person_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  `,
  // v9: each person's phone key (identity.ts), learned from their code or the first page they gave; pages' connections
  // are signed with it, so even Lettersplus's server can't step in between.
  `ALTER TABLE people ADD COLUMN public_key TEXT;`,
  // v10: each person's portrait code (lib/portrait.ts), from the pages they give; a page keeps the one it came with.
  `
  ALTER TABLE people ADD COLUMN portrait TEXT;
  ALTER TABLE received_letters ADD COLUMN sender_portrait TEXT;
  `,
  // v11: pages only go between friends: someone you added who has added you too (or whose add you accepted). Anyone
  // who already gave you a page has you, so they start as friends; the rest find out with their next hello.
  `
  ALTER TABLE people ADD COLUMN friends INTEGER NOT NULL DEFAULT 0;
  UPDATE people SET friends = 1 WHERE id IN (SELECT DISTINCT sender_id FROM received_letters);
  -- The pages you gave each person and how each went (waiting / sealed / kept / declined), for their page in Shared.
  -- Gives from before this version weren't kept anywhere once delivered; the ones still on their way are copied in.
  CREATE TABLE IF NOT EXISTS given (
    id TEXT PRIMARY KEY NOT NULL,
    entry_id TEXT NOT NULL,
    person_id TEXT NOT NULL,
    memory_date TEXT,
    given_at TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'waiting'
  );
  INSERT OR IGNORE INTO given (id, entry_id, person_id, given_at) SELECT id, entry_id, person_id, created_at FROM outbox;
  -- Received pages thrown away (e.g. replaced by a newer version), so a Drive restore never brings them back.
  CREATE TABLE IF NOT EXISTS removed_letters (id TEXT PRIMARY KEY NOT NULL, removed_at TEXT NOT NULL);
  `,
  // v12: when you last removed someone (`mine`) and when they last removed you (`theirs`, from their hellos). Kept
  // after removing them: if you both did, your pages start over (lib/friendship.ts).
  `
  CREATE TABLE IF NOT EXISTS cuts (person_id TEXT PRIMARY KEY NOT NULL, mine TEXT, theirs TEXT);
  `,
  // v13: chat between friends (lib/chat.ts): text and voice messages and reactions (also kept as messages until
  // delivered), each person's latest reaction on a page or message, and friend requests ("added you") kept until
  // answered.
  `
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY NOT NULL,
    person_id TEXT NOT NULL,
    mine INTEGER NOT NULL,
    kind TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    voice_path TEXT,
    voice_ms INTEGER,
    voice_wave TEXT,
    at TEXT NOT NULL,
    state TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS messages_person ON messages (person_id, at);
  CREATE TABLE IF NOT EXISTS reactions (
    target TEXT NOT NULL,
    from_id TEXT NOT NULL,
    emoji TEXT NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (target, from_id)
  );
  CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, public_key TEXT, at TEXT NOT NULL);
  `,
  // v14: a best friend's heart (yours to give, kept on this phone).
  `ALTER TABLE people ADD COLUMN best INTEGER NOT NULL DEFAULT 0;`,
  // v15: future letters and the deletions carried by private backups.
  `
  CREATE TABLE IF NOT EXISTS capsules (
    id TEXT PRIMARY KEY NOT NULL,
    written_on TEXT NOT NULL,
    opens_on TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    photo_path TEXT,
    voice_path TEXT,
    voice_wave TEXT,
    voice_ms INTEGER,
    opened_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_capsules_opens_on ON capsules (opens_on);
  CREATE TABLE IF NOT EXISTS deleted_capsules (id TEXT PRIMARY KEY NOT NULL, deleted_at TEXT NOT NULL);
  `,
  // v16: friends mentioned on a page (JSON [{ id, name }], lib/mentions.ts).
  `ALTER TABLE entries ADD COLUMN mentions TEXT;`,
  // v17: people you blocked (report / block, App Store rule 1.2). Their notes, pages and messages are ignored and their
  // sealed envelopes thrown away; scanning their code again unblocks them.
  `CREATE TABLE IF NOT EXISTS blocked (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, blocked_at TEXT NOT NULL);`,
  // v18: a voice memory written out in words (feature 1, Whisper on the phone; ml/transcribe.ts). NULL = not yet.
  `ALTER TABLE entries ADD COLUMN voice_text TEXT;`,
  // v19: search by meaning (feature 2): each page's sentence vector (float32 bytes) and a key of the text it was made
  // from. Phone-only (never backed up): it is rebuilt from the pages.
  `CREATE TABLE IF NOT EXISTS entry_vectors (id TEXT PRIMARY KEY NOT NULL, source TEXT NOT NULL, vector BLOB NOT NULL);`,
  // v20: chat messages sent later (`send_at`, state 'scheduled' until then: it waits on this phone) and time bombs
  // (`fuse_ms`: gone from both phones this long after they're read; `explodes_at` once that clock is running).
  `
  ALTER TABLE messages ADD COLUMN send_at TEXT;
  ALTER TABLE messages ADD COLUMN fuse_ms INTEGER;
  ALTER TABLE messages ADD COLUMN explodes_at TEXT;
  `,
  // v21: a time bomb is now a wrapped gift (the same day v20 shipped to one phone; its `explodes_at` is unused):
  // `fuse_ms` is the countdown, `opens_at` when it can be unwrapped, `unwrapped` once the receiver has.
  `
  ALTER TABLE messages ADD COLUMN opens_at TEXT;
  ALTER TABLE messages ADD COLUMN unwrapped INTEGER NOT NULL DEFAULT 0;
  `,
  // v22: a message that answers another (like WhatsApp's reply): JSON { id, text, by } from this phone's side
  // ('me' = the answered message is mine). Stickers ('sticker', body = its name) and GIFs ('gif', body = JSON) need
  // no column.
  `ALTER TABLE messages ADD COLUMN reply TEXT;`,
  // v23: a friend request shows who asked as they drew themselves, with their username (social/usernames.ts).
  `
  ALTER TABLE requests ADD COLUMN portrait TEXT;
  ALTER TABLE requests ADD COLUMN username TEXT;
  `,
  // v24: a blocked person can be unblocked from You → Blocked, so what's needed to put them back is kept (their key,
  // portrait, whether you were friends, since when); `forgotten_at` once what you shared was deleted (7 days on,
  // lib/blocking.ts).
  `
  ALTER TABLE blocked ADD COLUMN public_key TEXT;
  ALTER TABLE blocked ADD COLUMN portrait TEXT;
  ALTER TABLE blocked ADD COLUMN friends INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE blocked ADD COLUMN added_at TEXT;
  ALTER TABLE blocked ADD COLUMN forgotten_at TEXT;
  `,
  // v25: a friend pinned to the top of Chatter, and one whose messages come without a notification (yours, kept on this phone).
  `
  ALTER TABLE people ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE people ADD COLUMN muted INTEGER NOT NULL DEFAULT 0;
  `,
];

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  // WAL lets reads run alongside a write; NORMAL sync is safe with WAL and skips an fsync per commit.
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    const next = version + 1;
    await db.withTransactionAsync(async () => {
      if (sql) await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
}

/** Lazily opens and migrates the database. Only the data/ modules should call this. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await migrate(db);
      return db;
    })().catch((error: unknown) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}
