// Этап 16, кусок В2 (запись этапа 15 из «Входящих», (а)): «n» в «n(m)» панели постройки — кадром, а не объяснением.
// Этап 15 рисовал панель по файлу сохранения, а эталон снимает кадр уже в провинции: при входе здания в первом же кадре
// провинции выпускают носильщиков (Building_DispatchCarriers 0x81b6d70: внутри остаются первые (рабов − q) назначенных,
// q = *_TRANSPORT_PERCENT — economy/work.ts), поэтому «кто внутри» у эталона меньше. Здесь то же сохранение проходит путь
// эталона в порте: команда enterProvince (провинция 25) и кадры провинции (cProvince::Do, PROVINCE_FRAME_US) с модулями
// /play.html (экономика и движение людей настоящие) — и панель постройки сравнивается с кадром эталона без масок мест экономики.
// Кадры и сохранения — этапов 14 и 15 (их манифесты); остатки — в таблице с причиной.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createRunner, resolveModules } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelValuesFor } from '../src/app/economy-panels.ts';
import { workDir } from './lib/data.ts';
import { ECON_SETS } from './lib/economy-panel-sets.ts';
import { BLD_SETS, bldSetReady } from './lib/bld-sets.ts';
import { diffArea, dump, panelCtx, PROVINCE, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { loadSave, provRes } from './lib/province-frames.ts';

const png = (p: string) => { const b = readFileSync(p); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };

/** Кадров провинции после входа до снимка панели: эталон снимает через ≥ 1,5 с после входа; носильщики выходят в первом
 *  кадре (Building_DispatchCarriers) — дальше «кто внутри» не меняется, пока они несут. */
const FRAMES_AFTER_ENTER = 1; // число: один кадр cProvince::Do

/** Кадры этапа 15 с остатком «кто внутри» (RESIDUAL_ECON tests/economy-panels-frames.test.ts) и остаток после входа. */
const CASES: { set: string; dir: string; save: string; bld: number; residual: number; why?: string }[] = [
  ...ECON_SETS.flatMap(s => [464, 474, 629, 714, 476].filter(b => (s.blds as readonly number[]).includes(b)).map(bld => ({
    set: s.id, dir: join(workDir(), '15-economy-panels/frames', s.id), save: s.save, bld, residual: 0 }))),
  ...BLD_SETS.filter(s => s.id === 'bld-s1-orders' || s.id === 'bld-s2-days').map(s => ({
    set: s.id, dir: join(workDir(), '14-panels/frames', s.id), save: s.save, bld: 629, residual: 155, // число: стройка лесопилки №629; остаток (пикс.)
    why: 'стройка: у эталона из 8 рабов в постройке 4 внутри и 4 несут («4(8)», шапка 0/4/4/8), у порта после входа все 8 '
      + 'внутри («8(8)», 0/8/0/8): рабы №837…844 в стройке с +0x20c = 0 Building_DispatchCarriers порта не посылает — '
      + 'носильщики стройки экономики (этап 7, «Входящие»). До этапа 26 было 1297 («0(8)»: те же 8 выходили из стройки в '
      + 'первом кадре, живое людей создавалось лишь в кадре 1, без Man_PlaceOnMap → SetDoing(0) при входе — путь не по коду; исправлено этапом 26)' })),
];

describe('«n» в «n(m)» панели постройки: путь эталона (вход в провинцию) — кадр в кадр', () => {
  for (const k of CASES) {
    const ref = join(k.dir, `bld-${k.bld}.png`);
    it.skipIf(!existsSync(ref) || !bldSetReady({ id: k.set, save: k.save } as never))(`${k.set}/bld-${k.bld}`, async () => {
      const state = loadSave(k.save);
      const { params } = await provRes();
      const r = createRunner(state, resolveModules(PLAY_MODULES, REGISTRY), params);
      r.send({ type: 'enterProvince', province: PROVINCE });
      for (let i = 0; i < FRAMES_AFTER_ENTER; i++) r.stepBy();
      const c0 = await panelCtx(state, { selectedBuilding: k.bld });
      const c = { ...c0, params, values: panelValuesFor(resolveModules(PLAY_MODULES, REGISTRY), params) };
      const f = await sideFrame(c, { open: true, child: 'bld' });
      dump(`v2-nm-${k.set}-bld-${k.bld}`, f);
      const d = diffArea(f, png(ref), SIDE_AREA, []);
      console.log(`${k.set}/bld-${k.bld}: остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual, k.why).toBe(k.residual);
    }, 60000);
  }
  it('наборы на месте', () => { expect(CASES.length).toBe(9); }); // число: 7 кадров этапа 15 + 2 этапа 14
});
