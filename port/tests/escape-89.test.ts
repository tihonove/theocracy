// Этап 89, замечание человека 58: Escape закрывает окна каравана в Realm — Transportation Panel (кнопка Exit, FUN_08196c70:
// +0x308 + 0xbc = 1) и Caravan Command Panel (Cancel, FUN_081ab710: +0x438 + 0xbc = 1); Return и прочих клавиш у них нет.
// Разбор — stages/89-escape-exit/out/research.md. Таблица «окно × клавиша → закрыто» в классике (кадр 800) и в веб-режиме
// (кадр 1422); клавиша даёт те же команды и то же состояние, что щелчок по кнопке; окно выхода тем же нажатием не открывается.
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { realmPanelStack } from '../src/app/panels/realm.ts';
import { saveGame, type Command } from '../src/core/index.ts';
import { keyCodeOf, qualifierOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { STORAGE_AT, TRADE_AT, UNITCMD_AT } from '../src/view/panels/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';

type Pt = { x: number; y: number };
const WEB_W = 1422; // число: ширина веб-кадра (как tests/hotkeys-69-web.test.ts)
const TOWN25 = { x: 421, y: 358 }, TOWN31 = { x: 389, y: 379 }; // число: города на экране (tests/realm-trade-flow.test.ts)
const ROW3 = { x: 380, y: 243 + 27 * 3 }; // число: строка 3 списка cUnitReq — отряд T с торговцем
const CMD3 = { x: UNITCMD_AT.x + 0x8a + 22, y: UNITCMD_AT.y + 0x1b + 20 }; // число: кнопка 3 (exchange goods)
const CANCEL = { x: UNITCMD_AT.x + 0x6a + 27, y: UNITCMD_AT.y + 0x55 + 12 }; // число: Cancel (0x6a, 0x55) 55×25
const EXIT = { x: TRADE_AT.x + 300 + 27, y: TRADE_AT.y + 0x1dd + 12 }; // число: Exit (300, 0x1dd) 55×25
const HERE2 = { x: 448, y: 236 }, THERE0 = { x: 496, y: 178 }, EAT1 = { x: 603, y: 372 }; // число: флаги Tharm2 (trade_frames.py)
const PRICE1 = { x: 448, y: 144 }, PINFO = { x: 406, y: 109 }; // число: кнопки Tharm2
const STORAGE_OK = { x: TRADE_AT.x + STORAGE_AT.x + 0x89 + 27, y: TRADE_AT.y + STORAGE_AT.y + 0x14b + 12 }; // число: Ok Storage Limit
const INFO_OK = { x: 700, y: 14 }; // число: OK Province Info

interface Run { app: AppSession; sent: Command[]; cx: number }
const files = diskFiles();
const saved = (async () => {
  const st = await BUILT_STATES.find(b => b.id === 'trade-four')!.build(await initEntry.load({ files, work: async () => null, human: () => null }), await buildEnv(files));
  return saveGame(st);
})();
const tap = (r: Run, p: Pt, button = 0) => {
  const q = { x: p.x + r.cx, y: p.y };
  r.app.input({ kind: 'move', ...q }); r.app.tick(0); r.app.input({ kind: 'down', ...q, button }); r.app.tick(0); r.app.input({ kind: 'up', ...q, button }); r.app.tick(0);
};
async function open(web: boolean): Promise<Run> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), await saved]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  const r: Run = { app, sent: [], cx: centerShift(app.frameWidth()) };
  tap(r, { x: 43, y: 291 }); await app.settled(); // число: Load
  tap(r, { x: 400, y: 156 }); await app.settled(); app.tick(0); // число: слот 1
  expect(app.shell.screen).toBe('realm');
  const run = app.game!.runner, send = run.send.bind(run);
  run.send = (c: Command) => { r.sent.push(c); return send(c); };
  return r;
}
async function press(r: Run, key: string, code: string, mods: { shiftKey?: boolean } = {}) {
  const c = keyCodeOf(key, code);
  r.app.input({ kind: 'key', code: c, qualifier: qualifierOf(mods) }); r.app.tick(0);
  r.app.input({ kind: 'keyup', code: c }); r.app.tick(0); await r.app.settled();
}
const stack = (r: Run) => realmPanelStack(r.app.shell.realmPanels!).map(p => p.panel.id);
const locks = (r: Run) => r.app.game!.state.timer.locks;

const list = (r: Run) => tap(r, TOWN25);
const select = (r: Run) => { list(r); tap(r, ROW3); };
const order = (r: Run) => { select(r); tap(r, TOWN31, 2); }; // число: правая кнопка
const tharm2 = (r: Run) => { order(r); tap(r, CMD3); };
const flags = (r: Run) => { tharm2(r); tap(r, HERE2); tap(r, THERE0); tap(r, EAT1); };
/** Окно: как открыть, стопка окон до и после закрытия, его кнопка, клавиши закрытия (остальные из KEYS не закрывают). */
interface Win { name: string; open: (r: Run) => void; before: string[]; after: string[]; button: Pt | null; close: string[] }
const WINS: Win[] = [
  { name: 'Transportation Panel из списка отрядов', open: r => { list(r); tap(r, ROW3, 2); }, before: ['unitreq', 'trade'], after: ['unitreq'], button: EXIT, close: ['Escape'] }, // число: правая кнопка
  { name: 'Transportation Panel маршрута (Tharm2, флаги)', open: flags, before: ['trade'], after: [], button: EXIT, close: ['Escape'] },
  { name: 'Caravan Command Panel', open: order, before: ['unitcmd'], after: [], button: CANCEL, close: ['Escape'] },
  { name: 'Storage Limit поверх Transportation Panel', open: r => { tharm2(r); tap(r, PRICE1); }, before: ['trade', 'storage'], after: ['trade'], button: STORAGE_OK, close: ['Escape', 'Enter', 'p'] },
  { name: 'Province Info поверх Transportation Panel', open: r => { tharm2(r); tap(r, PINFO); }, before: ['trade', 'info'], after: ['trade'], button: INFO_OK, close: ['Escape', 'Enter', 'i'] },
  { name: 'список отрядов cUnitReq', open: list, before: ['unitreq'], after: [], button: null, close: ['Escape'] },
];
const KEYS: [string, string][] = [['Escape', 'Escape'], ['Enter', 'Enter'], [' ', 'Space'], ['Backspace', 'Backspace'], ['p', 'KeyP'], ['i', 'KeyI'], ['o', 'KeyO'], ['d', 'KeyD']];

for (const web of [false, true]) {
  describe(`замечание 58: клавиши закрытия окон каравана (${web ? 'веб-режим' : 'классика'})`, () => {
    for (const w of WINS) {
      it(`${w.name}: закрывают ${w.close.join(', ')}; прочие — нет; клавиша = кнопка`, async () => {
        const res: Record<string, string> = {};
        for (const [key, code] of KEYS) {
          const r = await open(web);
          w.open(r);
          expect(stack(r), 'окно открыто').toEqual(w.before);
          await press(r, key, code);
          res[key] = stack(r).join('+');
        }
        expect(res).toEqual(Object.fromEntries(KEYS.map(([k]) => [k, (w.close.includes(k) ? w.after : w.before).join('+')])));
        // модификатор кнопки +0xc0 = 0: Shift + Escape окна каравана не закрывает (cVOAButton::Process: +0xc0 ≠ GetQualifierState)
        if (w.button === EXIT || w.button === CANCEL) { const r = await open(web); w.open(r); await press(r, 'Escape', 'Escape', { shiftKey: true }); expect(stack(r)).toEqual(w.before); }
        if (!w.button) return;
        const a = await open(web), b = await open(web);
        w.open(a); w.open(b);
        const n = a.sent.length;
        // часы сообщений Realm (realmMsgAge) идут на каждом такте без окна (session.ts realmFrame): клавиша закрывает на нажатии,
        // дальше такт отпускания; щелчок — на отпускании, дальше тактов нет — добавляем один, чтобы без окна прошло поровну
        await press(a, 'Escape', 'Escape'); tap(b, w.button); b.app.tick(0); await b.app.settled();
        expect(a.sent.length, 'закрытие шлёт команды').toBeGreaterThan(n);
        expect(a.sent).toEqual(b.sent);
        expect(saveGame(a.app.game!.state)).toEqual(saveGame(b.app.game!.state));
        expect(locks(a)).toBe(locks(b));
      }, 120_000);
    }

    it('по одному Escape: панель → список → ничего → окно выхода', async () => {
      const r = await open(web), l0 = locks(r);
      list(r); tap(r, ROW3, 2); // число: правая кнопка
      const seen: string[] = [];
      for (let i = 0; i < 3; i++) { await press(r, 'Escape', 'Escape'); seen.push(stack(r).join('+') || `нет, замков +${locks(r) - l0}`); } // число: три нажатия
      expect(seen[0]).toBe('unitreq');
      expect(seen[1]).toBe('нет, замков +0'); // timeUnlock обоих окон
      expect(r.app.shell.realmPanels!.exit).toBe(true); // третий — без окон: cVOExit
    }, 60_000);
  });
}

it('eKeyCode Escape — 1 (клавиша +0xbc кнопок Exit и Cancel)', () => { expect(keyCodeOf('Escape', 'Escape')).toBe(1); }); // число: KeyTableConvert
