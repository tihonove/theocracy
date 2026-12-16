// Хранилище на SQLite (node:sqlite). Только sub Google, хэши токенов и сохранения.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const SCHEMA_VERSION = 1;

export interface User {
  id: string;
  createdAt: number;
}

export interface Session {
  userId: string;
  userCreatedAt: number;
  createdAt: number;
  lastUsedAt: number;
  expiresAt: number;
}

export interface SlotMeta {
  slot: number;
  size: number;
  version: string;
  label: string | null;
  updatedAt: number;
}

export interface SlotData extends SlotMeta {
  data: Uint8Array;
}

/** Предусловие записи слота. */
export type WriteCondition =
  | { kind: 'create' } // If-None-Match: *
  | { kind: 'force' } // If-Match: *
  | { kind: 'match'; versions: string[] }; // If-Match: "v1", "v2"

export type WriteResult =
  | { ok: true; meta: SlotMeta; created: boolean }
  | { ok: false; reason: 'precondition'; current: SlotMeta | null }
  | { ok: false; reason: 'storage_full' };

export type DeleteResult =
  | { ok: true }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'precondition'; current: SlotMeta };

const SCHEMA = `
CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  google_sub  TEXT NOT NULL UNIQUE,
  created_at  INTEGER NOT NULL
) STRICT;
CREATE TABLE tokens (
  hash          BLOB PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    INTEGER NOT NULL,
  last_used_at  INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL
) STRICT;
CREATE INDEX tokens_user ON tokens(user_id, last_used_at);
CREATE INDEX tokens_expires ON tokens(expires_at);
CREATE TABLE slots (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot        INTEGER NOT NULL,
  data        BLOB NOT NULL,
  size        INTEGER NOT NULL,
  version     TEXT NOT NULL,
  label       TEXT,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, slot)
) STRICT;
`;

interface MetaRow {
  slot: number;
  size: number;
  version: string;
  label: string | null;
  updated_at: number;
}

function toMeta(r: MetaRow): SlotMeta {
  return { slot: r.slot, size: r.size, version: r.version, label: r.label, updatedAt: r.updated_at };
}

export class Store {
  readonly db: DatabaseSync;
  #closed = false;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    try {
      this.db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
      if (path !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
      this.#migrate();
    } catch (e) {
      this.db.close();
      throw e;
    }
  }

  #migrate(): void {
    const row = this.db.prepare('PRAGMA user_version').get() as { user_version: number };
    const v = row.user_version;
    if (v === SCHEMA_VERSION) return;
    if (v > SCHEMA_VERSION) {
      throw new Error(`Схема базы версии ${v} новее, чем знает сервис (${SCHEMA_VERSION})`);
    }
    this.#tx(() => {
      this.db.exec(SCHEMA);
      this.db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
  }

  #tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  get isOpen(): boolean {
    return !this.#closed && this.db.isOpen;
  }

  /** Проверка для /healthz: база открыта и отвечает. */
  ping(): boolean {
    if (!this.isOpen) return false;
    try {
      this.db.prepare('SELECT 1').get();
      return true;
    } catch {
      return false;
    }
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.db.close();
  }

  // ---- пользователи и токены ----

  /** Находит пользователя по sub или создаёт его. */
  upsertUser(googleSub: string, newId: string, now: number): { user: User; created: boolean } {
    const found = this.db.prepare('SELECT id, created_at FROM users WHERE google_sub = ?').get(googleSub) as
      | { id: string; created_at: number }
      | undefined;
    if (found) return { user: { id: found.id, createdAt: found.created_at }, created: false };
    this.db.prepare('INSERT INTO users (id, google_sub, created_at) VALUES (?, ?, ?)').run(newId, googleSub, now);
    return { user: { id: newId, createdAt: now }, created: true };
  }

  /** Создаёт токен; лишние сессии аккаунта (самые давно использованные) удаляются. */
  createToken(hash: Uint8Array, userId: string, now: number, expiresAt: number, maxSessions: number): void {
    this.#tx(() => {
      this.db
        .prepare('INSERT INTO tokens (hash, user_id, created_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)')
        .run(hash, userId, now, now, expiresAt);
      this.db
        .prepare(
          `DELETE FROM tokens WHERE user_id = ? AND hash NOT IN (
             SELECT hash FROM tokens WHERE user_id = ? ORDER BY last_used_at DESC, created_at DESC LIMIT ?)`,
        )
        .run(userId, userId, maxSessions);
    });
  }

  /** Живая сессия по хэшу токена (просроченная — удаляется и не возвращается). */
  findSession(hash: Uint8Array, now: number): Session | null {
    const r = this.db
      .prepare(
        `SELECT t.user_id, t.created_at, t.last_used_at, t.expires_at, u.created_at AS user_created_at
           FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.hash = ?`,
      )
      .get(hash) as
      | { user_id: string; created_at: number; last_used_at: number; expires_at: number; user_created_at: number }
      | undefined;
    if (!r) return null;
    if (r.expires_at <= now) {
      this.db.prepare('DELETE FROM tokens WHERE hash = ?').run(hash);
      return null;
    }
    return {
      userId: r.user_id,
      userCreatedAt: r.user_created_at,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
      expiresAt: r.expires_at,
    };
  }

  /** Продлевает срок токена (скользящий срок). */
  touchToken(hash: Uint8Array, now: number, expiresAt: number): void {
    this.db.prepare('UPDATE tokens SET last_used_at = ?, expires_at = ? WHERE hash = ?').run(now, expiresAt, hash);
  }

  revokeToken(hash: Uint8Array): void {
    this.db.prepare('DELETE FROM tokens WHERE hash = ?').run(hash);
  }

  /** Удаляет аккаунт: токены и слоты уходят каскадом. */
  deleteUser(userId: string): void {
    this.db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  }

  /** Удаляет просроченные токены; возвращает их число. */
  purgeExpiredTokens(now: number): number {
    return Number(this.db.prepare('DELETE FROM tokens WHERE expires_at <= ?').run(now).changes);
  }

  // ---- слоты ----

  listSlots(userId: string): SlotMeta[] {
    const rows = this.db
      .prepare('SELECT slot, size, version, label, updated_at FROM slots WHERE user_id = ? ORDER BY slot')
      .all(userId) as unknown as MetaRow[];
    return rows.map(toMeta);
  }

  usage(userId: string): { slots: number; bytes: number } {
    const r = this.db
      .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS b FROM slots WHERE user_id = ?')
      .get(userId) as { n: number; b: number };
    return { slots: r.n, bytes: r.b };
  }

  getSlotMeta(userId: string, slot: number): SlotMeta | null {
    const r = this.db
      .prepare('SELECT slot, size, version, label, updated_at FROM slots WHERE user_id = ? AND slot = ?')
      .get(userId, slot) as MetaRow | undefined;
    return r ? toMeta(r) : null;
  }

  getSlot(userId: string, slot: number): SlotData | null {
    const r = this.db
      .prepare('SELECT slot, size, version, label, updated_at, data FROM slots WHERE user_id = ? AND slot = ?')
      .get(userId, slot) as (MetaRow & { data: Uint8Array }) | undefined;
    return r ? { ...toMeta(r), data: r.data } : null;
  }

  /** Запись слота с предусловием и проверкой общего потолка — одной транзакцией. */
  writeSlot(
    userId: string,
    slot: number,
    data: Uint8Array,
    label: string | null,
    cond: WriteCondition,
    newVersion: string,
    now: number,
    maxTotalBytes: number,
  ): WriteResult {
    return this.#tx((): WriteResult => {
      const current = this.getSlotMeta(userId, slot);
      if (cond.kind === 'create' && current) return { ok: false, reason: 'precondition', current };
      if (cond.kind === 'match' && (!current || !cond.versions.includes(current.version))) {
        return { ok: false, reason: 'precondition', current };
      }
      const total = (this.db.prepare('SELECT COALESCE(SUM(size), 0) AS b FROM slots').get() as { b: number }).b;
      if (total - (current?.size ?? 0) + data.byteLength > maxTotalBytes) return { ok: false, reason: 'storage_full' };
      this.db
        .prepare(
          `INSERT INTO slots (user_id, slot, data, size, version, label, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, slot) DO UPDATE SET data = excluded.data, size = excluded.size,
             version = excluded.version, label = excluded.label, updated_at = excluded.updated_at`,
        )
        .run(userId, slot, data, data.byteLength, newVersion, label, now);
      return {
        ok: true,
        created: current === null,
        meta: { slot, size: data.byteLength, version: newVersion, label, updatedAt: now },
      };
    });
  }

  deleteSlot(userId: string, slot: number, versions: string[] | null): DeleteResult {
    return this.#tx((): DeleteResult => {
      const current = this.getSlotMeta(userId, slot);
      if (!current) return { ok: false, reason: 'not_found' };
      if (versions && !versions.includes(current.version)) return { ok: false, reason: 'precondition', current };
      this.db.prepare('DELETE FROM slots WHERE user_id = ? AND slot = ?').run(userId, slot);
      return { ok: true };
    });
  }
}
