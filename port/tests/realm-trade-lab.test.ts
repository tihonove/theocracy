// Этап 16, кусок Б: состояния каталога торговли (states/built/trade.ts — собраны командами Realm) и виды лаборатории
// realm-unitreq, realm-unitcmd, realm-trade (pinfo, price) — кадр в node на заглушках модулей; список и окно приказа на
// собранном C0-подобном состоянии против кадров эталона (набор trade-c0: list4, cmd-T-31).
import { describe, expect, it } from 'vitest';
import { realmPanelLabFrame, realmPanelLabState, REALM_PANEL_LAB_VIEWS } from '../src/app/panels/realm-lab.ts';
import { unitOrderCheck } from '../src/app/panels/realm-orders.ts';
import { loadGame, type GameState } from '../src/core/index.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { storeGet } from '../src/realm/index.ts';
import { storesFreeOf, UNITCMD_AT, UNITREQ_AT, UNITREQ_SIZE } from '../src/view/panels/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { TRADE_STATES } from '../states/built/trade.ts';
import { gameFile } from './lib/data.ts';
import { diffArea } from './lib/panel-frames.ts';
import { hasTradeSet, tradeFrame } from './lib/trade-replay.ts';

const files = diskFiles();
const init = () => loadGame(gameFile('data/campaign/init.dat'));
const built = async (id: string): Promise<GameState> => TRADE_STATES.find(b => b.id === id)!.build(init(), await buildEnv(files));
const units = (s: GameState) => s.save.game.realm.realmUnits.items;

describe('состояния каталога торговли (states/built/trade.ts)', () => {
  it('не меньше 10, все в каталоге; собираются командами Realm', async () => {
    expect(TRADE_STATES.length).toBeGreaterThanOrEqual(10); // число: критерий «≥ 10 состояний на аспект»
    for (const b of TRADE_STATES) expect(BUILT_STATES).toContain(b);
    const env = await buildEnv(files);
    for (const b of TRADE_STATES) expect(units(b.build(init(), env)).length, b.id).toBeGreaterThan(0);
    expect(() => TRADE_STATES[0].build(init())).toThrow(/BuildEnv\.realm/);
  });
  it('что в них: 4 и 7 отрядов у города; груз L; маршрут T; в пути; склады полны', async () => {
    expect(units(await built('trade-four')).map(u => u.fields[9])).toEqual([200, 0, 0, 60]); // число: вместимость L, S, W, T = C0 эталона ✅ (10 и 3 ламы по 20)
    const seven = await built('trade-seven');
    expect(realmPanelLabState('realm-unitreq', seven, { scroll: 2 }).unitReq).toEqual({ units: [0, 1, 2, 3, 4, 5, 6], scroll: 2 }); // число: 7 отрядов, прокрутка 2
    const c = await built('trade-cargo');
    expect([0, 1, 2].map(r => storeGet(units(c)[0], r))).toEqual([30, 10, 50]); // число: CARGO
    const r = await built('trade-route');
    expect(units(r)[0]).toMatchObject({ unk28: [0, 0, 1, 0, 0, 0], unk2e: [1, 0, 0, 0, 0, 0] }); // число: флаги «грузить»
    expect(units(await built('trade-road'))[0].id).toBe(0); // в пути (+0x10 = 0)
    const full = await built('trade-stores-full');
    expect(storesFreeOf(full, 25)).toBe(0); // число: провинция 25
  });
});

describe('виды лаборатории торговли (на заглушках)', () => {
  it('в реестре: realm-unitreq, realm-unitcmd; каждый вид × каждое состояние торговли — кадр 800×600', async () => {
    for (const v of ['realm-unitreq', 'realm-unitcmd', 'realm-trade']) expect(findView(v)?.title).toBeTruthy();
    expect(REALM_PANEL_LAB_VIEWS).toEqual(expect.arrayContaining(['realm-unitreq', 'realm-unitcmd']));
    const env = await buildEnv(files);
    for (const b of TRADE_STATES) {
      const s = b.build(init(), env);
      for (const v of ['realm-unitreq', 'realm-unitcmd', 'realm-trade'] as const) {
        const f = await realmPanelLabFrame(files, v, s, { dest: 31, pinfo: v === 'realm-trade' ? 1 : undefined }); // число: провинция 31
        expect(f.px.length, `${b.id} ${v}`).toBe(800 * 600); // число: экран
      }
      const p = await realmPanelLabFrame(files, 'realm-trade', s, { dest: 31, price: 2 });
      expect(p.width).toBe(800); // число: экран
    }
  });
  it('окно приказа: на заглушке все кнопки доступны; с исполнителем Realm — по canOrder (W → 32 у союзника)', async () => {
    const s = await built('trade-four');
    expect(realmPanelLabState('realm-unitcmd', s, { unit: 3, dest: 31 }).unitCmd!.enabled).toEqual({ go: true, tent: true, trade: true, enter: true });
    const env = await buildEnv(files);
    const canOrder = unitOrderCheck(s, env.realm!, env.params);
    expect(realmPanelLabState('realm-unitcmd', s, { unit: 3, dest: 31, canOrder }).unitCmd!.enabled).toEqual({ go: true, tent: true, trade: true, enter: false });
    expect(unitOrderCheck(s, env.modules, env.params)).toBeUndefined(); // заглушка Realm
    expect(realmPanelLabState('realm-unitcmd', s, { unit: 9, dest: 31 }).unitCmd ?? null).toBeNull(); // число: нет отряда
    expect(realmPanelLabState('realm-unitreq', init(), {}).unitReq ?? null).toBeNull(); // отрядов нет
    expect(realmPanelLabState('realm-trade', s, { unit: 3, dest: 31, pinfo: 2, price: 1 })).toMatchObject({ tradeInfo: 31, tradeStorage: { province: 25 } }); // число: destination 31, subject 25
  });
  it.skipIf(!hasTradeSet('trade-c0', 'list4'))('собранное trade-four: список и окно приказа T → 31 = кадры эталона (окна 100 %)', async () => {
    const s = await built('trade-four'), env = await buildEnv(files);
    const list = await realmPanelLabFrame(files, 'realm-unitreq', s, {});
    expect(diffArea(list, tradeFrame('trade-c0', 'list4'), { ...UNITREQ_AT, ...UNITREQ_SIZE }).residual).toBe(0);
    const cmd = await realmPanelLabFrame(files, 'realm-unitcmd', s, { unit: 3, dest: 31, canOrder: unitOrderCheck(s, env.realm!, env.params) }); // число: T → 31
    expect(diffArea(cmd, tradeFrame('trade-c0', 'cmd-T-31'), { ...UNITCMD_AT, w: 266, h: 116 }).residual).toBe(0); // число: 4gombos.raw
  });
});
