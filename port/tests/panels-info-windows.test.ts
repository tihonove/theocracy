// Province Info — окна построителя FUN_0807b7e0 (province/info-windows.ts): таблицы и расчёты из кода вида (cJob::GetResource
// 0x80b8830, cJob::GetWorker 0x80b88a0, cJob::IsBuildingForJob 0x80b8900, FUN_08085480, FUN_080812b0/FUN_08081310,
// Province_HasGovernor, FUN_0807b7e0 стр. 3570–3700 и 3820–3925, FoodWindow_RecalcBalance 0x808a560) и команды кнопок
// (критерий 11). Кадры трёх состояний — tests/panels-frames.test.ts (info, info-button).
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, storedInStores, type GameEvent, type GameState, type Man } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { INFO_HOTKEY } from '../src/app/panels.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import {
  buildingForJob, education, eaters, EDU_CASTES, healthPercents, infoValueRects, infoWindows, JOB_RESOURCE, JOB_WORKER, jobRow,
  infoFiles, panelRegions, panelUiIdle, provinceHasGovernor, STUB_VALUES, VALUE_BOX, INFO_PANEL, type PanelCtx,
} from '../src/view/panels/index.ts';
import { gameFile } from './lib/data.ts';
import { LOCALE_SDB } from '../src/view/index.ts';
import { PROVINCE } from './lib/panel-frames.ts';
import { provRes } from './lib/province-frames.ts';

const init = (): GameState => loadGame(gameFile('data/campaign/init.dat'));
const prov = (s: GameState) => s.save.game.realm.provinces.items[PROVINCE]!;
async function ctx(state: GameState): Promise<PanelCtx> {
  const { res, params } = await provRes();
  await res.load([LOCALE_SDB, ...infoFiles()]);
  return { state, province: PROVINCE, tribe: 0, res, values: STUB_VALUES, params: params ?? undefined, ui: panelUiIdle() };
}
const clone = (m: Man, patch: Partial<Man>): Man => ({ ...structuredClone(m), ...patch });

describe('таблицы из кода', () => {
  it('cJob::GetResource / GetWorker; строки обучения FUN_08081310', () => {
    expect(JOB_RESOURCE).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 7]);
    expect(JOB_WORKER).toEqual([0xf, 0xf, 0x13, 0x14, 0x14, 0x14, 0xe, 8, 0x2a]);
    expect(EDU_CASTES).toEqual([0xf, 0x13, 0x14, 8, 0xe, 0x1a, 1, 6]);
  });
});

describe('числа окон из состояния', () => {
  it('здоровье: мирные/войско по vtable+0xbc, % = Σ HP · 100 / max(Σ максимумов, Σ HP)', () => {
    const s = init(), p = prov(s);
    const [v, a] = healthPercents(p);
    expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(100);
    expect(a).toBeGreaterThan(0);
    // все мирные ранены вдвое — полоса мирных ≈ половина
    for (const m of [...p.men[p.owner]!.singles, ...p.men[p.owner]!.groups.flatMap(g => [g.leader, ...g.members])]) if ([0x19, 0xf, 0x8].includes(m.caste)) { m.cur[0] = 1; m.max[0] = 2; }
    expect(healthPercents(p)[0]).toBeLessThan(v);
  });
  it('IsBuildingForJob: стройка — только строящиеся; шахта без запаса — нет; безработные — ни одна', () => {
    const p = prov(init());
    const b = p.buildings[0]!;
    expect(buildingForJob(8, b)).toBe(false);
    expect(buildingForJob(7, { ...b, underConstruction: 1 })).toBe(true);
    expect(buildingForJob(7, { ...b, underConstruction: 0 })).toBe(false);
    const quarry = { ...b, type: 3, underConstruction: 0, unkB9: 0, deposit: 0 }; // число: тип 3 Quarry (шахта камня)
    expect(buildingForJob(3, quarry)).toBe(false);
    expect(buildingForJob(3, { ...quarry, deposit: 10 })).toBe(true);
  });
  it('Slaves/Workers без наместника: рабы и мастера работы по постройке; безработные рабы — строка 8', async () => {
    const s = init(), p = prov(s), c = await ctx(s);
    const idle = jobRow(c, p, 8).slaves;
    const farm = p.buildings.find(b => b.type === 0 && !b.underConstruction); // число: тип 0 Farm1
    const slave = p.men[p.owner]!.singles.find(m => m.caste === 0x19)!;
    if (farm) {
      const before = jobRow(c, p, 0);
      slave.workBuilding = farm.index;
      expect(jobRow(c, p, 0).slaves).toBe(before.slaves + 1);
      expect(jobRow(c, p, 8).slaves).toBe(idle - 1);
    } else {
      expect(idle).toBeGreaterThan(0);
    }
  });
  it('наместник: Province_HasGovernor; с governorOn — числа из полей работы; обучение — eduQuota, доступно при школе', async () => {
    const s = init(), p = prov(s), c = await ctx(s);
    expect(provinceHasGovernor(p)).toBe(false);
    expect(infoWindows(c).some(e => e.kind === 'button' && e.id === 'info-governor')).toBe(false);
    const any = p.men[p.owner]!.singles[0]!;
    p.men[p.owner]!.singles.push(clone(any, { caste: 7, index: 0xfff0 })); // число: каста Governor, свободный номер
    expect(provinceHasGovernor(p)).toBe(p.buildings.some(b => b.type === 0x26));
    expect(infoWindows(c).some(e => e.kind === 'button' && e.id === 'info-governor')).toBe(true);
    p.governorOn = 1;
    p.jobs = [{ type: 2, value: 0, flag: false, unk10: 1, unk14: 3, unk18: 7 }];
    expect(jobRow(c, p, 2)).toMatchObject({ slaves: 7, workers: 3 });
    const palace = p.buildings.find(b => b.type === 0x26)!;
    palace.upgraded = 1;
    p.eduQuota[0xf] = 4;
    const school = { ...structuredClone(palace), index: 0xfff1, school: { learnTimer: 0, educatedCaste: 0xf, educateCount: 0 } };
    p.buildings.push(school);
    expect(education(p)[0]).toEqual({ value: 4, enabled: true });
    expect(education(p)[1]!.enabled).toBe(false);
  });
  it('еда: строка видна при едоках (люди / ламы 0x1c / ягуары 2); поля чисел правил — места этапа 7', async () => {
    const s = init(), p = prov(s), c = await ctx(s);
    const n = eaters(p);
    expect(n[0]).toBeGreaterThan(0);
    const names = infoValueRects(c).map(v => v.name);
    expect(names).toContain('info.birthsPerYear');
    expect(names.filter(x => x.startsWith('info.monthly.'))).toHaveLength(7);
    expect(names.filter(x => x.startsWith('info.food.'))).toHaveLength(n.filter(Boolean).length);
  });
  it('место числа: источник есть — число рисуется (Births per year)', async () => {
    const s = init(), c = await ctx(s);
    const { createFrame } = await import('../src/view/index.ts');
    const { paintPanel } = await import('../src/view/panels/index.ts');
    const r = infoValueRects(c).find(v => v.name === 'info.birthsPerYear')!.rect;
    const lit = (cc: PanelCtx) => { const f = createFrame(); paintPanel(f, INFO_PANEL, cc); let n = 0; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) n += f.px[y * f.width + x]!; return n; };
    expect(lit({ ...c, values: { 'info.birthsPerYear': () => 7 } })).not.toBe(lit(c));
    // полоса еды: v ≥ 1 — зелёная, v < 1 — красная (cVOFoodLine::Paint)
    const fr = infoValueRects(c).find(v => v.name === 'info.food.people')!.rect;
    const at = (v: number) => { const f = createFrame(); paintPanel(f, INFO_PANEL, { ...c, values: { 'info.food.people': () => v } }); return f.px[(fr.y + 1) * f.width + fr.x + 2]; };
    expect(at(1.5)).not.toBe(at(0.5));
  });
});

// ---------------------------------------------------------------- команды (критерий 11)
const files = diskFiles();
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: { x: number; y: number }) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
}
const unhandled = (app: AppSession, type: string) => app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled' && e.command.type === type);

describe('кнопки окон Province Info → команды-заготовки', () => {
  it('Trash +/− меняют только окно (пределы 0…Stored); при закрытии — trashResource (этап 16, В2: FUN_080853f0); на заглушке партия не меняется', async () => {
    const app = await AppSession.open(files);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // Enter — Ok заставки
    await app.settled(); app.tick(0);
    app.input({ kind: 'key', code: INFO_HOTKEY, qualifier: 0 }); app.tick(0);
    expect(app.shell.prov!.panels!.info).toBe(true);
    const before = saveGame(app.game!.state);
    const regs = panelRegions(INFO_PANEL, app.panelCtx()!);
    const plus = regs.find(r => r.id === 'info-trash-2-plus')!, minus = regs.find(r => r.id === 'info-trash-2-minus')!;
    expect(plus.rect.w).toBeGreaterThan(0);
    expect(minus.rect.y - plus.rect.y).toBe(VALUE_BOX.minusY - VALUE_BOX.plusY);
    const stored = storedInStores(app.game!.state.save.game.realm.provinces.items[PROVINCE]!)[2]!; // число: дерево — ресурс строки 2
    click(app, center(minus.rect)); // ниже 0 — нет (cVOValueBox +0x2c8)
    for (let i = 0; i < stored + 2; i++) click(app, center(plus.rect)); // выше Stored — нет (+0x2cc = Stored, FUN_08082a80)
    click(app, center(minus.rect));
    app.tick(100_000);
    expect(app.shell.prov!.panels!.trash?.[2]).toBe(Math.max(0, stored - 1));
    expect(unhandled(app, 'trashResource')).toEqual([]); // щелчки — только окно
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // Enter — OK: закрыть
    expect(app.shell.prov!.panels!.info).toBe(false);
    expect(app.shell.prov!.panels!.trash ?? null).toBeNull();
    app.tick(100_000);
    expect(unhandled(app, 'trashResource').map(e => e.command)).toEqual(stored > 1
      ? [{ type: 'trashResource', tribe: 0, province: PROVINCE, resource: 2, amount: stored - 1 }] : []);
    // обучение без наместника недоступно — кнопок нет
    expect(regs.some(r => r.id.startsWith('info-edu-'))).toBe(false);
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
});
