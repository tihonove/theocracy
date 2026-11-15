// Исполнитель команд ИИ: шаг автомата (aiEmpireStep — его отдаёт think), отряды ИИ (aiSendUnit) и команды шва от Realm
// (aiUnitEnters, aiAddForce, aiArmyToUnit, aiSpawnArmy, aiPlaceWorkers) 📖 — обёртки cTribe::AI* (0x815afd0…0x815b100):
// у племени без ИИ (игрок) — ничего (AIAttackedProvince возвращает всю армию, т. е. потерь нет, захвата нет).

import { rndScaled, type Command, type EmpireAI, type GameState, type SimContext } from '../core/index.ts';
import { aiDescr, armyQuality, type AiDescr } from './descr.ts';
import { processAi } from './empire.ts';
import { armyToUnit, placeWorkers, spawnArmy } from './men.ts';
import { ownIndices, type MissionAllows } from './provinces.ts';
import { spawnUnit } from './realm-ops.ts';
import './events.ts';

declare module '../core/command.ts' {
  interface CommandMap {
    /** Шаг автомата cEmpireAI племени (EmpireAI_Process) — отдаёт think раз в сутки. */
    aiEmpireStep: { tribe: number };
  }
}

/** ИИ племени и его описание (нет — null: команды ИИ ничего не делают). */
export function aiOf(s: GameState, tribe: number, ctx: SimContext): { ai: EmpireAI; d: AiDescr } | null {
  const ai = s.save.game.empireAI[tribe];
  if (!ai) return null;
  const d = aiDescr(ctx, ai.tribe);
  return d ? { ai, d } : null;
}

/** cEmpireAI::AddForce 0x8052390: провинция −1 — случайная своя (⌊Rnd·k⌋-я из k своих; своих нет — ничего); армия += n. */
export function addForce(s: GameState, ai: EmpireAI, prov: number, n: number, ctx: SimContext): void {
  let at = prov;
  if (prov < 0) {
    const own = ownIndices(ai, s.save.game.realm);
    if (!own.length) return;
    at = own[rndScaled(ctx.rng, own.length)];
  }
  const ap = ai.provinces[at];
  if (!ap) throw new Error("cEmpireAI::AddForce : Couldn't find province");
  ap.army = (ap.army + n) >>> 0;
}

/** EmpireAI_AttackedProvince 0x8052300: q_защ·армия < n·q_нап — провинция нападающему (Province_ChangeOwner, флаг 1),
 *  потери нападающего q_защ·армия/q_нап; иначе армия −= n·q_нап/q_защ, потери n (u32) 📖. */
export function attackedProvince(s: GameState, ai: EmpireAI, d: AiDescr, prov: number, attacker: number, n: number, qAtt: number,
  ctx: SimContext): { lost: number; captured: boolean } {
  const ap = ai.provinces[prov];
  if (!ap) throw new Error("cEmpireAI::AttackedProvince : Couldn't find province");
  const def = Math.imul(d.quality, ap.army) >>> 0, att = Math.imul(qAtt, n) >>> 0;
  if (def < att) {
    ctx.dispatch({ type: 'provinceChangeOwner', province: prov, tribe: attacker });
    return { lost: Math.floor(def / qAtt), captured: true };
  }
  ap.army = (ap.army - Math.floor(att / d.quality)) >>> 0;
  return { lost: n, captured: false };
}

/** Остаток UCMDEnter_Enter 0x81fa910 после Realm: нападающий ≠ владелец — бой числом у ИИ владельца (качество нападающего
 *  — cTribe::GetArmyQuality); остаток ≠ 0 — AddForce нападающему в эту провинцию 📖. */
function unitEnters(s: GameState, c: { tribe: number; province: number; attacker: number; armies: number }, ctx: SimContext): void {
  let n = c.armies >>> 0;
  if (c.attacker !== c.tribe) {
    const def = aiOf(s, c.tribe, ctx);
    const att = aiOf(s, c.attacker, ctx);
    const q = armyQuality(!!s.save.game.empireAI[c.attacker], att?.d ?? null);
    const r = def ? attackedProvince(s, def.ai, def.d, c.province, c.attacker, n, q, ctx) : { lost: n, captured: false };
    ctx.emit({ type: 'aiBattle', tribe: c.tribe, province: c.province, attacker: c.attacker, armies: n, lost: r.lost, captured: r.captured });
    n = (n - r.lost) >>> 0;
  }
  if (n !== 0) {
    const att = s.save.game.empireAI[c.attacker];
    if (att) addForce(s, att, c.province, n, ctx);
  }
}

export function aiCommand(s: GameState, c: Command, ctx: SimContext, allows?: MissionAllows): boolean {
  switch (c.type) {
    case 'aiEmpireStep': {
      const x = aiOf(s, c.tribe, ctx);
      if (!x) return true;
      const out: Command[] = [];
      processAi({ s, ai: x.ai, d: x.d, ctx, allows, out });
      for (const o of out) ctx.dispatch(o);
      return true;
    }
    case 'aiSendUnit': {
      const realm = s.save.game.realm, from = realm.provinces.items[c.from], to = realm.provinces.items[c.to];
      if (!from || !to) return true;
      spawnUnit(s, c.tribe, from.town, to.town, c.armies);
      return true;
    }
    case 'aiUnitEnters': unitEnters(s, c, ctx); return true;
    case 'aiAddForce': {
      const ai = s.save.game.empireAI[c.tribe];
      if (ai) addForce(s, ai, c.province, c.armies >>> 0, ctx);
      return true;
    }
    case 'aiArmyToUnit': {
      const x = aiOf(s, c.tribe, ctx);
      if (x) armyToUnit(s, x.ai, x.d, c.unit, c.armies >>> 0, ctx);
      return true;
    }
    case 'aiSpawnArmy': {
      const x = aiOf(s, c.tribe, ctx);
      if (x) spawnArmy(s, x.ai, x.d, c.province, ctx, allows);
      return true;
    }
    case 'aiPlaceWorkers': {
      const x = aiOf(s, c.tribe, ctx);
      if (x) placeWorkers(s, x.ai, x.d, c.province, ctx, allows);
      return true;
    }
    default: return false;
  }
}
