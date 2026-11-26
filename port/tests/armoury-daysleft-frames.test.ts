// Этап 24, кусок А, критерий 3: «Days left» оружейной (Hall of Wonders, cBld_Armourer::vslot64 0x827f830 — armouryDaysLeftOf,
// этап 23) против кадров эталона панели постройки. Кадры — work/23-mechanics/wonderbow/<id>/panel.png (этап 23: Load последней
// вехи, вход в провинцию 25, щелчок по оружейной 921; время в провинции заперто), манифест
// stages/23-mechanics/out/manifest-wonderbow.sha256. Три состояния: число (wb-cycle, 180), «----» без дерева (wb-nowood) и
// «----» при нехватке рабов (wb-short). Поле Days left (bldValueRects 'bld.daysLeft') — 100 % без маски; остаток панели вне поля
// (счётчик «кто внутри» MIB и кнопка человека внутри) записан числом: у эталона после входа рабочие внутри, у порта — нет даже
// через 600 кадров после входа (симуляция: вход в постройку — «Входящие» этапов 7 и 23).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createRunner, loadGame, resolveModules } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelValuesFor } from '../src/app/economy-panels.ts';
import { bldValueRects } from '../src/view/panels/index.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, panelCtx, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { provRes } from './lib/province-frames.ts';

const WB = join(workDir(), '23-mechanics/wonderbow');
const ARMOURER = 921; // число: хэндл оружейной в a4-s3 (этап 14, консоль эталона)
/** Остаток панели вне поля Days left (пикс.), записан: счётчики MIB «n(m)» и шапки (кто внутри) — см. out/scenarios.md этапа 24. */
const RESIDUAL_PANEL: Readonly<Record<string, number>> = { // число: записанные остатки
  // MIB «кто внутри» (+0xac): wb-cycle — «3(5)» у эталона / «0(5)» у порта и кнопка человека внутри внизу слева;
  // wb-nowood — «10(10)» / «0(10)». В сохранении внутри никого, у эталона рабочие входят после входа в провинцию, у порта
  // (Load → enterProvince → 600 кадров) не входят — «Входящие» этапов 7 и 23; поле Days left — 0
  'wb-cycle': 1192, 'wb-nowood': 1172,
};

/** Days left на кадре эталона (OCR этапа 23, meta.json panel.nums: строка y = 333). */
const oracleDays = (id: string): string | null => {
  const m = JSON.parse(readFileSync(join(WB, id, 'meta.json'), 'utf8')) as { panel?: { nums: [number, number, string, string][] } };
  return m.panel?.nums.find(n => Math.abs(n[1] - 333) <= 3)?.[2] ?? null; // число: y строки Days left на кадре (PANEL_Y этапа 23)
};

describe('Days left оружейной против кадров эталона (wb-* этапа 23)', () => {
  for (const id of ['wb-cycle', 'wb-nowood', 'wb-short']) {
    const meta = join(WB, id, 'meta.json');
    it.skipIf(!existsSync(join(WB, id, 'panel.png')))(id, async () => {
      const save = (JSON.parse(readFileSync(meta, 'utf8')) as { panel: { save: string } }).panel.save;
      const b = readFileSync(join(WB, id, save));
      const state = loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const { params } = await provRes();
      const mods = resolveModules(PLAY_MODULES, REGISTRY);
      createRunner(state, mods, params).stepBy(0); // поля «из selap при загрузке» (EconomyModule.loaded), как Load
      const c0 = await panelCtx(state, { selectedBuilding: ARMOURER });
      const c = { ...c0, params, values: panelValuesFor(mods, params) };
      const f = await sideFrame(c, { open: true, child: 'bld' });
      dump(`wb-${id}-panel`, f);
      const ref = (() => { const x = readFileSync(join(WB, id, 'panel.png')); return decodePng(new Uint8Array(x.buffer, x.byteOffset, x.byteLength)); })();
      const days = bldValueRects(c).find(v => v.name === 'bld.daysLeft');
      expect(days, 'место Days left на панели оружейной').toBeTruthy();
      const r = { x: SIDE_AREA.x + days!.rect.x, y: SIDE_AREA.y + days!.rect.y, w: days!.rect.w, h: days!.rect.h };
      const d = diffArea(f, ref, r);
      const all = diffArea(f, ref, SIDE_AREA);
      const v = c.values['bld.daysLeft']!(c);
      console.log(`${id}: Days left порт ${v}, эталон «${oracleDays(id)}»; поле ${d.total} пикс., остаток ${d.residual}; панель — остаток ${all.residual} ${JSON.stringify(all.box)}`);
      expect(d.total).toBeGreaterThan(0);
      expect(d.residual).toBe(0);
      expect(v === -1 ? '----' : String(v)).toBe(oracleDays(id));
      expect(all.residual).toBe(RESIDUAL_PANEL[id] ?? 0);
    });
  }
});
