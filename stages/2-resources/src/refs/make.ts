// Пересоздать кадры эталона для опорных картинок: work/2-resources/refs/frames/<имя>.png + out/manifest-refs.sha256.
//   node stages/2-resources/src/refs/make.ts            — найти кадры в прогонах эталона (work/0-oracle/runs/*), сверить, скопировать
//   node stages/2-resources/src/refs/make.ts --shoot    — то, чего нет, переснять через stages/0-oracle/out/run (берёт блокировку сам)
//   node stages/2-resources/src/refs/make.ts --check    — только сверить уже скопированные с манифестом (код 1 — расхождение)
// Кадр опознаётся по sha256 пикселей RGB888 (как в 0-oracle/out/frames.sha256); кадры, которых там нет, — по хешу из FRAMES ниже.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readPng } from '../../out/loaders/src/node/pngread.ts';

const here = dirname(fileURLToPath(import.meta.url));
const stage = resolve(here, '../..');
const oracle = resolve(stage, '../0-oracle/out');
const main = join(homedir(), 'workspace/theocracy');
const work = process.env.THEO_REFS_DIR ?? join(main, 'work/2-resources/refs');
const runs = join(main, 'work/0-oracle/runs');
const manifest = join(stage, 'out/manifest-refs.sha256');

/** Кадры: имя → откуда. `oracle` — имя из 0-oracle/out/frames.sha256; `shot` — свой снимок (сценарии этапа 0 + кадр), хеш пикселей. */
export const FRAMES: Record<string, { oracle?: string; shot?: { args: string[]; png: string; pixels: string } }> = {
  menu: { oracle: 'menu' },
  province: { oracle: 'province' },
  realm: { oracle: 'realm' },
};

export function pixelHash(path: string): string {
  const im = readPng(path), rgb = new Uint8Array(im.width * im.height * 3);
  for (let i = 0; i < im.width * im.height; i++) { rgb[i * 3] = im.rgba[i * 4]; rgb[i * 3 + 1] = im.rgba[i * 4 + 1]; rgb[i * 3 + 2] = im.rgba[i * 4 + 2]; }
  return createHash('sha256').update(rgb).digest('hex');
}
const fileHash = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

function oracleHashes(): Map<string, string> {
  const m = new Map<string, string>();
  for (const l of readFileSync(join(oracle, 'frames.sha256'), 'utf8').split('\n')) {
    const [h, name] = l.split(/\s+/); if (h && !h.startsWith('#') && name) m.set(name, h);
  }
  return m;
}

function wanted(name: string): string {
  const f = FRAMES[name];
  if (f.oracle) { const h = oracleHashes().get(f.oracle); if (!h) throw new Error(`нет ${f.oracle} в frames.sha256`); return h; }
  return f.shot!.pixels;
}

function findInRuns(name: string, png: string, hash: string): string | null {
  if (!existsSync(runs)) return null;
  for (const d of readdirSync(runs).sort().reverse()) {
    const p = join(runs, d, png);
    if (existsSync(p) && pixelHash(p) === hash) return p;
  }
  return null;
}

function shoot(name: string): string | null {
  if (existsSync(join(main, 'sprints/STOP'))) throw new Error('стоп-файл sprints/STOP — эталон не запускаю');
  const f = FRAMES[name];
  const args = f.oracle ? ['menu', 'prophecy', 'intro', 'province', 'march', 'work', 'grow', 'realm', 'panels', 'save', 'play', 'console'] : f.shot!.args;
  const out = execFileSync(join(oracle, 'run'), args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim().split('\n').pop()!;
  const p = join(out, f.oracle ?? f.shot!.png);
  return existsSync(p) && pixelHash(p) === wanted(name) ? p : null;
}

const mode = process.argv[2];
mkdirSync(join(work, 'frames'), { recursive: true });
const lines: string[] = [];
let bad = 0;
for (const name of Object.keys(FRAMES)) {
  const dst = join(work, 'frames', `${name}.png`), hash = wanted(name);
  if (mode === '--check') {
    const ok = existsSync(dst) && pixelHash(dst) === hash;
    console.log(ok ? 'ok ' : 'НЕТ', dst); if (!ok) bad++; continue;
  }
  let src = existsSync(dst) && pixelHash(dst) === hash ? dst : findInRuns(name, FRAMES[name].oracle ? `${FRAMES[name].oracle}.png` : FRAMES[name].shot!.png, hash);
  if (!src && mode === '--shoot') src = shoot(name);
  if (!src) { console.log('НЕТ', name, '— нет в прогонах эталона; запустите с --shoot'); bad++; continue; }
  if (src !== dst) copyFileSync(src, dst);
  console.log('ok ', name, '←', src);
  lines.push(`${fileHash(dst)}  frames/${name}.png  пиксели ${hash}`);
}
if (mode !== '--check' && !bad)
  writeFileSync(manifest, `# Кадры эталона для опорных картинок (work/2-resources/refs/), пересоздать: node stages/2-resources/src/refs/make.ts [--shoot]\n# sha256 файла, путь от work/2-resources/refs/, sha256 пикселей RGB888\n${lines.join('\n')}\n`);
process.exit(bad ? 1 : 0);
