// Только node: плагин Vite — файлы игры и манифесты для двух видов сборки (VITE_GAME_FILES, см. ../open.ts).
//   «файлы с сервера» (server): дев-сервер и `vite preview` раздают
//     GET /game/manifest.sha256 — строки манифеста этапа 0, чьи файлы есть в каталоге игры;
//     GET /game/<путь>          — файл из каталога игры (только перечисленные в манифесте).
//   «принеси свои» (user): GET /game-manifest.json (дев) и файл game-manifest.json в сборке — пути + sha256 + «обязательный»
//     (./game-manifest.ts). Файлов игры в нём нет.
// Файлы игры не попадают ни в git, ни в сборку: раздаются с диска во время работы сервера.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import { formatManifest, parseManifest, SERVER_MANIFEST } from '../files.ts';
import { GAME_MANIFEST_FILE } from '../upload.ts';
import { buildGameManifest } from './game-manifest.ts';
import { gameDir, manifestPath } from './gamedir.ts';
import { siteManifest } from './site-manifest.ts';
import { etagOf, sendManifest } from './etag.ts';

export const GAME_URL = '/game/';

export function gameFilesPlugin(): Plugin {
  let cache: { text: string; paths: Set<string>; etag: string } | undefined;
  let userManifest: string | undefined;
  const load = () => {
    if (cache) return cache;
    const dir = gameDir();
    const all = existsSync(manifestPath()) ? parseManifest(readFileSync(manifestPath(), 'utf8')) : [];
    const have = all.filter(e => existsSync(join(dir, e.path)) && statSync(join(dir, e.path)).isFile());
    const text = formatManifest(have);
    cache = { text, paths: new Set(have.map(e => e.path)), etag: etagOf(text) };
    return cache;
  };
  const manifestJson = () => (userManifest ??= siteManifest(JSON.stringify(buildGameManifest())));
  const gameFiles: Connect.NextHandleFunction = (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '');
    const m = load();
    if (url === SERVER_MANIFEST) { sendManifest(req, res, m.text, 'text/plain; charset=utf-8', m.etag); return; } // этап 56: ETag → 304
    if (!m.paths.has(url)) { res.statusCode = 404; res.end(`нет файла игры ${url}`); return; }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.end(readFileSync(join(gameDir(), url)));
  };
  return {
    name: 'theocracy-game-files',
    configureServer(server) {
      server.middlewares.use(GAME_URL, gameFiles);
      server.middlewares.use('/' + GAME_MANIFEST_FILE, (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(manifestJson());
      });
    },
    // preview собранного dist/: в сборке «с сервера» файлы игры раздаёт тот же обработчик (в dist/ их нет)
    configurePreviewServer(server) {
      server.middlewares.use(GAME_URL, gameFiles);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: GAME_MANIFEST_FILE, source: manifestJson() });
    },
  };
}
