// М11 The Mountain Fortress — cMission_TheWall, провинция 2 📖 formulas.md §2.11.
import { COMPLETE, INITIALIZED, M, RESULT, TRIBES } from '../handler.ts';
import { alive } from '../people.ts';
import { CASTE, ITEM, dropItem, manByIndex, menIn, placeHero, placeManCfg } from '../body.ts';
import { BASE, activate, briefing, changeOwner, failOnLeave, noPlayerMen, outcomeText, player, province, showInfo, textKey, type MCtx, type MissionDescr } from './base.ts';
import { buildTargets, captureTargets, targetsLeft } from './targets.ts';
import { editMap, fogOnMap, manStep, manToCell, type MapCellEdit } from '../../core/index.ts';

const HERO = { x: 0x47, y: 0x13a, id: 0x11 }; // число: герой каста 0x23 игрока в (0x47, 0x13a), имя 0x11 (Start 0x821dac0)
const MARK = 1; // число: man+0x28 & 1 — отмеченные люди (метка карты: жрецы Pyrama2 в init.dat ✅ сохранение)
const NOT_COUNTED = 9; // число: племя 9 не считается (Start 0x821dac0)
const AXE_AT = { x: 0xa4, y: 0x98 }; // число: cMI_Axe_of_Flame на землю (Finish 0x821e730)
/** Тайлы стены (Check 0x821e130), по очереди 📖. */
const WALL_TILES: readonly (readonly [number, number])[] = [[0x27, 99], [0x26, 100], [0x27, 100], [0x27, 101]]; // число: тайлы стены
const WALL_FIRE_COUNTER = 10; // число: cWallDestruct::vslot2 0x8215b00 — счётчик +0x10 == 10 → FUN_08215c30
const NEIGHBOURS = [0, 1, 2, 3, 4, 5, 6, 7]; // число: 8 соседей — таблица prov+0x400bc (смещения направлений 0…7)
const MAN_X = 3; // число: клетка карты = 3 клетки людей по x и y (cProvince, специальная клетка — placemen.ts)

/** Check 0x821e130, по тайлам стены по очереди: в тайле есть люди игрока — u32 [6] клетки карты >> 4·игрок & 0xf ≠ 0 (счётчик
 *  людей племени в клетке, который ведёт cProvince::Appear 0x81d1a80: += 1 << 4·племя; ✅ этап 41 — u32 [6] в памяти эталона =
 *  людям на карте по клеткам, tests/verify-41g-fog.test.ts; это не туман: до этапа 41 порт считал его «тайл открыт игроку» ❓ и
 *  не проверял), и человек с cMI_Symbol_of_Power (0x2f) в items[0]/items[1] (любого племени) — в центральной клетке тайла или в
 *  8 соседних по направлениям 0…7 (таблица prov+0x400bc — смещения направлений ✅ этап 41 d-wall: память эталона; до этапа
 *  порт брал «±1 по x и y» ❓ — с (x±1, y∓1) не тех и без (x, y±2)); центр тайла (x, y) — (3x + (~y & 1), 3y) 📖. */
function keyAtWall(c: MCtx): boolean {
  const all = province(c).men.flatMap(menIn).filter(alive);
  const men = all.filter(m => m.items.slice(0, 2).some(it => it.type === ITEM.Symbol_of_Power)); // число: два слота
  for (const [tx, ty] of WALL_TILES) {
    if (!all.some(m => m.tribe === player(c) && fogOnMap(m) && sameTile(manToCell(m.x, m.y), tx, ty))) continue; // число: u32 [6] — племя игрока
    const cx = tx * MAN_X + (~ty & 1), cy = ty * MAN_X;
    const cells = [{ x: cx, y: cy }, ...NEIGHBOURS.map(d => manStep(cx, cy, d))];
    if (men.some(m => cells.some(q => q.x === m.x && q.y === m.y))) return true;
  }
  return false;
}
const sameTile = (c: { x: number; y: number }, tx: number, ty: number): boolean => c.x === tx && c.y === ty;

/** FUN_08215c30 (cWallDestruct): три клетки карты провинции — байт [0] и тайл u16 [2] пишутся целиком (байт [5] |= 0x80 —
 *  «перерисовать клетку», FUN_08075040; порт рисует кадр целиком) 📖: (0x28, 0x5f) := 5 / 0x6c, (0x28, 0x60) := 2 / 0x19e,
 *  (0x29, 0x61) := 5 / 0x65. Затем клетки людей (121, 288) — центр тайла (0x28, 0x60) — и 8 соседей (prov+0x400bc) := тип 2 и
 *  запись таблицы маршрутов тайла (0x28, 0x60) := 0x7fff («свободно»). Эти 9 клеток людей — ровно клетки людей тайла
 *  (0x28, 0x60) (таблица DAT_0865a420), а тип клетки людей и барьер TD у порта берутся из байта [0] карты (combat/grid.ts) —
 *  поэтому правка карты (core/mapedit.ts) даёт и проходимость, и путь ✅ этап 41 d-wall (память эталона до/после). */
export const WALL_DOWN: readonly MapCellEdit[] = [ // число: FUN_08215c30 — клетки, тип, тайл
  { x: 0x28, y: 0x5f, type: 5, tile: 0x6c }, // число: FUN_08215c30
  { x: 0x28, y: 0x60, type: 2, tile: 0x19e }, // число: FUN_08215c30
  { x: 0x29, y: 0x61, type: 5, tile: 0x65 }, // число: FUN_08215c30
];
export function wallDown(c: { s: MCtx['s']; P: MCtx['P']; ctx: MCtx['ctx'] }, prov: number, animated: boolean): void {
  editMap(c.s, prov, WALL_DOWN);
  c.ctx.emit({ type: 'wallDestroyed', province: prov, animated });
}

/** cWallDestruct (vtable 0x83a8be0, 0x1c байт) — объект ufoList открытой провинции (prov vslot +0x9c — в хвост ufoList); в .tsg
 *  его нет (cProvince::Save не трогает ufoList 📖, anim-ufo.md этапа 25): живое состояние, как лодка cPunt (Province.punts).
 *  +0x14/+0x18 — точка мира (конструктор 0x8215670 из DAT_08660ca0/ca4 = (0xecf, 0xb21) — статический инициализатор
 *  cMission_WallChecker.c 📖), +0x10 — счётчик кадров (0 — конструктор), он же кадр walldestruct.sp0 (vslot3 0x8215700). */
export interface WallUfo { x: number; y: number; counter: number }

declare module '../../core/save/types.ts' {
  interface Province {
    /** cWallDestruct в ufoList открытой провинции (М11, этап 51) — живое состояние, в .tsg нет; рисует вид (app/wall-view.ts). */
    wallUfo?: WallUfo | null;
  }
}

/** Точка cWallDestruct (DAT_08660ca0 = 0xecf, DAT_08660ca4 = 0xb21 — cMission_WallChecker.c, статический инициализатор) 📖. */
export const WALL_UFO_AT = { x: 0xecf, y: 0xb21 }; // число: DAT_08660ca0/ca4
/** Число кадров data/8/walldestruct.sp0 (cData_AnimBitmap DAT_08662f40, +0x38 = DAT_08662f78) — файл игры ✅ (тест
 *  verify-51k-wall читает файл). vslot2: счётчик < кадров − 1 → +1, иначе объект снимается. */
export const WALL_UFO_FRAMES = 32; // число: кадров в walldestruct.sp0 (DAT_08662f78)

/** Шаг ufoList открытой провинции (cProvince::Do, до проверки миссий — шаг 13) для cWallDestruct (vslot2 0x8215b00): счётчик
 *  +0x10 = 10 на входе — FUN_08215c30 (тайлы стены); счётчик < DAT_08662f78 − 1 — +1 (кадр на экране), иначе vslot2 даёт 1 —
 *  объект снимается со списка 📖. Создан в Check кадра F (кадр анимации 0 — на экране в F) — первый шаг в F + 1, тайлы — в
 *  F + 11 ✅ этап 41 b-m11w; последний кадр 31 — на экране в F + 31, в F + 32 объекта нет. До этапа 51 порт снимал объект
 *  после FUN_08215c30 и не рисовал. Не зависит от того, кончилась ли М11 (объект живёт в ufoList, не в миссии). */
export function wallUfoFrame(c: { s: MCtx['s']; P: MCtx['P']; ctx: MCtx['ctx'] }, prov: number): void {
  const p = c.s.save.game.realm.provinces.items[prov], u = p?.wallUfo;
  if (!p || !u) return;
  if (u.counter === WALL_FIRE_COUNTER) wallDown(c, prov, true);
  if (u.counter < WALL_UFO_FRAMES - 1) u.counter++;
  else p.wallUfo = null;
}

/** cProvince::vslot2 0x81c9110 (выход): ufoList освобождается — cWallDestruct тоже 📖. */
export function wallUfoLeave(s: MCtx['s'], prov: number): void {
  const p = s.save.game.realm.provinces.items[prov];
  if (p) delete p.wallUfo;
}

/** new cWallDestruct (Check 0x821e130 / vslot11 0x821e980): в хвост ufoList; конструктор — звук 0x1c (FUN_081a3000) 📖. */
function wallUfoCreate(c: MCtx): void {
  province(c).wallUfo = { x: WALL_UFO_AT.x, y: WALL_UFO_AT.y, counter: 0 };
  c.ctx.emit({ type: 'wallUfoCreated', province: c.prov });
}

/** Список отмеченных: мёртвые — вон, +0x70 −1. */
function markedLeft(c: MCtx): number {
  const l = c.live.sub.markedMen;
  if (!Array.isArray(l)) return typeof c.live.sub.marked === 'number' ? c.live.sub.marked : 0;
  const p = province(c), live = l.filter(i => { const m = manByIndex(p, i); return m !== null && alive(m); });
  c.live.sub.markedMen = live;
  c.live.sub.marked = live.length;
  return live.length;
}

export const m11: MissionDescr = {
  ...BASE, no: M.theWall, province: 2, name: 'mission_name_11', objectives: 3, // число: провинция 2, три цели (§2.11)
  initialize: c => briefing(c), // 0x821daa0 → Activate(1) 0x821da50
  start(c) { // 0x821dac0
    c.live.sub = {};
    if (c.m.flags[INITIALIZED] === 0) activate(c); // «Ezt egy kicsit elsietted» — Activate(0): без окна, initialized := 1
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    placeManCfg(c, c.prov); // misi011.man — племя 0 литералом файла (не «игрок»): лучники 5 + 6, мечники 3
    placeHero(c, c.prov, CASTE.archerHero, HERO.x, HERO.y, HERO.id, [ITEM.Snake_Bow]);
    buildTargets(c);
    const p = province(c), marked: number[] = [];
    for (let t = 0; t < Math.min(TRIBES, p.men.length); t++) {
      if (t === player(c) || t === NOT_COUNTED) continue;
      for (const m of menIn(p.men[t])) if (alive(m) && (m.unk28 & MARK) !== 0) marked.push(m.index);
    }
    c.live.sub.markedMen = marked;
    c.live.sub.marked = marked.length;
    c.live.sub.wallDown = 0;
  },
  check(c) { // 0x821e130: initialized = 0 → 2; нет живых → 2 (продолжает); стена; захват; +0x54 = 0 и +0x70 = 0 → 1
    if (c.m.flags[INITIALIZED] === 0) return RESULT.fail;
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    // ключ у стены — new cWallDestruct (счётчик 0) в ufoList провинции (prov vslot +0x9c), +0x7c := 1; тайлы меняет он сам
    if (c.live.sub.wallDown !== 1 && keyAtWall(c)) { c.live.sub.wallDown = 1; wallUfoCreate(c); }
    captureTargets(c);
    if (targetsLeft(c) === 0 && markedLeft(c) === 0) r = RESULT.success;
    return r;
  },
  finish(c) { // 0x821e730
    if (c.m.flags[COMPLETE] === RESULT.success) {
      changeOwner(c, c.prov, player(c));
      outcomeText(c, false);
      dropItem(c, c.prov, AXE_AT.x, AXE_AT.y, ITEM.Axe_of_Flame);
    } else if (c.m.flags[INITIALIZED] !== 0) outcomeText(c, false);
    c.live.sub = {};
  },
  onLeave: failOnLeave, // 0x821e950
  reset: c => { c.live.sub = {}; }, // 0x821e570
  autoBattle: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  objective(c, i) {
    if (i === 0) return { text: 'mission11_obj_0', done: c.live.sub.wallDown === 1 };
    if (i === 1) return { text: 'mission11_obj_1', done: c.live.sub.marked === 0 };
    if (i === 2) return { text: 'mission11_obj_2', done: targetsLeft(c) === 0 }; // число: третья цель
    return null;
  },
};
