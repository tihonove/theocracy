// Только node: плагин Vite — ролики для локального режима (этап 61). Дев-сервер и `vite preview` раздают из каталога роликов
// THEO_VIDEO_DIR (по умолчанию ~/workspace/theocracy/raw/video; пустая строка — роликов нет):
//   GET /video/manifest.json — { format: 1, clips: [{ name, size }] } — нужные Prophecy и уроки туториала (manifest.ts, этап 97:
//                              файлы уроков — в tutorial/ каталога), чьи файлы есть;
//                              нет каталога — пустой список (200: «роликов нет» — не ошибка);
//   GET /video/<имя>.mpg     — исходник ролика (только из манифеста), с Range.
// Браузер сам перекодирует их в WebM (очередь библиотеки роликов). В сборку (dist*) ролики не попадают: плагин ничего
// не кладёт в бандл. Проверяют tests/platform/video/video-plugin.test.ts, tests/build.test.ts, tests/pages-build.test.ts.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import { ALL_VIDEO_CLIPS, videoPathOf } from '../video/manifest.ts';
import { VIDEO_SERVER_MANIFEST, type ServedVideoManifest } from '../video/library-core.ts';

export const VIDEO_URL = '/video/';

export const videoDir = (): string => process.env.THEO_VIDEO_DIR ?? join(homedir(), 'workspace/theocracy/raw/video');

/** Файл ролика в каталоге: как на диске — <имя>.mpg, уроки — tutorial/<имя>.mpg. */
const clipFile = (dir: string, name: string): string => join(dir, videoPathOf(name).replace(/^movie\//, ''));

/** Ролики, которые есть в каталоге (имя файла — в нижнем регистре, как на диске установки). */
export function servedVideos(dir: string = videoDir()): ServedVideoManifest {
  const clips: ServedVideoManifest['clips'] = [];
  if (dir) for (const c of ALL_VIDEO_CLIPS) { // этап 97: и уроки туториала — из <каталог>/tutorial/
    const p = clipFile(dir, c.name);
    if (existsSync(p) && statSync(p).isFile()) clips.push({ name: c.name, size: statSync(p).size });
  }
  return { format: 1, clips };
}

/** Обработчик `/video/` (url без префикса). Экспортирован для тестов. */
export function videoHandler(dir: () => string = videoDir): Connect.NextHandleFunction {
  return (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '');
    const m = servedVideos(dir());
    if (url === VIDEO_SERVER_MANIFEST) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(JSON.stringify(m));
      return;
    }
    const name = /^([a-z_0-9]+)\.mpg$/.exec(url)?.[1];
    if (!name || !m.clips.some(c => c.name === name)) { res.statusCode = 404; res.end(`нет ролика ${url}`); return; }
    const file = clipFile(dir(), name), size = statSync(file).size;
    res.setHeader('Content-Type', 'video/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    const r = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
    let start = 0, end = size - 1;
    if (r && (r[1] || r[2])) {
      if (r[1]) { start = Number(r[1]); if (r[2]) end = Math.min(size - 1, Number(r[2])); } else start = Math.max(0, size - Number(r[2]));
      if (start > end || start >= size) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${size}`); res.end(); return; }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    res.setHeader('Content-Length', String(end - start + 1));
    createReadStream(file, { start, end }).pipe(res);
  };
}

export function videoPlugin(): Plugin {
  const handler = videoHandler();
  return {
    name: 'theocracy-video',
    configureServer(server) { server.middlewares.use(VIDEO_URL, handler); },
    configurePreviewServer(server) { server.middlewares.use(VIDEO_URL, handler); },
  };
}
