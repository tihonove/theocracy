// Только node: плагин Vite — музыка (этап 22) тем же способом, что файлы игры (./vite-plugin.ts):
//   дев-сервер и `vite preview` раздают
//     GET /music/music-manifest.json — манифест музыки (stages/22-music/out), только дорожки, чьи сжатые файлы есть в
//                                     THEO_MUSIC_DIR (work/22-music) с тем же размером; нет ни одной — 404 («музыки нет»);
//     GET /music/<файл>              — сжатая дорожка, с Range (перемотка и потоковое чтение <audio>).
//   сборка: music-manifest.json (пути + суммы, без звука) — для «принеси свои». Дорожек нет ни в git, ни в dist.
//   дев-сервер отдаёт его же по GET /music-manifest.json (как game-manifest.json): без этого на адрес отвечала запасная
//   страница HTML, и в режиме user дев-сервера музыка не импортировалась вовсе (этап 102). preview раздаёт файл из dist.

import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import { mimeOf, MUSIC_MANIFEST_FILE, MUSIC_URL, type MusicManifestJson } from '../music.ts';
import { musicDir, musicManifestPath } from './music-manifest.ts';
import { siteManifest } from './site-manifest.ts';
import { sendManifest } from './etag.ts';

/** Манифест для сервера: дорожки, чьи файлы лежат в каталоге музыки с размером из манифеста; ни одной — null. */
export function servedMusicManifest(dir: string = musicDir(), path: string = musicManifestPath()): { text: string; files: Set<string> } | null {
  if (!existsSync(path)) return null;
  const m = JSON.parse(readFileSync(path, 'utf8')) as MusicManifestJson;
  const tracks = m.tracks.filter(t => { const p = join(dir, t.file); return existsSync(p) && statSync(p).size === t.size; });
  if (!tracks.length) return null;
  return { text: JSON.stringify({ ...m, tracks }), files: new Set(tracks.map(t => t.file)) };
}

/** Обработчик `/music/` (url без префикса). Экспортирован для тестов. */
export function musicHandler(dir: () => string = musicDir, path: () => string = musicManifestPath): Connect.NextHandleFunction {
  return (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '');
    const m = servedMusicManifest(dir(), path());
    if (url === MUSIC_MANIFEST_FILE && m) { sendManifest(req, res, m.text, 'application/json; charset=utf-8'); return; } // этап 56: ETag → 304
    if (!m || !m.files.has(url)) { res.statusCode = 404; res.end(`нет музыки ${url}`); return; }
    const file = join(dir(), url), size = statSync(file).size;
    res.setHeader('Content-Type', mimeOf(url));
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

export function musicPlugin(): Plugin {
  const handler = musicHandler();
  return {
    name: 'theocracy-music',
    configureServer(server) {
      server.middlewares.use(MUSIC_URL, handler);
      server.middlewares.use('/' + MUSIC_MANIFEST_FILE, (_req, res) => {
        if (!existsSync(musicManifestPath())) { res.statusCode = 404; res.end('нет манифеста музыки'); return; }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(siteManifest(readFileSync(musicManifestPath(), 'utf8')));
      });
    },
    configurePreviewServer(server) { server.middlewares.use(MUSIC_URL, handler); },
    generateBundle() {
      if (existsSync(musicManifestPath())) this.emitFile({ type: 'asset', fileName: MUSIC_MANIFEST_FILE, source: siteManifest(readFileSync(musicManifestPath(), 'utf8')) });
    },
  };
}
