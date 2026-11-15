// Окна миссий в игре (этап 12, кусок Г): AppSession (страница /play.html без браузера) на состояниях каталога
// states/built/mission-windows.ts — модуль миссий настоящий, остальные заглушки. События модуля → окна (src/app/missions/windows.ts):
// окно останавливает партию, Ok закрывает и время идёт дальше; конец партии — окно и главное меню; окно целей (клавиша m);
// «бежать» окна выхода — missionsFailAll. Источник поведения — stages/12-missions/out/formulas.md §7, scenarios.md (✅).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { shellToProvince } from '../src/app/shell.ts';
import { loadGame, saveGame, type GameState } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { MISSION_WINDOW_STATES } from '../states/built/mission-windows.ts';
import { MISSION_STATES } from '../states/built/missions.ts';
import { gameFile } from './lib/data.ts';
import { createFrame } from '../src/view/index.ts';
import { paintMissionInfo } from '../src/view/missions/index.ts';
import { infoRequestOf, missionsReal, objectivesEnabled, objectivesOf } from '../src/app/missions/windows.ts';
import { resolveModules } from '../src/core/index.ts';

const files = diskFiles();
const RETURN = 0x48, M_KEY = 0x18; // число: eKeyCode Return, m
const FRAME_US = 83333; // число: кадр провинции, мкс (как dt лаборатории)
/** Конец партии в первом кадре (не в каталоге: на заглушках сутки бы не шли): 25 — нейтралам (AZTEC) или испанцам (SPAIN ✅ С16). */
const DEFEAT: Readonly<Record<string, number>> = { 'defeat-aztec': 7, 'defeat-spain': 6 }; // число: племена — нейтралы, испанцы
const built = (id: string): GameState => {
  const init = loadGame(gameFile('data/campaign/init.dat'));
  if (DEFEAT[id] !== undefined) {
    const s = MISSION_STATES.find(x => x.id === 'missions-day1')!.build(init);
    s.save.game.realm.provinces.items[25].owner = DEFEAT[id]; // число: провинция 25 — единственная у игрока
    return s;
  }
  return [...MISSION_WINDOW_STATES, ...MISSION_STATES].find(x => x.id === id)!.build(init);
};
const key = (app: AppSession, code: number) => app.input({ kind: 'key', code, qualifier: 0 });

/** Партия из состояния на экране Realm, время пущено. */
async function realmOf(id: string): Promise<AppSession> {
  const app = await AppSession.open(files, 'missions=original', REGISTRY);
  app.startGame(saveGame(built(id)));
  await app.settled();
  app.shell = { ...app.shell, screen: 'realm' };
  app.game!.runner.send({ type: 'resume' });
  return app;
}
/** Такты, пока не откроется окно миссии (или конец партии). */
async function untilWindow(app: AppSession, n = 40): Promise<void> { // число: предел тактов (сутки — 12 кадров)
  for (let i = 0; i < n && !app.missionWins.info && !app.gameOver; i++) { app.tick(FRAME_US); await app.settled(); }
}

describe('событие missionInfo → запрос окна', () => {
  it('картинки — data/mission/<имя>.raw; не missionInfo — null', () => {
    expect(infoRequestOf({ type: 'missionInfo', mission: 1, text: 'mission01_info', bg: 'n1', overlay: 'lib' }))
      .toEqual({ mission: 1, text: 'mission01_info', images: ['data/mission/n1.raw', 'data/mission/lib.raw'] });
    expect(infoRequestOf({ type: 'enteredProvince', province: 1 })).toBeNull();
    expect(missionsReal(resolveModules('', REGISTRY))).toBe(false);
    expect(missionsReal(null)).toBe(false);
  });
});

describe('окна в игре (missions=original, остальное — заглушки)', () => {
  it('брифинг М1: окно на следующих сутках, партия стоит, Ok — время идёт дальше ✅ С3', { timeout: 120_000 }, async () => {
    const app = await realmOf('mw-m1-eve');
    await untilWindow(app);
    const w = app.missionWins.info!;
    expect(w).toMatchObject({ mission: 1, text: 'mission01_info', images: ['data/mission/n1.raw', 'data/mission/lib.raw'] });
    expect(w.layout.buttons.map(b => b.id)).toEqual(['ok', 'pause', 'replay']);
    const day = app.game!.state.save.game.realm.day, tick = app.game!.state.tick;
    for (let i = 0; i < 30; i++) app.tick(FRAME_US); // число: 30 кадров — сутки бы прошли
    expect(app.game!.state.tick).toBe(tick); // партия стоит
    expect(app.missionWins.info!.scroll.scroll).toBeGreaterThan(w.scroll.scroll); // свиток едет
    const f = createFrame();
    paintMissionInfo(f, app.res, app.missionWins.info!);
    const r = app.render();
    expect(r.px.slice(800 * 100, 800 * 101)).toEqual(f.px.slice(800 * 100, 800 * 101)); // число: строка 100 — окно без указателя
    key(app, RETURN);
    expect(app.missionWins.info).toBeNull();
    expect(app.missionWins.modal).toBe(false);
    for (let i = 0; i < 30; i++) app.tick(FRAME_US); // число: 30 кадров
    expect(app.game!.state.save.game.realm.day).toBeGreaterThan(day);
  });

  it('окно активации М3: сразу при P(28) ✅ С2', { timeout: 120_000 }, async () => {
    const app = await realmOf('mw-m3-activate-eve');
    await untilWindow(app);
    expect(app.missionWins.info).toMatchObject({ mission: 3, text: 'mission03_info', images: ['data/mission/h1.raw', 'data/mission/scb.raw'] });
  });

  it('брифинг М9 и текст о Змее (Dragon0)', { timeout: 120_000 }, async () => {
    for (const [id, text] of [['mw-m9-eve', 'mission09_text_i0'], ['mw-dragon0-eve', 'mission06_info']] as const) {
      const app = await realmOf(id);
      await untilWindow(app);
      expect(app.missionWins.info?.text, id).toBe(text);
    }
  });

  it('GAME OVER (SPAIN) и (AZTEC) в первом кадре; Ok → главное меню ✅ С16', { timeout: 120_000 }, async () => {
    for (const [id, code] of [['defeat-spain', 0], ['defeat-aztec', 1]] as const) { // число: коды конца партии
      const app = await realmOf(id);
      await untilWindow(app, 3); // число: 3 кадра
      expect(app.gameOver?.code, id).toBe(code);
      key(app, RETURN);
      expect(app.shell.screen).toBe('menu');
      expect(app.game).toBeNull();
      expect(app.missionWins.modal).toBe(false);
    }
  });

  it('вход в 11 (М8): окно s0 при входе; клавиша m — окно целей; Return закрывает', { timeout: 120_000 }, async () => {
    const app = await realmOf('missions-day1');
    const s = app.game!.state;
    expect(objectivesEnabled(s, app.game!.runner.modules, 11)).toBe(true); // число: провинция 11
    expect(objectivesOf(s, 11)).toEqual({ name: 'mission_name_08', items: [{ text: 'mission08_obj_0', done: false }] }); // число: провинция 11
    expect(objectivesOf(s, 25)).toBeNull(); // число: провинция 25 — миссий нет
    app.shell = shellToProvince(app.shell, 11, app.frames); // число: провинция 11
    (app as unknown as { act(a: unknown): void }).act({ type: 'enterProvince', province: 11 });
    await app.settled();
    await untilWindow(app, 2); // число: 2 кадра
    expect(app.missionWins.info?.text).toBe('mission08_text_s0');
    key(app, RETURN);
    expect(app.missionWins.info).toBeNull();
    expect(app.provinceScreen()?.top.disabled?.has('mo')).toBe(false); // кнопка целей доступна
    key(app, M_KEY);
    await app.settled();
    expect(app.missionWins.objectives).toEqual({ name: 'mission_name_08', items: [{ text: 'mission08_obj_0', done: false }] });
    const tick = app.game!.state.tick;
    app.tick(FRAME_US);
    expect(app.game!.state.tick).toBe(tick); // окно целей модально
    app.render();
    key(app, RETURN);
    expect(app.missionWins.objectives).toBeNull();
  });

  it('М3 идёт, в 28 нет людей игрока: окно итога «провал» через 26 кадров провинции ✅ Б2', { timeout: 120_000 }, async () => {
    const app = await realmOf('mw-m3-fail-enter');
    app.shell = shellToProvince(app.shell, 28, app.frames); // число: провинция 28
    (app as unknown as { act(a: unknown): void }).act({ type: 'enterProvince', province: 28 });
    await app.settled();
    await untilWindow(app, 60); // число: предел кадров
    expect(app.missionWins.info).toMatchObject({ mission: 3, text: 'mission03_text_f0', images: ['data/mission/t1.raw', 'data/mission/sl2b.raw'] });
  });

  it('«бежать» окна выхода (provinceEscape) — сначала missionsFailAll', { timeout: 120_000 }, async () => {
    const app = await realmOf('missions-day1');
    const sent: string[] = [], send = app.game!.runner.send.bind(app.game!.runner);
    app.game!.runner.send = c => { sent.push(c.type); send(c); };
    (app as unknown as { act(a: unknown): void }).act({ type: 'command', command: { type: 'provinceEscape', tribe: 0, province: 11 } }); // число: провинция 11
    expect(sent.slice(0, 2)).toEqual(['missionsFailAll', 'provinceEscape']);
  });

  it('на заглушке миссий кнопки целей нет', async () => {
    const app = await AppSession.open(files, '', REGISTRY);
    app.startGame(saveGame(built('missions-day1')));
    expect(objectivesEnabled(app.game!.state, app.game!.runner.modules, 11)).toBe(false); // число: провинция 11
  });
});
