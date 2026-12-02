// Очередь запросов пути (cRouteSearchInterface, сервер @0x8641120) — mechanics.md §3.4.
// Постановка FUN_08153360 (из FUN_0809c660 к точке, FUN_0809c7b0 к постройке), снятие FUN_08153f70, обслуживание
// FUN_081534f0 в конце cProvince::Do. Квота 40000 и добор по 10000 (frame.ts serviceFrame); добор у оригинала ещё и по
// настенным часам (пока < 30 мс) — порт считает, что успевает (решено менеджером этапа без человека; ✅ B4x: цена очереди
// путей DAT_0865aa84 в каждом кадре = порту).

import { IS_LEADER_CASTE, type Building, type Man, type Province } from '../core/index.ts';
import { freeCell, step, type MenGrid } from './grid.ts';
import { liveOf, provLive, RS, type ManMove } from './live.ts';
import { cellOf, greedyMap, greedyMen, waveLevel, waveMap, waveMapBuilding, waveWindow, waveWindowBuilding, type Path } from './route.ts';

const NDIR = 8; // число: соседей клетки
const GREEDY_FINE_MAX = 16; // число: грубый жадный путь короче 16 — уточнить по людям (FUN_081534f0)
const WAVE_FINE_MAX = 12; // число: грубая волна короче 12 — уточнить в окне (FUN_081534f0)
const MX = 3, HALF = 2; // число: клетка карты = 3 клетки людей; середина h/2

export const inQueue = (mv: ManMove): boolean => mv.rsState === RS.greedy || mv.rsState === RS.wave;

/** Положить путь (route/routePos/routeLen; пустой — route = null) 📖. */
export function setRoute(mv: ManMove, path: Path | null): void {
  if (!path || !path.length) { mv.route = null; mv.routePos = 0; mv.routeLen = 0; return; }
  mv.route = path; mv.routeLen = path.length; mv.routePos = path.length - 1;
}
export function clearRoute(mv: ManMove): void { mv.route = null; mv.routePos = 0; mv.routeLen = 0; }

/** FUN_0809c5e0 📖: стереть путь, rsDir 8, цель-точка (−1, −1), цель-здание 0. Порт: и ключ цели шва экономики (goalKey —
 *  кэш «Man_CmdToBuilding выдан»): цель стёрта — простой работника (cWorker::vslot52 0x80b3000: mode 6 status 0xd →
 *  Man_CmdToBuilding) выдаёт её заново, а не ищет путь к (−1, −1) в mode 6 (этап 20, combat-route-minus1). */
export function dropDest(mv: ManMove): void {
  clearRoute(mv); mv.rsDir = 8; mv.destX = -1; mv.destY = -1; mv.destBuilding = 0; mv.goalKey = ''; // число: rsDir 8 — нет
}

/** FUN_08153f70: вынуть из очереди (state 0, from = to = −1 при сбросе цели). */
export function dequeue(p: Province, m: Man, resetTarget = false): void {
  const mv = liveOf(m).mv;
  const q = provLive(p).queue, i = q.indexOf(m.index);
  if (i >= 0) q.splice(i, 1);
  if (inQueue(mv)) mv.rsState = RS.none;
  if (resetTarget) { mv.rsState = RS.none; mv.rsFromX = mv.rsFromY = mv.rsToX = mv.rsToY = -1; }
}

/** «Все 8 соседних клеток людей заняты или непроходимы» (проверка FUN_08153360) 📖: сосед свободен, если в матрице людей в нём
 *  никого и DAT_084c9320[байт типа] ≠ 0. Байт типа под следом постройки — с флагом 0x40 (cBuilding::Place 0x81b3850 →
 *  FUN_081b2d80 при живой матрице; матрица при создании копирует байты карты с флагами — FUN_08149310): непроходимо, и у
 *  постройки-цели тоже — исключения для цели у оригинала нет ✅ b39-boxed (этап 39): раб 794, зажатый пятью людьми и тремя
 *  клетками следа школы (байт 0x42), по «+» назначен, запрос пути — 4 (отказ), 30 с стоит. Правка этапа 37 (след цели — не
 *  преграда, по save01 e37-plus1) снята: 794 там «внутри» только после выхода из провинции (доигрывание при выходе). */
function boxedIn(g: MenGrid, m: Man): boolean {
  for (let d = 0; d < NDIR; d++) {
    const n = step(m.x, m.y, d);
    if (freeCell(g, n.x, n.y)) return false;
  }
  return true;
}

/** FUN_0809c660 / FUN_0809c7b0 0x809c74b… 📖: проверка «зажат» (параметр FUN_08153360) — 0 у строевого командира с
 *  подчинёнными: vslot36 (cFormationLeader::vslot36 0x80b3b50 — formationLeading; у cMan — 0), FUN_080acb10 (каста командира) и
 *  непустой список подчинённых (+firstInferior). Этап 42: порт проверял всех — командир 462, зажатый своими, получал отказ (4)
 *  вместо жадного пути ✅ b32 @1799 (DAT_0865aa84 53, путь 6). */
export function boxCheck(p: Province, m: Man): boolean {
  if (!m.formationLeading || !IS_LEADER_CASTE[m.caste]) return true;
  return !(p.men[m.tribe]?.groups.find(gr => gr.leader === m)?.members.length);
}

/** FUN_08153360: поставить запрос к точке (FUN_0809c660) или к постройке (FUN_0809c7b0) в хвост очереди 📖.
 *  Цель сменилась — сначала вынуть; уже в очереди — только обновить «откуда». `check` = 0 у командира с подчинёнными (boxCheck). */
export function postRequest(g: MenGrid, p: Province, m: Man, to: { x: number; y: number } | { building: Building }, check = boxCheck(p, m)): void {
  const mv = liveOf(m).mv;
  const bld = 'building' in to ? to.building : null;
  const tx = bld ? bld.x * MX + (~(bld.y + (bld.h >> 1)) & 1) : (to as { x: number }).x;
  const ty = bld ? (bld.y + Math.trunc(bld.h / HALF)) * MX : (to as { y: number }).y;
  const bIndex = bld ? bld.index : 0;
  if (mv.rsToX !== tx || mv.rsToY !== ty || mv.rsBuilding !== bIndex) dequeue(p, m, true);
  mv.rsFromX = m.x; mv.rsFromY = m.y;
  if (inQueue(mv)) return;
  mv.rsToX = tx; mv.rsToY = ty; mv.rsBuilding = bIndex;
  if (check && boxedIn(g, m)) { mv.rsState = RS.fail; return; }
  clearRoute(mv);
  mv.rsState = bld ? RS.wave : RS.greedy;
  mv.rsDelay = 0;
  provLive(p).queue.push(m.index);
}

/** FUN_081534f0: обслужить очередь (фаза 1 — жадные, пока потрачено < квоты/2; фаза 2 — волна, пока < квоты) 📖.
 *  Цена: длина грубого жадного пути; 2·уровень² волны TD и 5·уровень² окна. Возврат — потрачено (порядок с осмотром — frame.ts). */
const HALF_BUDGET = 1, TD_COST = 2, WIN_COST = 5; // число: квота/2 (сдвиг), цена волны TD 2·L², окна 5·L² (FUN_081534f0)
export function serviceQueue(g: MenGrid, p: Province, bldByIndex: (i: number) => Building | null, budget = Infinity): number {
  const pc = provLive(p), q = pc.queue;
  const men = q.map(i => g.byIndex.get(i)).filter((m): m is Man => !!m);
  let spent = 0;
  const served = new Set<number>();
  for (const m of men) { // фаза 1
    const mv = liveOf(m).mv;
    mv.rsDelay++;
    if (mv.rsState !== RS.greedy || spent >= budget / (1 << HALF_BUDGET)) continue;
    const from = { x: mv.rsFromX, y: mv.rsFromY }, to = { x: mv.rsToX, y: mv.rsToY };
    const { path, ok } = greedyMap(g, cellOf(from), cellOf(to));
    mv.rsDir = 8; mv.rsRepeat = 0; mv.rsCoarse = 1; // число: rsDir 8 — взять из пути
    if (path) setRoute(mv, path); else setRoute(mv, null); // и неполный: волна откажет — человек пойдёт по нему ✅ R7
    spent += path?.length ?? 0;
    if (!ok) { mv.rsState = RS.wave; continue; } // остаётся в очереди — волна
    mv.rsState = RS.done;
    served.add(m.index); // FUN_081534f0: обслуженный — из списка (unlink), прочие ждут
    if ((path?.length ?? 0) < GREEDY_FINE_MAX) { const fine = greedyMen(g, from, to); if (fine) { setRoute(mv, fine); mv.rsCoarse = 0; } }
  }
  for (const m of men) { // фаза 2
    if (spent >= budget) break;
    const mv = liveOf(m).mv;
    if (mv.rsState !== RS.wave) continue;
    const from = { x: mv.rsFromX, y: mv.rsFromY };
    const b = mv.rsBuilding ? bldByIndex(mv.rsBuilding) : null;
    waveLevel.last = pc.tdLevel ?? 0;
    const path = mv.rsBuilding ? (b ? waveMapBuilding(g, cellOf(from), b) : null) : waveMap(g, cellOf(from), cellOf({ x: mv.rsToX, y: mv.rsToY }));
    pc.tdLevel = waveLevel.last;
    spent += TD_COST * pc.tdLevel * pc.tdLevel;
    mv.rsState = path ? RS.done : RS.fail;
    served.add(m.index); // волна посчитана (путь есть или нет) — из списка
    if (path) {
      mv.rsDir = 8; mv.rsRepeat = 0; mv.rsCoarse = 1; // число: rsDir 8
      setRoute(mv, path);
      if (path.length < WAVE_FINE_MAX) {
        waveLevel.last = pc.winLevel ?? 0;
        const fine = b ? waveWindowBuilding(g, from, b) : waveWindow(g, from, { x: mv.rsToX, y: mv.rsToY });
        pc.winLevel = waveLevel.last;
        spent += WIN_COST * pc.winLevel * pc.winLevel;
        if (fine) { setRoute(mv, fine); mv.rsCoarse = 0; }
      }
    }
  }
  // этап 24, кусок Е2: из очереди уходят только обслуженные (FUN_081534f0 — unlink после жадного пути и после волны);
  // не дошедшие до квоты ждут следующего вызова (добор 10000) или кадра. Было: очередь чистилась целиком — запросы сверх квоты
  // терялись (люди со state «волна» вне очереди больше не вставали в неё: inQueue), ✅ build-1: 48 из 56 рабов без пути.
  const live = new Set(men.map(m => m.index)), left = q.filter(i => live.has(i) && !served.has(i));
  q.length = 0; q.push(...left);
  return spent;
}
