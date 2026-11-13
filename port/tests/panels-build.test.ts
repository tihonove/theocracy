// Панель построек (сетка 3×7) против кадров эталона: кадры build этапа 6 (stages/6-shell/src/frames.py: после входа в
// провинцию — кнопка build (371, 13)) для новой партии и шести сохранений каталога. Источник раскладки —
// BuildPanel_Create 0x80d6f20, FUN_080dcf10 (view/panels/province/build.ts). Кадр build набора province-s0-start — карта
// провинции (сценарий этапа 6 для s0 открыл карту), панели построек на нём нет — не берём.
import { describe, expect, it } from 'vitest';
import { loadGame } from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';
import { loadSave } from './lib/province-frames.ts';
import { diffArea, dump, panelCtx, panelFrame, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';

const SETS: [string, () => ReturnType<typeof loadGame>][] = [
  ['province-new', () => loadGame(gameFile('data/campaign/init.dat'))],
  ...['s1-orders', 's2-days', 's3-built', 's4-console', 's6-year'].map(s => [`province-${s}`, () => loadSave(`5-core/saves/${s}/X.tsg`)] as [string, () => ReturnType<typeof loadGame>]),
];

describe('панель построек против кадров build (этап 6)', () => {
  for (const [set, st] of SETS) {
    it(set, async () => {
      const c = await panelCtx(st());
      const f = await sideFrame(c, { open: true, child: 'build' });
      dump(`${set}-build`, f);
      const d = diffArea(f, panelFrame(set, 'build'), SIDE_AREA);
      console.log(`${set}/build: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual).toBe(0);
    });
  }
});
