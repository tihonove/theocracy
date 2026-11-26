// Сохранения, сделанные ПОРТОМ через интерфейс (критерий 12 этапа 6): AppSession — тот же код, что на странице
// play.html; ввод — события мыши и клавиш, слот — байты из хранилища сохранений (у страницы — IndexedDB).
// Три сохранения разные по сути:
//   new-province — новая партия: Prophecy → Ok (провинция 25) → прокрутка и выделение → Escape → Realm → Save, слот 1,
//                  имя по умолчанию (дата);
//   s2-days-run  — сохранение каталога oracle/s2-days@X загружено через Load, время пущено на 5 суток (заглушки модулей),
//                  пауза → Save, слот 3, имя набрано с клавиатуры («PORT B 5»);
//   s0-slider    — oracle/s0-start@X → Load → провинция: прокрутка, дальний вид, рамка → Realm → бегунок перетащен,
//                  клавиша n (speedKey 50) → пауза → Save, слот 5;
//   s6-year-enter — oracle/s6-year@X → Load → провинция → Realm → Save, слот 9, имя «Year Six».
// new-province — новая партия порта: старт кампании оригинала (С6 этапа 5) сделан с этапа 7 (core/newgame.ts) — эталон
// её загружает без заставки, пересохраняет и входит в провинцию (записи — work/7-economy/port-saves, province_oracle.py).
// Сверка с эталоном — stages/6-shell/src/port_saves.py (загрузка, кадр Realm, пересохранение), записи —
// work/6-shell/port-saves/, манифест stages/6-shell/out/manifest-port-saves.sha256.
import { AppSession, slotPath } from '../../src/app/session.ts';
import { keyCodeOf } from '../../src/input/index.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { SLIDER, type TextButton } from '../../src/view/index.ts';
import { readSave, saveTitle } from '../../src/core/index.ts';
import { workFile } from './data.ts';

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyGameSettings, loadNormalize, readGameSettings, withTitle, writeSave, loadGame } from '../../src/core/index.ts';
import { stateLabFrame } from '../../src/app/lab-views.ts';
import { compareRgba } from '../../src/view/index.ts';
import { workDir } from './data.ts';
import { diffFrom } from './oracle.ts';
import { oracleFrame } from './shell-frames.ts';
import { restSide } from './side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

type Pt = { x: number; y: number };
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

export function click(app: AppSession, p: Pt, button = 0, qualifier = 0): void {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button, qualifier }); app.tick(0);
  app.input({ kind: 'up', ...p, button, qualifier }); app.tick(0);
  restSide(app);
}
export const key = (app: AppSession, code: number, qualifier = 0): void => { app.input({ kind: 'key', code, qualifier }); app.tick(0); restSide(app); };
const ESC = 1, ENTER = 0x48, RIGHT_ARROW = 0x33; // число: eKeyCode (KeyTableConvert)
/** Своя провинция на карте Realm (сценарий play этапа 0: rclick 421 352 — Halls of Freedom). */
export const OWN_PROVINCE_AT: Pt = { x: 421, y: 352 };

const menuBtn = (app: AppSession, id: string): TextButton => app.lay.menu.buttons.find(b => b.id === id)!;
const realmBtn = (app: AppSession, id: string) => app.lay.realm.find(b => b.id === id)!;

/** Prophecy → Ok: провинция 25. */
export async function newGame(app: AppSession): Promise<void> {
  click(app, center(menuBtn(app, 'single').rect));
  key(app, ENTER);
  await app.settled(); app.tick(0);
}
export async function toRealm(app: AppSession): Promise<void> { key(app, ESC); await app.settled(); app.tick(0); }

/** Realm → Save → слот → (имя) → Ok. Возвращает байты слота. */
export async function saveVia(app: AppSession, slot: number, typed?: string): Promise<Uint8Array> {
  click(app, center(realmBtn(app, 'save').rect));
  await app.settled();
  click(app, center(app.lay.saveLoad.slots[slot]));
  if (typed !== undefined) {
    key(app, keyCodeOf('End')); // курсор после даты (cVOEditRow::operator= ставит его в 0)
    for (let i = 0; i < 0x28; i++) key(app, keyCodeOf('Backspace')); // число: стереть дату (предел имени 0x28)
    for (const ch of typed) key(app, keyCodeOf(ch.toLowerCase()), ch !== ch.toLowerCase() ? 1 : 0);
  }
  click(app, center(app.lay.saveLoad.nameOk));
  await app.settled();
  const b = await app.saves.get(slotPath(slot));
  if (!b) throw new Error(`слот ${slot} пуст после сохранения`);
  return b;
}

/** Сохранение каталога этапа 5 (oracle/<состояние>@X) → слот 1 → меню Load → Realm. */
async function loadedFrom(state: string): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), workFile(`5-core/saves/${state}/X.tsg`)]]);
  const app = await AppSession.open(diskFiles(), {}, {}, saves);
  click(app, center(menuBtn(app, 'load').rect));
  await app.settled();
  click(app, center(app.lay.saveLoad.slots[0]));
  await app.settled(); app.tick(0);
  if (app.shell.screen !== 'realm') throw new Error(`${state}: Load не привёл в Realm`);
  return app;
}

export interface PortSave { name: string; slot: number; title: string; bytes: Uint8Array; note: string }

export async function buildPortSaves(): Promise<PortSave[]> {
  const files = diskFiles(), out: PortSave[] = [];

  { // A: новая партия, провинция с вводом, Realm, имя по умолчанию
    const app = await AppSession.open(files);
    await newGame(app);
    app.input({ kind: 'move', x: 400, y: 300 });
    key(app, RIGHT_ARROW);
    for (let i = 0; i < 4; i++) app.tick(83333); // число: кадры провинции (PROVINCE_FRAME_US)
    app.input({ kind: 'keyup', code: RIGHT_ARROW });
    app.input({ kind: 'move', x: 2, y: 32 }); app.tick(0);
    app.input({ kind: 'down', x: 2, y: 32, button: 0 }); app.tick(0);
    app.input({ kind: 'move', x: 790, y: 560 }); app.tick(0);
    app.input({ kind: 'up', x: 790, y: 560, button: 0 }); app.tick(0);
    await toRealm(app);
    const bytes = await saveVia(app, 0);
    out.push({ name: 'new-province', slot: 0, title: saveTitle(readSave(bytes)), bytes, note: 'новая партия → провинция 25 (прокрутка, выделение) → Realm → Save, слот 1, имя по умолчанию' });
  }
  { // B: сохранение каталога s2-days@X → Load → 5 суток на заглушках → пауза → Save с набранным именем
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), workFile('5-core/saves/s2-days/X.tsg')]]);
    const app = await AppSession.open(files, {}, {}, saves);
    click(app, center(menuBtn(app, 'load').rect));
    await app.settled();
    click(app, center(app.lay.saveLoad.slots[0]));
    await app.settled(); app.tick(0);
    const ms = app.game!.state.save.game.realm.msPerDay, d0 = app.game!.state.save.game.realm.day;
    click(app, center(realmBtn(app, 'pause').rect)); // пуск
    for (let i = 0; i < 5; i++) app.tick(ms * 1000); // число: мкс в мс — ровно сутки за такт
    click(app, center(realmBtn(app, 'pause').rect)); // пауза
    if (app.game!.state.save.game.realm.day !== d0 + 5) throw new Error(`s2-days-run: суток ${app.game!.state.save.game.realm.day - d0}`);
    const bytes = await saveVia(app, 2, 'PORT B 5');
    out.push({ name: 's2-days-run', slot: 2, title: 'PORT B 5', bytes, note: 'oracle/s2-days@X → Load → пуск, 5 суток (заглушки) → пауза → Save, слот 3, имя набрано' });
  }
  { // C: s0-start@X → Load → вход в свою провинцию (прокрутка, дальний вид, рамка) → Realm → бегунок, n → пауза → Save
    const app = await loadedFrom('s0-start');
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0);
    if (app.shell.screen !== 'game') throw new Error('s0-slider: не вошли в провинцию');
    app.input({ kind: 'move', x: 400, y: 300 });
    key(app, RIGHT_ARROW);
    for (let i = 0; i < 3; i++) app.tick(83333); // число: кадры провинции (PROVINCE_FRAME_US)
    app.input({ kind: 'keyup', code: RIGHT_ARROW });
    key(app, 0x27); // число: F2 — дальний вид
    app.input({ kind: 'move', x: 2, y: 32 }); app.tick(0);
    app.input({ kind: 'down', x: 2, y: 32, button: 0 }); app.tick(0);
    app.input({ kind: 'move', x: 630, y: 560 }); app.tick(0);
    app.input({ kind: 'up', x: 630, y: 560, button: 0 }); app.tick(0);
    await toRealm(app);
    const y = SLIDER.y + 3, x0 = SLIDER.x + 4; // число: точка на бегунке
    app.input({ kind: 'move', x: x0, y }); app.tick(0);
    app.input({ kind: 'down', x: x0, y, button: 0 }); app.tick(0);
    app.input({ kind: 'move', x: x0 + 20, y }); app.tick(0); // число: сдвиг бегунка
    app.input({ kind: 'up', x: x0 + 20, y, button: 0 }); app.tick(0);
    key(app, keyCodeOf('n')); // speedKey 50: время пущено, 20 мс/сутки
    click(app, center(realmBtn(app, 'pause').rect)); // пауза (такты нулевые — суток не прошло)
    const bytes = await saveVia(app, 4);
    out.push({ name: 's0-slider', slot: 4, title: saveTitle(readSave(bytes)), bytes, note: 'oracle/s0-start@X → Load → провинция (прокрутка, дальний вид, рамка) → Realm → бегунок, n (speedKey 50) → пауза → Save, слот 5' });
  }
  { // D: s6-year@X → Load → вход в провинцию и выход → Save, слот 9, имя с заглавными и строчными
    const app = await loadedFrom('s6-year');
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0);
    await toRealm(app);
    const bytes = await saveVia(app, 8, 'Year Six');
    out.push({ name: 's6-year-enter', slot: 8, title: 'Year Six', bytes, note: 'oracle/s6-year@X → Load → провинция → Realm → Save, слот 9, имя «Year Six»' });
  }
  return out;
}

// ---------------------------------------------------------------- сверка с эталоном (записи work/6-shell/port-saves)

export const PORT_SAVES_DIR = (): string => join(workDir(), '6-shell/port-saves');
export const RECREATE_PORT_SAVES = 'cd port && THEO_FULL=1 npx vitest run tests/full/oracle-port-saves.test.ts  (живой эталон, ~4 мин)';
export const sha256 = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

export interface PortSaveCheck {
  name: string;
  /** Новая партия порта (scenarioFlag ≠ 0): эталон показывает заставку кампании — пересохранения нет. */
  intro: boolean;
  loadingOk: boolean; savingOk: boolean; introShown: boolean;
  /** Байт пересохранения эталона, не совпавших с ожидаемым (с 0x40; ожидаемое — P после загрузки оригинала: Д-1 и Д-20). */
  qDiff: number; qLen: number;
  /** Кадр Realm эталона после загрузки P против кадра порта для того же состояния. */
  frame: { matched: number; total: number };
  /** Байт, где пересохранение эталона отличается от P как есть (без Д-1/Д-20) — для отчёта. */
  rawDiff: number;
}

/** Сверить запись эталона для сохранения порта p (файлы — в work/6-shell/port-saves/<имя>/). */
/** new-province и s6-year-enter: с этапа 7 (старт кампании core/newgame.ts; расстановка людей без места при входе
 *  core/placemen.ts — меняет P у s6-year-enter) их записи эталона снимает stages/7-economy/src/province_oracle.py в
 *  work/7-economy/port-saves/<имя>/ (там же кадр realm.png); сверка с входом в провинцию — tests/newgame-oracle.test.ts. */
const STAGE7 = ['new-province', 's6-year-enter'];
const recordDir = (name: string): string => STAGE7.includes(name) ? join(workDir(), '7-economy/port-saves', name) : join(PORT_SAVES_DIR(), name);
const frameSet = (name: string): string => STAGE7.includes(name) ? `../../7-economy/port-saves/${name}` : `port-save-${name}`;

export async function checkPortSave(p: PortSave): Promise<PortSaveCheck> {
  const d = recordDir(p.name);
  for (const f of ['P.tsg', 'game.log']) if (!existsSync(join(d, f))) throw new Error(`нет ${join(d, f)} — пересоздать: ${RECREATE_PORT_SAVES}`);
  const P = new Uint8Array(readFileSync(join(d, 'P.tsg')));
  if (sha256(P) !== sha256(p.bytes)) throw new Error(`${p.name}: P.tsg в work/ не то, что пишет порт сейчас — пересоздать: ${RECREATE_PORT_SAVES}`);
  const log = readFileSync(join(d, 'game.log'), 'latin1');
  const intro = readSave(P).game.scenarioFlag !== 0;
  const base = { name: p.name, intro, loadingOk: /^Loading OK/m.test(log), savingOk: /^Saving OK/m.test(log), introShown: /Initializing Campaign Game/.test(log) };
  if (intro) return { ...base, qDiff: -1, qLen: 0, frame: { matched: 0, total: 0 }, rawDiff: -1 };
  if (!existsSync(join(d, 'Q.tsg'))) throw new Error(`нет ${join(d, 'Q.tsg')} — пересоздать: ${RECREATE_PORT_SAVES}`);
  const Q = new Uint8Array(readFileSync(join(d, 'Q.tsg')));
  const gs = existsSync(join(d, 'gamesettings')) ? readGameSettings(new Uint8Array(readFileSync(join(d, 'gamesettings')))) : null;
  const q = readSave(Q);
  // что оригинал делает при загрузке: члены отрядов — в обратном порядке (Д-1), +0x51 — из .gamesettings (Д-20)
  const expected = writeSave(withTitle(applyGameSettings(loadNormalize(readSave(P)), gs), saveTitle(q)));
  const f = await stateLabFrame(diskFiles(), 'realm', loadGame(P));
  const r = compareRgba(f, oracleFrame(frameSet(p.name), 'realm'));
  return { ...base, qDiff: diffFrom(Q, expected), qLen: Q.length, frame: { matched: r.matched, total: r.total }, rawDiff: diffFrom(Q, P) };
}
