// Этап 16, кусок Б: путь игрока к торговле в Realm на AppSession (/play.html, PLAY_MODULES): список отрядов в точке (cUnitReq,
// FUN_081aa540 / Process 0x82d9480), выделение (FUN_081a8f60, режим 3), Caravan Command Panel (FUN_081ab710, Notify 0x82d8d00),
// Transportation Panel Tharm1 / Tharm2 и окна поверх неё. Клик → команда в такте → исполнитель Realm (этап 10/16).
// Состояние — C0 этапа 10 (work/10-realm/scenarios/_setup/trade/C0.tsg): в городе 25 отряды L (0), S (1), W (2), T (3).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { realmPanelCtx, realmPanelStack, type RealmPanelsState } from '../src/app/panels/realm.ts';
import { loadGame, saveGame, type Command } from '../src/core/index.ts';
import { CMD, storeGet } from '../src/realm/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { STORAGE_AT, TRADE_AT, unitCmdPanel, unitReqRowAt, UNITCMD_AT, UNITREQ_AT, type ButtonElement } from '../src/view/panels/index.ts';
import { workDir } from './lib/data.ts';

const C0 = join(workDir(), '10-realm/scenarios/_setup/trade/C0.tsg');
const TOWN = { 19: { x: 400, y: 327 }, 25: { x: 421, y: 358 }, 31: { x: 389, y: 379 }, 32: { x: 450, y: 379 } }; // число: города на экране (поля + (0, 23))
const ROW = (k: number) => ({ x: 380, y: 243 + 27 * k }); // число: строка k списка (0x15 + 0x1b·k от (255, 211))
const CMD_BTN = (k: number) => ({ x: UNITCMD_AT.x + 0x1e + 0x36 * k + 22, y: UNITCMD_AT.y + 0x1b + 20 }); // число: кнопки 1…4 (45×40)
const EXIT = { x: TRADE_AT.x + 300 + 27, y: TRADE_AT.y + 0x1dd + 12 }; // число: Exit (300, 0x1dd) 55×25
const UP = (i: number) => ({ x: 414, y: 171 + 29 * i }); // число: ▲ ящика Tharm1 строки i
const PINFO = { x: 406, y: 109 }, PRICE1 = { x: 448, y: 144 }; // число: кнопки Tharm (кадры trade-c0)

async function open(modules = PLAY_MODULES): Promise<AppSession> {
  const app = await AppSession.open(diskFiles(), modules, REGISTRY);
  app.startGame(saveGame(loadGame(new Uint8Array(readFileSync(C0)))));
  app.shell = { ...app.shell, screen: 'realm' };
  app.tick(0);
  return app;
}
function click(app: AppSession, p: { x: number; y: number }, button = 0): void {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const rp = (app: AppSession): RealmPanelsState => app.shell.realmPanels!;
const locks = (app: AppSession) => app.game!.state.timer.locks;
const unit = (app: AppSession, k: number) => app.game!.state.save.game.realm.realmUnits.items[k];
const sent = (app: AppSession): Command[] => app.log.flatMap(e => (e.type === 'unhandled' ? [e.command] : []));

describe.skipIf(!existsSync(C0))('Realm: список отрядов, Caravan Command Panel, торговля (путь игрока)', () => {
  it('клик по городу с 4 отрядами — список cUnitReq (timeLock); Escape — закрыть (timeUnlock); строка — выделить, режим 3', async () => {
    const app = await open(), l0 = locks(app);
    click(app, TOWN[25]);
    expect(rp(app)).toMatchObject({ unitReq: { units: [0, 1, 2, 3], scroll: 0 }, mode: 3, sel: [] }); // число: 4 отряда, режим 3
    expect(locks(app)).toBe(l0 + 1);
    expect(unitReqRowAt(rp(app).unitReq!, ROW(3).x, ROW(3).y)).toBe(3); // число: строка 3
    expect(unitReqRowAt(rp(app).unitReq!, UNITREQ_AT.x + 5, ROW(0).y)).toBeNull(); // число: левее области строк
    app.input({ kind: 'key', code: 1, qualifier: 0 }); app.tick(0); // число: Escape (eKeyCode 1)
    expect(rp(app).unitReq).toBeNull();
    expect(locks(app)).toBe(l0);
    click(app, TOWN[25]); click(app, ROW(3));
    expect(rp(app)).toMatchObject({ unitReq: null, sel: [3], mode: 3 }); // число: T выделен
    click(app, TOWN[25]); // снова: открытие списка снимает выделение (FUN_081a8f60: FUN_0812de40), строка — выделяет
    expect(rp(app).sel).toEqual([]);
    click(app, ROW(3));
    expect(rp(app).sel).toEqual([3]); // число: T
    click(app, { x: 600, y: 450 }); // число: мимо отрядов в режиме 3 — режим 0
    expect(rp(app).mode).toBe(0);
    expect(locks(app)).toBe(l0);
  });

  it('правый клик в режиме 3 — Caravan Command Panel: T → 31 — Wait, Enter, exchange; W → 32 (Axocopan) — только Attack', async () => {
    const app = await open(), l0 = locks(app);
    click(app, TOWN[25]); click(app, ROW(3));
    click(app, TOWN[31], 2); // число: правая кнопка
    expect(rp(app)).toMatchObject({ unitCmd: { unit: 3, province: 31, enabled: { go: true, tent: true, trade: true, enter: false } }, sel: [], mode: 0 }); // число: отряд T, провинция 31
    expect(locks(app)).toBe(l0 + 1);
    expect(realmPanelStack(rp(app)).at(-1)!.panel.id).toBe('unitcmd');
    click(app, CMD_BTN(3)); // серая Attack — ничего
    expect(rp(app).unitCmd).toBeTruthy();
    click(app, CMD_BTN(0)); // Go There And Wait → unitGo
    app.tick(0);
    expect(rp(app).unitCmd).toBeNull();
    expect(locks(app)).toBe(l0);
    expect(unit(app, 3).cmds.items.map(c => c.cls)).toEqual([CMD.goTown, CMD.wait]);
    click(app, TOWN[25]); click(app, ROW(2)); click(app, TOWN[32], 2);
    expect(rp(app).unitCmd).toMatchObject({ unit: 2, province: 32, enabled: { go: false, tent: false, trade: false, enter: true } }); // число: W → 32
    click(app, CMD_BTN(3)); app.tick(0); // Attack → unitEnter
    expect(unit(app, 2).cmds.items.map(c => c.cls)).toEqual([CMD.enter]);
  });

  it('exchange goods → Tharm2 (провинция 31), Exit → caravanTrade исполнен (Trade, Trade, Last)', async () => {
    const app = await open(), l0 = locks(app);
    click(app, TOWN[25]); click(app, ROW(3)); click(app, TOWN[31], 2); click(app, CMD_BTN(2));
    expect(rp(app).unitCmd).toBeNull();
    expect(rp(app).trade).toMatchObject({ unit: 3, mode: 2, province: 31 }); // число: Tharm2
    expect(locks(app)).toBe(l0 + 1);
    click(app, EXIT); app.tick(0);
    expect(rp(app).trade).toBeNull();
    expect(locks(app)).toBe(l0);
    expect(unit(app, 3).cmds.items.map(c => c.cls)).toEqual([CMD.trade, CMD.trade, CMD.last]);
    expect(unit(app, 3).tail.slice(0, 2)).toEqual([26, 32]); // число: провинции A, B + 1
  });

  it('Tharm1 из списка (правая по строке): ▲ — груз +1 из складов; окно поверх списка; Province Info и Storage Limit — поверх окна', async () => {
    const app = await open();
    click(app, TOWN[25]); click(app, ROW(0), 2);
    expect(rp(app).trade).toMatchObject({ unit: 0, mode: 1 });
    expect(realmPanelStack(rp(app)).map(p => p.panel.id)).toEqual(['unitreq', 'trade']);
    click(app, UP(0)); app.tick(0);
    expect(storeGet(unit(app, 0), 0)).toBe(1); // число: кукуруза +1
    click(app, PINFO);
    expect(rp(app).tradeInfo).toBe(25); // число: провинция отряда
    expect(realmPanelStack(rp(app)).at(-1)!.panel.id).toBe('info');
    click(app, { x: 700, y: 14 }); // число: OK Province Info
    expect(rp(app).tradeInfo).toBeNull();
    click(app, EXIT);
    expect(rp(app)).toMatchObject({ trade: null, unitReq: { units: [0, 1, 2, 3] } });
    // Tharm2 T → 19: Storage Limit subject — ребёнок окна торговли (MoveToCenter относительно окна)
    click(app, ROW(3)); click(app, TOWN[19], 2); click(app, CMD_BTN(2));
    click(app, PRICE1);
    const top = realmPanelStack(rp(app)).at(-1)!;
    expect(top.panel.rect).toMatchObject({ x: TRADE_AT.x + STORAGE_AT.x, y: TRADE_AT.y + STORAGE_AT.y });
    expect(rp(app).tradeStorage).toMatchObject({ province: 25 }); // число: subject — 25
    click(app, { x: 317 + 0x89 + 27, y: 165 + 0x14b + 12 }); app.tick(0); // число: Ok окна (0x89, 0x14b)
    expect(rp(app).tradeStorage).toBeNull();
  });

  it('заглушка Realm: кнопки окна приказа все доступны, приказ — unhandled', async () => {
    const app = await open('economy=original');
    click(app, TOWN[25]); click(app, ROW(2)); click(app, TOWN[32], 2);
    expect(rp(app).unitCmd!.enabled).toEqual({ go: true, tent: true, trade: true, enter: true });
    click(app, CMD_BTN(1)); app.tick(0);
    expect(sent(app).map(c => c.type)).toContain('unitTent');
    const c = app.realmPanelCtx()!, p = unitCmdPanel({ unit: 2, province: 32, enabled: { go: true, tent: true, trade: true, enter: true } });
    const btn = p.elements(realmPanelCtx(c, 0, null)).filter((e): e is ButtonElement => e.kind === 'button');
    expect(btn.map(b => [b.id, b.msg])).toEqual([['unitcmd-go', 1], ['unitcmd-tent', 2], ['unitcmd-trade', 3], ['unitcmd-enter', 4], ['unitcmd-cancel', 5]]); // число: сообщения 1…5 (FUN_081ab710)
    expect(btn.map(b => b.command?.(realmPanelCtx(c, 0, null))?.type ?? null)).toEqual(['unitGo', 'unitTent', null, 'unitEnter', null]);
  });
});
