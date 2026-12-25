// Этап 98: вид лаборатории `menu-buttons` (src/app/menu-buttons-lab.ts) — меню и нижние кнопки адресом, кадр считается в Node.
// Снимки — регрессия картинки (sha256 кадра; кадры для глаз — work/98-menu-buttons/lab/*.png). Классические кадры, у которых есть
// пара в эталоне (oracle98.py), сверяются с ним до пикселя (нет записи — только снимок).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { encodePng } from '@loaders/node/png.ts';
import { menuLabFrame, menuLabOpts } from '../src/app/menu-buttons-lab.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { frameToRgba } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { HAS_HELP } from './lib/help96.ts';

const OUT = join(workDir(), '98-menu-buttons/lab'), ORACLE = join(workDir(), '98-menu-buttons/oracle');
const CASES: [addr: string, status: string, oracle: string | null, width: number][] = [
  ['', 'экран: menu; режим: classic; do: —', 'M00-menu', 800],
  ['do=down-help', 'нажата: help', 'M02-down-help', 800],
  ['do=down-credits', 'нажата: credits', 'M02-down-credits', 800],
  ['do=down-intro', 'нажата: intro', 'M02-down-intro', 800],
  ['do=help', 'экран: help; режим: classic; do: help', 'H01-help-park', 800],
  ['do=help-hotkeys', 'страница: data/help/config/gameplay/hotkeys.cfg', 'H03-hotkeys', 800],
  ['do=credits', 'экран: credits 1; режим: classic; do: credits', 'C01-credits-1-park', 800],
  ['do=credits-9', 'экран: credits 9', 'C10-credits-9', 800],
  ['do=intro', 'экран: menu; режим: classic; do: intro; нажата: —; серые', 'M11-after-intro', 800],
  ['do=intro-video', 'do: intro-video; нажата: —; ролик: intro', null, 800],
  ['mode=web', 'экран: menu; режим: web', null, 1422], // число: веб-кадр по умолчанию
  ['mode=web&do=credits', 'экран: credits 1; режим: web', null, 1422], // число: веб-кадр по умолчанию
  ['mode=web&do=help&fw=1280', 'экран: help; режим: web', null, 1280], // число: ширина кадра
];

function diffOracle(f: { width: number; px: Uint16Array }, name: string): number {
  const ref = decodePng(readFileSync(join(ORACLE, `${name}.png`))), mine = new Uint8Array(frameToRgba(f as never).buffer);
  const ch = ref.rgba.length / (ref.width * ref.height);
  let n = 0;
  for (let i = 0; i < 800 * 600; i++) for (let c = 0; c < 3; c++) if (Math.abs(mine[i * 4 + c]! - ref.rgba[i * ch + c]!) > 7) { n++; break; } // число: кадр 800×600; шаг 565 в 8 битах
  return n;
}

describe.skipIf(!HAS_HELP)('лаборатория: вид menu-buttons', () => {
  it('вид есть в списке', () => expect(findView('menu-buttons')!.title).toContain('этап 98'));
  it.each(CASES)('?%s', async (addr, status, oracle, width) => {
    const { f, status: st } = await menuLabFrame(diskFiles(), menuLabOpts(new URLSearchParams(addr)));
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `${addr.replace(/[&=,]/g, '_') || 'index'}.png`), encodePng({ width: f.width, height: f.height, rgba: new Uint8Array(frameToRgba(f).buffer) }));
    expect(f.width).toBe(width);
    expect(st).toContain(status);
    if (addr.startsWith('mode=web')) expect(st).not.toMatch(/серые: [^;]*(help|credits|intro)/);
    if (oracle && existsSync(join(ORACLE, `${oracle}.png`))) expect(diffOracle(f, oracle)).toBe(0);
    expect(createHash('sha256').update(f.px).digest('hex').slice(0, 16)).toMatchSnapshot(); // число: знаков хеша
  }, 60_000);
  it('разные адреса — разные кадры', async () => {
    const all = await Promise.all(CASES.filter(([a]) => !a.startsWith('do=intro')).map(async ([a]) => createHash('sha256').update((await menuLabFrame(diskFiles(), menuLabOpts(new URLSearchParams(a)))).f.px).digest('hex')));
    expect(new Set(all).size).toBe(CASES.length - 2); // число: do=intro, do=intro-video — кадр меню (ролик поверх кадра играет страница)
  }, 120_000);
});
