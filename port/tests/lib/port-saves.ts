// Сохранения, сделанные ПОРТОМ через интерфейс (критерий 12 этапа 6): AppSession — тот же код, что на странице
// play.html; ввод — события мыши и клавиш, слот — байты из хранилища сохранений (у страницы — IndexedDB).
// Три сохранения разные по сути:
//   new-province — новая партия: Prophecy → Ok (провинция 25) → прокрутка и выделение → Escape → Realm → Save, слот 1,
//                  имя по умолчанию (дата);
//   s2-days-run  — сохранение каталога oracle/s2-days@X загружено через Load, время пущено на 5 суток (заглушки модулей),
//                  пауза → Save, слот 3, имя набрано с клавиатуры («PORT B 5»);
//   slider       — новая партия → Realm → бегунок шкалы перетащен, клавиша n (speedKey 50) → пауза → Save, слот 5.
// Сверка с эталоном — stages/6-shell/src/port_saves.py (загрузка, кадр Realm, пересохранение), записи —
// work/6-shell/port-saves/, манифест stages/6-shell/out/manifest-port-saves.sha256.
import { AppSession, slotPath } from '../../src/app/session.ts';
import { keyCodeOf } from '../../src/input/index.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { SLIDER, type TextButton } from '../../src/view/index.ts';
import { readSave, saveTitle } from '../../src/core/index.ts';
import { workFile } from './data.ts';

type Pt = { x: number; y: number };
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

export function click(app: AppSession, p: Pt, button = 0, qualifier = 0): void {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button, qualifier }); app.tick(0);
  app.input({ kind: 'up', ...p, button, qualifier }); app.tick(0);
}
export const key = (app: AppSession, code: number, qualifier = 0): void => { app.input({ kind: 'key', code, qualifier }); app.tick(0); };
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
    for (let i = 0; i < 0x28; i++) key(app, keyCodeOf('Backspace')); // число: стереть дату (предел имени 0x28)
    for (const ch of typed) key(app, keyCodeOf(ch.toLowerCase()), ch !== ch.toLowerCase() ? 1 : 0);
  }
  click(app, center(app.lay.saveLoad.nameOk));
  await app.settled();
  const b = await app.saves.get(slotPath(slot));
  if (!b) throw new Error(`слот ${slot} пуст после сохранения`);
  return b;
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
  { // C: новая партия → Realm → бегунок перетащен, клавиша n → пауза → Save
    const app = await AppSession.open(files);
    await newGame(app);
    await toRealm(app);
    const y = SLIDER.y + 3, x0 = SLIDER.x + 4; // число: точка на бегунке (значение 1)
    app.input({ kind: 'move', x: x0, y }); app.tick(0);
    app.input({ kind: 'down', x: x0, y, button: 0 }); app.tick(0);
    app.input({ kind: 'move', x: x0 + 20, y }); app.tick(0); // число: сдвиг бегунка
    app.input({ kind: 'up', x: x0 + 20, y, button: 0 }); app.tick(0);
    key(app, keyCodeOf('n')); // speedKey 50: время пущено, 20 мс/сутки
    click(app, center(realmBtn(app, 'pause').rect)); // пауза (такты нулевые — суток не прошло)
    const bytes = await saveVia(app, 4);
    out.push({ name: 'slider', slot: 4, title: saveTitle(readSave(bytes)), bytes, note: 'новая партия → Realm → бегунок, n (speedKey 50) → пауза → Save, слот 5' });
  }
  return out;
}
