// Этап 15, критерий 3: числа экономики на панелях против кадров эталона. Те же кадры, что у этапа 14
// (work/14-panels/frames: подпанели построек bld-*, Province Info panels-*), но модуль экономики настоящий
// (economy=original): места чисел (bldValueRects / infoValueRects) рисует связка app/economy-panels.ts — маски с них сняты.
// Маски остаются только у мест без источника в экономике (info.food.* — FoodWindow_RecalcBalance нет; todo:* пирамиды) и у
// того, что не панель (бегущая строка полосы, курсор). Остаток — записанное число с объяснением (out/scenarios.md этапа 15).
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { decodePng } from '@loaders/node/pngread.ts';
import { createRunner, loadGame, resolveModules, type GameState, type Params } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelValuesFor, ECONOMY_PLACES } from '../src/app/economy-panels.ts';
import { bldValueRects, infoValueRects, BUILDING_TYPES_OF, type PanelCtx } from '../src/view/panels/index.ts';
import type { Rect } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { BLD_SETS, bldSetReady, type BldTarget } from './lib/bld-sets.ts';
import { PANEL_SETS, setScreen } from './lib/panel-cases.ts';
import { diffArea, dump, infoFrame, panelCtx, panelFrame, PROVINCE, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { loadSave, provRes } from './lib/province-frames.ts';
import { ECON_SETS } from './lib/economy-panel-sets.ts';

const FRAMES = join(workDir(), '14-panels/frames');
const TARGETS_BLD = join(workDir(), '14-panels/targets-bld.json');
const TARGETS = join(workDir(), '14-panels/targets.json');
const json = <T>(p: string): T | null => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) as T : null);

const ECON = new Set<string>(ECONOMY_PLACES);
/** Модули партии /play.html (экономика настоящая); runner — поля «из selap при загрузке» (EconomyModule.loaded), как Load. */
async function econ(state: GameState, over?: Partial<Params>): Promise<{ params: Params; send: (c: Parameters<ReturnType<typeof createRunner>['send']>[0]) => void }> {
  const { params: base } = await provRes();
  const params = over ? { ...base, ...over } as Params : base;
  const r = createRunner(state, resolveModules(PLAY_MODULES, REGISTRY), params);
  return { params, send: c => { r.send(c); r.stepBy(0); } };
}
/** Контекст панели с числами экономики; params — те же, с которыми шёл эталон (selap.txt; у e7-selap — изменённый). */
async function econCtx(state: GameState, ui: Parameters<typeof panelCtx>[1], params?: Params): Promise<PanelCtx> {
  const c = await panelCtx(state, ui);
  const p = params ?? (await provRes()).params;
  return { ...c, params: p, values: panelValuesFor(resolveModules(PLAY_MODULES, REGISTRY), p) };
}
/** Числа мест экономики, которые панель показала (для отчёта): имя → значение. */
const shownValues = (c: PanelCtx, names: string[]) => Object.fromEntries(names.filter(n => ECON.has(n)).map(n => [n, c.values[n as keyof typeof c.values]?.(c) ?? null]));

/** Остатки (пикс.) по кадру; нет записи — 0. */
export const RESIDUAL_ECON: Readonly<Record<string, number>> = { // число: записанные остатки (out/scenarios.md этапа 15)
  // стройка лесопилки: MIB «4(8)» у эталона, «8» у порта — кто внутри (+0x94) — люди выходят в первую секунду провинции
  // (как у этапа 14, RESIDUAL_BLD); число экономики Finish in (140 / 137) совпало
  'bld-s1-orders/bld-629': 155,
  'bld-s2-days/bld-629': 155, // у этапа 14 (заглушка, полосы готовности нет) — 158
  // наборы этапа 15 (вехи этапа 7 с работой): числа экономики совпали (Monthly, In province stores, Finish in, Need, Days left,
  // склад, ювелирка); остаток — только блок MIB и счётчики шапки «кто внутри»: эталон при входе в провинцию сразу выпускает
  // носильщиков (Building_DispatchCarriers, *_TRANSPORT_PERCENT 50 %: из 8 рабов 4 внутри, 4 несут), порт рисует файл
  // (внутри 6…8). Назначено m — совпало
  'econ-build-t1/bld-464': 128, 'econ-build-t1/bld-474': 119, 'econ-build-t1/bld-629': 145, 'econ-build-t1/bld-714': 128,
  'econ-jewel-t2/bld-464': 145, 'econ-quarry-t2/bld-476': 155,
  // оружейная (Hall of Wonders): «Next Wonderbow … Days left» у эталона «----»; цикла Wonderbow в экономике нет (formulas.md E10
  // «вне», этап 8) — место bld.daysLeft у не-школы пустое
  'bld-a4-s6/bld-921': 24,
  'bld-a4-s3/bld-921': 24,
  // «Stored» Province Info: вид этапа 14 берёт provinceStock (постройки + груз), оригинал — запас готовых складов (storedInStores ✅);
  // e7-full: дерево 1130 / порт 1230 (100 в лесопилке), e7-lama: кукуруза 310 / 330, 291 / 311 (груз ламы 20) — «Входящие» этапа 14
  'e7-full/info-t1': 44, 'e7-full/info-t2': 44, 'e7-full/info-t3': 44, 'e7-full/info-t4': 44,
  'e7-lama/info-t1': 43, 'e7-lama/info-t2': 43, 'e7-lama/info-t3': 87,
};

const report: Record<string, unknown> = {};

const FRAMES15 = join(workDir(), '15-economy-panels/frames');
const TARGETS15 = join(workDir(), '15-economy-panels/targets.json');
const png = (p: string) => { const b = readFileSync(p); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };

/** Наборы панелей построек: этапа 14 (сохранения без работы: Monthly 0, Days left «----») и свои (вехи этапа 7 с идущей
 *  экономикой, src/frames_economy.py этапа 15). */
const BLD_CASES = (): { set: string; save: string; dir: string; blds: BldTarget[] }[] => {
  const t14 = json<Record<string, { blds: BldTarget[] }>>(TARGETS_BLD) ?? {};
  const t15 = json<Record<string, { blds: BldTarget[] }>>(TARGETS15) ?? {};
  return [
    ...BLD_SETS.filter(bldSetReady).map(s => ({ set: s.id, save: s.save, dir: join(FRAMES, s.id), blds: t14[s.id]?.blds ?? [] })),
    ...ECON_SETS.filter(bldSetReady).map(s => ({ set: s.id, save: s.save, dir: join(FRAMES15, s.id), blds: t15[s.id]?.blds ?? [] })),
  ];
};

describe('панель постройки с числами экономики против кадров эталона', () => {
  for (const { set, save, dir, blds } of BLD_CASES()) {
    for (const b of blds) {
      const key = `${set}/bld-${b.index}`;
      it.skipIf(!existsSync(join(dir, `bld-${b.index}.png`)))(`${key} (${BUILDING_TYPES_OF(b.type)})`, async () => {
        const state = loadSave(save);
        await econ(state);
        const c = await econCtx(state, { selectedBuilding: b.index });
        const f = await sideFrame(c, { open: true, child: 'bld' });
        dump(`econ-${set}-bld-${b.index}`, f);
        const fields = bldValueRects(c);
        const masks = fields.filter(v => !ECON.has(v.name)).map(v => ({ x: SIDE_AREA.x + v.rect.x, y: SIDE_AREA.y + v.rect.y, w: v.rect.w, h: v.rect.h }));
        const d = diffArea(f, png(join(dir, `bld-${b.index}.png`)), SIDE_AREA, masks);
        const vals = shownValues(c, fields.map(v => v.name));
        report[key] = { residual: d.residual, box: d.box, vals };
        console.log(`${key} ${BUILDING_TYPES_OF(b.type)}: остаток ${d.residual} ${JSON.stringify(d.box)} ${JSON.stringify(vals)}`);
        expect(d.residual).toBe(RESIDUAL_ECON[key] ?? 0);
        // остаток «кто внутри» — только в шапке и блоке MIB (счётчики людей, «n(m)»), не в полях чисел экономики
        if (d.box && b.type !== ARMOURER) expect(within(d.box, MIB_ZONE), JSON.stringify(d.box)).toBe(true);
      });
    }
  }
});
const ARMOURER = 6; // число: тип Armourer (Hall of Wonders) — остаток в поле Days left
/** Счётчики шапки (раб внутри, носильщики) и подписи MIB «n(m)»: x 701…747, y 143…283 экрана. */
const MIB_ZONE: Rect = { x: 700, y: 140, w: 50, h: 146 }; // число: область счётчиков cVOBuildingInfo и cVOBldMIB на кадрах
const within = (a: Rect, z: Rect) => a.x >= z.x && a.y >= z.y && a.x + a.w <= z.x + z.w && a.y + a.h <= z.y + z.h;

const BAR: Rect = { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 }; // число: бегущая строка полосы (как panels-frames.test.ts)
const CURSOR: Rect = { x: 700 - 16, y: 590 - 16, w: 64, h: 32 }; // число: курсор на нижней полосе
/** Полосы еды Province Info целиком (cVOFoodWindow3 (0x226, 0x115), строки 0x1e/0x3c/0x5a, высота 0x19; полоса — x + 0x14):
 *  места info.food.* без источника в экономике (FoodWindow_RecalcBalance нет, assumptions.md); маска этапа 14 (infoValueRects)
 *  на кадрах этапа 7 захватывает полосу не целиком (красная полоса голода у эталона — на строку ниже поля маски). */
const FOOD_LINES: Rect[] = [0x1e, 0x3c, 0x5a].map(ry => ({ x: 0x226 + 0x14, y: 0x115 + ry, w: 0x60 + 4, h: 0x19 })); // число: cVOFoodWindow3, cVOFoodEntry, cVOFoodLine
const CURSOR7: Rect = { x: 0, y: 290, w: 64, h: 48 }; // число: курсор кадров этапа 7 — левый край у (25, 310) (не панель)

describe('Province Info и дворец с числами экономики против кадров эталона', () => {
  const tg = json<Record<string, { bld: { index: number } | null }>>(TARGETS) ?? {};
  for (const set of PANEL_SETS) {
    for (const frame of ['info', 'info-button']) {
      const key = `${set.id}/${frame}`;
      it.skipIf(!existsSync(join(FRAMES, set.id, `${frame}.png`)))(key, async () => {
        const { state } = await setScreen(set);
        const e = await econ(state);
        e.send({ type: 'provinceInfo', tribe: 0, province: PROVINCE }); // открытие Info — «догон» провинции (FUN_0807b7e0)
        const c = await econCtx(state, {});
        const f = infoFrame(c);
        dump(`econ-${set.id}-${frame}`, f);
        const fields = infoValueRects(c);
        const masks = [...fields.filter(v => !ECON.has(v.name)).map(v => v.rect), BAR, CURSOR];
        const d = diffArea(f, panelFrame(set.id, frame), { x: 0, y: 0, w: 800, h: 600 }, masks);
        const vals = shownValues(c, fields.map(v => v.name));
        report[key] = { residual: d.residual, box: d.box, vals };
        console.log(`${key}: остаток ${d.residual} ${JSON.stringify(d.box)} ${JSON.stringify(vals)}`);
        expect(d.residual).toBe(RESIDUAL_ECON[key] ?? 0);
      });
    }
    const key = `${set.id}/bld`;
    it.skipIf(!existsSync(join(FRAMES, set.id, 'bld.png')))(key, async () => {
      const { state } = await setScreen(set);
      await econ(state);
      const c = await econCtx(state, { selectedBuilding: tg[set.id]!.bld!.index });
      const f = await sideFrame(c, { open: true, child: 'bld' });
      dump(`econ-${set.id}-bld`, f);
      const d = diffArea(f, panelFrame(set.id, 'bld'), SIDE_AREA, []);
      const vals = shownValues(c, bldValueRects(c).map(v => v.name));
      report[key] = { residual: d.residual, box: d.box, vals };
      console.log(`${key}: остаток ${d.residual} ${JSON.stringify(d.box)} ${JSON.stringify(vals)}`);
      expect(d.residual).toBe(RESIDUAL_ECON[key] ?? 0);
    });
  }
});

// Province Info эталона этапа 7 (work/7-economy/scenarios/<id>/info-<k>.png, манифест stages/7-economy/out/manifest-scenarios.sha256):
// эталон грузит сохранение «до», делает действия, уходит в Realm, открывает Province Info (кадр info-<k>) и сохраняет <k>.tsg;
// info-before — Info сразу после Load сохранения «до» (before.tsg). Порт: то же сохранение + команда provinceInfo («догон»
// при открытии Info, FUN_0807b7e0) → окно Info. У этих состояний выработка идёт (Monthly ≠ 0), склады и люди — разные.
const SCEN = join(workDir(), '7-economy/scenarios');
const infoCases = (): { id: string; k: string; save: string }[] => {
  if (!existsSync(SCEN)) return [];
  const out: { id: string; k: string; save: string }[] = [];
  for (const id of readdirSync(SCEN).filter(d => d.startsWith('e7-')).sort())
    for (const png of readdirSync(join(SCEN, id)).filter(f => /^info-.*\.png$/.test(f)).sort()) {
      const k = png.slice(5, -4), save = join(SCEN, id, `${k}.tsg`);
      if (existsSync(save)) out.push({ id, k, save });
    }
  return out;
};

describe('Province Info с числами экономики против кадров эталона этапа 7', () => {
  for (const { id, k, save } of infoCases()) {
    const key = `${id}/info-${k}`;
    it(key, async () => {
      const b = readFileSync(save);
      const state = loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const meta = JSON.parse(readFileSync(join(SCEN, id, 'meta.json'), 'utf8')) as { selap?: Partial<Params> | null };
      const e = await econ(state, meta.selap ?? undefined); // e7-selap: эталон шёл с изменённым selap.txt (meta.selap)
      e.send({ type: 'provinceInfo', tribe: 0, province: PROVINCE });
      const c = await econCtx(state, {}, e.params);
      const f = infoFrame(c);
      dump(`econ-${id}-info-${k}`, f);
      const fields = infoValueRects(c);
      const masks = [...fields.filter(v => !ECON.has(v.name)).map(v => v.rect), ...FOOD_LINES, BAR, CURSOR7];
      const d = diffArea(f, png(join(SCEN, id, `info-${k}.png`)), { x: 0, y: 0, w: 800, h: 600 }, masks);
      const vals = shownValues(c, fields.map(v => v.name));
      report[key] = { residual: d.residual, box: d.box, vals };
      console.log(`${key}: остаток ${d.residual} ${JSON.stringify(d.box)} ${JSON.stringify(vals)}`);
      expect(d.residual).toBe(RESIDUAL_ECON[key] ?? 0);
    });
  }
  it('отчёт', async () => {
    if (process.env.THEO_ECON_REPORT) (await import('node:fs')).writeFileSync(process.env.THEO_ECON_REPORT, JSON.stringify(report, null, 1));
  });
});

// Манифест жирного этапа 15 (stages/15-economy-panels/out/manifest-frames.sha256): кадры и точки на месте и с тем sha256.
// Пересоздать: python3 -I stages/15-economy-panels/src/frames_economy.py shoot && … manifest (эталон под блокировкой этапа 0).
describe('manifest-frames.sha256 этапа 15', () => {
  const man = join(fileURLToPath(new URL('../../stages/15-economy-panels/out/manifest-frames.sha256', import.meta.url)));
  const rows = existsSync(man) ? readFileSync(man, 'utf8').trim().split('\n').map(l => l.split(/\s+/)) : [];
  it('кадры наборов и targets.json — под манифестом', () => {
    for (const s of ECON_SETS) for (const b of ECON_SETS.find(x => x.id === s.id)!.blds)
      expect(rows.some(([, p]) => p === `15-economy-panels/frames/${s.id}/bld-${b}.png`), `${s.id}/bld-${b}`).toBe(true);
    expect(rows.some(([, p]) => p === '15-economy-panels/targets.json')).toBe(true);
  });
  it.skipIf(!existsSync(FRAMES15))('файлы на месте, sha256 совпадает', () => {
    for (const [h, p] of rows) expect(createHash('sha256').update(readFileSync(join(workDir(), p!))).digest('hex'), p).toBe(h);
  });
});
