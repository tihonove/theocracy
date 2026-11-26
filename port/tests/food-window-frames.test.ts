// Этап 24, кусок А, критерий 3: окно еды Province Info против кадров эталона f24-* (stages/24-ui-tails/src/food_oracle.py):
// эталон с изменённым selap.txt (CORNSTRENGTH 600 / 6000) грузит e7-lama/t1 этапа 7 (люди + лама) → Province Info (info.png) →
// сохранение t1.tsg: зелёная полоса и потолок 0x5c.
// Порт грузит t1.tsg (с теми же параметрами selap — meta.selap), команда provinceInfo («догон», FUN_0807b7e0) и рисует Info
// с числами экономики. Маски — только бегущая строка полосы и курсор; окно еды — без маски, 100 %.
// Записи — work/24-ui-tails/food/<id>/ (манифест stages/24-ui-tails/out/manifest-food.sha256).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { decodePng } from '@loaders/node/pngread.ts';
import { createRunner, loadGame, resolveModules, type Params } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelValuesFor } from '../src/app/economy-panels.ts';
import { FOOD_WINDOW } from '../src/view/panels/index.ts';
import type { Rect } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, infoFrame, panelCtx, PROVINCE } from './lib/panel-frames.ts';
import { provRes } from './lib/province-frames.ts';

const DIR = join(workDir(), '24-ui-tails/food');
const BAR: Rect = { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 }; // число: бегущая строка полосы (как panels-frames.test.ts)
const CURSOR: Rect = { x: 0, y: 290, w: 64, h: 48 }; // число: курсор кадра — (20, 300), как CURSOR7 этапа 7
/** Ожидаемые строки окна (видна ли строка людей / лам / ягуаров) — по сценарию. */
const ROWS: Record<string, [boolean, boolean, boolean]> = {
  'f24-green': [true, true, false], 'f24-cap': [true, true, false],
  // этап 31, кусок В (stages/31-ui-tails-2/src/food_frames.py, work/31-ui-tails-2/food): мясо (ранчо №480, «+» рабов) и ягуары
  // (рабы → ягуары правкой .tsg портом, tests/tails-saves.test.ts); selap исходный
  'f31-meat': [true, false, false], 'f31-jag': [true, true, true], 'f31-jagmeat': [true, false, true], 'f31-all': [true, true, true],
};
const DIR31 = join(workDir(), '31-ui-tails-2/food');
const dirOf = (id: string) => (id.startsWith('f31-') ? DIR31 : DIR);

describe('окно еды Province Info против кадров эталона f24-*', () => {
  for (const id of Object.keys(ROWS)) {
    const DIR = dirOf(id);
    it.skipIf(!existsSync(join(DIR, id, 'info.png')) || !existsSync(join(DIR, id, 't1.tsg')))(id, async () => {
      const meta = JSON.parse(readFileSync(join(DIR, id, 'meta.json'), 'utf8')) as { selap: Partial<Params> | null };
      const b = readFileSync(join(DIR, id, 't1.tsg'));
      const state = loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const { params: base } = await provRes();
      const params = { ...base, ...(meta.selap ?? {}) } as Params;
      const mods = resolveModules(PLAY_MODULES, REGISTRY);
      const r = createRunner(state, mods, params);
      r.send({ type: 'provinceInfo', tribe: 0, province: PROVINCE }); r.stepBy(0);
      const c = { ...(await panelCtx(state, {})), params, values: panelValuesFor(mods, params) };
      const f = infoFrame(c);
      dump(`food-${id}`, f);
      const x = readFileSync(join(DIR, id, 'info.png'));
      const ref = decodePng(new Uint8Array(x.buffer, x.byteOffset, x.byteLength));
      const win = diffArea(f, ref, FOOD_WINDOW);
      const all = diffArea(f, ref, { x: 0, y: 0, w: 800, h: 600 }, [BAR, CURSOR]);
      const v = (['info.food.people', 'info.food.lama', 'info.food.jaguar'] as const).map(n => c.values[n]!(c));
      console.log(`${id}: окно еды остаток ${win.residual}, экран ${all.residual} ${JSON.stringify(all.box)}; v ${JSON.stringify(v)}`);
      expect(v.map(y => typeof y === 'number' && y >= 0)).toEqual(ROWS[id]);
      if (id.startsWith('f31-') && id !== 'f31-jag') expect(r.state.save.game.realm.provinces.items[PROVINCE]!.buildings.some(x => x.index === 480 && x.assignedMen[25]! > 0), 'рабы на ранчо — мясо').toBe(true); // число: ранчо №480, каста раба 25
      expect(win.residual).toBe(0);
      expect(all.residual).toBe(0);
    });
  }
});

// Манифест жирного (stages/24-ui-tails/out/manifest-food.sha256): записи на месте и с тем sha256 (если work/ есть).
describe('manifest-food.sha256 этапа 24', () => {
  const man = fileURLToPath(new URL('../../stages/24-ui-tails/out/manifest-food.sha256', import.meta.url));
  const rows = readFileSync(man, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/) as [string, string]);
  it('кадры и сохранения f24-green, f24-cap — под манифестом', () => {
    for (const id of ['f24-green', 'f24-cap']) for (const f of ['info.png', 't1.tsg'])
      expect(rows.some(([, p]) => p === `24-ui-tails/food/${id}/${f}`), `${id}/${f}`).toBe(true);
  });
  it.skipIf(!existsSync(DIR))('sha256 совпадают', () => {
    for (const [h, p] of rows) expect(createHash('sha256').update(readFileSync(join(workDir(), p))).digest('hex'), p).toBe(h);
  });
});

// Этап 31, кусок В: манифест stages/31-ui-tails-2/out/manifest-food.sha256 — кадры и сохранения f31-* под ним, sha256 совпадают.
describe('manifest-food.sha256 этапа 31', () => {
  const man = fileURLToPath(new URL('../../stages/31-ui-tails-2/out/manifest-food.sha256', import.meta.url));
  const rows = existsSync(man) ? readFileSync(man, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/) as [string, string]) : [];
  it('кадры и сохранения f31-* — под манифестом', () => {
    for (const id of Object.keys(ROWS).filter(x => x.startsWith('f31-'))) for (const f of ['info.png', 't1.tsg'])
      expect(rows.some(([, p]) => p === `31-ui-tails-2/food/${id}/${f}`), `${id}/${f}`).toBe(true);
  });
  it.skipIf(!existsSync(DIR31))('sha256 совпадают', () => {
    for (const [h, p] of rows) expect(createHash('sha256').update(readFileSync(join(workDir(), p))).digest('hex'), p).toBe(h);
  });
});
