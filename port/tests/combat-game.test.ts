// Страница игры с боем (этап 8, кусок Е): /play.html по умолчанию — PLAY_MODULES (economy=original, combat=original).
// Партия в node тем же кодом (AppSession, ввод — события мыши и клавиш):
//   1) Prophecy → провинция 25: щелчок по своему воину — выделен (панель человека с его числами); правая кнопка по месту —
//      manMove; кадры — дошёл; кнопка «стоп» панели человека — команда menOrder (исполнение — модуль боя);
//   2) бой (состояние fight-1v1 через Load): вход — бой идёт, правая кнопка по врагу — manAttack; конец боя — окно итогов
//      cVOBattleStat (провинция стоит), Return — закрыть; партия вышла в Realm; поражение — окно GAME OVER, Ok — в меню.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { homeProvince, menOf, saveGame, type Command, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { MAN_BUTTONS, manClass } from '../src/view/panels/index.ts';
import { mapWindow, peopleOnScreen } from '../src/view/province/index.ts';
import { click, key, newGame, OWN_PROVINCE_AT } from './lib/port-saves.ts';

const files = diskFiles();
const FRAME = 83333; // число: кадр провинции, мкс (PROVINCE_FRAME_US)
const RETURN = 0x48; // число: eKeyCode Return
/** Исполняет ли модуль боя кнопки панели (menOrder) — отчёт (кусок Д2). */
let menOrderUnhandled: boolean | null = null;
const commands = (app: AppSession): Command[] => app.log.flatMap(a => ('type' in a && a.type === 'command' ? [(a as { command: Command }).command] : []));

/** Свой живой воин на экране (центр клетки) — для щелчка. */
function ownSoldierOnScreen(app: AppSession): { man: Man; at: { x: number; y: number } } | null {
  const c = app.shell.prov!, p = homeProvince(app.game!.state.save);
  const on = peopleOnScreen(p, c.view, mapWindow(c.panel)).filter(x => x.man.tribe === 0 && x.man.cur[0] > 0 && manClass(x.man).soldier);
  const w = mapWindow(c.panel);
  const mid = on.find(x => x.c.x > w.x + 250 && x.c.x < w.x + w.w - 250 && x.c.y > w.y + 150 && x.c.y < w.y + w.h - 150); // число: не у края окна
  return mid ? { man: mid.man, at: { x: mid.c.x, y: mid.c.y - 10 } } : null; // число: выше центра клетки — в рамке человека
}

describe('страница игры: выделить и отдать приказ', () => {
  it('Prophecy → провинция 25: выделил воина, правая кнопка — идёт и доходит; панель «стоп» — menOrder', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
    // боковая панель открыта (кнопка sp верхней полосы — переключатель, этап 14)
    const pv = app.shell.prov!;
    app.shell = { ...app.shell, prov: { ...pv, panel: true, panels: { ...pv.panels!, side: { open: true, child: 'men' } } } };
    const got = ownSoldierOnScreen(app);
    expect(got).not.toBeNull();
    const { man, at } = got!;
    click(app, at);
    expect(app.shell.prov!.selectedMen).toEqual([man.index]);
    app.render(); // панель человека — его полосы (числа Man ядра)
    const target = { x: at.x - 160, y: at.y + 10 }; // число: 5 клеток людей левее
    click(app, target, 2); // число: правая кнопка
    const mv = commands(app).find(c => c.type === 'manMove') as Extract<Command, { type: 'manMove' }>;
    expect(mv).toMatchObject({ type: 'manMove', tribe: 0, province: 25, men: [man.index] });
    expect(app.log.some(e => (e as { type: string }).type === 'unhandled')).toBe(false);
    for (let i = 0; i < 200 && (man.x !== mv.x || man.y !== mv.y); i++) app.tick(FRAME); // число: предел кадров
    expect(`${man.x},${man.y}`).toBe(`${mv.x},${mv.y}`);
    // кнопка «стоп» панели человека (cVOCommandPanel (8, 0x172) от (0, 0x89) панели людей; боковая — с (640, 30))
    {
      click(app, { x: 640 + MAN_BUTTONS.stop.x + 5, y: 30 + MAN_BUTTONS.stop.y + 5 }); // число: боковая панель (640, 30); внутри кнопки
      expect(commands(app).find(c => c.type === 'menOrder')).toMatchObject({ order: 'stop', men: [man.index] });
      app.tick(FRAME);
      menOrderUnhandled = app.log.some(e => (e as { type: string }).type === 'unhandled');
    }
    // экономика не сломана: кадр рисуется
    expect(app.render().px.some(v => v !== 0)).toBe(true);
  });
});

const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};

/** Состояние каталога → слот 0 → Load → Realm. */
async function loadedState(id: string): Promise<AppSession> {
  const cat = buildCatalog(readOracleDescs());
  const st = await cat.find(e => e.id === id)!.load(src);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  click(app, { x: app.lay.menu.buttons.find(b => b.id === 'load')!.rect.x + 5, y: app.lay.menu.buttons.find(b => b.id === 'load')!.rect.y + 5 }); // число: внутри кнопки
  await app.settled();
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); // число: внутри слота
  await app.settled(); app.tick(0);
  return app;
}

describe('кнопки панели человека', () => {
  it('menOrder: исполнитель — модуль боя (stop/holdpos — combat/orders.ts, кусок Д2)', () => {
    expect(menOrderUnhandled).toBe(false);
  });
});

describe('страница игры: бой, окно итогов, конец партии', () => {
  it('fight-1v1: вход — бой; приказ атаковать; конец боя — окно итогов (провинция стоит), Return — закрыть, Realm', async () => {
    const app = await loadedState('built/fight-1v1');
    expect(app.shell.screen).toBe('realm');
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход
    expect(app.shell.screen).toBe('game');
    const p = homeProvince(app.game!.state.save);
    const own = menOf(p.men[0]).find(m => m.caste === 26)!, foe = menOf(p.men[1]!)[0]; // число: Swordsman
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [own.index] } };
    const c = app.shell.prov!;
    // камера на бой: правая кнопка по врагу
    const w = mapWindow(c.panel);
    const view = { x: foe.x * 32 - (w.w >> 1), y: foe.y * 10 - (w.h >> 1) }; // число: клетка людей 32×20 → центр окна
    app.shell = { ...app.shell, prov: { ...c, view } };
    const fa = peopleOnScreen(p, view, w).find(x => x.man === foe)!.c;
    click(app, { x: fa.x, y: fa.y }, 2); // число: правая кнопка; клетка ног врага
    expect(commands(app).find(x => x.type === 'manAttack')).toMatchObject({ men: [own.index], target: foe.index });
    let i = 0;
    for (; i < 3000 && !app.shell.windows?.battleStat; i++) app.tick(FRAME); // число: предел кадров
    const bs = app.shell.windows!.battleStat!;
    // по номеру и в списке своего племени: боевой ИИ (этап 17) повышает одиночку без командира в Comm1 — новый объект с прежним
    // номером (PromoteMan); сдавшийся (капитуляция) уходит в племя победителя — в своём списке его нет
    const now = (side: number, idx: number) => menOf(p.men[side]!).find(m => m.index === idx && m.doing !== 10); // число: doing 10 — призрак
    const alive = (side: number, idx: number) => ((now(side, idx)?.cur[0] ?? 0) > 0 ? 1 : 0);
    expect(bs.cols.map(x => x[2])).toEqual([1, alive(0, own.index), 1, alive(1, foe.index)]); // число: категория воинов
    const tick = app.game!.state.tick;
    for (let k = 0; k < 10; k++) app.tick(FRAME); // число: окно открыто — партия стоит
    expect(app.game!.state.tick).toBe(tick);
    expect(app.render().px.some(v => v !== 0)).toBe(true);
    key(app, RETURN);
    expect(app.shell.windows?.battleStat ?? null).toBeNull();
    app.tick(FRAME); await app.settled(); app.tick(0);
    if (bs.victory) expect(app.gameOver).toBeNull();
    else {
      // поражение: свою провинцию взяли — провинций у игрока нет → GAME OVER (AZTEC), Ok — в меню
      expect(app.gameOver?.code).toBe(1); // число: код AZTEC
      app.render();
      key(app, 0x36); // число: Pause
      key(app, 0x51); // число: Replay
      key(app, RETURN);
      expect(app.gameOver).toBeNull();
      expect(app.shell.screen).toBe('menu');
    }
  });

  it('GAME OVER по исходу партии: окно конца (AZTEC и YOU WIN), кнопки мышью', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    app.openGameOver(2); // число: YOU WIN
    await app.settled();
    expect(app.gameOver!.layout.buttons.map(b => b.id)).toEqual(['ok', 'pause', 'replay']);
    const t0 = app.gameOver!.scroll.scroll;
    app.tick(1000000); // число: секунда — свиток едет
    expect(app.gameOver!.scroll.scroll).toBeGreaterThan(t0);
    const ok = app.gameOver!.layout.buttons.find(b => b.id === 'ok')!.rect;
    app.input({ kind: 'move', x: ok.x + 5, y: ok.y + 5 }); // число: внутри кнопки
    app.input({ kind: 'down', x: ok.x + 5, y: ok.y + 5, button: 0, qualifier: 0 });
    expect(app.render().px.some(v => v !== 0)).toBe(true);
    app.input({ kind: 'up', x: 1, y: 1, button: 0, qualifier: 0 }); // отпустил мимо — не нажата
    expect(app.gameOver).not.toBeNull();
    app.input({ kind: 'down', x: ok.x + 5, y: ok.y + 5, button: 0, qualifier: 0 });
    app.input({ kind: 'up', x: ok.x + 5, y: ok.y + 5, button: 0, qualifier: 0 });
    expect(app.gameOver).toBeNull();
    // YOU WIN: Ok → титры (этап 30, FUN_08145920), Escape (код 1, cCreditBitmap::vslot2) — в меню
    expect(app.credits?.index).toBe(0);
    app.input({ kind: 'key', code: 1, qualifier: 0 }); // число: eKeyCode Escape
    expect(app.credits).toBeNull();
    expect(app.shell.screen).toBe('menu');
  });
});
