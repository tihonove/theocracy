// Этап 16, кусок В2 — досъёмка куска А (критерий 3): панель пирамиды в двух состояниях, которых у куска А не было —
// Ceremony **доступна** (жрец Луны с опытом 1000 внутри, 450 драгоценностей; подсказка — HTLE_GT_Bld_CeremonyB с ценой) и
// **после церемонии** (у племени есть верховный Луны — кнопки Ceremony нет, cVOBldPyramid::vslot6 0x80f0660).
// Кадры эталона — этапа 9 (work/9-magic/ceremony/panel-before.png, panel-after.png; stages/9-magic/out/manifest*.sha256,
// сценарий src/ceremony.py этапа 9): старт start.tsg, щелчок Ceremony (708, 473). Порт: то же сохранение; «после» — команда
// ceremony (кнопка → команда → исполнитель магии в такте, `magic=original`). Сверка — боковая панель целиком (курсор эталона
// в (610, 590) — вне панели).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createRunner, defaultParams, loadGame, resolveModules, type GameState } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, panelCtx, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { provRes } from './lib/province-frames.ts';
import { economyPanelValues } from '../src/app/economy-panels.ts';
import { magicPanelValues } from '../src/app/magic-values.ts';
import { BLD_PANEL, panelAction, type PanelCtx } from '../src/view/panels/index.ts';

const DIR = join(workDir(), '9-magic/ceremony');
const START = join(DIR, 'start.tsg');
const MOON = 714, PROV = 25; // число: High Moon Pyramid №714 в провинции 25 (сценарий этапа 9)
const png = (f: string) => { const b = readFileSync(f); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const PRIEST = 285; // число: лунный жрец №285 (опыт 1000) — scenarios.md этапа 9, «Церемония»
/** start.tsg + то, что эталон сделал до кадра: жрец щелчком и правым щелчком по пирамиде — вошёл (menInside 1, +0xe9 = 714;
 *  result.json этапа 9: building 714). Вход — правило модуля боя (enterBuilding), здесь — как его итог. */
const load = (): GameState => {
  const b = readFileSync(START);
  const s = loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
  const p = s.save.game.realm.provinces.items[PROV]!, bld = p.buildings.find(x => x.index === MOON)!;
  const m = p.men.flatMap(l => [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])]).find(x => x.index === PRIEST)!;
  m.building = MOON;
  bld.workers.push(PRIEST);
  bld.menInside++;
  return s;
};

async function ctx(state: GameState): Promise<PanelCtx> {
  const c0 = await panelCtx(state, { selectedBuilding: MOON });
  const P = c0.params ?? defaultParams();
  return { ...c0, province: PROV, values: { ...economyPanelValues(P), ...magicPanelValues(P) } };
}
const ready = existsSync(START) && existsSync(join(DIR, 'panel-before.png')) && existsSync(join(DIR, 'panel-after.png'));

describe('пирамида: Ceremony доступна и после церемонии — кадры этапа 9', () => {
  it.runIf(ready)('panel-before: Ceremony доступна — 100 %; подсказка — цена (HTLE_GT_Bld_CeremonyB)', async () => {
    const c = await ctx(load());
    const f = await sideFrame(c, { open: true, child: 'bld' });
    dump('v2-ceremony-before', f);
    const d = diffArea(f, png(join(DIR, 'panel-before.png')), SIDE_AREA, []);
    expect(d.residual, JSON.stringify(d.box)).toBe(0);
    const b = BLD_PANEL.elements(c).find(e => e.kind === 'button' && e.id === 'bld-ceremony');
    const help = b && b.kind === 'button' ? b.help?.(c) ?? '' : '';
    expect(help).toBe(c.res.str('HTLE_GT_Bld_CeremonyB').replace('%d', '200')); // число: EGY_DB_FOPAP_ARA (selap) — цена в тексте
  });
  it.runIf(ready)('щелчок Ceremony → команда ceremony → после: кнопки нет — 100 % (panel-after)', async () => {
    const state = load();
    const c0 = await ctx(state);
    const a = panelAction(BLD_PANEL, c0, 'bld-ceremony');
    expect(a?.command).toEqual({ type: 'ceremony', tribe: 0, province: PROV, building: MOON });
    const { params } = await provRes();
    const r = createRunner(state, resolveModules(PLAY_MODULES, REGISTRY), params);
    r.send(a!.command!);
    r.stepBy(0);
    expect(state.save.game.tribes[0]!.jewel).toBe(250); // число: 450 − 200 (result.json этапа 9)
    const c = await ctx(state);
    const f = await sideFrame(c, { open: true, child: 'bld' });
    dump('v2-ceremony-after', f);
    const d = diffArea(f, png(join(DIR, 'panel-after.png')), SIDE_AREA, []);
    // остаток — известное расхождение этапа 9 (stages/9-magic/out/scenarios.md, m-ceremony ❓): DoCeremony 0x81ba2f0 зовёт
    // LeaveBuilding — порт выводит жреца (MIB «0», Sacrifice и emp нет), у эталона жрец остался внутри
    expect(d.residual, JSON.stringify(d.box)).toBe(AFTER_RESIDUAL);
    const p = state.save.game.realm.provinces.items[PROV]!, bld = p.buildings.find(x => x.index === MOON)!;
    expect(bld.workers.includes(PRIEST)).toBe(false);
    const m = p.men.flatMap(l => [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])]).find(x => x.index === PRIEST)!;
    expect(m.isHighPriest).toBe(1);
    m.building = MOON; bld.workers.push(PRIEST); bld.menInside++; // жрец внутри, как у эталона
    const f2 = await sideFrame(await ctx(state), { open: true, child: 'bld' });
    expect(diffArea(f2, png(join(DIR, 'panel-after.png')), SIDE_AREA, []).residual, 'жрец внутри — 100 %').toBe(0);
  });
});
const AFTER_RESIDUAL = 4445; // число: пикс. — блок MIB, Sacrifice, emp (жрец вышел у порта, у эталона — внутри)
