import Database from 'better-sqlite3';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { DATA_DIR, DB_PATH, MIGRATIONS_PATH } from './config.js';

let _db = null;

export function getDb() {
  if (_db) return _db;

  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }

  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');

  const sql = readFileSync(MIGRATIONS_PATH, 'utf-8');
  _db.exec(sql);

  // Idempotent in-place migrations for columns added after an install.
  // Each entry: { table, column, type }.
  const ADDED_COLUMNS = [
    { table: 'teams', column: 'away_win_pct', type: 'REAL' },
    { table: 'teams', column: 'net_rk', type: 'INTEGER' },
  ];
  for (const { table, column, type } of ADDED_COLUMNS) {
    const cols = new Set(
      _db.prepare(`PRAGMA table_info(${table})`).all().map((r) => r.name)
    );
    if (!cols.has(column)) {
      _db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
  }

  return _db;
}

export function setMeta(key, value) {
  const db = getDb();
  db.prepare(
    `INSERT INTO meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, value);
}

export function getMeta(key) {
  const db = getDb();
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
  return row?.value ?? null;
}

export function getAllMeta() {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM meta').all();
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
