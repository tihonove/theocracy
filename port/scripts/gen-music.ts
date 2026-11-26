// Музыка для сборки «файлы с сервера» (этап 22): raw/audio/track02..08.wav → Ogg Opus в work/22-music/ (вне git и dist)
// и манифест stages/22-music/out/music-manifest.json (в git). Идемпотентно: готовые дорожки не пересжимаются.
// Запуск: `npm run gen:music` (нужен opusenc: `sudo apt-get install -y opus-tools`). `--check` — только сверить
// манифест с raw/audio и сжатыми файлами, ничего не писать (код 1 — расхождение).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildMusicManifest, formatMusicManifest, musicDir, musicManifestPath } from '../src/platform/node/music-manifest.ts';

const check = process.argv.includes('--check');
const m = buildMusicManifest({ encode: !check, log: s => console.log(s) });
const text = formatMusicManifest(m);
const path = musicManifestPath();
if (check) {
  const same = existsSync(path) && readFileSync(path, 'utf8') === text;
  console.log(same ? `манифест совпадает: ${path}` : `манифест устарел: ${path} — запустите npm run gen:music`);
  process.exit(same ? 0 : 1);
}
writeFileSync(path, text);
console.log(`манифест: ${path}; дорожки: ${musicDir()}; всего ${(m.tracks.reduce((a, t) => a + t.size, 0) / 1e6).toFixed(1)} МБ`);
