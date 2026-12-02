// Этап 39, реализатор В, п. 16 — «труба» оболочки (app/shell.ts `pipe`, app/session.ts): у оригинала приказ правой кнопкой
// (FUN_081e0510, событие 2 — и в режиме патруля, mouseState 1) — сообщение трубы DAT_08645360, его исполняет только
// cProvince::Do (FUN_0817c030) в начале кадра; Escape (FUN_081e72f0) прерывает цикл кадров до Do ✅ c/esc. Каждый вид приказа,
// который идёт через «трубу», — свой тест: (1) приказ ждёт кадра — до такта с кадром ядро его не получило; (2) приказ и
// Escape без кадра — не исполнен (и Escape в такте с кадром — тоже); (3) приказ, затем кадр — исполнен (mode приказа).
// Виды: «идти» (один и группа — FUN_081c0fb0), «в постройку», «атаковать», «подобрать», дальний вид, патруль.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { defaultParams, menOf, saveGame, type Command, type Man } from '../src/core/index.ts';
import { panelRegions, sidePanels } from '../src/view/panels/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { cellCenter, FAR, MAN_H, MAN_W, manShift, mapWindow, menOnMap } from '../src/view/province/index.ts';
import { MODE } from '../src/combat/index.ts';
import { click, key } from './lib/port-saves.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const MODS = 'economy=original,combat=original,magic=original,realm=original,missions=original'; // без ИИ — враг стоит (как feedback-hit)
const RIGHT = 2, ESC = 1, SPACE = 0x51; // число: правая кнопка; eKeyCode Escape, пробел
const FRAME = 83_334; // число: кадр провинции, мкс
const TOWN25 = { x: 421, y: 358 }; // число: город 25 на карте Realm
const FOE_AT = { x: 117, y: 206 }; // число: враг built/hit-foe
const SWORDSMAN = 26, SPEARMAN = 1; // число: касты
const PALACE = 477; // число: Bossbld 25 новой партии — на экране старта
const MARCH: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 25, y: 185 }, { x: 310, y: 375 }]; // число: рамка march эталона

async function enter(id: string): Promise<AppSession> {
  const s = await cat.find(e => e.id === `built/${id}`)!.load(src);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(s)]]);
  const app = await AppSession.open(files, MODS, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, TOWN25, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
  return app;
}
async function newGame(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  const r = app.lay.menu.buttons.find(b => b.id === 'single')!.rect;
  click(app, { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
  key(app, 0x48); // число: Enter — Ok заставки
  await app.settled(); app.tick(0);
  return app;
}
const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[25];
const men = (app: AppSession) => menOnMap(prov(app));
/** Точка человека на экране (как tests/feedback-hit.test.ts). */
function screenOf(app: AppSession, m: Man): { x: number; y: number } {
  const c = app.shell.prov!, win = mapWindow(c.panel, c.slide?.off), sh = manShift(m, combatPose(m));
  if (c.viewId === 1) { const hw = FAR.mw >> 1; return { x: m.x * FAR.mw - (m.y & 1 ? hw : 0) + hw + Math.trunc(sh.x / 5) - c.view.x + win.x, y: m.y * (FAR.mh >> 1) + Math.trunc(sh.y / 5) - c.view.y + win.y }; } // число: FUN_080992d0 — сдвиг / 5
  const q = cellCenter(m.x, m.y, MAN_W, MAN_H);
  return { x: q.x + sh.x - c.view.x + win.x, y: q.y + sh.y - c.view.y + win.y };
}
/** Правый щелчок — команды, что ушли из оболочки (журнал действий). */
function rclick(app: AppSession, p: { x: number; y: number }): Command[] {
  const n = app.log.length;
  click(app, p, RIGHT);
  return app.log.slice(n).flatMap(a => (a as { type: string }).type === 'command' ? [(a as { command: Command }).command] : []);
}
const mode = (m: Man) => m.combat?.rt.mode;
const pending = (m: Man) => m.combat?.mv.userCmd ?? null;

interface Case {
  name: string; type: Command['type'];
  /** В провинции враги: Escape открывает окно выхода (cVOProvExit, FUN_081e72f0 — +0x40aad не ставится), цикл кадров идёт. */
  hostile?: boolean;
  /** Подготовка: сессия, исполнитель приказа, правый щелчок (вернуть его команды). */
  setup(): Promise<{ app: AppSession; who: Man[]; order(): Command[] }>;
  /** mode исполнителя после кадра с приказом. */
  after: number;
}
const selectOwn = (app: AppSession, m: Man) => { click(app, { ...screenOf(app, m), y: screenOf(app, m).y - (app.shell.prov!.viewId === 1 ? 2 : 15) }); app.tick(FRAME); }; // число: тело — выделить (в дальнем виде фигурка мельче); // этап 50 (п. 12): выделение — трубой, панель показывает его после кадра
const heroCase = (id: string, name: string, type: Command['type'], after: number, target: (app: AppSession) => { x: number; y: number }): Case => ({
  name, type, after, hostile: true,
  async setup() {
    const app = await enter(id);
    const own = men(app).find(m => m.tribe === 0 && m.caste === SWORDSMAN)!;
    selectOwn(app, own);
    expect(app.shell.prov!.selectedMen).toEqual([own.index]);
    return { app, who: [own], order: () => rclick(app, target(app)) };
  },
});
/** Точка рядом с `p`, где правый щелчок даёт «идти» (не постройка, не человек). */
function groundNear(app: AppSession, p: { x: number; y: number }): { x: number; y: number } {
  for (let r = 20; r < 200; r += 4) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { // число: кольца поиска, пикс.
    const q = { x: p.x + dx * r, y: p.y + dy * r };
    if (app.ordersOf(app.shell.prov!, q.x, q.y)[0]?.type === 'manMove') return q;
  }
  throw new Error('нет земли рядом');
}
const foe = (app: AppSession) => men(app).find(m => m.tribe === 1 && m.x === FOE_AT.x && m.y === FOE_AT.y)!;

const CASES: Case[] = [
  heroCase('hit-foe', '«атаковать» (правый по врагу, ближний вид)', 'manAttack', MODE.attack, app => ({ ...screenOf(app, foe(app)), y: screenOf(app, foe(app)).y - 15 })), // число: тело врага
  heroCase('hit-foe', '«идти» одному (правый по земле, ближний вид)', 'manMove', MODE.move, app => ({ x: screenOf(app, foe(app)).x + 90, y: screenOf(app, foe(app)).y + 60 })), // число: земля в стороне
  heroCase('hit-foe-far', '«идти» в дальнем виде (FUN_081e0510, вид 1)', 'manMove', MODE.move, app => groundNear(app, screenOf(app, foe(app)))),
  {
    name: 'патруль (mouseState 1, кнопка patrol, правый по полю)', type: 'manPatrol', after: MODE.patrol, hostile: true,
    async setup() {
      const app = await enter('hit-foe');
      if (!app.shell.prov!.panel) key(app, SPACE);
      const own = men(app).find(m => m.tribe === 0 && m.caste === SWORDSMAN)!;
      selectOwn(app, own);
      const btn = panelRegions(sidePanels(defaultParams()).men, app.panelCtx()!).find(g => g.id === 'man-patrol')!.rect;
      click(app, { x: btn.x + (btn.w >> 1), y: btn.y + (btn.h >> 1) });
      expect(app.shell.prov!.input?.mouse).toBe(1); // число: mouseState 1 — патруль
      return { app, who: [own], order: () => rclick(app, { x: 300, y: 300 }) }; // число: поле в окне карты
    },
  },
  {
    name: '«идти» группе — рамка march (FUN_081c0fb0, по клетке каждому)', type: 'manMove', after: MODE.move,
    async setup() {
      const app = await newGame();
      app.input({ kind: 'move', ...MARCH[0] }); app.tick(0);
      app.input({ kind: 'down', ...MARCH[0], button: 0 }); app.tick(0);
      app.input({ kind: 'move', ...MARCH[1] }); app.tick(0);
      app.input({ kind: 'up', ...MARCH[1], button: 0 }); app.tick(0);
      const sel = new Set(app.shell.prov!.selectedMen);
      expect(sel.size).toBe(41); // число: рамка march
      return { app, who: menOf(prov(app).men[0]).filter(m => sel.has(m.index)), order: () => rclick(app, { x: 450, y: 470 }) }; // число: щелчок c/esc
    },
  },
  {
    name: '«в постройку» — рамка march, правый по дворцу', type: 'manToBuilding', after: MODE.toBuilding,
    async setup() {
      const app = await newGame();
      app.input({ kind: 'move', ...MARCH[0] }); app.tick(0);
      app.input({ kind: 'down', ...MARCH[0], button: 0 }); app.tick(0);
      app.input({ kind: 'move', ...MARCH[1] }); app.tick(0);
      app.input({ kind: 'up', ...MARCH[1], button: 0 }); app.tick(0);
      const sel = new Set(app.shell.prov!.selectedMen);
      let at: { x: number; y: number } | null = null; // точка, где правый щелчок даёт «в постройку» дворца
      for (let y = 40; y < 300 && !at; y += 6) for (let x = 300; x < 600 && !at; x += 6) { // число: окно поиска — дворец вверху справа
        const o = app.ordersOf(app.shell.prov!, x, y)[0];
        if (o?.type === 'manToBuilding' && (o as { building: number }).building === PALACE) at = { x, y };
      }
      expect(at).not.toBeNull();
      return { app, who: menOf(prov(app).men[0]).filter(m => sel.has(m.index)), order: () => rclick(app, at!) };
    },
  },
  {
    name: '«подобрать» — правый по предмету (built/fb39c-mitem)', type: 'manPickUp', after: MODE.pickUp,
    async setup() {
      const app = await enter('fb39c-mitem');
      const it = men(app).find(m => m.caste === 5 && m.tribe === 9 && m.mitem?.item)!; // число: cMitemObj
      const sp = men(app).filter(m => m.caste === SPEARMAN && m.tribe === 0).sort((a, b) => Math.abs(a.x - it.x) + Math.abs(a.y - it.y) - Math.abs(b.x - it.x) - Math.abs(b.y - it.y))[0];
      selectOwn(app, sp);
      expect(app.shell.prov!.selectedMen).toEqual([sp.index]);
      return { app, who: [sp], order: () => rclick(app, { ...screenOf(app, it), y: screenOf(app, it).y - 6 }) }; // число: по фигурке предмета
    },
  },
];

describe('п. 16: «труба» — каждый вид приказа правой кнопкой ждёт кадра провинции; Escape до кадра — не исполнен (этап 50: остаток трубы ждёт входа, приказ выделенным при входе — впустую)', () => {
  for (const k of CASES) {
    it(`${k.name}: до кадра не исполнен; Escape без кадра — ${k.hostile ? 'окно выхода, приказ исполнен в следующем кадре' : 'не исполнен совсем'}`, async () => {
      const { app, who, order } = await k.setup();
      const before = who.map(m => [mode(m), m.x, m.y, m.building]);
      const cmds = order();
      expect(cmds.map(c => c.type)).toContain(k.type); // приказ этого вида ушёл из оболочки
      app.tick(0); app.tick(0); // такты без кадра провинции
      expect(who.map(pending)).toEqual(who.map(() => null)); // ядро приказа не получило (до этапа 39 — сразу userCmd)
      expect(who.map(m => [mode(m), m.x, m.y, m.building])).toEqual(before);
      app.input({ kind: 'key', code: ESC, qualifier: 0 }); app.tick(FRAME); // Escape — и такт с кадром
      await app.settled(); app.tick(0);
      if (k.hostile) { // враги: Escape — окно выхода, выхода нет, кадр идёт — приказ из «трубы» исполнен в нём (как у оригинала)
        expect(app.shell.screen).toBe('game');
        expect(who.filter(m => mode(m) === k.after).length).toBeGreaterThan(0);
        return;
      }
      expect(app.shell.screen).toBe('realm'); // «труба» не разобрана: Escape обрывает цикл до Do (этап 50 — остаток ждёт входа)
      expect(who.map(m => [m.x, m.y, m.building])).toEqual(before.map(b => b.slice(1))); // никто не перенесён и не вошёл
    }, 300_000);
    it(`${k.name}: приказ, затем кадр — исполнен`, async () => {
      const { app, who, order } = await k.setup();
      order();
      app.tick(0);
      expect(who.map(pending)).toEqual(who.map(() => null));
      app.tick(FRAME); // такт с кадром: «труба» — ядру до кадра (FUN_0817c030), кадр её исполняет
      expect(who.some(m => mode(m) === k.after || pending(m) !== null)).toBe(true);
      expect(who.filter(m => mode(m) === k.after).length).toBeGreaterThan(0);
    }, 300_000);
  }
});

describe('п. 16: «труба» — каждый приказ уходит ядру один раз; кнопки панелей — тоже трубой (этап 50)', () => {
  it('приказ уходит ядру ровно один раз (в такте с кадром), в следующих кадрах — не повторяется', async () => {
    const { app, order } = await CASES[1].setup(); // «идти» одному
    const r = app.game!.runner, send = r.send.bind(r);
    const sent: string[] = [];
    r.send = (c: Command) => { sent.push(c.type); send(c); };
    order();
    app.tick(0);
    expect(sent.filter(t => t === 'manMove')).toEqual([]); // ждёт кадра
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: три кадра
    expect(sent.filter(t => t === 'manMove')).toEqual(['manMove']);
  }, 300_000);
  // этап 50 (п. 12, feedback-12.md ✅ pipe12): кнопки панелей тоже пишут в трубу (Stop — cVOCommandPanel::Notify, труба 0x14) —
  // было «мимо трубы, сразу» (решение этапа 39 без записи); теперь ждёт кадра, как приказ
  it('кнопка панели Stop — тоже трубой (этап 50, п. 12): такты без кадра — ядро её не получило, такт с кадром — получило', async () => {
    const app = await enter('hit-foe');
    if (!app.shell.prov!.panel) key(app, SPACE);
    const own = men(app).find(m => m.tribe === 0 && m.caste === SWORDSMAN)!;
    selectOwn(app, own);
    const r = app.game!.runner, send = r.send.bind(r);
    const sent: string[] = [];
    r.send = (c: Command) => { sent.push(c.type); send(c); };
    const btn = panelRegions(sidePanels(defaultParams()).men, app.panelCtx()!).find(g => g.id === 'man-stop')!.rect;
    click(app, { x: btn.x + (btn.w >> 1), y: btn.y + (btn.h >> 1) }); // такты без кадра провинции
    expect(sent.filter(t => t === 'menOrder')).toEqual([]); // ждёт кадра
    app.tick(FRAME);
    expect(sent.filter(t => t === 'menOrder')).toEqual(['menOrder']); // команда Stop ушла ядру в такте с кадром
  }, 300_000);
});
