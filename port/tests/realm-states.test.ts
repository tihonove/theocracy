// Этап 10, кусок К4 (критерий 4): состояния каталога Realm (port/states/built/realm.ts — не меньше 10, собраны командами
// модуля Realm и правками полей) и виды лаборатории на них: карта с отрядами (realm), таблицы (realm-units), Diplomacy,
// Province Info из Realm, окно выхода (Emulate/Escape) — на заглушках остальных модулей и с настоящим Realm.
import { describe, expect, it } from 'vitest';
import { stateLabFrame } from '../src/app/lab-views.ts';
import { realmPanelLabFrame } from '../src/app/panels/realm-lab.ts';
import { windowLabFrame } from '../src/app/panels/windows-lab.ts';
import { realmTablesHtml, realmUnitsView } from '../src/app/realm-lab.ts';
import { loadGame, menOf, resolveModules, saveGame, type GameState } from '../src/core/index.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { CMD, F, unitCross } from '../src/realm/index.ts';
import { BUILT_STATES, type BuildEnv } from '../states/built/index.ts';
import { REALM_STATES } from '../states/built/realm.ts';
import { gameFile } from './lib/data.ts';
import { runDays, selap } from './lib/realm.ts';

const files = diskFiles();
const init = () => loadGame(gameFile('data/campaign/init.dat'));
const env: BuildEnv = { params: selap(), modules: resolveModules('economy=original', REGISTRY), realm: resolveModules('economy=original,realm=original', REGISTRY) };
const built = (id: string): GameState => REALM_STATES.find(b => b.id === id)!.build(init(), env);

describe('состояния каталога Realm', () => {
  it('не меньше 10, в общем каталоге; каждое проходит saveGame → loadGame', () => {
    expect(REALM_STATES.length).toBeGreaterThanOrEqual(10);
    for (const b of REALM_STATES) {
      expect(BUILT_STATES).toContain(b);
      const s = b.build(init(), env);
      const back = loadGame(saveGame(s));
      expect(back.save.game.realm.realmUnits.items.length, b.id).toBe(s.save.game.realm.realmUnits.items.length);
    }
  });
  it('собранные командами без BuildEnv.realm — понятная ошибка', () => {
    expect(() => REALM_STATES.find(b => b.id === 'realm-march')!.build(init(), { ...env, realm: undefined })).toThrow(/BuildEnv\.realm/);
  });
  it('realm-march: отряд игрока на дороге 43, позиция 10; realm-caravan: груз дерева и пайки; голодный — сытость 0', () => {
    const m = built('realm-march'), r = m.save.game.realm;
    expect(r.roads.items[43].units.items).toEqual([{ unit: 0, point: [10, 1] }]);
    const c = built('realm-caravan-cargo'), u = c.save.game.realm.realmUnits.items[0];
    expect(u.cmds.items.map(x => x.cls)).toEqual([CMD.trade, CMD.trade, CMD.last]);
    expect(u.fields[F.capacity]).toBe(10 * selap().LAMA_LOAD);
    expect(u.unkA4.some(x => x !== 0)).toBe(true);
    const h = built('realm-caravan-hungry');
    expect(menOf(h.save.game.realm.realmUnits.items[0].men).every(x => x.food === 0)).toBe(true);
  });
  it('realm-ai-army: через 30 суток армия у города 25 и входит (Realm_AttackPlayerProvince → шов ИИ aiArmyToUnit)', () => {
    const s = built('realm-ai-army'), r = s.save.game.realm;
    runDays(s, 30);
    expect(unitCross(r.realmUnits.items[0])).toBe(r.provinces.items[25].town);
    const ev = runDays(s, 1);
    expect(ev.some(e => e.type === 'unhandled' && e.command.type === 'aiArmyToUnit')).toBe(true);
    expect(r.provinces.items[25].underAttack).toBe(1);
  });
  it('realm-ally-10y: следующие сутки — провинция Axocopan становится своей', () => {
    const s = built('realm-ally-10y'), P = s.save.game.realm.provinces.items;
    const n = P.filter(p => p.owner === 0).length;
    const ev = runDays(s, 1);
    expect(P.filter(p => p.owner === 0).length).toBe(n + 1);
    expect(ev.some(e => e.type === 'annexed')).toBe(true);
  });
  it('realm-after-emulate: провинция 31 у победителя, одна сторона без бойцов', () => {
    const s = built('realm-after-emulate'), p = s.save.game.realm.provinces.items[31];
    expect([0, 1]).toContain(p.owner);
    expect(p.men[p.owner === 0 ? 1 : 0].singles.filter(m => m.cur[0] > 0).length).toBe(0);
  });
});

describe('виды лаборатории на состояниях Realm', () => {
  it('realm-units — в реестре; таблицы отрядов, дорог, стоянок, отношений', () => {
    expect(findView('realm-units')).toBe(realmUnitsView);
    const html = realmTablesHtml(built('realm-caravan-cargo'));
    for (const id of ['realm-units', 'realm-roads', 'realm-relations']) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('*Trade');
    const el = { innerHTML: '' } as HTMLElement;
    realmUnitsView.render(el, { state: built('realm-march') } as never);
    expect(el.innerHTML).toContain('GoTown');
  });
  it('карта Realm рисует отряд на дороге (realm-march ≠ новая партия), Diplomacy, Info, окно выхода — кадры считаются', async () => {
    const a = Uint16Array.from((await stateLabFrame(files, 'realm', built('realm-march'))).px); // кадр — общий буфер: копия сразу
    const m = built('realm-march');
    m.save.game.realm.realmUnits.items = []; m.save.game.realm.roads.items[43].units.items = [];
    const b = Uint16Array.from((await stateLabFrame(files, 'realm', m)).px);
    expect(a).not.toEqual(b); // разница — только точка отряда
    const dip = await realmPanelLabFrame(files, 'realm-diplomacy', built('realm-dip-war'), { sel: 1, dialog: 'requestPeace', jewels: 840 });
    expect(dip.width).toBe(800);
    const info = await realmPanelLabFrame(files, 'realm-info', built('realm-battle-10x10'), { open: 1, prov: 25 });
    expect(info.height).toBe(600);
    const exit = await windowLabFrame(files, 'win-exit-prov', built('realm-battle-10x10'), { prov: 31 } as never);
    expect(exit.width).toBe(800);
  });
});
