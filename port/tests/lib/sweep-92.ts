// Этап 92, перебор (3) — критерий 3 STAGE.md: все провинции Prophecy (init.dat), вид хозяина и вход игрока с каждой точки
// входа через настоящий AppSession (сохранение → Load → правый щелчок по провинции на карте Realm, как человек), классика и веб.
// Проверяется: (а) у каждой постройки провинции после входа файлы стадии (ближний и дальний) загружены сессией; (б) камера на
// каждую постройку — центры клеток её следа накрыты не чёрным (≤ четверти — чёрный штрих рисунка, тень); (в) клетки карты
// с тайлом 0 внутри мира (37 (8,52), 38 (71,88), 41 (80,16), (88,64)): классика — чёрный ромб, как у оригинала ✅; веб — нет.
// Вход со стороны: один человек игрока из его провинции — в список точки входа k, провинция «под атакой» (mapEnterAllowed);
// вид хозяина — провинция отдана игроку (племя построек — прежнее: палитры хозяина).
import { expect } from 'vitest';
import { AppSession } from '../../src/app/session.ts';
import { AI_TRIBES, menOf, newGame, saveGame, type GameState } from '../../src/core/index.ts';
import { footprintCells } from '../../src/economy/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { realmProvinceAt } from '../../src/view/index.ts';
import type { Frame } from '../../src/view/frame.ts';
import { buildingFile, buildingImagePos } from '../../src/view/province/buildings.ts';
import { cellCenter } from '../../src/view/province/geometry.ts';
import { gameFile } from './data.ts';

const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, RIGHT = 2; // число: кнопка Load, слот 1, правая кнопка мыши
const FRAME_US = 83_334; // число: кадр провинции, мкс
const ENTER_FRAMES = 3; // число: кадров провинции после входа (догрузка картинок, расстановка)
const WIN = { x0: 0, x1: 640, y0: 30, y1: 570 }; // число: окно карты 640 × 540 под верхней полосой (кадр 800 × 600)
const AT = { x: 150, y: 100 }; // число: картинка постройки в окне
const BOX = 4; // число: полуширина квадрата у центра клетки тайла 0 (9 × 9)
/** Клетки с тайлом 0 внутри мира (провинция, x, y) — перебор карт в tests/feedback-92-59-blank.test.ts. */
export const BLANK_IN_WORLD: readonly [number, number, number][] = [[37, 8, 52], [38, 71, 88], [41, 80, 16], [41, 88, 64]];
/** Нет картинки стадии и у оригинала (оригинал падает) — tests/sweep-92.test.ts NO_IMAGE. */
const NO_IMAGE = new Set(['Scroll/3']);

/** Провинции, где для перебора убраны люди второго племени ИИ (init.dat: только 11). */
export const dropped = new Set<number>();

export type Mode = 'classic' | 'web';
export interface Visit { province: number; entry: number; buildings: number; problems: string[] }

const init = () => newGame(gameFile('data/campaign/init.dat'));
export const provinceCount = (): number => init().save.game.realm.provinces.items.length;
export const entryCount = (p: number): number => init().save.game.realm.provinces.items[p].enterPositions.length;

/** Начальное состояние: entry < 0 — вид хозяина, иначе — человек игрока у точки входа entry. */
function scenario(P: number, entry: number): GameState {
  const s = init(), g = s.save.game, R = g.realm.provinces.items, me = g.playerTribe;
  // init.dat: в провинции 11 (нейтралы, 7) — ещё 80 людей племени 6; вход в неё сразу со старта — «SetupBattleAI : More than one
  // tribe on the province» (так и у оригинала 📖: та же проверка, cBattleAI 0x8061c30). Перебор — о картинках: чужие хозяину
  // племена ИИ из провинции убираются (DROPPED).
  for (let t = 0; t < AI_TRIBES; t++) if (t !== me && t !== R[P].owner && R[P].men[t] && menOf(R[P].men[t]).length) { R[P].men[t] = { groups: [], singles: [] }; dropped.add(P); }
  if (entry < 0) { R[P].owner = me; return s; }
  const l = R.find(p => p.owner === me)!.men[me];
  const m = l.singles.length ? l.singles.shift()! : l.groups.shift()!.leader;
  R[P].enterPositions[entry].men.singles.push(m);
  R[P].underAttack = 1; g.realm.unk5c0++;
  return s;
}

export async function visit(mode: Mode, P: number, entry: number, typeName: (t: number) => string): Promise<Visit> {
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  const ev = (e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
  const click = (q: { x: number; y: number }, button = 0) => { ev({ kind: 'move', ...q }); ev({ kind: 'down', ...q, button }); ev({ kind: 'up', ...q, button }); };
  await app.importSave(saveGame(scenario(P, entry)), 0);
  click(LOAD); await app.settled(); app.tick(0);
  click(SLOT1); await app.settled(); app.tick(0);
  const v = app.realmView()!;
  let at: { x: number; y: number } | null = null;
  for (let y = 40; y < 560 && !at; y += 2) for (let x = 10; x < 790 && !at; x += 2) if (realmProvinceAt(app.res, v, x, y) === P) at = { x, y }; // число: шаг поиска точки провинции на карте Realm
  expect(at, `P${P}: точка на карте Realm`).not.toBeNull();
  click(at!, RIGHT); await app.settled(); app.tick(0);
  for (let k = 0; k < ENTER_FRAMES; k++) { app.tick(FRAME_US); await app.settled(); }
  expect([app.shell.screen, app.shell.province], `P${P} вход ${entry}`).toEqual(['game', P]);
  const problems: string[] = [];
  const camAt = (view: { x: number; y: number }): Frame => {
    (app as unknown as { shell: AppSession['shell'] }).shell = { ...app.shell, prov: { ...app.shell.prov!, view, viewId: 0 } };
    return app.render();
  };
  const px = (f: Frame, x: number, y: number) => { // мировая точка ближнего вида → пиксель кадра (null — вне окна карты)
    const sc = app.provinceScreen()!, sx = x - sc.view.x + WIN.x0, sy = y - sc.view.y + WIN.y0;
    return sx < WIN.x0 || sy < WIN.y0 || sx >= WIN.x1 || sy >= WIN.y1 ? null : f.px[sy * f.width + sx];
  };
  const p = app.game!.state.save.game.realm.provinces.items[P];
  for (const b of p.buildings) {
    const k = `${typeName(b.type)}/${b.stage}`;
    const files = [buildingFile(b), buildingFile(b, true)];
    if (NO_IMAGE.has(k)) { problems.push(`исключение ${k}`); continue; }
    const lost = files.filter(f => !f || !app.res.has(f));
    if (lost.length) { problems.push(`${k} #${b.index}: нет картинки ${lost.join(', ')}`); continue; }
    const pos = buildingImagePos(b), f = camAt({ x: pos.x - AT.x, y: pos.y - AT.y });
    let tot = 0, blk = 0;
    for (const q of footprintCells(b.type, b.x, b.y)) {
      const c = cellCenter(q.x, q.y), v0 = px(f, c.x, c.y);
      if (v0 === null) continue;
      tot++; if (v0 === 0) blk++;
    }
    if (!tot || blk * 4 > tot) problems.push(`${k} #${b.index} (${b.x},${b.y}): след чёрный — ${blk} из ${tot}`); // число: четверть (как sweep-92.test.ts)
  }
  for (const [pp, x, y] of BLANK_IN_WORLD) {
    if (pp !== P) continue;
    const c = cellCenter(x, y), f = camAt({ x: c.x - 320, y: c.y - 270 }); // число: клетка — в середине окна карты
    let blk = 0;
    for (let dy = -BOX; dy <= BOX; dy++) for (let dx = -BOX; dx <= BOX; dx++) if (px(f, c.x + dx, c.y + dy) === 0) blk++;
    const black = blk * 2 > (2 * BOX + 1) ** 2; // число: больше половины квадрата
    if (black !== (mode === 'classic')) problems.push(`тайл 0 (${x},${y}): ${black ? 'чёрный' : 'не чёрный'} (${blk})`);
  }
  return { province: P, entry, buildings: p.buildings.length, problems };
}
