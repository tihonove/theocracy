// Кусок c0 сквозной партии (этап 13) — действия игрока эталона в порте: новая партия → провинция 25 → лагерь (клавиша L —
// build Tent в клетке под точкой экрана эталона) → рамка вокруг войска → правый клик по лагерю (manToBuilding) → лесопилка
// (Hut) в (24, 75), 8 рабов на стройку, 2 раба в казарму → Escape (leaveProvince). Общий код теста куска
// (`c0-start.test.ts`, сверка с c0.tsg) и партии целиком своим состоянием (`play-chain.test.ts`, начало партии — c0 порта).
// Лагерь — этап 20 (Р-1 этапа 13 закрыт). Точки экрана — stages/13-playthrough/src/play_oracle.py.
import { BUILDING_TYPES, type Building, type GameEvent, type GameState, type Man, type World } from '../../../src/core/index.ts';
import { mapWindow, menInRect, placeCellUnder, screenFromState } from '../../../src/view/province/index.ts';
import { FOOTPRINTS } from '../../../src/economy/index.ts';
import { combatPose } from '../../../src/app/combat-view.ts';
import { apply, frames, playMods } from './play.ts';

export const HOME = 25, HUT = 17, SLAVE = 25, BARRACK = 475; // число: Halls of Freedom; тип Hut (Lumberyard), каста раба, №казармы 25 (c0.tsg)
export const TENT = BUILDING_TYPES.indexOf('Tent');
export const CAMP_AT = { x: 250, y: 450 }, CAMP_CLICK = { x: 240, y: 440 }; // число: щелчок «поставить» и правый клик по лагерю (play_oracle.py CAMP_AT, CAMP_CLICK)
export const WARRIORS = { x0: 160, y0: 180, x1: 300, y1: 365 }; // число: рамка вокруг войска (play_oracle.py WARRIORS_RECT)
const WALK = 600; // число: предел кадров похода в лагерь (эталон ждал 12 с ≈ 144 кадра)
/** Кадры провинции действий эталона c0 (этап 13 их не записал): лагерь — после кадра 180, правый клик — после 305 ❓.
 *  Приказ — кадр W0 этапа 26 (тот же сценарий, те же паузы; fClickAfter 305); лагерь — подбор: порядок входа в лагерь =
 *  c0.tsg (24 из 24) на всём плато лагерь 178…182 × приказ 300…310, вне плато — нет (stages/26-battle-exact/out/notes-rng.md §5). */
export const C0_AT = { tent: 180, cmd: 305 } as const; // число: кадры (см. выше)
const SETTLE = 30; // число: кадров в провинции после назначений (у эталона — секунды; запасы и назначения от кадров не зависят)

export interface C0Run { ev: GameEvent[]; camp: Building; sel: Man[]; walk: number; inCamp: number; hut: Building }

/** Действия c0 над состоянием в Realm (новая партия): s меняется на месте; в конце — снова Realm. */
export function c0Actions(s: GameState, w: World, settle = SETTLE, at0: { tent?: number; cmd?: number } = C0_AT): C0Run {
  const ev: GameEvent[] = [], M = playMods(); // один набор модулей на всю провинцию
  ev.push(...apply(s, [{ type: 'enterProvince', province: HOME }], w, M));
  const until = (n?: number) => { while (n !== undefined && s.screen.kind === 'province' && s.screen.frames < n) ev.push(...frames(s, 1, w, M).ev); }; // кадр провинции действия (эталон: время щелчка)
  until(at0.tent);
  // камера при входе — из сохранения (как «Coord1» эталона); окно карты — по боковой панели
  const sc = screenFromState(s, HOME), win = mapWindow(sc.panel), view = sc.view;
  const tent = FOOTPRINTS[TENT]!; // клетка постановки — по курсору со сдвигом рамки (placeCellUnder, mouseState 5)
  const at = placeCellUnder(CAMP_AT, view, win, tent.w, tent.h);
  ev.push(...apply(s, [{ type: 'build', tribe: 0, province: HOME, building: TENT, x: at.x, y: at.y }], w, M));
  const p = s.save.game.realm.provinces.items[HOME];
  const camp = p.buildings.at(-1)!;
  // рамка вокруг войска (выделение порта, province-input: menInRect по рамке в мире ближнего вида)
  const r = { x: WARRIORS.x0 - win.x + view.x, y: WARRIORS.y0 - win.y + view.y, w: WARRIORS.x1 - WARRIORS.x0, h: WARRIORS.y1 - WARRIORS.y0 };
  const sel = menInRect(r, p, { x: r.x, y: r.y }, r, { pose: combatPose }).filter((m: Man) => m.tribe === 0 && m.cur[0] > 0);
  until(at0.cmd);
  // правый клик по лагерю: «в здание» (Man_CmdToBuilding); эталон ждал 12 с — люди дошли и вошли
  ev.push(...apply(s, [{ type: 'manToBuilding', tribe: 0, province: HOME, men: sel.map(m => m.index), building: camp.index }], w, M));
  const campNow = (): Building => s.save.game.realm.provinces.items[HOME].buildings.find(b => b.index === camp.index) ?? camp; // провинция и список построек могут пересобираться
  const walk = frames(s, WALK, w, M, () => campNow().menInside === sel.length);
  ev.push(...walk.ev);
  const inCamp = campNow().menInside;
  ev.push(...apply(s, [{ type: 'build', tribe: 0, province: HOME, building: HUT, x: 24, y: 75 }], w, M)); // число: клетка лесопилки (c0.tsg)
  const hut = p.buildings.at(-1)!;
  ev.push(...apply(s, [{ type: 'assignWorkers', tribe: 0, province: HOME, building: hut.index, caste: SLAVE, count: 8 }, // число: 8 рабов — c0.tsg
    { type: 'assignWorkers', tribe: 0, province: HOME, building: BARRACK, caste: SLAVE, count: 2 }], w, M)); // число: 2 раба — c0.tsg
  ev.push(...frames(s, settle, w, M).ev);
  ev.push(...apply(s, [{ type: 'leaveProvince' }], w, M));
  return { ev, camp, sel, walk: walk.n, inCamp, hut };
}
