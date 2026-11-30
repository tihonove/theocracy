// Этап 38, строка 19 (stages/38-feedback-8/out/feedback-19.md): прокрутка блока значков каст панели группы против кадров
// эталона e38-slider (stages/38-feedback-8/src/oracle/slider.txt; кадры — work/38-feedback-8/oracle/e38-slider/, манифест —
// stages/38-feedback-8/out/manifest-oracle.sha256). Новая партия, провинция 25, пробел, рамка на всё окно карты — 47 своих,
// 7 каст (1, 6, 10, 25, 26, 31, 34). Выделение — то же, что у порта на /play.html той же рамкой (repro-19.mjs); значение
// ползунка и x бегунка — по ходу эталона (кадры без курсора над панелью).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame } from '../src/core/index.ts';
import { gameFile, workDir } from './lib/data.ts';
import { diffArea, dump, panelCtx, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { SEL_ALL } from './lib/fb38.ts';

const DIR = join(workDir(), '38-feedback-8/oracle/e38-slider');
const have = existsSync(join(DIR, 'sel.png'));

/** Кадр эталона → значение ползунка и x бегунка (ход: 117 − 13 = 104 пикс.). */
const CASES: { frame: string; value: number; thumb: number; why: string }[] = [
  { frame: 'sel', value: 1, thumb: 0, why: 'первая группа после входа: значение 1 конструктора (FUN_080cbc40), бегунок у левого края' },
  { frame: 'track-right', value: 1, thumb: 0, why: 'щелчок по дорожке ничего не делает (у cVOSlider нет Process)' },
  { frame: 'arrows', value: 1, thumb: 0, why: 'по месту стрелок epsj/epsb — ничего (не в дереве)' },
  { frame: 'right-end', value: 4, thumb: 104, why: 'бегунок до упора вправо: Bound 104, значение 4 = диапазон (7 − 3)' },
  { frame: 'left-end', value: 0, thumb: 0, why: 'до упора влево' },
  { frame: 'mid', value: 2, thumb: 61, why: 'взят в 6 пикс. от края, отпущен в 730: x = 730 − 663 − 6 = 61, GetXX·4/0xffff = 2' },
  { frame: 'resel', value: 2, thumb: 0, why: 'снять и выделить снова: подключение панели группы — бегунок к краю, значение 2 осталось' },
];

describe('строка 19: прокрутка блока значков против кадров e38-slider', () => {
  for (const k of CASES) {
    it.runIf(have)(k.frame, async () => {
      const st = loadGame(gameFile('data/campaign/init.dat'));
      const c = await panelCtx(st, { selectedMen: SEL_ALL, menScroll: { value: k.value, thumb: k.thumb } });
      const f = await sideFrame(c, { open: true, child: 'men' });
      dump(`e38-${k.frame}`, f);
      const b = readFileSync(join(DIR, `${k.frame}.png`));
      const d = diffArea(f, decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)), SIDE_AREA);
      console.log(`e38-slider/${k.frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)} — ${k.why}`);
      expect(d.residual, k.why).toBe(0);
    });
  }
});

describe('строка 19: лаборатория panel-men с mscroll / mthumb (адрес → кадр)', () => {
  it.runIf(have)('view=panel-men&state=init&men=…&mscroll=2&mthumb=61 — боковая панель = кадр mid эталона', async () => {
    const { parseAddress } = await import('../src/lab/address.ts');
    const { panelLabFrame, panelLabOpts } = await import('../src/app/panel-lab.ts');
    const { provinceLabOpts } = await import('../src/app/lab-views.ts');
    const { diskFiles } = await import('../src/platform/node/disk.ts');
    const a = `view=panel-men&state=init&men=${SEL_ALL.join(',')}&mscroll=2&mthumb=61`;
    expect(parseAddress(a).view).toBe('panel-men');
    const q = new URLSearchParams(a);
    const o = panelLabOpts(q, provinceLabOpts(q));
    expect(o.menScroll).toEqual({ value: 2, thumb: 61 });
    const f = await panelLabFrame(diskFiles(), 'panel-men', loadGame(gameFile('data/campaign/init.dat')), o);
    const b = readFileSync(join(DIR, 'mid.png'));
    const d = diffArea(f, decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)), { x: 0x280, y: 0x87, w: 0xa0, h: 0x90 }); // число: блок значков и ползунок (y 135…279)
    expect(d.residual).toBe(0);
  }, 120_000);
});
