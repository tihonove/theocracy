// Этап 96, критерий 3: вид лаборатории `help` (src/app/help-lab.ts) — страницы справки открываются адресом, кадр считается в Node.
// Снимки — регрессия картинки (sha256 кадра; сам кадр в git не лежит, для глаз — work/96-help-screen/lab/*.png). Те же страницы
// против эталона — tests/help-96-oracle.test.ts.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { encodePng } from '@loaders/node/png.ts';
import { helpLabFrame, helpLabOpts } from '../src/app/help-lab.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { frameToRgba } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { HAS_HELP } from './lib/help96.ts';

const OUT = join(workDir(), '96-help-screen/lab');
const CASES: [addr: string, section: string, page: string, h: number, width?: number][] = [
  ['', '—', '—', 0], ['menu=0', 'GAMEPLAY', '—', 0],
  ['menu=0&sub=5', 'GAMEPLAY', 'Hotkeys', 1460], ['menu=0&sub=5&y=-300', 'GAMEPLAY', 'Hotkeys', 1460], ['menu=0&sub=5&y=-9999', 'GAMEPLAY', 'Hotkeys', 1460], // число: высота страницы, прокрутка
  ['menu=5&sub=1', 'BUILDINGS', '', -1], ['menu=6&sub=0&down=back', 'ECONOMY', 'Resources', -1], ['menu=4&sub=1', 'MAGIC', '', -1], ['menu=7&sub=1', 'DIPLOMACY', '', -1],
  ['menu=0&sub=5&fw=1422', 'GAMEPLAY', 'Hotkeys', 1460, 1422], // число: веб-кадр
];

describe.skipIf(!HAS_HELP)('лаборатория: вид help', () => {
  it('вид есть в списке', () => expect(findView('help')!.title).toContain('Shift+F1'));
  it.each(CASES)('?%s', async (addr, section, page, h, width = 800) => { // число: ширина кадра
    const { f, status } = await helpLabFrame(diskFiles(), helpLabOpts(new URLSearchParams(addr)));
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `${addr.replace(/[&=]/g, '_') || 'index'}.png`), encodePng({ width: f.width, height: f.height, rgba: new Uint8Array(frameToRgba(f).buffer) }));
    expect(f.width).toBe(width);
    expect(status).toContain(`раздел: ${section}; страница: ${page}`);
    if (h >= 0) expect(status).toContain(`высота ${h},`);
    expect(status).not.toContain('нет файлов');
    expect(createHash('sha256').update(f.px).digest('hex').slice(0, 16)).toMatchSnapshot(); // число: знаков хеша
  });
  it('разные страницы — разные кадры', async () => {
    const all = await Promise.all(CASES.map(async ([a]) => createHash('sha256').update((await helpLabFrame(diskFiles(), helpLabOpts(new URLSearchParams(a)))).f.px).digest('hex')));
    expect(new Set(all).size).toBe(CASES.length);
  });
});
