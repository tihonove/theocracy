// Плагин Vite для просмотрщика ресурсов (только node, дев-сервер):
//   /game/<путь>      — файлы игры (каталог игры, THEO_GAME_DIR)
//   /cd/<путь>        — содержимое CD (THEO_CD_DIR; в отчёте пути /mnt/cdrom/Addon/data/… → /cd/Addon/data/…)
//   /refs/<путь>      — кадры эталона для сверки (work/2-resources/refs, THEO_REFS_DIR): frames/<имя>.png
//   GET  /api/report  — out/resources-report.tsv как есть
//   GET  /api/frames  — список кадров в /refs/frames
//   GET  /api/marks   — пометки человека (out/marks.json, THEO_MARKS_FILE)
//   POST /api/marks   — {path, mark: 'ок'|'подозрительно'|null, comment?} → запись в файл пометок (null — снять)
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import type { Plugin } from 'vite';
import { cdDir, gameDir } from '../src/node/gamedata.ts';
import { refsDir } from '../src/node/refsdata.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const stageOut = resolve(here, '../..');
export const marksFile = (): string => process.env.THEO_MARKS_FILE ?? join(stageOut, 'marks.json');
export const MARKS = ['ок', 'подозрительно'] as const;

export interface Mark { mark: typeof MARKS[number]; comment?: string; at: string }

export function readMarks(): Record<string, Mark> {
  const f = marksFile();
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
}

/** Записать пометку (или снять: mark = null). Ключи — пути как в отчёте; файл — отсортированный JSON (для git). */
export function writeMark(path: string, mark: string | null, comment = ''): Record<string, Mark> {
  if (typeof path !== 'string' || !/^(data\/|mvos\.cfg$|\/mnt\/cdrom\/)/.test(path) || path.includes('..')) throw new Error(`плохой путь: ${path}`);
  if (mark !== null && !(MARKS as readonly string[]).includes(mark)) throw new Error(`пометка должна быть ${MARKS.join(' / ')} или null`);
  const all = readMarks();
  if (mark === null) delete all[path];
  else all[path] = { mark: mark as Mark['mark'], ...(comment ? { comment: String(comment).slice(0, 2000) } : {}), at: new Date().toISOString() };
  const sorted = Object.fromEntries(Object.keys(all).sort().map(k => [k, all[k]]));
  const tmp = marksFile() + '.tmp';
  writeFileSync(tmp, JSON.stringify(sorted, null, 1) + '\n');
  renameSync(tmp, marksFile());
  return sorted;
}

function send(res: ServerResponse, code: number, body: unknown, type = 'application/json; charset=utf-8') {
  res.statusCode = code;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function body(req: IncomingMessage): Promise<string> {
  return new Promise((ok, fail) => { let s = ''; req.on('data', c => { s += c; if (s.length > 1e5) fail(new Error('слишком большой запрос')); }); req.on('end', () => ok(s)); req.on('error', fail); });
}

export function viewerPlugin(): Plugin {
  return {
    name: 'theocracy-viewer',
    configureServer(s) {
      s.middlewares.use('/game', sirv(gameDir(), { dev: true }));
      if (existsSync(cdDir())) s.middlewares.use('/cd', sirv(cdDir(), { dev: true }));
      s.middlewares.use('/refs', sirv(refsDir(), { dev: true }));
      s.middlewares.use('/api', async (req, res, next) => {
        try {
          const url = (req.url ?? '').split('?')[0];
          if (url === '/report' && req.method === 'GET') {
            const f = join(stageOut, 'resources-report.tsv');
            return existsSync(f) ? send(res, 200, readFileSync(f, 'utf8'), 'text/tab-separated-values; charset=utf-8') : send(res, 404, { error: 'нет resources-report.tsv: npm run report' });
          }
          if (url === '/frames' && req.method === 'GET') {
            const d = join(refsDir(), 'frames');
            return send(res, 200, existsSync(d) ? readdirSync(d).filter(n => n.endsWith('.png')).sort() : []);
          }
          if (url === '/marks' && req.method === 'GET') return send(res, 200, readMarks());
          if (url === '/marks' && req.method === 'POST') {
            const j = JSON.parse(await body(req));
            return send(res, 200, writeMark(j.path, j.mark ?? null, j.comment ?? ''));
          }
          next();
        } catch (e) { send(res, 400, { error: String((e as Error).message ?? e) }); }
      });
    },
  };
}
