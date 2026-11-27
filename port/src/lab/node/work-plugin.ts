// Только node: плагин Vite — сохранения эталона для каталога состояний лаборатории (и бои с покадровой записью, этап 26).
// Файлы лежат вне git, в work/ основного репозитория (THEO_WORK; по умолчанию ~/workspace/theocracy/work).
// Раздаются только файлы, перечисленные в описаниях port/states/oracle/*.json и port/states/battles/*.json (files и records),
// и только если sha256 совпал:
//   GET /lab-work/index.json        — { "<путь от work/>": "ok" | "missing" | "sha256" } по всем описаниям;
//   GET /lab-work/files/<путь>      — сам файл (иначе 404 с причиной).
// Дев-сервер и `vite preview`; в сборку (dist/) ничего не попадает.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Connect, Plugin } from 'vite';
import type { OracleDesc, WorkFile } from '../catalog.ts';
import { WORK_URL, type WorkStatus } from '../work-url.ts';

const here = dirname(fileURLToPath(import.meta.url));
/** port/states/oracle (src/lab/node → ../../../states/oracle). */
export const oracleStatesDir = (): string => process.env.THEO_ORACLE_STATES ?? resolve(here, '../../../states/oracle');
export const workDir = (): string => process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');
/** port/states/battles — бои эталона с покадровой записью (этап 26, пишет stages/26-battle-exact/src/lab_slice.py). */
export const battleStatesDir = (): string => process.env.THEO_BATTLE_STATES ?? resolve(here, '../../../states/battles');
export const readBattleDescs = (dir = battleStatesDir()): OracleDesc[] => readOracleDescs(dir);

export function readOracleDescs(dir = oracleStatesDir()): OracleDesc[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort()
    .map(f => JSON.parse(readFileSync(join(dir, f), 'utf8')) as OracleDesc);
}

const hashCache = new Map<string, { key: string; sha: string }>();

/** Файл work/ со сверкой sha256 (кэш по размеру и времени изменения). */
export function workFileStatus(f: WorkFile, root = workDir()): { status: WorkStatus; path: string } {
  const path = join(root, f.file);
  if (!path.startsWith(root + '/') || !existsSync(path) || !statSync(path).isFile()) return { status: 'missing', path };
  const st = statSync(path);
  const key = `${st.size}:${st.mtimeMs}`;
  let c = hashCache.get(path);
  if (!c || c.key !== key) {
    c = { key, sha: createHash('sha256').update(readFileSync(path)).digest('hex') };
    hashCache.set(path, c);
  }
  return { status: c.sha === f.sha256 ? 'ok' : 'sha256', path };
}

/** Все файлы из описаний (сохранения и записи эталона; по умолчанию — и бои этапа 26): путь → WorkFile. */
export function listedWorkFiles(descs: readonly OracleDesc[] = [...readOracleDescs(), ...readBattleDescs()]): Map<string, WorkFile> {
  const m = new Map<string, WorkFile>();
  for (const d of descs) for (const f of [...Object.values(d.files), ...Object.values(d.records ?? {})]) m.set(f.file, f);
  return m;
}

export function workPlugin(): Plugin {
  const handler: Connect.NextHandleFunction = (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '');
    const listed = listedWorkFiles();
    if (url === 'index.json') {
      const out: Record<string, WorkStatus> = {};
      for (const [p, f] of listed) out[p] = workFileStatus(f).status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(out));
      return;
    }
    const rel = url.startsWith('files/') ? url.slice('files/'.length) : '';
    const f = listed.get(rel);
    if (!f) { res.statusCode = 404; // число: код HTTP
      res.end(`не в описаниях port/states/oracle, port/states/battles: ${rel}`); return; }
    const { status, path } = workFileStatus(f);
    if (status !== 'ok') { res.statusCode = 404; // число: код HTTP
      res.end(status === 'missing' ? `нет файла ${path}` : `sha256 не совпал: ${path}`); return; }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.end(readFileSync(path));
  };
  return {
    name: 'theocracy-lab-work',
    configureServer(server) { server.middlewares.use(WORK_URL, handler); },
    configurePreviewServer(server) { server.middlewares.use(WORK_URL, handler); },
  };
}
