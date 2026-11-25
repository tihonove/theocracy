// М6 Rise of the Beast — cMission_Dragon, провинция 43 📖 formulas.md §2.6.
// Дракона ведёт модуль боя (этап 23, stages/23-mechanics/out/dragon.md): миссия ставит его командой ядра dragonSpawn (Start)
// и велит умереть у пещеры командой dragonDie (Check, кольцо внутри). У дракона нет HP — «убить» его можно только так;
// успех миссии — на следующей проверке после этой команды (+0x44 := 0), как в оригинале 📖.
import { COMPLETE, M, RESULT, setFlag } from '../handler.ts';
import { ITEM, dropItem, menIn } from '../body.ts';
import { alive } from '../people.ts';
import { BASE, briefing, changeOwner, noPlayerMen, outcomeText, player, province, requestExit, textKey, type MCtx, type MissionDescr } from './base.ts';
import { lastTarget } from './targets.ts';
import type { Man } from '../../core/index.ts';

const DRAGON_AT = { x: 35, y: 35 }; // число: cDragon в клетке карты (35,35) (Start 0x821b390, FUN_08176b70)
const DIE_DIR = 3; // число: направление смерти дракона — 3 (down), cDragon +0x1c (Check 0x821b490)
/** Награда (Finish 0x821b840) 📖: предмет → точка карты. */
const LOOT: readonly (readonly [number, number, number])[] = [
  [ITEM.Earring_of_Life, 154, 198], [ITEM.Medalion_of_Antimagic, 155, 203], [ITEM.Mask_of_Protection, 157, 207], // число: точки предметов (0x821b840)
  [ITEM.Ring_of_Fire, 155, 198], [ITEM.Falcon_Blade, 155, 198], // число: точки предметов (0x821b840)
];

/** Живые люди в пещере (Man.building). */
function inCave(c: MCtx): Man[] {
  const cave = c.live.sub.cave;
  if (typeof cave !== 'number' || !cave) return [];
  const out: Man[] = [];
  for (const l of province(c).men) for (const m of menIn(l)) if (alive(m) && m.building === cave) out.push(m);
  return out;
}
/** cBld_Monsta::vslot51 0x8294120 (+0x178): флаг ставит ВХОД в пещеру человека с предметом 0x15 (Dragon Ring) в любом слоте;
 *  кольцо не забирается 📖. Кто уже был внутри при загрузке/входе в провинцию, флаг не ставит ✅ (эталон m6-ring: мечник с
 *  кольцом внутри пещеры в .tsg — дракон не умер). Порт: вошедший с прошлой проверки (нет в списке «внутри» прошлой
 *  проверки / Start) ❓ (проверка — каждый кадр, войти и выйти между двумя нельзя). */
function ringEntered(c: MCtx): boolean {
  const before = new Set((c.live.sub.inCave as number[] | undefined) ?? []);
  const now = inCave(c);
  c.live.sub.inCave = now.map(m => m.index);
  return now.some(m => !before.has(m.index) && m.items.some(it => it.type === ITEM.Dragon_Ring));
}

export const m06: MissionDescr = {
  ...BASE, no: M.dragon, province: 43, name: 'mission_name_06', // число: провинция миссии 6 (§1.1)
  initialize: c => briefing(c, textKey(c.n, 'text_s', false)), // 0x821b340 (после ролика dragon.mpg)
  start(c) { // 0x821b390: пещера = последнее здание с флагом 2; +0x44 = 1; дракон в (35,35)
    c.live.sub.cave = lastTarget(c);
    if (!c.live.sub.cave) c.ctx.emit({ type: 'missionWarning', mission: c.n, text: 'Dragon mission: no cave' }); // у оригинала Fatal
    c.live.sub.ringOut = 1;
    c.live.sub.inCave = inCave(c).map(m => m.index); // уже внутри — не «вошли» (vslot51 не зовётся)
    c.ctx.emit({ type: 'missionDragon', province: c.prov, action: 'spawn', x: DRAGON_AT.x, y: DRAGON_AT.y });
    c.ctx.dispatch({ type: 'dragonSpawn', province: c.prov, x: DRAGON_AT.x, y: DRAGON_AT.y }); // new cDragon, FUN_08176b70, prov vslot +0x9c
  },
  check(c) { // 0x821b490: нет живых → 2; +0x44 = 0 → 1 (перекрывает); кольцо в пещере → дракон в пещеру, +0x44 := 0
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    if (c.live.sub.ringOut === 0) r = RESULT.success;
    else if (ringEntered(c)) {
      const b = province(c).buildings.find(x => x.index === c.live.sub.cave);
      const x = (b?.x ?? 1) - 1, y = b?.y ?? 0; // пещера.x − 1, пещера.y (+0x98, +0x9c)
      c.ctx.emit({ type: 'missionDragon', province: c.prov, action: 'toCave', x, y });
      c.ctx.dispatch({ type: 'dragonDie', province: c.prov, x, y, dir: DIE_DIR }); // дракон +0x2c, +0x30, +0x1c = 3, +0x22 := 1
      // камера на пещеру (prov vslot +0xd4, FUN_081d8970, FUN_081e74d0) — вид, в порте нет ❓
      c.live.sub.ringOut = 0; // успех — на следующей проверке
    }
    return r;
  },
  finish(c) { // 0x821b840
    outcomeText(c, false);
    if (c.m.flags[COMPLETE] === RESULT.success) {
      for (const [it, x, y] of LOOT) dropItem(c, c.prov, x, y, it);
      changeOwner(c, c.prov, player(c));
    } else {
      // провал не кончает миссию: complete := 0, отсчёт заново, finished остаётся 0, active 1 — следующий вход — новый Start
      setFlag(c.m, COMPLETE, RESULT.none);
      c.live.endDelay = c.P.MISSION_END_SHOW_DELAY;
      requestExit(c); // prov+0x40aad := 1 — игрока выбрасывает на Realm
      return 'continue'; // «Dragon Mission not stopped.» — без базы Finish: finished остаётся 0, active 1
    }
    return undefined;
  },
  reset: c => { c.live.sub = {}; }, // 0x821b770 (дракон удаляется)
  autoBattle: () => true,
  objective: (c, i) => i === 0 ? { text: 'mission06_obj_0', done: c.live.sub.ringOut === 0 } : null,
};
