// Таблица музыки для порта: stages/22-music/out/music-table.json → port/src/sound/music.gen.ts.
//
// Запуск (из корня репозитория): node stages/22-music/src/gen_music.ts   (Node 25, без зависимостей).
// Проверка воспроизводимости — port/tests/sound/music-table.test.ts (genMusic(json) === файл).
// Всё — из json (его выводит extract.ts из дизассемблера оригинала); здесь только перекладка в вид для кода.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '../../..');
export const JSON_PATH = join(REPO, 'stages/22-music/out/music-table.json');
export const OUT_PATH = join(REPO, 'port/src/sound/music.gen.ts');

interface J {
  lists: { cat: number; tracks: number[]; src: string[] }[];
  stop: { value: number; src: string };
  rng: { x: number; count: number; src: string };
  poll: { sleepUs: number; times: number; src: string };
  sites: Record<string, { cat: number; src: string }>;
  settings: { cdTracksDefault: number; src: string };
  cdVolume: { min: number; max: number; src: string };
  noMusicWindows: { text: string; call: string; src: string }[];
}

const hex = (v: number) => `0x${v.toString(16)}`;

export function genMusic(j: J): string {
  const L: string[] = [];
  const out = (s: string) => L.push(s);
  out('// СГЕНЕРИРОВАНО stages/22-music/src/gen_music.ts из stages/22-music/out/music-table.json (его выводит extract.ts из');
  out('// дизассемблера theocracy.real). Не править руками. Адреса — theocracy.real; 📖 по коду. Разбор — stages/22-music/out/music-code.md.');
  out('');
  out('/** Списки дорожек cCDPlayer по режиму (this+0x1c+режим·0x18, узлы cCDTrackREF в порядке вставки). */');
  out('export const TRACK_LISTS: readonly (readonly number[])[] = [');
  for (const l of [...j.lists].sort((a, b) => a.cat - b.cat)) out(`  [${l.tracks.join(', ')}], // режим ${l.cat}: ${l.src.join(', ')} cCDPlayer::cCDPlayer`);
  out('];');
  out(`/** Режим «стоп» (this+0x18 = 4: музыки нет). */`);
  out(`export const STOP_MODE = ${j.stop.value}; // ${j.stop.src}`);
  out(`/** ГСЧ cCDPlayer (свой cRandom this+0x7c): начальное состояние. */`);
  out(`export const CD_RNG_INIT = { count: ${j.rng.count}, x: ${hex(j.rng.x)} } as const; // ${j.rng.src}`);
  out(`/** Поток опроса: Sleep(sleepUs) × times между проверками «дорожка кончилась». */`);
  out(`export const POLL = { sleepUs: ${j.poll.sleepUs}, times: ${j.poll.times} } as const; // ${j.poll.src}`);
  out('/** Режим по экрану: место вызова FUN_081a3a70(this, режим) — каждый кадр цикла экрана. */');
  out('export const SCREEN_MODE = {');
  for (const [k, v] of Object.entries(j.sites)) out(`  ${k}: ${v.cat}, // ${v.src}`);
  out('} as const;');
  out(`/** CD Tracks по умолчанию (нет .gamesettings). */`);
  out(`export const CD_TRACKS_DEFAULT = ${j.settings.cdTracksDefault === 0 ? 'false' : 'true'}; // ${j.settings.src}`);
  out(`/** Ползунок CD volume (в оригинале создан, но не показан — недостижим). */`);
  out(`export const CD_VOLUME_RANGE = { min: ${j.cdVolume.min}, max: ${j.cdVolume.max} } as const; // ${j.cdVolume.src}`);
  out('/** Окна cVOMissionInfo через FUN_0820f500 (не MissionInfo_Show): музыку не меняют. Ключ текста — начало ключа english.sdb. */');
  out('export const NO_MUSIC_WINDOWS: readonly string[] = [');
  for (const w of j.noMusicWindows) out(`  ${JSON.stringify(w.text)}, // ${w.call} ${w.src}`);
  out('];');
  return L.join('\n') + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(OUT_PATH, genMusic(JSON.parse(readFileSync(JSON_PATH, 'utf8'))));
  console.log(`записан ${OUT_PATH}`);
}
