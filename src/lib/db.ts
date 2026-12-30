import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema';
import { seedDatabase } from './seed';

const globalForDb = globalThis as typeof globalThis & {
  __lenteraDb?: Database.Database;
};

function ensureColumn(db: Database.Database, table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function getDb(): Database.Database {
  if (globalForDb.__lenteraDb) {
    return globalForDb.__lenteraDb;
  }

  const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'lentera.db');
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  // High-concurrency school PRAGMAs
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 10000');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('temp_store = MEMORY');
  db.pragma('cache_size = -64000');
  db.pragma('mmap_size = 268435456');

  // If upgrading an existing pre-v2 DB, add new columns before creating indexes
  const usersExists = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
    .get();
  if (usersExists) {
    ensureColumn(db, 'users', 'nisn_nip', "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, 'users', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
    ensureColumn(db, 'users', 'token_version', 'INTEGER NOT NULL DEFAULT 1');
    ensureColumn(db, 'classes', 'term_id', 'TEXT');
    ensureColumn(db, 'classes', 'meeting_schedule', "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, 'classes', 'virtual_room_url', "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, 'exams', 'late_grace_seconds', 'INTEGER NOT NULL DEFAULT 30');
    ensureColumn(db, 'exam_attempts', 'submit_idempotency_key', 'TEXT');
    ensureColumn(db, 'exam_attempts', 'question_seed', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn(db, 'attendance_sessions', 'require_face', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn(db, 'attendance_sessions', 'require_location', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn(db, 'attendance_sessions', 'target_lat', 'REAL');
    ensureColumn(db, 'attendance_sessions', 'target_lng', 'REAL');
    ensureColumn(db, 'attendance_sessions', 'radius_meters', 'INTEGER NOT NULL DEFAULT 150');
    ensureColumn(db, 'attendance_records', 'latitude', 'REAL');
    ensureColumn(db, 'attendance_records', 'longitude', 'REAL');
    ensureColumn(db, 'attendance_records', 'accuracy_meters', 'REAL');
    ensureColumn(db, 'attendance_records', 'distance_meters', 'REAL');
    ensureColumn(db, 'attendance_records', 'face_verified', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn(db, 'attendance_records', 'face_photo_data', "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, 'attendance_records', 'verification_method', "TEXT NOT NULL DEFAULT 'manual'");
    ensureColumn(db, 'attendance_records', 'location_status', "TEXT NOT NULL DEFAULT ''");
  }

  db.exec(SCHEMA_SQL);
  seedDatabase(db);

  globalForDb.__lenteraDb = db;
  return db;
}

export function getDbStats(): { sizeBytes: number; journalMode: string; tables: number } {
  const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'lentera.db');
  const db = getDb();
  let sizeBytes = 0;
  try {
    sizeBytes = fs.statSync(dbPath).size;
  } catch {
    sizeBytes = 0;
  }
  const mode = String(db.pragma('journal_mode', { simple: true }) || 'wal');
  const tbl = db
    .prepare("SELECT COUNT(*) as count FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .get() as { count: number };
  return { sizeBytes, journalMode: mode, tables: tbl.count };
}

/**
 * Executes a write transaction with BEGIN IMMEDIATE and jittered exponential backoff
 * so simultaneous student submits (e.g., 60+ at once) never lose data to SQLITE_BUSY.
 */
export function runImmediateTx<T>(db: Database.Database, fn: () => T, maxRetries = 6): T {
  const tx = db.transaction(fn);
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return tx.immediate();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = (err as { message?: string })?.message || '';
      const isBusy = code === 'SQLITE_BUSY' || code === 'SQLITE_LOCKED' || msg.includes('database is locked');
      if (!isBusy || attempt === maxRetries) {
        throw err;
      }
      // Small synchronous wait (Atomics.wait) with jitter for retry backoff
      const waitMs = Math.min(250, 12 * Math.pow(2, attempt) + Math.floor(Math.random() * 25));
      try {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waitMs);
      } catch {
        const end = Date.now() + waitMs;
        while (Date.now() < end) {
          // fallback spin
        }
      }
    }
  }
  throw new Error('Transaksi gagal setelah beberapa percobaan.');
}

/**
 * Deterministic shuffle using Mulberry32 PRNG so each student receives
 * a consistent randomized question order across page reloads.
 */
export function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let a = seed >>> 0;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function generateJoinCode(subject: string): string {
  const clean = subject
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3)
    .padEnd(3, 'X');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `${clean}-${suffix}`;
}

export function parseSqliteDate(value: string | null | undefined): number {
  if (!value) return Date.now();
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

export function safeExternalUrl(url: string | null | undefined): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '';
}
