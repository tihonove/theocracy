// Этап 24, кусок В2: таблица «ключ подсказки → элемент панели» (GetHelpText = +0x50 объекта; адреса — конструкторы и vslot6
// подпанелей, out/scenarios.md, кусок В2). Состояние — init.dat, провинция 25: постройки игрока разных подпанелей и один раб.
// Сверка с эталоном — tests/help-panels.test.ts (память эталона по сетке точек).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, loadGame, menOf } from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';
import { panelCtx, PROVINCE } from './lib/panel-frames.ts';
import { BLD_PANEL, sidePanels, type Element, type PanelCtx } from '../src/view/panels/index.ts';
import { defaultParams } from '../src/core/index.ts';

const textsOf = (els: readonly Element[], c: PanelCtx): string[] =>
  els.flatMap(e => { const t = e.kind === 'help' ? e.text(c) : e.kind === 'button' && e.help ? e.help(c) : null; return t === null ? [] : [t]; });

describe('подсказки элементов панелей (ключи +0x50)', () => {
  const st = loadGame(gameFile('data/campaign/init.dat'));
  const p = st.save.game.realm.provinces.items[PROVINCE]!;
  const own = (t: string) => p.buildings.find(b => b.tribe === 0 && b.type === BUILDING_TYPES.indexOf(t))!;
  const HEAD = ['bldstat_worker', 'bldstat_slave', 'bldstat_transporter', 'bldstat_max']; // cVOBuildingInfo 0x80c2650
  const MIB = (k: string) => [k, 'HTLE_GT_Bld_SubType', 'HTLE_GT_Bld_AddType', 'HTLE_GT_Bld_SubType', 'HTLE_GT_Bld_AddType']; // +0x460, cVOBldMIB 0x80e0b00 (две касты)
  const CASES: [string, string[]][] = [
    // cVOBldProducer 0x80e4570 / vslot6 0x80e49f0
    ['Farm1', [...HEAD, ...MIB('HTLE_ImportantMans'), 'HTLE_Ennyikajavaneghonapra', 'HTLE_Ennyikajavanahazban', 'HTLE_GT_Bld_DemB']],
    // cVOBldStore 0x80e66f0 / vslot6 0x80e7e80
    ['Mstore', ['HTLE_CorninBuilding', 'HTLE_CorninBuilding', 'HTLE_MeatinBuilding', 'HTLE_MeatinBuilding', 'HTLE_WoodinBuilding', 'HTLE_WoodinBuilding',
      'HTLE_StoneinBuilding', 'HTLE_StoneinBuilding', 'HTLE_GoldinBuilding', 'HTLE_GoldinBuilding', 'HTLE_JadeinBuilding', 'HTLE_JadeinBuilding', 'HTLE_SumofResources', 'HTLE_GT_Bld_DemB']],
    // cVOBldSchool 0x80eb370 / vslot6 0x80ec5f0
    ['Barrack1', ['bldstat_slave', 'bldstat_max', 'HTLE_GT_Bld_MIB', 'HTLE_GT_Bld_SubType', 'HTLE_GT_Bld_AddType', 'HTLE_SchoolManPic', 'HTLE_DaysLeft', 'HTLE_GT_Bld_DemB']],
    // cVOBldPalace 0x80ecb10 / vslot6 0x80ed640
    ['Bossbld', ['bldstat_slave', 'bldstat_max', 'HTLE_GT_Bld_MIB', 'HTLE_GT_Bld_SubType', 'HTLE_GT_Bld_AddType', 'HTLE_GT_Bld_SchoolManPic', 'HTLE_GT_Bld_DaysLeft',
      'HTLE_GT_Bld_GovB_JewN', 'HTLE_GT_Bld_EduPullDown', 'HTLE_GT_Bld_EduPullDown', 'HTLE_GT_Bld_DemB']],
  ];
  for (const [type, want] of CASES) {
    it(`${type}: ${want.length} подсказок`, async () => {
      const c = await panelCtx(st, { selectedBuilding: own(type).index });
      c.params = defaultParams();
      const exp = want.map(k => (k === 'HTLE_GT_Bld_GovB_JewN' ? c.res.str(k).replace('%d', String(c.params!.EGY_DB_GOVERNOR_ARA)) : c.res.str(k))); // sprintf цены (0x80ed640)
      expect(textsOf(BLD_PANEL.elements(c), c)).toEqual(exp);
    });
  }

  it('один человек: cVOManValue «подпись: значение/максимум» (0x80c56e0), promote/demote «this man» (FUN_080c7c50)', async () => {
    const slave = menOf(p.men[0]!).find(m => m.caste === 25 && (m.cur[0] ?? 0) > 0)!; // число: каста раба
    const c = await panelCtx(st, { selectedMen: [slave.index] });
    const men = sidePanels(defaultParams()).men;
    const t = men.elements(c).flatMap(e => (e.kind === 'help' ? [e.text(c)] : e.kind === 'button' && e.help ? [e.help(c)] : []));
    expect(t).toContain(`${c.res.str('manpanel_manvalue_hp_full')}: ${slave.cur[0]}/${slave.max[0]}`);
    expect(t).toContain('Promote this man');
    expect(t).toContain('Demote this man');
  });
});
