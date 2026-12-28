// ИИ державы — автомат cEmpireAI (EmpireAI_Process 0x8050550) и его шаги 📖 (readable/cApplication.c):
//   0 — люди провинций в армию (MenToArmy, герои в запас) и начальная расстановка (InitProvinces); затем по кругу
//   1 рост (Grow; не испанцы) → 2 поход (Attack; не нейтралы) → 3 дипломатия (племена < 6) → 4 переброски (< 6) →
//   5 (пусто, снова 1). Один шаг в сутки: цикл — 5 суток.
// Решения меняют память ИИ (EmpireAI) сразу, а мир — командами: отряды (aiSendUnit, исполняет ИИ), объявление войны
// (diplomacy, исполняет Realm). Порядок вызовов ГСЧ — как в коде (создание отряда ГСЧ не берёт).

import { DAYS_PER_YEAR, rndScaled, type Command, type EmpireAI, type GameState, type SimContext } from '../core/index.ts';
import { DIPLOMACY_TYPE, DIPLOMACY_WRONG, type AiDescr } from './descr.ts';
import { menToArmy } from './men.ts';
import {
  ANY_TRIBE, armyCap, grow, initProvince, isMissionLocked, neighbours, noteUnits, ownIndices, ownNeighbours, sentUnits, transferTick, NO_UNIT,
  type MissionAllows,
} from './provinces.ts';
import { ROUTE, isAllied, isAtWar, isKnown, route } from './realm-ops.ts';

/** Состояния автомата (байт +0). */
export const STATE = { init: 0, grow: 1, attack: 2, diplomacy: 3, scouts: 4, idle: 5 } as const; // число: case EmpireAI_Process
const SPAIN = 6, NEUTRAL = 7; // число: племена «\x06», «\a» в EmpireAI_Process
const DIP_TRIBES = 6; // число: «(byte)this->tribe < 6» — дипломатия и переброски
const BYTE = 0xff, U16 = 0xffff; // число: байтовые счётчики и u16 дни

export interface AiEnv {
  s: GameState;
  ai: EmpireAI;
  d: AiDescr;
  ctx: SimContext;
  allows?: MissionAllows;
  /** Команды шага (исполняются после think по порядку). */
  out: Command[];
}

/** EmpireAI_Process 0x8050550 — один шаг автомата. */
export function processAi(e: AiEnv): void {
  const { ai } = e;
  e.ctx.emit({ type: 'aiStep', tribe: ai.tribe, state: ai.state, day: e.s.save.game.realm.day });
  noteUnits(e.s, ai);
  switch (ai.state) {
    case STATE.init: {
      const realm = e.s.save.game.realm;
      for (const i of ownIndices(ai, realm)) {
        if (isMissionLocked(e.s, i, ANY_TRIBE, e.allows)) break; // while (NextOwn && !IsMissionLocked) — стоп на первой запертой
        menToArmy(e.s, ai, i, e.ctx.params, e.allows);
      }
      initProvinces(e);
      break;
    }
    case STATE.grow: if (ai.tribe !== SPAIN) growAll(e); break;
    case STATE.attack: if (ai.tribe !== NEUTRAL) attack(e); break;
    case STATE.diplomacy: if (ai.tribe < DIP_TRIBES) diplomacy(e); break;
    case STATE.scouts: if (ai.tribe < DIP_TRIBES) sendScouts(e); break;
    case STATE.idle: ai.state = STATE.grow; return;
    default: return;
  }
  ai.state = (ai.state + 1) & BYTE;
}

/** cEmpireAI::InitProvinces 0x8050de0: для каждой записи списка — дни от столицы (племена < 6 со столицей, не сама
 *  столица: Realm_RouteDays(столица → провинция, режим 2), u16 по +5 результата; нет пути — Fatal) или 0; потолок из
 *  описания; армия = потолок·80/100 📖. */
export function initProvinces(e: AiEnv): void {
  const { s, ai, d } = e, realm = s.save.game.realm;
  const capital = d.capital >= 0 && d.capital < realm.provinces.items.length ? d.capital : -1;
  for (let i = 0; i < ai.provinces.length; i++) {
    let days = 0;
    if (ai.tribe < DIP_TRIBES && capital >= 0 && i !== capital) {
      const r = route(realm, s.save.game.tribes, realm.provinces.items[capital].town, realm.provinces.items[i].town, ai.tribe, ROUTE.any);
      if (!r.found) throw new Error("cProvinceList::Construct : Can't find route to province from capital");
      days = r.days & U16;
    }
    initProvince(ai.provinces[i], days, d.capitalArmy, d.fadeDays);
  }
}

/** cEmpireAI::Grow 0x8050f20: Δt = сегодня − lastGrowthTime; по всем записям: своя — рост с переносом (у нейтралов
 *  переноса нет), чужая — армия 0; не нейтралы — ещё круг по своим с Δt = 0 (остаток переноса пропадает); lastGrowthTime
 *  = сегодня 📖. */
export function growAll(e: AiEnv): void {
  const { s, ai, d } = e, realm = s.save.game.realm, today = realm.day;
  const dt = (today - ai.lastGrowthTime) | 0;
  const own0 = ownIndices(ai, realm);
  const sum = () => own0.reduce((a, i) => (a + ai.provinces[i].army) >>> 0, 0);
  const before = sum();
  let carry = 0;
  for (let i = 0; i < ai.provinces.length; i++) {
    const ap = ai.provinces[i], owner = realm.provinces.items[i].owner;
    if (owner === ai.tribe) carry = grow(ap, dt, d.growth, owner !== NEUTRAL ? carry : 0);
    else ap.army = 0;
  }
  if (ai.tribe !== NEUTRAL) for (const i of own0) carry = grow(ai.provinces[i], 0, d.growth, carry);
  ai.lastGrowthTime = today;
  e.ctx.emit({ type: 'aiGrow', tribe: ai.tribe, dt, before, after: sum(), carryLost: carry });
}

/** cEmpireAI::Attack 0x8052440 (ai.md §5) 📖:
 *  1. ⌊16·Rnd⌋ ≠ 0 — нет похода; 2. Σармий < Σпотолков или Σармий = 0 (по своим) — нет;
 *  3. цель — по всем записям: чужая, не заперта миссией для племени, соседняя хоть с одной своей; у испанцев балл
 *     ⌊101·Rnd⌋ (+ max(0, SPANISH_ATTACK_PLAYER_CHANCE − 100), если цель игрока); у прочих владелец < 6 должен быть знаком
 *     и в войне, балл ⌊Rnd·(⌊12d/10⌋ − ⌊8d/10⌋ + 1) + ⌊8d/10⌋⌋ (d — дни от своей столицы до цели); наименьший балл (первый);
 *  4. источник — ⌊Rnd·k⌋-я своя соседка цели (k — их число); размер — у испанцев SPANISH_ATTACKER_ARMY, иначе
 *     min(500, потолок_источника·150/100), 0 — нет;
 *  5. Σ армий своих провинций, куда есть путь от источника (режим 0); взять_i = min(армия_i, размер·армия_i/Σ);
 *  6. Σ ≠ 0 — отряд Σвзятого в городе источника, cUCMDEnter в город цели. */
export function attack(e: AiEnv): void {
  const { s, ai, ctx } = e, g = s.save.game, realm = g.realm, P = ctx.params;
  if (rndScaled(ctx.rng, ATTACK_ODDS) !== 0) return;
  const own = ownIndices(ai, realm);
  let armies = 0, caps = 0;
  for (const i of own) { armies = (armies + ai.provinces[i].army) >>> 0; caps = (caps + armyCap(ai.provinces[i])) >>> 0; }
  if (armies < caps || armies === 0) return;
  const nb = neighbours(realm);
  const owner = (i: number) => realm.provinces.items[i].owner;
  let target = -1, best = 0;
  for (let i = 0; i < ai.provinces.length; i++) {
    const o = owner(i);
    if (o === ai.tribe || isMissionLocked(s, i, ai.tribe, e.allows)) continue;
    if (!nb[i].some(n => owner(n) === ai.tribe)) continue;
    let score: number;
    if (ai.tribe === SPAIN) {
      score = rndScaled(ctx.rng, SPANISH_ODDS);
      if (o === g.playerTribe) score += Math.max(0, P.SPANISH_ATTACK_PLAYER_CHANCE - PCT);
    } else {
      if (o < DIP_TRIBES && (!isKnown(g.tribes, o, ai.tribe) || !isAtWar(g.tribes, o, ai.tribe))) continue;
      const d = ai.provinces[i].days & U16;
      const lo = Math.floor((d * NEAR) / TEN), hi = Math.floor((d * FAR) / TEN);
      score = rndScaled(ctx.rng, hi - lo + 1, lo);
    }
    if (target >= 0 && best <= score) continue;
    best = score; target = i;
  }
  if (target < 0) return;
  const mine = nb[target].filter(n => owner(n) === ai.tribe);
  if (!mine.length) return;
  const src = mine[rndScaled(ctx.rng, mine.length & BYTE) & BYTE];
  let size: number;
  if (ai.tribe === SPAIN) size = P.SPANISH_ATTACKER_ARMY;
  else {
    const c = Math.trunc((armyCap(ai.provinces[src]) * HALF_MORE) / PCT);
    size = c > MAX_ATTACK ? MAX_ATTACK : c;
  }
  if (size === 0) return;
  const srcTown = realm.provinces.items[src].town;
  const reach = own.filter(i => route(realm, g.tribes, srcTown, realm.provinces.items[i].town, ai.tribe, ROUTE.normal).found);
  let total = 0;
  for (const i of reach) total = (total + ai.provinces[i].army) >>> 0;
  if (total === 0) return;
  let taken = 0;
  for (const i of reach) {
    const ap = ai.provinces[i];
    const k = Math.min(ap.army, Math.floor((Math.imul(size, ap.army) >>> 0) / total));
    ap.army = (ap.army - k) >>> 0;
    taken = (taken + k) >>> 0;
  }
  e.out.push({ type: 'aiSendUnit', tribe: ai.tribe, from: src, to: target, armies: taken });
  ctx.emit({ type: 'aiAttack', tribe: ai.tribe, from: src, to: target, armies: taken });
}
const ATTACK_ODDS = 16; // число: «16.0·Rnd» — шанс похода 1/16 (cEmpireAI::Attack, в selap нет)
const SPANISH_ODDS = 101; // число: «101.0·Rnd» — балл цели испанцев
const PCT = 100, TEN = 10; // число: проценты и десятые (балл ⌊8d/10⌋…⌊12d/10⌋)
const NEAR = 8, FAR = 12; // число: «(d << 3)/10», «d·0xc/10» — диапазон балла 0,8d…1,2d (Attack)
const HALF_MORE = 150, MAX_ATTACK = 500; // число: «cap·0x96/100», «500 <» — размер похода (Attack, в selap нет)

/** cEmpireAI::FindNeighbourTribes 0x8052da0: племена-владельцы соседних (не запертых миссией) провинций своих провинций. */
export function neighbourTribes(e: AiEnv): boolean[] {
  const { s, ai } = e, realm = s.save.game.realm, nb = neighbours(realm);
  const out = new Array<boolean>(TRIBES).fill(false);
  for (const i of ownIndices(ai, realm)) for (const n of nb[i]) {
    if (isMissionLocked(s, n, ANY_TRIBE, e.allows)) continue;
    const o = realm.provinces.items[n].owner;
    if (o !== ai.tribe) out[o] = true;
  }
  return out;
}
const TRIBES = 11; // число: «bVar4 < 0xb» — флаги 11 племён

/** EmpireAI_CalculateDiplomacy 0x8052ae0 (diplomacy.md §3): кандидат — сосед 0…5, знакомый, не в войне, с последней
 *  сменой отношений больше 4 лет назад (Yaxuna не трогает Huatepec — только в «войне всем»). Тип 0 — война каждому
 *  кандидату; 1 — ничего; 2 — если ни с кем из соседей не воюет и нет соседей-испанцев и нейтралов — война одному
 *  случайному (⌊Rnd·k⌋-й кандидат); 3 — Fatal «Wrong diplomacy type» 📖. Этап 107: с правилом cedingAllyKeepsPeace игрок
 *  не кандидат союзнику, который отдаёт ему провинции (cedes); кандидатов не осталось — войны нет, ГСЧ не тронут. */
export function diplomacy(e: AiEnv): void {
  const { s, ai, d, ctx } = e, g = s.save.game, today = g.realm.day;
  const nbt = neighbourTribes(e);
  const spared = ctx.rules?.cedingAllyKeepsPeace && cedes(e) ? g.playerTribe : -1; // число: −1 — никого
  const old = (k: number) => k !== spared && (YEARS * DAYS_PER_YEAR) >>> 0 < ((today - g.tribes[k].modification[ai.tribe]) >>> 0);
  const declare = (k: number) => e.out.push({ type: 'diplomacy', tribe: ai.tribe, other: k, action: 'declareWar' });
  if (d.diplomacyType === DIPLOMACY_TYPE.warAll) {
    for (let k = 0; k < DIP_TRIBES; k++) {
      if (k === ai.tribe || !nbt[k]) continue;
      if (isKnown(g.tribes, k, ai.tribe) && !isAtWar(g.tribes, k, ai.tribe) && !(ai.tribe === YAXUNA && k === HUATEPEC) && old(k)) declare(k);
    }
  } else if (d.diplomacyType === DIPLOMACY_TYPE.expansion) {
    let busy = nbt[SPAIN] || nbt[NEUTRAL];
    let n = 0;
    for (let k = 0; k < DIP_TRIBES; k++) {
      if (k === ai.tribe || !nbt[k] || !isKnown(g.tribes, k, ai.tribe)) continue;
      if (isAtWar(g.tribes, k, ai.tribe)) busy = true;
      else if (old(k)) n++;
    }
    if (busy || !n) return;
    let pick = rndScaled(ctx.rng, n & BYTE) & BYTE;
    for (let k = 0; k < DIP_TRIBES; k++) {
      if (k === ai.tribe || !nbt[k] || !isKnown(g.tribes, k, ai.tribe) || isAtWar(g.tribes, k, ai.tribe) || !old(k)) continue;
      if (pick === 0) { declare(k); return; }
      pick--;
    }
  } else if (d.diplomacyType === DIPLOMACY_WRONG) {
    throw new Error('cEmpireAI::CalculateDiplomacy : Wrong diplomacy type');
  }
}
/** Племя — союзник игрока и уже отдаёт ему провинции: союзу ≥ ALLIED_JOIN_YEARS (порог передачи, Realm_DailyTick 0x81f96a9). */
function cedes({ s, ai, ctx }: AiEnv): boolean {
  const g = s.save.game, me = g.playerTribe;
  return ai.tribe !== me && isAllied(g.tribes, me, ai.tribe)
    && (g.realm.day - g.tribes[me].modification[ai.tribe]) >>> 0 >= (DAYS_PER_YEAR * ctx.params.ALLIED_JOIN_YEARS) >>> 0;
}
const YEARS = 4; // число: «(DAT_085a5878 / DAY_SECONDS)·4» — 4 года (CalculateDiplomacy, в selap нет)
const YAXUNA = 2, HUATEPEC = 3; // число: исключение «this->tribe != 2 || k != 3» (CalculateDiplomacy)

/** cEmpireAI::SendScouts 0x8052f90: по всем записям — таймер переброски −5 (AIProvince_TransferTimerTick; у всех, даже
 *  чужих); истёк и провинция своя — если у неё есть свои соседи: Rnd·k съедается, но берётся ПЕРВЫЙ свой сосед (цикл
 *  выбора не двигается дальше первой подходящей — objdump 0x8053048…0x8053073); отряд «1» к нему (cUCMDEnter), таймер =
 *  ⌊2001·Rnd⌋ (AIProvince_SetTransferUnit 0x8053e00) 📖. */
export function sendScouts(e: AiEnv): void {
  const { s, ai, ctx } = e, realm = s.save.game.realm, nb = neighbours(realm), live = sentUnits(s, ai.tribe);
  let queued = 0;
  for (let i = 0; i < ai.provinces.length; i++) {
    const ap = ai.provinces[i];
    const k = live.indexOf(i);
    const busy = transferTick(ap, SCOUT_TICK, realm.realmUnits.items.length + queued, k >= 0);
    if (k >= 0 && ap.realmUnit === NO_UNIT) live.splice(k, 1);
    if (busy) continue;
    if (realm.provinces.items[i].owner !== ai.tribe) continue;
    const mine = ownNeighbours(realm, nb[i], i);
    if (!mine.length) continue;
    rndScaled(ctx.rng, mine.length & BYTE);
    const to = mine[0];
    e.out.push({ type: 'aiSendUnit', tribe: ai.tribe, from: i, to, armies: 1 });
    ctx.emit({ type: 'aiScout', tribe: ai.tribe, from: i, to });
    ap.realmUnit = realm.realmUnits.items.length + queued;
    if (!live.includes(i)) live.push(i);
    queued++;
    ap.transferTimer = rndScaled(ctx.rng, TRANSFER_TIMER);
  }
}
const SCOUT_TICK = 5; // число: «AIProvince_TransferTimerTick(p, 5)» — шаг автомата раз в 5 суток
const TRANSFER_TIMER = 2001; // число: «2001.0·Rnd» — таймер переброски 0…2000 (AIProvince_SetTransferUnit)

