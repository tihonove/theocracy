// «Дай источник файлов игры по настройке» — одна точка входа для страниц порта.
// Настройка сборки: VITE_GAME_FILES = server (по умолчанию) | user.
//   server — файлы с сервера по манифесту (дев-сервер / preview: плагин раздаёт /game/);
//   user   — «принеси свои»: файлы из локального хранилища; нет или неполные — страница показывает загрузчик.

import { serverFiles, type GameFiles } from './files.ts';
import { emptyReport, GAME_MANIFEST_FILE, importUpload, parseGameManifest, storedFiles,
  type GameManifest, type ImportOptions, type ImportProgress, type UploadEntry, type UploadReport } from './upload.ts';
import type { FileStore } from './store.ts';
import type { LocalCopy } from './cache.ts';

export type GameFilesMode = 'server' | 'user';

/** Значение настройки → режим; пусто — server; иное — ошибка (опечатка в сборке не должна молча дать «сервер»). */
export function gameFilesMode(v: string | undefined): GameFilesMode {
  if (v === undefined || v === '' || v === 'server') return 'server';
  if (v === 'user') return 'user';
  throw new Error(`VITE_GAME_FILES=${v}: ожидается server или user`);
}

export type GameFilesConfig =
  | { mode: 'server'; /** каталог игры на сервере, `/game/` */ base: string; verify?: boolean; fetch?: typeof fetch; /** этап 56 */ cache?: LocalCopy }
  | { mode: 'user'; /** адрес манифеста сборки (`<base>game-manifest.json`) */ manifestUrl: string; store: FileStore; fetch?: typeof fetch;
      /** Этап 59: согласие «продолжить с неполным набором» действует (лаборатория); страница игры — нет. */ allowPartial?: boolean };

/** Загрузчик режима user: принять загрузку, согласиться на неполный набор, забыть файлы. */
export interface UserFiles {
  readonly manifest: GameManifest;
  readonly store: FileStore;
  /** Отчёт по тому, что уже лежит в хранилище. */
  report(): Promise<UploadReport>;
  add(entries: readonly UploadEntry[], onProgress?: (p: ImportProgress) => void, opts?: ImportOptions): Promise<UploadReport>;
  /** Файлы из хранилища; `force` — продолжить с неполным набором (запоминается). Ничего не загружено — ошибка. */
  open(force?: boolean): Promise<GameFiles>;
  forget(): Promise<void>;
}

export type OpenedGameFiles =
  | { kind: 'ready'; files: GameFiles; user?: UserFiles }
  | { kind: 'need-upload'; user: UserFiles; report: UploadReport };

export async function userFiles(manifest: GameManifest, store: FileStore): Promise<UserFiles> {
  const self: UserFiles = {
    manifest, store,
    report: async () => emptyReport(manifest, await store.getMeta()),
    add: (entries, onProgress, opts) => importUpload(entries, manifest, store, onProgress, opts),
    async open(force = false) {
      const meta = await store.getMeta();
      if (!meta || meta.manifestId !== manifest.id || Object.keys(meta.status).length === 0)
        throw new Error('файлы игры не загружены');
      if (force && !meta.accepted) await store.setMeta({ ...meta, accepted: true });
      return storedFiles(store, meta);
    },
    forget: () => store.clear(),
  };
  return self;
}

/** Источник файлов по настройке. В режиме user готово, если в хранилище есть все обязательные (этап 59: «другая версия»
 *  не мешает) или — только с allowPartial (лаборатория) — пользователь согласился на неполный. */
export async function openGameFiles(cfg: GameFilesConfig): Promise<OpenedGameFiles> {
  if (cfg.mode === 'server') return { kind: 'ready', files: await serverFiles({ base: cfg.base, verify: cfg.verify, fetch: cfg.fetch, cache: cfg.cache }) };
  const f = cfg.fetch ?? fetch;
  const res = await f(cfg.manifestUrl);
  if (!res.ok) throw new Error(`Нет манифеста файлов игры ${cfg.manifestUrl} (${res.status})`);
  const user = await userFiles(await parseGameManifest(await res.text()), cfg.store);
  const meta = await cfg.store.getMeta();
  const report = emptyReport(user.manifest, meta);
  const have = meta && meta.manifestId === user.manifest.id && Object.keys(meta.status).length > 0;
  if (have && (report.complete || (cfg.allowPartial && meta.accepted))) return { kind: 'ready', files: await user.open(), user };
  return { kind: 'need-upload', user, report };
}

export { GAME_MANIFEST_FILE };
