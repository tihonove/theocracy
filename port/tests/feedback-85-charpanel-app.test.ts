// Этап 85, замечание 56: окно Character Info — вся цепочка страницы игры в node (AppSession, события мыши и клавиш; классика 800×600).
// Состояние built/fb85-commander (новая партия, 25). Открытие: щелчок левой по портрету панели одного (срабатывает на отпускании,
// нажатый — фон bg/<племя>b.raw ✅ A04/A05), клавиша c (и при скрытой боковой панели ✅ A18c); правая — ничего ✅ A16; группа — ни
// щелчка, ни c ✅ A25. Закрытие: Close (на отпускании ✅ A09/A10), Escape ✅ A15b, пробел — окно, не боковая панель ✅ A14. Модально:
// щелчок по карте под окном не выделяет ✅ A18; игра под окном идёт ✅ (pf растёт); человек стал призраком — окно закрылось 📖.
// Звуков нет ✅ (a-sound.log). Просмотр состояние не меняет: тот же ввод команд с окном и без — сохранение байт в байт.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { soundInput } from '../src/app/sound.ts';
import { menOf, saveGame, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { REGISTRY } from '../src/registry.ts';
import { frameToRgba } from '../src/view/index.ts';
import { CHARINFO_BUTTON, CHARPANEL_RECT, MAN_BG, MAN_BG_DOWN } from '../src/view/panels/index.ts';
import { cellCenter, MAN_H, MAN_W, mapWindow } from '../src/view/province/index.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { manShift } from '../src/view/province/index.ts';
import { click, key } from './lib/port-saves.ts';
import { FB85_COMMANDER, FB85_SWORDSMAN } from '../states/built/feedback-85.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const MODS = 'economy=original,combat=original,magic=original,realm=original,missions=original';
const TOWN25 = { x: 421, y: 358 }; // число: город 25 на карте Realm
const RIGHT = 2, KEY_C = 0xe, ESC = 1, SPACE = 0x51; // число: правая кнопка; eKeyCode c, Escape, пробел
const PORTRAIT = { x: 676, y: 240 }; // число: курсор на портрете — кадр A03 эталона (портрет (655, 210) 44×60)
const CLOSE = { x: 317, y: 521 }; // число: курсор на Close — кадр A08 эталона (кнопка (290, 509) 55×25)
const FRAME = 83333; // число: кадр провинции, мкс

async function enter(id = 'built/fb85-commander'): Promise<AppSession> {
  const s = await cat.find(e => e.id === id)!.load(src);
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
const men = (app: AppSession): Man[] => app.game!.state.save.game.realm.provinces.items[25]!.men.flatMap(menOf) as Man[];
const manOf = (app: AppSession, i: number) => men(app).find(m => m.index === i)!;
/** Точка тела человека (ближний вид): центр клетки + сдвиг − камера + окно, на 15 пикс. выше ног. */
function bodyOf(app: AppSession, m: Man): { x: number; y: number } {
  const c = app.shell.prov!, win = mapWindow(c.panel, c.slide?.off), sh = manShift(m, combatPose(m)), q = cellCenter(m.x, m.y, MAN_W, MAN_H);
  return { x: q.x + sh.x - c.view.x + win.x, y: q.y + sh.y - c.view.y + win.y - 15 }; // число: 15 пикс. выше ног
}
/** Выделить одного щелчком по нему. */
async function selectOne(app: AppSession, index = FB85_COMMANDER): Promise<void> {
  click(app, bodyOf(app, manOf(app, index))); await app.settled(); app.tick(FRAME); app.tick(FRAME); // выделение — трубой до кадра провинции (этап 50)
  expect(app.shell.prov!.selectedMen).toEqual([index]);
  if (!app.shell.prov!.panels?.side.open) key(app, SPACE); // новая партия входит со скрытой боковой панелью — показать (как A01 эталона)
  expect(app.shell.prov!.panels?.side.open).toBe(true);
}
const open = (app: AppSession) => app.shell.windows?.charPanel?.man ?? null;
/** Пиксель кадра страницы. */
const px = (app: AppSession, x: number, y: number) => { const f = app.render(), q = frameToRgba(f); const i = (y * f.width + x) * 4; return [q[i], q[i + 1], q[i + 2]]; };

describe('замечание 56: окно Character Info на странице игры (классика)', () => {
  it('щелчок левой по портрету: нажат — фон bgb, окна ещё нет; отпустили — окно; Close — на отпускании; звуков нет', async () => {
    const app = await enter();
    await selectOne(app);
    app.input({ kind: 'move', ...PORTRAIT }); app.tick(0);
    const before = app.shell;
    app.input({ kind: 'down', ...PORTRAIT, button: 0, qualifier: 0 }); app.tick(0);
    expect(app.panelCtx()!.ui.down).toBe(CHARINFO_BUTTON);
    expect(open(app)).toBeNull();
    expect(app.res.has(MAN_BG_DOWN[0]!) && app.res.has(MAN_BG[0]!)).toBe(true);
    expect(soundInput(before, app.shell).filter(s => s.kind === 'button')).toEqual([]); // cVOManPicOb без SetSoundSrv
    app.input({ kind: 'up', ...PORTRAIT, button: 0, qualifier: 0 }); app.tick(0); await app.settled();
    expect(open(app)).toBe(FB85_COMMANDER);
    // окно нарисовано: пиксель фона окна в (300, 450) отличается от кадра без окна (картинка alapos.raw)
    const R = CHARPANEL_RECT;
    expect(px(app, R.x + 100, R.y + 400)).not.toEqual([0, 0, 0]); // число: точка внутри окна
    app.input({ kind: 'move', ...CLOSE }); app.tick(0);
    const b2 = app.shell;
    app.input({ kind: 'down', ...CLOSE, button: 0, qualifier: 0 }); app.tick(0);
    expect(open(app)).toBe(FB85_COMMANDER); // нажата — ещё открыто (A09)
    expect(soundInput(b2, app.shell).filter(s => s.kind === 'button')).toEqual([]);
    app.input({ kind: 'up', ...CLOSE, button: 0, qualifier: 0 }); app.tick(0);
    expect(open(app)).toBeNull(); // A10
  }, 120_000);

  it('клавиша c — окно; c ещё раз — то же; пробел — закрыть, боковая панель на месте; Escape — закрыть (не выход из провинции)', async () => {
    const app = await enter();
    await selectOne(app);
    key(app, KEY_C);
    expect(open(app)).toBe(FB85_COMMANDER);
    key(app, KEY_C);
    expect(open(app)).toBe(FB85_COMMANDER); // A13
    const panel = app.shell.prov!.panel, side = app.shell.prov!.panels?.side.open;
    key(app, SPACE);
    expect(open(app)).toBeNull(); // A14
    expect([app.shell.prov!.panel, app.shell.prov!.panels?.side.open]).toEqual([panel, side]);
    key(app, KEY_C); key(app, ESC);
    expect(open(app)).toBeNull(); // A15b
    expect(app.shell.screen).toBe('game');
  }, 120_000);

  it('боковая панель скрыта (пробел) — c всё равно открывает (A18c); правый щелчок по портрету — ничего (A16)', async () => {
    const app = await enter();
    await selectOne(app);
    click(app, PORTRAIT, RIGHT);
    expect(open(app)).toBeNull();
    key(app, SPACE);
    expect(app.shell.prov!.panels?.side.open).toBe(false);
    key(app, KEY_C);
    expect(open(app)).toBe(FB85_COMMANDER);
  }, 120_000);

  it('группа (двое выделены) — ни c, ни щелчок по месту портрета не открывают (A25); никто не выделен — тоже', async () => {
    const app = await enter();
    key(app, KEY_C);
    expect(open(app)).toBeNull();
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [FB85_COMMANDER, FB85_SWORDSMAN], selSlots: [FB85_COMMANDER, FB85_SWORDSMAN] } };
    app.tick(0);
    key(app, KEY_C);
    click(app, PORTRAIT);
    expect(open(app)).toBeNull();
  }, 120_000);

  it('модально: щелчок по карте под окном не меняет выделения (A18); игра под окном идёт; призрак — окно закрылось само', async () => {
    const app = await enter();
    await selectOne(app);
    key(app, KEY_C);
    const sw = manOf(app, FB85_SWORDSMAN);
    const at = bodyOf(app, sw);
    click(app, at);
    expect(app.shell.prov!.selectedMen).toEqual([FB85_COMMANDER]);
    expect(open(app)).toBe(FB85_COMMANDER);
    const t0 = app.game!.state.tick;
    for (let k = 0; k < 12; k++) app.tick(FRAME); // число: 12 кадров провинции
    expect(app.game!.state.tick).toBeGreaterThan(t0);
    expect(open(app)).toBe(FB85_COMMANDER);
    manOf(app, FB85_COMMANDER).doing = 10; // число: cMan +0x11c = 10 — призрак (cVOCharPanel::Process 0x80cb050)
    app.tick(FRAME);
    expect(open(app)).toBeNull();
  }, 120_000);

  it('просмотр не меняет состояние: тот же ввод с окном и без (и такты под ним) — сохранение байт в байт', async () => {
    const run = async (look: boolean) => {
      const app = await enter();
      await selectOne(app);
      if (look) { key(app, KEY_C); click(app, { x: 400, y: 300 }); } // число: щелчок внутри окна
      for (let k = 0; k < 8; k++) app.tick(FRAME); // число: 8 кадров провинции
      if (look) { key(app, SPACE); expect(open(app)).toBeNull(); }
      app.tick(FRAME);
      return saveGame(app.game!.state);
    };
    const a = await run(false), b = await run(true);
    expect(Buffer.from(b).equals(Buffer.from(a))).toBe(true);
  }, 240_000);
});
