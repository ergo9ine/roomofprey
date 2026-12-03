// @ts-check
/** Single-writer SQLite worker thread for `server/local-save-service.js`.
 *  Keeps synchronous `DatabaseSync` queries and `PRAGMA busy_timeout` off the
 *  Node.js HTTP event loop while preserving strict transaction serialization. */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';

const { databasePath, migrationDir } = workerData;

function initDatabase() {
  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
  const sqlite = new DatabaseSync(databasePath);
  try {
    sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    sqlite.exec('CREATE TABLE IF NOT EXISTS local_save_migrations (name TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TEXT NOT NULL)');
    const files = readdirSync(migrationDir)
      .filter((file) => /^\d[^/\\]*\.sql$/.test(file))
      .sort();
    for (const name of files) {
      const sql = readFileSync(join(migrationDir, name), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const applied = sqlite.prepare('SELECT sha256 FROM local_save_migrations WHERE name = ?').get(name);
      if (applied) {
        if (applied.sha256 !== checksum) throw new Error(`Previously applied local migration changed: ${name}`);
        continue;
      }
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        sqlite.exec(sql);
        sqlite.prepare('INSERT INTO local_save_migrations (name, sha256, applied_at) VALUES (?, ?, ?)')
          .run(name, checksum, new Date().toISOString());
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
    return sqlite;
  } catch (error) {
    sqlite.close();
    throw error;
  }
}

let sqlite;
try {
  sqlite = initDatabase();
  parentPort.postMessage({ type: 'ready' });
} catch (error) {
  parentPort.postMessage({ type: 'init-error', message: error?.message ?? String(error) });
  process.exit(1);
}

let closed = false;

function closeSqlite(ack) {
  if (!closed) {
    closed = true;
    try {
      if (databasePath !== ':memory:') {
        sqlite.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      }
    } catch {
      /* expected: WAL checkpoint is best-effort during shutdown */
    }
    try {
      sqlite.close();
    } catch {
      /* expected: database handle may already be closed */
    }
  }
  if (ack instanceof SharedArrayBuffer) {
    const view = new Int32Array(ack);
    Atomics.store(view, 0, 1);
    Atomics.notify(view, 0, 1);
  }
}

parentPort.on('message', (msg) => {
  if (msg.type === 'close') {
    closeSqlite(msg.ack);
    parentPort.close();
    return;
  }
  const { id } = msg;
  if (closed) {
    parentPort.postMessage({ id, ok: false, message: 'Database closed' });
    return;
  }
  try {
    if (msg.type === 'all') {
      const results = sqlite.prepare(msg.sql).all(...msg.values);
      parentPort.postMessage({ id, ok: true, results });
      return;
    }
    if (msg.type === 'batch') {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = msg.statements.map(({ sql, values }) => ({
          success: true,
          meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) },
        }));
        sqlite.exec('COMMIT');
        parentPort.postMessage({ id, ok: true, results });
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
      return;
    }
    parentPort.postMessage({ id, ok: false, message: `Unknown worker op: ${msg.type}` });
  } catch (error) {
    parentPort.postMessage({ id, ok: false, message: error?.message ?? String(error) });
  }
});
