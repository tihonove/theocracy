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
import { FB85_COMMANDER, FB85_K02, FB85_SWORDSMAN } from '../states/built/feedback-85.ts';
import { centerShift } from '../src/app/web-mode.ts';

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
const WEB_W = 1422; // число: ширина кадра веб-режима (как tests/hotkeys-69-web.test.ts)

async function enter(id = 'built/fb85-commander', web = false): Promise<AppSession> {
  const s = await cat.find(e => e.id === id)!.load(src);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(s)]]);
  const app = await AppSession.open(files, MODS, REGISTRY, saves, undefined, { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect, cx = web ? centerShift(app.frameWidth()) : 0; // веб: картинка 800 по центру
  click(app, { x: b.x + 5 + cx, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5 + cx, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, { x: TOWN25.x + cx, y: TOWN25.y }, RIGHT); await app.settled(); app.tick(0);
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

// Часть 3: предметы. Герой 7 с маской и щитом (built/fb85-hero7-items — «консольный», выделен), окно — клавишей c. Слоты: наведение со
// второго движения (✅ K03–K06), нажатие левой — снять/надеть (✅ K07, K10, K12), правая — ничего (✅ K11), отказ — предупреждение в
// полосе (✅ H2, K17); панель одного под окном не обновляется (✅ K09, K13). Классика и веб-режим (окно по центру широкого кадра).
describe('замечание 56: предметы в окне Character Info (классика и веб)', () => {
  const SLOT0 = { x: 375, y: 177 }, SLOT1 = { x: 497, y: 177 }, PARK = { x: 400, y: 590 }; // число: середины слотов, парковка — oracle85.py
  const DESC = { x: 130, y: 395, w: 380, h: 150 }; // число: описание (0x5a, 0x154) от окна — экран, 380×150
  /** Войти в 25, выделить «консольного» человека (бит 0x80 из состояния), показать панель, c — окно. */
  async function heroWin(id: string, web = false) {
    const app = await enter(id, web);
    const idx = men(app).find(m => m.unkF8 & 0x80 && m.heroId)!.index; // число: бит выделения
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [idx], selSlots: [idx] } };
    app.tick(0);
    if (!app.shell.prov!.panels?.side.open) key(app, SPACE);
    app.input({ kind: 'move', x: PARK.x + (web ? centerShift(app.frameWidth()) : 0), y: PARK.y }); key(app, KEY_C); await app.settled(); app.tick(0);
    expect(open(app)).toBe(idx);
    return { app, idx, cx: web ? centerShift(app.frameWidth()) : 0 };
  }
  const at = (p: { x: number; y: number }, cx: number, d = 0) => ({ x: p.x + cx + d, y: p.y + d });
  const mv = (app: AppSession, p: { x: number; y: number }) => { app.input({ kind: 'move', ...p }); app.tick(0); };
  /** Хеш области описания (кадр страницы, картинка 800 по центру). */
  const descSig = (app: AppSession, cx: number) => { const f = app.render(), q: number[] = []; for (let y = DESC.y; y < DESC.y + DESC.h; y += 2) for (let x = DESC.x; x < DESC.x + DESC.w; x += 2) q.push(f.px[y * f.width + x + cx]!); return q.join(); }; // число: шаг выборки

  for (const web of [false, true]) it(`${web ? 'веб' : 'классика'}: наведение — описание предмета; нажатие — снять (DEF 71 → 56), ещё — надеть; правая — ничего; панель одного — прежняя до закрытия`, async () => {
    const { app, idx, cx } = await heroWin('built/fb85-hero7-items', web);
    const hero = () => manOf(app, idx);
    expect(hero().max).toEqual(FB85_K02);
    const d0 = descSig(app, cx);
    mv(app, at(SLOT0, cx)); expect(app.shell.windows!.charPanel!.shown).toBeNull(); // одно движение — нет (✅ H2)
    mv(app, at(SLOT0, cx, 3)); expect(app.shell.windows!.charPanel!.shown).toBe(0); // ✅ K03
    const d1 = descSig(app, cx);
    expect(d1).not.toBe(d0);
    mv(app, at(SLOT1, cx)); mv(app, at(SLOT1, cx, 3)); expect(app.shell.windows!.charPanel!.shown).toBe(1); // ✅ K05
    mv(app, at(PARK, cx)); mv(app, at(PARK, cx, -2)); expect(app.shell.windows!.charPanel!.shown).toBeNull(); // ✅ K06
    expect(descSig(app, cx)).toBe(d0);
    // нажатие левой над маской — снять: в следующем такте флаг 0, Defense 56 (✅ K07); отпускание — ничего (✅ K08)
    mv(app, at(SLOT0, cx));
    app.input({ kind: 'down', ...at(SLOT0, cx), button: 0, qualifier: 0 }); app.tick(FRAME);
    expect([hero().items.map(i => i.flag), hero().cur[3], hero().max[3]]).toEqual([[0, 1], 56, 56]); // число: DEF без маски ✅ K07
    app.input({ kind: 'up', ...at(SLOT0, cx), button: 0, qualifier: 0 }); app.tick(FRAME);
    expect(hero().items.map(i => i.flag)).toEqual([0, 1]);
    expect(app.panelCtx()!.ui.frozenMan).toEqual({ man: idx, cur: FB85_K02, max: FB85_K02, xp: 0, flags: [1, 1] }); // панель одного — как на открытии ✅ K09
    app.input({ kind: 'down', ...at(SLOT0, cx), button: 0, qualifier: 0 }); app.tick(FRAME);
    app.input({ kind: 'up', ...at(SLOT0, cx), button: 0, qualifier: 0 }); app.tick(FRAME);
    expect([hero().items.map(i => i.flag), hero().max]).toEqual([[1, 1], FB85_K02]); // ✅ K10
    app.input({ kind: 'down', ...at(SLOT1, cx), button: RIGHT, qualifier: 0 }); app.tick(FRAME); // ✅ K11
    expect(hero().items.map(i => i.flag)).toEqual([1, 1]);
    app.input({ kind: 'up', ...at(SLOT1, cx), button: RIGHT, qualifier: 0 });
    app.input({ kind: 'down', ...at(SLOT1, cx), button: 0, qualifier: 0 }); app.tick(FRAME); // щит снят ✅ K12 (HP — предел 300)
    app.input({ kind: 'up', ...at(SLOT1, cx), button: 0, qualifier: 0 }); app.tick(FRAME);
    expect([hero().items.map(i => i.flag), hero().max]).toEqual([[1, 0], FB85_K02]);
    key(app, ESC);
    expect(open(app)).toBeNull();
    expect(app.panelCtx()!.ui.frozenMan).toBeUndefined(); // окно закрыто — по состоянию ✅ K13
  }, 180_000);

  it('отказ: копьё — «cannot use», вторая маска — «another of this type» — красной строкой в полосе, предмет не надет (✅ H2, K17)', async () => {
    for (const [id, slot, keyStr] of [['built/fb85-hero7-spear', SLOT0, 'warning_notallowedmitem'], ['built/fb85-hero2-masks', SLOT1, 'warning_mitemonetype']] as const) {
      const { app, idx } = await heroWin(id);
      const before = manOf(app, idx).items.map(i => i.flag);
      mv(app, slot);
      app.input({ kind: 'down', ...slot, button: 0, qualifier: 0 }); app.tick(FRAME); app.tick(FRAME);
      expect(manOf(app, idx).items.map(i => i.flag), id).toEqual(before);
      expect(app.log.some(e => (e as { type?: string }).type === 'itemWarning'), id).toBe(true);
      expect(JSON.stringify(app.msgBar), id).toContain(keyStr);
      expect(open(app), id).toBe(idx);
    }
  }, 180_000);

  it('тот же ввод — то же состояние: щелчки по слотам дважды — сохранения байт в байт; только наведение — как без окна', async () => {
    const run = async (clicks: boolean, look = true) => {
      const { app } = await heroWin('built/fb85-hero7-items');
      if (look) { mv(app, SLOT0); mv(app, { x: SLOT0.x + 3, y: SLOT0.y + 3 }); } // число: второе движение
      if (clicks) for (const p of [SLOT0, SLOT1]) { app.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); app.tick(FRAME); app.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); }
      for (let k = 0; k < 4; k++) app.tick(FRAME); // число: 4 кадра провинции
      key(app, ESC);
      app.tick(FRAME);
      return Buffer.from(saveGame(app.game!.state));
    };
    const [a, b] = [await run(true), await run(true)];
    expect(a.equals(b)).toBe(true);
    const [h, n] = [await run(false), await run(false, false)];
    expect(h.equals(n)).toBe(true);
    expect(a.equals(h)).toBe(false);
  }, 300_000);
});
