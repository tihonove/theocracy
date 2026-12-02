// Отряд входит в провинцию (команды cUCMDEnter, cUCMDTenting) 📖:
//   cUCMDEnter::vslot2 0x812a660 — пустая провинция игрока сразу захвачена чужим; игрок к знакомому — война; ИИ к
//   нейтральному/союзнику — армия домой (AIAddForce) и всё равно UCMDEnter_Enter (так в коде, objdump 0x812a836); с игроком —
//   Realm_EnterOwnProvince 0x81fa770 / Realm_AttackPlayerProvince 0x81fa820, иначе UCMDEnter_Enter 0x81fa910;
//   cProvince::vslot4 0x81cfdb0 — люди отряда встают в точку входа провинции по направлению прихода.
// Решения ИИ (армия-число, AttackedProvince, AddForce, ArmyToUnit) — шов: команды ai* (исполнит модуль ИИ, этап 11).

import { BUILDING_TYPES, CASTE_COUNT, RESOURCES, rndScaled, timerLock, timerLocked, type Building, type Man, type Province, type RealmUnit } from '../core/index.ts';
import { isFighter } from './castes.ts';
import { DIP_TRIBES, isKnown, isNeutral, noConsent } from './diplomacy.ts';
import { alive, F, unitArmy, unitCross, unitTribe } from './model.ts';
import { changeOwner } from './province.ts';
import { countOut, destroy, addHp, type RealmCtx } from './units.ts';
import { addToSlots } from '../core/index.ts';

const MSG = { ownUnitArrived: 0xb, playerAttacks: 1, enemyCame: 0 } as const; // число: коды сообщений FUN_0806a170
const VOID = 0xffff; // число: клетка «без места» (x = y = 0xffff, placemen.ts)
/** Направление прихода (+0x44) → направление точки входа (cProvince::vslot4: N→0, S→2, W→3, E→1, 4 — любое) 📖. */
const ENTER_DIR = [0, 2, 3, 1]; // число: switch в cProvince::vslot4 0x81cfdb0
const ANY_DIR = 4; // число: «void direction»

const provOfUnit = (rc: RealmCtx, u: RealmUnit): { p: Province; i: number } => {
  const realm = rc.s.save.game.realm, i = realm.crosses.items[unitCross(u)].province;
  return { p: realm.provinces.items[i], i };
};
const liveCount = (p: Province, t: number): number => {
  let n = 0;
  for (const g of p.men[t].groups) { n++; n += g.members.length; }
  return n + p.men[t].singles.length;
};

/** cUCMDEnter::vslot2 — вход в провинцию города, где стоит отряд. Отряд уничтожается (0). */
export function enterCmd(rc: RealmCtx, u: RealmUnit): number {
  const g = rc.s.save.game, player = g.playerTribe, ut = unitTribe(u);
  const { p, i } = provOfUnit(rc, u);
  if (ut !== player && p.owner === player && liveCount(p, p.owner) === 0) { // FUN_08147e70: людей нет — захват без боя
    rc.ctx.emit({ type: 'tribeMessage', from: ut, to: p.owner });
    changeOwner(rc.s, i, ut, rc.ctx, rc.dirty);
  }
  let go = true;
  if (g.scenarioId === 0 && ut !== p.owner && ut < DIP_TRIBES && p.owner < DIP_TRIBES) {
    if (ut === player) {
      if (isKnown(g.tribes, p.owner, ut)) noConsent({ s: rc.s, ctx: rc.ctx, today: g.realm.day, dirty: rc.dirty }, 'declareWar', p.owner, ut);
    } else if (isKnown(g.tribes, ut, p.owner) && isNeutral(g.tribes, ut, p.owner)) {
      go = false;
      rc.ctx.dispatch({ type: 'aiAddForce', tribe: ut, province: -1, armies: unitArmy(u) });
    }
  }
  if (go && (ut === player || p.owner === player)) {
    if (ut === p.owner) enterOwn(rc, u, p, i); else attackPlayer(rc, u, p, i);
  } else enterAi(rc, u, p, i);
  destroy(rc, u);
  return 0;
}

/** cUCMDTenting::vslot2 0x812a990 — войти в свою провинцию города; отряд уничтожается. */
export function tentingCmd(rc: RealmCtx, u: RealmUnit): number {
  const { p, i } = provOfUnit(rc, u);
  enterOwn(rc, u, p, i);
  destroy(rc, u);
  return 0;
}

/** Realm_EnterOwnProvince 0x81fa770: своя — сообщение 0xb (игроку); палатка: FUN_081afeb0(провинция, 0x34 Tent, (0, 0),
 *  племя игрока) — в конец списка построек (FUN_0813bbf0), cBld_Tent::vslot58 0x827b510 — люди отряда (лидеры с членами,
 *  одиночки) в списки провинции (FUN_081d7c50), из учёта отряда (FUN_0812d9e0), живые — в палатку (cProvince vslot 0x94).
 *  ✅ эталон М4 (after-enter.tsg): Tent №629 (первый свободный хэндл) в (0, 0), 2×2, workers — люди отряда по порядку,
 *  у людей x = y = 0xffff, +0xe9 = палатка, +0xfc = 2. Склад отряда пропадает с отрядом (палатка его не берёт) 📖.
 *  Чужая — Realm_AttackPlayerProvince. */
export function enterOwn(rc: RealmCtx, u: RealmUnit, p: Province, i: number): void {
  const ut = unitTribe(u);
  if (p.owner !== ut) { attackPlayer(rc, u, p, i); return; }
  const player = rc.s.save.game.playerTribe;
  if (ut === player) rc.ctx.emit({ type: 'realmMessage', code: MSG.ownUnitArrived, province: i });
  const tent = newTent(rc, player);
  p.buildings.push(tent);
  const dst = p.men[ut];
  const enter = (m: Man) => {
    countOut(u, m, rc.params, rc.ctx);
    if (!alive(m)) return;
    m.x = VOID; m.y = VOID; m.building = tent.index; m.voidPosReason = IN_TENT; m.unk100 = 0;
    addToSlots(tent, m.index); tent.menInside++;
  };
  for (const gr of u.men.groups) { dst.groups.push(gr); for (const m of [gr.leader, ...gr.members]) enter(m); }
  for (const m of u.men.singles) { dst.singles.push(m); enter(m); }
  u.men = { groups: [], singles: [] };
  rc.ctx.emit({ type: 'unitEntered', province: i, tribe: ut });
}
const IN_TENT = 2; // число: +0xfc у людей в палатке (✅ эталон М4 after-enter.tsg)
const TENT_SIZE = 2; // число: размер следа Tent в клетках зданий (✅ эталон М4: w = h = 2; footprints Tent 2×2)
const NO_CONSTRUCTION = 7; // число: +0x13c «стройки нет» (✅ эталон М4: constructResource 7 у палатки)
const MAX_HANDLE = 0x2000; // число: buildingByIndex — 0x2000 записей, 0 не используется (cBuilding::cBuilding 0x81b4db0)

/** Новая палатка (cBldReg_Tent → cBld_Tent::cBld_Tent): хэндл — первый свободный по всем провинциям (cBuilding::cBuilding
 *  0x81b4db0), место (0, 0), готова (не стройка), пустая 📖 / ✅ М4. */
function newTent(rc: RealmCtx, tribe: number): Building {
  const used = new Set<number>();
  for (const pr of rc.s.save.game.realm.provinces.items) for (const b of pr.buildings) used.add(b.index);
  let index = 0;
  for (let k = 1; k < MAX_HANDLE; k++) if (!used.has(k)) { index = k; break; }
  if (!index) throw new Error('Out of Building Array');
  return {
    type: BUILDING_TYPES.indexOf('Tent'), index, tribe, x: 0, y: 0, w: TENT_SIZE, h: TENT_SIZE, stage: 0, unkC: 0, unk19: 0,
    stock: new Array<number>(RESOURCES).fill(0), needLeft: new Array<number>(RESOURCES).fill(0),
    assignedMen: new Array<number>(CASTE_COUNT).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: NO_CONSTRUCTION,
    menInside: 0, workers: [], underConstruction: 0, unkB9: 0,
  };
}

/** Realm_AttackPlayerProvince 0x81fa820: отряд игрока — сообщение 1; в провинцию игрока (Prophecy) — армия-число < 2 —
 *  ничего, иначе ИИ превращает армию в людей отряда (шов aiArmyToUnit); люди — в точку входа (cProvince::vslot4); чужой —
 *  сообщение 0; провинция «под атакой» (+0x40a31 = 1, FUN_081db1a0) 📖. */
export function attackPlayer(rc: RealmCtx, u: RealmUnit, p: Province, i: number): void {
  const g = rc.s.save.game, ut = unitTribe(u);
  // этап 40: FUN_0806a170 (сообщение провинции) племя не проверяет — проверка у вызывающего (здесь: отряд игрока), поэтому
  // событие несёт племя отряда: звук (tamadas) — не по хозяину провинции (он чужой) 📖 ✅ c1 этапа 30 (приход к 32)
  if (ut === g.playerTribe) rc.ctx.emit({ type: 'realmMessage', code: MSG.playerAttacks, province: i, tribe: ut });
  if (g.scenarioId === 0 && p.owner === g.playerTribe) {
    if (unitArmy(u) < 2) return; // число: «*(param_3 + 4) < 2» (Realm_AttackPlayerProvince)
    rc.ctx.dispatch({ type: 'aiArmyToUnit', tribe: ut, unit: g.realm.realmUnits.items.indexOf(u), armies: unitArmy(u) });
  }
  rc.ctx.emit({ type: 'tribeMessage', from: ut, to: p.owner });
  enterPosition(rc, u, p);
  if (ut !== g.playerTribe) rc.ctx.emit({ type: 'realmMessage', code: MSG.enemyCame, province: i, tribe: ut });
  // FUN_081db1a0: флаг провинции и счётчик осад Realm (+0x5c0, FUN_081fcb00 — ++ и пауза) 📖 ✅ c1/arr.tsg (1, 32)
  // FUN_081fcb00 после ++ зовёт FUN_081f93f0 — запирает время: пока игрок не вошёл в атакованную провинцию, сутки не идут
  // ✅ этап 28 (spain-closed, landing2: после высадки испанцев в 25 время стоит, кнопка паузы не помогает; снимает выход из
  // провинции — FUN_081db1d0 → FUN_081fcb20, core/step.ts)
  if (!p.underAttack) {
    p.underAttack = 1; g.realm.unk5c0++;
    if (!timerLocked(rc.s.timer)) rc.ctx.emit({ type: 'paused' });
    timerLock(rc.s.timer);
    rc.ctx.emit({ type: 'provinceAttacked', province: i });
  }
}

/** cProvince::vslot4 0x81cfdb0: точка входа по направлению прихода — свободная этого направления, иначе любая этого
 *  направления, иначе первая; «пустое» направление — случайная свободная (Rnd·свободных), нет свободных — случайная
 *  (Rnd·занятых, отсчёт по всем). Люди отряда (лидеры с членами, одиночки) — в список точки 📖. */
export function enterPosition(rc: RealmCtx, u: RealmUnit, p: Province): void {
  const eps = p.enterPositions;
  if (!eps.length) throw new Error("cProvince::EnterUnit : There's no enter-position on this province");
  const empty = (k: number) => !eps[k].men.groups.length && !eps[k].men.singles.length;
  const h = u.fields[F.heading];
  let at = -1;
  if (h === ANY_DIR || h > ANY_DIR) {
    const free = eps.map((_, k) => k).filter(empty);
    if (free.length) at = free[rndScaled(rc.ctx.rng, free.length)];
    else at = Math.min(eps.length - 1, rndScaled(rc.ctx.rng, eps.length));
  } else {
    const d = ENTER_DIR[h];
    at = eps.findIndex((e, k) => e.unk === d && empty(k));
    if (at < 0) at = eps.findIndex(e => e.unk === d);
    if (at < 0) at = 0;
  }
  const dst = eps[at].men;
  for (const gr of u.men.groups) { for (const m of [gr.leader, ...gr.members]) countOut(u, m, rc.params, rc.ctx); dst.groups.push(gr); }
  for (const m of u.men.singles) { countOut(u, m, rc.params, rc.ctx); dst.singles.push(m); }
  u.men = { groups: [], singles: [] };
}

/** UCMDEnter_Enter 0x81fa910 (Prophecy, scenarioId = 0): отряд игрока — сообщение 0xb; армия = армия-число + живые бойцы
 *  верхнего уровня (лидеры и одиночки: FUN_080aacb0 — 1, если жив и vslot2); все они выходят из учёта и гибнут; армия > 1
 *  — ИИ владельца решает бой числом и отдаёт остаток нападающему (шов aiUnitEnters). Сценарии (BattleEmulation) — вне рамки. */
export function enterAi(rc: RealmCtx, u: RealmUnit, p: Province, i: number): void {
  const g = rc.s.save.game, ut = unitTribe(u);
  if (ut === g.playerTribe) rc.ctx.emit({ type: 'realmMessage', code: MSG.ownUnitArrived, province: i });
  if (g.scenarioId !== 0) return; // вариант B — вне Prophecy (assumptions)
  let armies = unitArmy(u) >>> 0;
  for (const m of [...u.men.groups.map(x => x.leader), ...u.men.singles]) {
    if (alive(m) && isFighter(m)) armies++;
    countOut(u, m, rc.params, rc.ctx);
    if (alive(m)) addHp(m, -m.cur[0]); // Man_Die
  }
  if (armies > 1) {
    if (ut !== p.owner) rc.ctx.emit({ type: 'tribeMessage', from: ut, to: p.owner });
    rc.ctx.dispatch({ type: 'aiUnitEnters', tribe: p.owner, province: i, attacker: ut, armies });
  }
}
