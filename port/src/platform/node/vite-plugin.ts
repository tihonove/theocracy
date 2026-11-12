// Только node: плагин дев-сервера Vite — раздаёт файлы игры и манифест (вид сборки «файлы с сервера»).
//   GET /game/manifest.sha256 — строки манифеста этапа 0, чьи файлы есть в каталоге игры;
//   GET /game/<путь>          — файл из каталога игры (только перечисленные в манифесте).
// Файлы игры не попадают ни в git, ни в сборку: раздаются с диска во время работы сервера.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { formatManifest, parseManifest, SERVER_MANIFEST } from '../files.ts';
import { gameDir, manifestPath } from './gamedir.ts';

export const GAME_URL = '/game/';

export function gameFilesPlugin(): Plugin {
  let cache: { text: string; paths: Set<string> } | undefined;
  const load = () => {
    if (cache) return cache;
    const dir = gameDir();
    const all = existsSync(manifestPath()) ? parseManifest(readFileSync(manifestPath(), 'utf8')) : [];
    const have = all.filter(e => existsSync(join(dir, e.path)) && statSync(join(dir, e.path)).isFile());
    cache = { text: formatManifest(have), paths: new Set(have.map(e => e.path)) };
    return cache;
  };
  return {
    name: 'theocracy-game-files',
    configureServer(server) {
      server.middlewares.use(GAME_URL, (req, res) => {
        const url = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '');
        const m = load();
        if (url === SERVER_MANIFEST) {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(m.text);
          return;
        }
        if (!m.paths.has(url)) { res.statusCode = 404; res.end(`нет файла игры ${url}`); return; }
        res.setHeader('Content-Type', 'application/octet-stream');
        res.end(readFileSync(join(gameDir(), url)));
      });
    },
  };
}
