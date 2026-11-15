// Transportation Panel (cTradeVOCore, построитель FUN_08196c70) — вид src/view/panels/realm/trade.ts (этап 14, кусок Б).
// 1) раскладка по коду (адреса — в trade.ts); 2) кадр против эталона: набор dipwar-s3-built, кадр unit-click2.png —
//    консоль `tribe 5`, двойной клик по отряду племени 5 (save02.tsg эталона, realmUnits[0], лам нет → Tharm0);
// 3) Tharm1 / Tharm2 — кадров нет, только раскладка по коду (📖).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, MS_PER_DAY_AT_SCALE_1, paramsFromSelap, SELAP_PATH, type GameState } from '../src/core/index.ts';
import { createFrame, LOCALE_SDB, paintRealm, realmViewOf, type Rect } from '../src/view/index.ts';
import { paintPanel, panelAction, panelRegions, panelUiIdle, STUB_VALUES, type ButtonElement, type PanelCtx } from '../src/view/panels/index.ts';
import { TRADE_AT, TRADE_SIZE, tradeClick, tradeCloseCommand, tradeFiles, tradePanel, tradePressed, tradeUiOf, type TradeUi } from '../src/view/panels/realm/trade.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { diffArea } from './lib/panel-frames.ts';
import { dumpCrop, dumpRealm, realmPanelFrame } from './lib/realm-panel-frames.ts';
import { setDir } from './lib/realm-replay.ts';
import { shellRes } from './lib/shell-frames.ts';
import { workDir } from './lib/data.ts';

const SET = 'dipwar-s3-built';
const SAVE = () => join(setDir(SET), 'save/save02.tsg');
const hasSet = () => existsSync(join(setDir(SET), 'unit-click2.png')) && existsSync(SAVE());
const STRENGTH = { CORNSTRENGTH: 200, MEATSTRENGTH: 300 }; // число: значения по умолчанию (params/table.gen.ts) — для раскладки

async function setup() {
  const st = loadGame(new Uint8Array(readFileSync(SAVE())));
  const { res } = await shellRes();
  const params = paramsFromSelap(await diskFiles().read(SELAP_PATH));
  return { st, res, params };
}
const ctx = (st: GameState, res: PanelCtx['res'], u: TradeUi, tribe = 5): PanelCtx => // число: племя игрока после `tribe 5`
  ({ state: st, province: 0, tribe, res, values: STUB_VALUES, ui: { ...panelUiIdle(), pressed: tradePressed(u) } });

describe('Transportation Panel: раскладка по коду (FUN_08196c70)', () => {
  it('место — MoveToCenter (656×509 → (72, 46)); Exit (300, 477) msg 1', () => {
    expect(TRADE_AT).toEqual({ x: 72, y: 46 }); // число: 400 − 328, 300 − 254
    expect(TRADE_SIZE).toEqual({ w: 656, h: 509 }); // число: panel.raw
  });

  it.skipIf(!hasSet())('отряд save02: режим 0 (лам нет), subject = провинция 0, еда «--», здоровье 0, людей нет', async () => {
    const { st, res, params } = await setup();
    const u = tradeUiOf(st, 0, params);
    expect(u).toMatchObject({ mode: 0, tribe: 5, subject: 0, province: -1, health: 0, food: [null, null, null, null], clients: [] }); // число: ✅ кадр unit-click2
    await res.load([LOCALE_SDB, ...tradeFiles(u)]);
    expect(res.image('data/realm/panel/panel.raw')).toMatchObject({ width: TRADE_SIZE.w, height: TRADE_SIZE.h });
    const c = ctx(st, res, u), p = tradePanel(u);
    const btn = (id: string) => p.elements(c).find((e): e is ButtonElement => e.kind === 'button' && e.id === id)!;
    expect(btn('trade-exit')).toMatchObject({ x: 300, y: 477, msg: 1, ui: 'trade-exit' }); // число: 0x12c, 0x1dd
    // кнопка Province Info: (ширина ablak/2 − длина имени/2) − (36 + 10), y = 5 от Tharm (240, 47)
    expect(btn('trade-pinfo')).toMatchObject({ y: 47 + 5, msg: 0x2bcc, ui: 'trade-pinfo' }); // число: Tharm (0xf0, 0x2f), кнопка y 5
    expect(panelRegions(p, c).map(r => r.id)).toEqual(['trade-exit', 'trade-pinfo']);
    expect(panelAction(p, c, 'trade-exit')).toMatchObject({ command: null, ui: 'trade-exit' });
  });
});

describe('Transportation Panel против кадра эталона (dipwar-s3-built, unit-click2)', () => {
  it.skipIf(!hasSet())('Tharm0: окно 656×509 — 100 % пикселей', async () => {
    const { st, res, params } = await setup();
    const u = tradeUiOf(st, 0, params);
    await res.load([LOCALE_SDB, ...tradeFiles(u)]);
    const f = createFrame();
    paintRealm(f, res, realmViewOf(st, { manaGradient: params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 }));
    paintPanel(f, tradePanel(u), ctx(st, res, u));
    const area: Rect = { ...TRADE_AT, ...TRADE_SIZE };
    for (const name of ['unit-click2', 'unit-click3']) {
      const ref = realmPanelFrame(SET, name);
      dumpRealm(`trade-${name}`, f);
      const d = diffArea(f, ref, area);
      if (d.box) dumpCrop(`trade-${name}-diff`, f, ref, d.box.x, d.box.y, Math.min(d.box.w, 200), Math.min(d.box.h, 100)); // число: размер вырезки отладки
      expect(d.residual, `${name}: ${JSON.stringify(d.box)}`).toBe(0);
    }
  });
});

// Второе состояние (кусок В): oracle/s5-days@X — другая дата (1419/14/18), отряд сдвинут (поля 243, 87), другое значение поля 8;
// эталон: Load → консоль `tribe 5` → два клика по отряду (243, 110) — набор trade-s5-days (frames_realm.py). Realm после Load
// на паузе — состояние окна = X.tsg каталога.
describe('Transportation Panel против кадра эталона (trade-s5-days, unit-click2) — второе состояние', () => {
  const SET2 = 'trade-s5-days';
  const SAVE2 = join(workDir(), '5-core/saves/s5-days/X.tsg');
  it.skipIf(!existsSync(join(setDir(SET2), 'unit-click2.png')) || !existsSync(SAVE2))('Tharm0: окно 656×509 — 100 % пикселей', async () => {
    const st = loadGame(new Uint8Array(readFileSync(SAVE2)));
    const { res } = await shellRes();
    const params = paramsFromSelap(await diskFiles().read(SELAP_PATH));
    const u = tradeUiOf(st, 0, params);
    expect(u).toMatchObject({ mode: 0, tribe: 5, clients: [] }); // число: племя отряда — 5
    await res.load([LOCALE_SDB, ...tradeFiles(u)]);
    const f = createFrame();
    paintRealm(f, res, realmViewOf(st, { manaGradient: params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 }));
    paintPanel(f, tradePanel(u), ctx(st, res, u));
    const d = diffArea(f, realmPanelFrame(SET2, 'unit-click2'), { ...TRADE_AT, ...TRADE_SIZE });
    expect(d.residual, JSON.stringify(d.box)).toBe(0);
  });
});

describe('Tharm1 / Tharm2 — раскладка по коду (📖, кадров нет)', () => {
  it.skipIf(!hasSet())('режимы 1 и 2: кнопки, сообщения, нажатость по флагам, команды', async () => {
    const { st, res, params } = await setup();
    const base = tradeUiOf(st, 0, params);
    await res.load([LOCALE_SDB, ...tradeFiles(base)]);
    // режим 1: ящики груза ▲/▼ (0x2000/0x2001) и «выбросить» 0x6f + i
    const u1: TradeUi = { ...base, mode: 1 }; // число: режим 1 (cTradeVOTharm1)
    const c1 = ctx(st, res, u1), p1 = tradePanel(u1);
    const b1 = p1.elements(c1).filter((e): e is ButtonElement => e.kind === 'button');
    expect(b1.find(b => b.id === 'trade-up-0')).toMatchObject({ x: 240 + 0x30 + 0x31, y: 47 + 0x4a, msg: 0x2000 }); // число: Tharm1 ящик (0x30, 0x4a)
    expect(b1.find(b => b.id === 'trade-down-5')).toMatchObject({ x: 240 + 0x30 + 0x31, y: 47 + 0x4a + 5 * 0x1d + 9, msg: 0x2001 }); // число: строка 5, ▼ +9
    expect(b1.find(b => b.id === 'trade-dump-3')).toMatchObject({ x: 240 + 0x12a, y: 47 + 0x4a + 3 * 0x1d, msg: 0x6f + 3 }); // число: (0x12a, 0x4a + 29i)
    // отряд сохранения стоит на дороге (+0x10 = 0) — стрелки ящиков серые (FUN_08080a50); в городе — шлют caravanCargo ±1
    expect(panelAction(p1, c1, 'trade-up-0')).toBeNull();
    const inTown = structuredClone(st); inTown.save.game.realm.realmUnits.items[0].id = 1;
    const cT = ctx(inTown, res, u1);
    expect(panelAction(p1, cT, 'trade-up-0')?.command).toEqual({ type: 'caravanCargo', tribe: 5, unit: 0, resource: 0, delta: 1 }); // число: ▲ +1
    expect(panelAction(p1, cT, 'trade-down-3')?.command).toEqual({ type: 'caravanCargo', tribe: 5, unit: 0, resource: 3, delta: -1 }); // число: ▼ −1
    expect(panelAction(p1, c1, 'trade-dump-0')?.command).toEqual({ type: 'caravanDump', tribe: 5, unit: 0, resource: 0 });
    expect(tradeClick(u1, 'trade-dump-0')).toBeNull(); // состояние окна не меняется — груз меняет исполнитель
    // режим 2: переключатели «грузить здесь/там» 0xde + i / 0x14d + i, еда 0x5674 / 0x56d8, Storage Limit 0x2f5c / 0x2beb
    const u2: TradeUi = { ...base, mode: 2, province: 25, loadHere: [true, false, false, false, false, false], loadThere: [false, true, false, false, false, false], feedHere: true, feedThere: false }; // число: провинция назначения (Halls of Freedom)
    const c2 = ctx(st, res, u2), p2 = tradePanel(u2);
    const b2 = p2.elements(c2).filter((e): e is ButtonElement => e.kind === 'button');
    expect(tradePressed(u2).sort()).toEqual(['trade-eat1', 'trade-here-0', 'trade-there-1']);
    expect(b2.find(b => b.id === 'trade-here-2')).toMatchObject({ x: 240 + 0x82, y: 47 + 0x4e + 2 * 0x1d, msg: 0xde + 2, toggle: true }); // число: (0x82, 0x4e + 29i)
    expect(b2.find(b => b.id === 'trade-there-4')).toMatchObject({ x: 240 + 0xb2, msg: 0x14d + 4 }); // число: (0xb2, …)
    expect(b2.find(b => b.id === 'trade-eat1')).toMatchObject({ x: 240 + 0x11b, y: 47 + 0x10d, msg: 0x5674 }); // число: (0x11b, 0x10d)
    expect(b2.find(b => b.id === 'trade-eat2')).toMatchObject({ x: 240 + 0x134, y: 47 + 0x10c, msg: 0x56d8 }); // число: (0x134, 0x10c)
    expect(b2.find(b => b.id === 'trade-price1')).toMatchObject({ x: 240 + 0x78, y: 47 + 0x2a, msg: 0x2f5c }); // число: (0x78, 0x2a)
    expect(b2.find(b => b.id === 'trade-price2')).toMatchObject({ x: 240 + 0xa8, y: 47 + 0x2a, msg: 0x2beb }); // число: (0xa8, 0x2a)
    expect(b2.find(b => b.id === 'trade-pinfo2')).toMatchObject({ y: 47 + 5, msg: 0x2bcd });
    expect(tradeClick(u2, 'trade-there-1')?.loadThere[1]).toBe(false);
    expect(tradeCloseCommand(u2, 5)).toMatchObject({ type: 'caravanTrade', from: 0, to: 25, feedHere: true }); // число: subject 0, назначение 25
    expect(panelAction(p2, c2, 'trade-exit')?.command).toMatchObject({ type: 'caravanTrade' });
    // рисуются без ошибок (кадров нет)
    for (const [u, c] of [[u1, c1], [u2, c2]] as const) paintPanel(createFrame(), tradePanel(u), c);
  });
});
