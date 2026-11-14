// Панель группы: блок значков каст cVOManBar (FUN_080cbc40, FUN_080cb910, FUN_080cd200, cVOManIcon 0x80d5ea0) и кнопка
// GROUP / UNGROUP (cVOManPanel::vslot2 0x80c18a0: SelectedMen_CanFormSquad 0x81c4930, FUN_081c4bb0). Кадры — tests/panels-frames
// «men». Таблицы LEADER_CASTE (.data 0x84c7740) и LEADS (FUN_08099190) — src/panel_tables.py.
import { describe, expect, it } from 'vitest';
import { defaultParams, loadGame, menOf, type GameState, type Man } from '../src/core/index.ts';
import { panelFired, panelsIdle } from '../src/app/panels.ts';
import {
  canFormSquad, canUngroup, LEADER_CASTE, LEADS, menPanel, panelRegions, panelUiIdle, selectedCastes, sidePanels, STUB_VALUES, type PanelCtx,
} from '../src/view/panels/index.ts';
import { gameFile } from './lib/data.ts';
import { PROVINCE } from './lib/panel-frames.ts';
import { provRes } from './lib/province-frames.ts';
import { LOCALE_SDB } from '../src/view/index.ts';

const prov = (s: GameState) => s.save.game.realm.provinces.items[PROVINCE]!;
async function ctx(state: GameState, men: number[]): Promise<PanelCtx> {
  const { res, params } = await provRes();
  const c: PanelCtx = { state, province: PROVINCE, tribe: 0, res, values: STUB_VALUES, params: params ?? undefined, ui: { ...panelUiIdle(), selectedMen: men } };
  await res.load([LOCALE_SDB, ...menPanel(defaultParams()).elements(c).flatMap(e => e.kind === 'button' ? [e.img, e.pressedImg] : e.kind === 'image' ? [e.img] : e.kind === 'custom' && e.files ? e.files(c) : [])]);
  return c;
}
const own = (s: GameState): Man[] => menOf(prov(s).men[0]!).filter(m => (m.cur[0] ?? 0) > 0 && m.doing !== 2 && m.doing !== 10);

describe('таблицы', () => {
  it('IS_LEADER_CASTE: 10, 13, 29, 30, 33–37, 39 (globals.combat.tsv); Comm1 ведёт копейщиков, лучников, мечников', () => {
    expect(LEADER_CASTE.flatMap((v, i) => v ? [i] : [])).toEqual([10, 13, 29, 30, 33, 34, 35, 36, 37, 39]);
    expect(LEADS[10]).toEqual(expect.arrayContaining([1, 6, 26]));
    expect(LEADS[30]).toEqual([28]); // погонщик — ламы
  });
});

describe('блок значков и GROUP / UNGROUP', () => {
  it('касты по возрастанию; значок: портрет, «−», число; GROUP — один лидер, которого остальные слушают', async () => {
    const s = loadGame(gameFile('data/campaign/init.dat'));
    const men = own(s);
    const hero = men.find(m => m.caste === 34)!, archers = men.filter(m => m.caste === 6).slice(0, 3), spear = men.filter(m => m.caste === 1).slice(0, 2);
    const sel = [...spear, ...archers, hero];
    expect(selectedCastes(sel)).toEqual([[1, 2], [6, 3], [34, 1]]);
    const c = await ctx(s, sel.map(m => m.index));
    expect(canFormSquad(c, sel, {})).toBe(true);
    const ids = panelRegions(menPanel(defaultParams()), c).map(r => r.id);
    expect(ids).toEqual(expect.arrayContaining(['men-caste-1', 'men-drop-1', 'men-caste-6', 'men-drop-34', 'men-group']));
    // без лидера — нет; два лидера — нет
    expect(canFormSquad(c, [...archers], {})).toBe(false);
    const comm = men.filter(m => m.caste === 10);
    if (comm.length) expect(canFormSquad(c, [hero, comm[0]!, ...archers], {})).toBe(false);
    // лидер ведёт только своих: лама (0x1c) у героя — нельзя
    expect(canFormSquad(c, [hero, { ...archers[0]!, caste: 0x1c, index: 0xfff0 }], {})).toBe(false);
  });
  it('UNGROUP: подчинённый в отряде (не ягуар) или лидер с подчинёнными', async () => {
    const s = loadGame(gameFile('data/campaign/init.dat'));
    const p = prov(s), men = own(s);
    const hero = men.find(m => m.caste === 34)!, a = men.filter(m => m.caste === 6).slice(0, 2);
    p.men[0]!.singles = p.men[0]!.singles.filter(m => !a.includes(m));
    const g = p.men[0]!.groups.find(x => x.leader === hero) ?? (p.men[0]!.groups.push({ leader: hero, members: [] }), p.men[0]!.groups.at(-1)!);
    g.members.push(...a);
    const c = await ctx(s, a.map(m => m.index));
    expect(canFormSquad(c, a, {})).toBe(false);
    expect(canUngroup(c, a)).toBe(true);
    expect(canUngroup(c, [hero])).toBe(true);
    expect(canUngroup(c, [{ ...a[0]!, caste: 2 }])).toBe(false); // число: 2 — ягуар
    expect(panelRegions(menPanel(defaultParams()), c).some(r => r.id === 'men-ungroup')).toBe(true);
  });
  it('щелчок по портрету — снять касту (✅ кадры a5-s6-year only-*); «−» — снять одного (труба 0x10 (каста, 1)); GROUP → menGroup', async () => {
    const s = loadGame(gameFile('data/campaign/init.dat'));
    const men = own(s);
    const hero = men.find(m => m.caste === 34)!, archers = men.filter(m => m.caste === 6).slice(0, 3);
    const sel = [...archers, hero].map(m => m.index);
    const c = await ctx(s, sel);
    const { params } = await provRes();
    const panels = sidePanels(params ?? defaultParams());
    const pn = { ...panelsIdle(true), side: { open: true, child: 'men' as const } };
    expect(panelFired(pn, c, panels, 'men-caste-6').selection).toEqual([hero.index]);
    expect(panelFired(pn, c, panels, 'men-drop-6').selection).toEqual([...archers.slice(1), hero].map(m => m.index));
    expect(panelFired(pn, c, panels, 'men-group').commands).toEqual([{ type: 'menGroup', tribe: 0, province: PROVINCE, men: sel, group: true }]);
  });
});
