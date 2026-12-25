// Этап 101, замечание 61, путь человека в оболочке (классика и широкий веб-кадр, набор модулей /play.html — PLAY_MODULES):
// своему лучнику (у человека — подобрал после боя: лук надет, топор несёт ненадетым) щелчок по кнопке предмета панели одного
// (cVOMagicItemPanel, рамки (0x16, 0xcf) и (0x16 + 0x46, 0xcf) от cVOSelectedMan, кнопка (3, 3)) — предмет падает рядом
// (cVOMagicItemPanel::Notify 0x80d3030 → FUN_080a83b0) 📖. До этапа 101 команда dropItem уходила в unhandled.
// Группе (несколько выделенных) панели одного нет — кнопок предметов тоже (FUN_080cdb10 без cVOMagicItemPanel 📖, этап 85 ✅ A25).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { menOf, type GameEvent, type Man } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { ITEMS_AT, SIDE_RECT } from '../src/view/panels/index.ts';
import type { TextButton } from '../src/view/index.ts';
import { centerShift, type ModeId } from '../src/app/web-mode.ts';
import { restSide } from './lib/side-rest.ts';

const files = diskFiles();
const HOME = 25, ARCHER = 791, ARCHER2 = 792; // число: Halls of Freedom; лучники init.dat в 25
const SNAKE_BOW = 34, AXE = 15; // число: Snake Bow (без прибавок), Axe of Nature (лучнику не по касте — несёт ненадетым)
const KEY_ENTER = 0x48, KEY_SPACE = 0x51, FRAME = 83_334, SLIDE = 14; // число: eKeyCode Return, пробел; кадр провинции, мкс; кадров выезда
const WIDE = 1280; // число: ширина логического кадра веб-режима
type Pt = { x: number; y: number };

const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
const click = (app: AppSession, p: Pt) => { ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button: 0 }); ev(app, { kind: 'up', ...p, button: 0 }); };

async function start(mode: ModeId): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  if (mode === 'web') app.resize(WIDE);
  const menu = app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect;
  click(app, { x: menu.x + (menu.w >> 1) + centerShift(app.frameWidth()), y: menu.y + (menu.h >> 1) }); // веб: меню по центру кадра
  ev(app, { kind: 'key', code: KEY_ENTER, qualifier: 0 }); await app.settled(); app.tick(0);
  expect([app.shell.screen, app.shell.province]).toEqual(['game', HOME]);
  ev(app, { kind: 'key', code: KEY_SPACE, qualifier: 0 });
  for (let k = 0; k < SLIDE; k++) app.tick(FRAME);
  restSide(app);
  return app;
}
const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[HOME]!;
const man = (app: AppSession, i: number): Man => menOf(prov(app).men[0]!).find(m => m.index === i)!;
const ground = (app: AppSession) => (prov(app).men[9]?.singles ?? []).filter(o => o.caste === 5 && o.doing !== 10 && o.mitem?.item).map(o => o.mitem!.item!.type); // число: племя, каста cMitemObj, призрак
/** Центр кнопки предмета слота k (экран; веб — боковая панель у правого края). */
const itemAt = (app: AppSession, k: number): Pt => ({ x: SIDE_RECT.x + ITEMS_AT.x + 0x46 * k + 3 + 10 + (app.frameWidth() - 800), y: SIDE_RECT.y + ITEMS_AT.y + 3 + 10 }); // число: рамка (0x46·k, 0), кнопка (3, 3), внутрь 10; кадр оригинала 800

describe('замечание 61: лучник бросает подобранные предметы кнопками панели одного', () => {
  for (const mode of ['classic', 'web'] as ModeId[]) {
    it(`${mode}: слот 1 (топор, не надет), затем слот 0 (лук, надет) — оба на земле, unhandled нет`, async () => {
      const app = await start(mode);
      const ar = man(app, ARCHER);
      ar.items = [{ type: SNAKE_BOW, flag: 1, handle: ar.index }, { type: AXE, flag: 0, handle: ar.index }];
      app.shell.prov!.selectedMen = [ARCHER]; app.tick(0); restSide(app);
      click(app, itemAt(app, 1));
      app.tick(FRAME);
      expect(ar.items.map(i => i.type)).toEqual([SNAKE_BOW]);
      click(app, itemAt(app, 0));
      app.tick(FRAME);
      expect(ar.items).toEqual([]);
      expect(ground(app).sort()).toEqual([AXE, SNAKE_BOW]);
      const un = app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled').filter(e => e.command.type === 'dropItem');
      expect(un).toEqual([]);
    }, 120000);

    it(`${mode}: выделены двое — кнопок предметов нет, щелчок на их месте предмет не бросает`, async () => {
      const app = await start(mode);
      const ar = man(app, ARCHER);
      ar.items = [{ type: SNAKE_BOW, flag: 1, handle: ar.index }];
      app.shell.prov!.selectedMen = [ARCHER, ARCHER2]; app.tick(0); restSide(app);
      click(app, itemAt(app, 0));
      app.tick(FRAME);
      expect([ar.items.length, ground(app)]).toEqual([1, []]);
    }, 120000);
  }
});
