// Приказы людям в открытой провинции — mechanics.md §4.3: приказ пишется в userCmd (+0x98) и исполняется
// Man_ProcessUserCommand 0x80a9260 после конца текущей анимации (шаг, удар). Команды порта — те же действия, что правый
// щелчок игрока (ставящие функции FUN_080a85d0, Man_CmdToBuilding 0x80a89b0, FUN_080a8b60, Man_CmdStop 0x80a8dd0,
// FUN_080a8e50, FUN_080a8ed0). Ядро команд не исполняет — модуль боя (command()).

import { isCommand, rndScaled, type Command, type GameState, type Man, type SimContext } from '../core/index.ts';
import { menIndex, menOfFrame, onMap } from './grid.ts';
import { DOING, MODE, STATUS, liveOf, type UserCmd } from './live.ts';
import { clearRoute, dequeue } from './requests.ts';
import { freePositions } from './route.ts';
import { goToWork, setDoing, type MoveCtx } from './move.ts';
import { isAlive } from './fighter.ts';
import { cmdAttack } from './fight.ts';
import { dropLook } from './look.ts';
import { provLive } from './live.ts';

declare module '../core/command.ts' {
  interface CommandMap {
    /** Идти в клетку людей (FUN_080a85d0, userCmd 1). `men` — номера людей (Man.index) племени `tribe`. Командиру отряда —
     *  подчинённым тот же приказ в ту же клетку (ветка «нестроевой», 5.4; места строя — кусок Д ❓). */
    manMove: { tribe: number; province: number; men: number[]; x: number; y: number; flag?: boolean };
    /** В здание (Man_CmdToBuilding 0x80a89b0, userCmd 2): `building` — хэндл (Building.index). */
    manToBuilding: { tribe: number; province: number; men: number[]; building: number; flag?: boolean };
    /** Выйти из здания (FUN_080a8b60, userCmd 5). */
    manLeave: { tribe: number; province: number; men: number[]; flag?: boolean };
    /** Стоп (Man_CmdStop 0x80a8dd0, userCmd 0xd) — Rest. */
    manStop: { tribe: number; province: number; men: number[] };
    /** Охранять на месте (FUN_080a8e50 userCmd 0xe; `strict` — Guard FUN_080a8ed0, userCmd 0xf, guardFlag 1). */
    manGuard: { tribe: number; province: number; men: number[]; strict?: boolean };
    /** Атаковать человека (FUN_080a8be0, userCmd 7 → Man_CmdAttackPerson 0x80a9ce0): `target` — Man.index цели (любого
     *  племени); подчинённым — тот же приказ (нестроевой командир; строевой — «в строй», Д2 ❓). */
    manAttack: { tribe: number; province: number; men: number[]; target: number; flag?: boolean };
  }
}

export const CMD = { move: 1, toBuilding: 2, leave: 5, attack: 7, stop: 0xd, guardHere: 0xe, guard: 0xf } as const; // число: коды userCmd (§4.3)
const STUCK_FRAMES = 0x14; // число: unk_17f := 20 (FUN_080a9960)
const LEAVE_RETRY = 21; // число: findRouteCounter := trunc(21·Rnd) (Man_ProcessUserCommand 0x80a9474)

function members(s: GameState, province: number, tribe: number, idx: readonly number[]): { man: Man; group: Man[] }[] {
  const p = s.save.game.realm.provinces.items[province];
  const out: { man: Man; group: Man[] }[] = [];
  const l = p?.men[tribe];
  if (!l) return out;
  const want = new Set(idx);
  for (const g of l.groups) {
    if (want.has(g.leader.index)) out.push({ man: g.leader, group: g.members });
    for (const m of g.members) if (want.has(m.index) && !want.has(g.leader.index)) out.push({ man: m, group: [] });
  }
  for (const m of l.singles) if (want.has(m.index)) out.push({ man: m, group: [] });
  return out;
}

const order = (m: Man, u: UserCmd) => { if (isAlive(m)) liveOf(m).mv.userCmd = u; };

/** Команды людей; true — команда этого модуля. */
export function combatCommand(s: GameState, c: Command, ctx: SimContext): boolean {
  const reject = (why: string) => { ctx.emit({ type: 'unhandled', command: c, reason: `бой: ${why}` }); return true; };
  const inProvince = (province: number) => s.screen.kind === 'province' && s.screen.province === province;
  if (isCommand(c, 'manMove')) {
    if (!inProvince(c.province)) return reject('провинция не открыта');
    for (const { man, group } of members(s, c.province, c.tribe, c.men)) {
      const u = { cmd: CMD.move, x: c.x, y: c.y, flag: c.flag ?? true };
      order(man, u);
      for (const x of group) order(x, { ...u }); // нестроевой командир: тот же MoveTo подчинённым (5.4) ❓ строй — кусок Д
    }
    return true;
  }
  if (isCommand(c, 'manToBuilding')) {
    if (!inProvince(c.province)) return reject('провинция не открыта');
    const p = s.save.game.realm.provinces.items[c.province];
    if (!p.buildings.some(b => b.index === c.building)) return reject(`нет здания ${c.building}`);
    for (const { man, group } of members(s, c.province, c.tribe, c.men))
      for (const x of [man, ...group]) order(x, { cmd: CMD.toBuilding, building: c.building, flag: c.flag ?? true });
    return true;
  }
  if (isCommand(c, 'manLeave')) {
    if (!inProvince(c.province)) return reject('провинция не открыта');
    for (const { man } of members(s, c.province, c.tribe, c.men)) order(man, { cmd: CMD.leave, flag: c.flag ?? true });
    return true;
  }
  if (isCommand(c, 'manAttack')) {
    if (!inProvince(c.province)) return reject('провинция не открыта');
    const p = s.save.game.realm.provinces.items[c.province];
    if (![...menOfFrame(p)].some(x => x.man.index === c.target)) return reject(`нет человека ${c.target}`);
    for (const { man, group } of members(s, c.province, c.tribe, c.men))
      for (const x of [man, ...group]) order(x, { cmd: CMD.attack, man: c.target, flag: c.flag ?? true });
    return true;
  }
  if (isCommand(c, 'manStop') || isCommand(c, 'manGuard')) {
    if (!inProvince(c.province)) return reject('провинция не открыта');
    const cmd = isCommand(c, 'manStop') ? CMD.stop : c.strict ? CMD.guard : CMD.guardHere;
    for (const { man, group } of members(s, c.province, c.tribe, c.men))
      for (const x of [man, ...group]) order(x, { cmd, flag: true }); // «всем» — рекурсивно подчинённым (Man_CmdStop, 0xe, 0xf)
    return true;
  }
  return false;
}

/** Выйти из здания (cProvince::LeaveBuilding vslot36 0x81d2ca0) — место: первое свободное у клетки, где человек стоял до
 *  входа (x, y не обнуляются), FUN_08151160 (need 1, через постройки) ❓ — у оригинала FUN_081b4360 (места выхода типа;
 *  в порте — у экономики, place.ts). Нет места — остаётся внутри. */
export function leaveBuilding(c: MoveCtx, m: Man): boolean {
  const b = c.building(m.building);
  const at = freePositions(c.g, { x: m.x, y: m.y }, 1)[0];
  if (!at) return false;
  if (b) { const i = b.workers.indexOf(m.index); if (i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; } }
  m.building = 0;
  m.x = at.x; m.y = at.y;
  const i = menIndex(c.g, at.x, at.y);
  c.g.occ[i] = m.index; c.g.used.push(i);
  return true;
}

/** Man_ProcessUserCommand 0x80a9260 📖: перед любой командой FUN_080aa7d0 (стереть путь, снять запрос, patrol 0,
 *  Man_GoToWork(0)); затем исполнитель; UserCmd_Clear. Выход (5): таймер ≠ 0 — ждать; не вышел — при флаге повтор через
 *  trunc(21·Rnd) кадров (приказ остаётся ❓). */
export function processUserCommand(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), mv = lv.mv, u = mv.userCmd;
  if (!u) return;
  if (u.cmd === CMD.leave) {
    if (!m.building) { mv.userCmd = null; return; }
    if (mv.findRouteCounter !== 0) return;
    if (leaveBuilding(c, m)) { mv.userCmd = null; goToWork(c, m); return; }
    if (u.flag) mv.findRouteCounter = rndScaled(c.rng, LEAVE_RETRY);
    return;
  }
  dropLook(provLive(c.p), m); // FUN_08065090 — снять осмотр
  m.patrol[0] = 0; // FUN_080aa7d0: patrol := 0, путь и цель-точка сняты, Man_GoToWork(0)
  goToWork(c, m);
  mv.userCmd = null;
  const rt = lv.rt;
  switch (u.cmd) {
    case CMD.attack: { // Man_CmdAttackPerson, если цель жива
      const t = u.man ? c.g.byIndex.get(u.man) ?? null : null;
      if (t && isAlive(t)) cmdAttack(c, m, t, u.flag);
      break;
    }
    case CMD.move: // FUN_080a9960
      if (rt.stunTimer) break;
      rt.mode = MODE.move; rt.status = STATUS.needRoute;
      mv.destX = u.x!; mv.destY = u.y!; mv.unk17f = STUCK_FRAMES; mv.cmdFlag = u.flag;
      if (m.building) mv.userCmd = { cmd: CMD.leave, flag: true }; // из здания — сначала выйти ❓ (оригинал: UI шлёт «выйти»)
      break;
    case CMD.toBuilding: // FUN_080a9a30
      rt.mode = MODE.toBuilding; rt.status = STATUS.needRouteBld; mv.destBuilding = u.building!; mv.cmdFlag = u.flag;
      break;
    case CMD.stop: rt.mode = MODE.rest; rt.status = STATUS.stand; break; // FUN_080aa400
    case CMD.guardHere: case CMD.guard: // FUN_080aa450 / Man_Guard 0x80aa530
      rt.mode = MODE.guard; rt.status = STATUS.stand; mv.guardX = m.x; mv.guardY = m.y; rt.guardFlag = u.cmd === CMD.guard ? 1 : 0;
      break;
  }
  if (m.doing !== DOING.stand && m.doing !== DOING.walk) setDoing(c, m, DOING.stand);
}

/** Люди на карте племени в провинции (для состояний и тестов). */
export function menOnMap(s: GameState, province: number, tribe: number): Man[] {
  const p = s.save.game.realm.provinces.items[province];
  return [...menOfFrame(p)].filter(x => x.tribe === tribe && onMap(x.man)).map(x => x.man);
}
