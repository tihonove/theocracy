// М11 The Mountain Fortress — cMission_TheWall, провинция 2 📖 formulas.md §2.11.
import { COMPLETE, INITIALIZED, M, RESULT, TRIBES, liveMission } from '../handler.ts';
import { alive } from '../people.ts';
import { CASTE, ITEM, dropItem, manByIndex, menIn, placeHero, placeManCfg } from '../body.ts';
import { BASE, activate, briefing, changeOwner, failOnLeave, noPlayerMen, outcomeText, player, province, showInfo, textKey, type MCtx, type MissionDescr } from './base.ts';
import { buildTargets, captureTargets, targetsLeft } from './targets.ts';

const HERO = { x: 0x47, y: 0x13a, id: 0x11 }; // число: герой каста 0x23 игрока в (0x47, 0x13a), имя 0x11 (Start 0x821dac0)
const MARK = 1; // число: man+0x28 & 1 — отмеченные люди (метка карты: жрецы Pyrama2 в init.dat ✅ сохранение)
const NOT_COUNTED = 9; // число: племя 9 не считается (Start 0x821dac0)
const AXE_AT = { x: 0xa4, y: 0x98 }; // число: cMI_Axe_of_Flame на землю (Finish 0x821e730)
/** Тайлы стены (Check 0x821e130), по очереди 📖. */
const WALL_TILES: readonly (readonly [number, number])[] = [[0x27, 99], [0x26, 100], [0x27, 100], [0x27, 101]]; // число: тайлы стены
const WALL_ANIM_FRAMES = 10; // число: cWallDestruct — тайлы меняются на 10-м кадре анимации walldestruct.sp0
const MAN_X = 3; // число: клетка карты = 3 клетки людей по x и y (cProvince, специальная клетка — placemen.ts)

/** Человек с cMI_Symbol_of_Power (0x2f) в items[0]/items[1] (любого племени) в центральной клетке тайла или в 8 соседних
 *  (таблица prov+0x400bc ❓ — порт берёт клетки людей ±1 от центра; центр тайла (x, y) — (3x + (~y & 1), 3y), как особая
 *  клетка placemen.ts ❓). Тайл «открыт игроку» (tile+6 >> 4·игрок) — тумана в порте нет, считаются открытыми ❓. */
function keyAtWall(c: MCtx): boolean {
  const men = province(c).men.flatMap(menIn).filter(m => alive(m) && m.items.slice(0, 2).some(it => it.type === ITEM.Symbol_of_Power)); // число: два слота
  for (const [tx, ty] of WALL_TILES) {
    const cx = tx * MAN_X + (~ty & 1), cy = ty * MAN_X;
    if (men.some(m => Math.abs(m.x - cx) <= 1 && Math.abs(m.y - cy) <= 1)) return true;
  }
  return false;
}

/** FUN_08215c30: тайлы стены → проход (М12 видит тайл (0x28, 0x60) = 0x19e). Карта в порте статическая — помечается у
 *  М12 (живое поле `tiles`) и событием для вида ❓. */
export function wallDown(c: { s: MCtx['s']; P: MCtx['P']; ctx: MCtx['ctx'] }, prov: number, animated: boolean): void {
  liveMission(c.s, c.P, M.wallChecker).sub.tiles = 1;
  c.ctx.emit({ type: 'wallDestroyed', province: prov, animated });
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
    if (c.live.sub.wallDown !== 1 && keyAtWall(c)) { c.live.sub.wallDown = 1; c.live.sub.wallAnim = WALL_ANIM_FRAMES; }
    const a = c.live.sub.wallAnim; // cWallDestruct: тайлы — на 10-м кадре (порт считает кадры проверками ❓)
    if (typeof a === 'number' && a > 0) { c.live.sub.wallAnim = a - 1; if (a === 1) wallDown(c, c.prov, true); }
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
