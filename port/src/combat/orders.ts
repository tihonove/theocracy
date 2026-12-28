// Приказы людям в открытой провинции — mechanics.md §4.3: приказ пишется в userCmd (+0x98) и исполняется
// Man_ProcessUserCommand 0x80a9260 после конца текущей анимации (шаг, удар). Команды порта — те же действия, что правый
// щелчок игрока (ставящие функции FUN_080a85d0, Man_CmdToBuilding 0x80a89b0, FUN_080a8b60, Man_CmdStop 0x80a8dd0,
// FUN_080a8e50, FUN_080a8ed0). Ядро команд не исполняет — модуль боя (command()).

import { IS_LEADER_CASTE, isCommand, menOf, rndScaled, type Building, type Command, type GameState, type Man, type SimContext } from '../core/index.ts';
import { freeCell, gridFor, manAt, menIndex, menOfFrame, NO_POS, onMap, step } from './grid.ts';
import { addInferior, arrange, formPos, groupOf, removeFromTeam, unassignWork } from './squad.ts';
import { FORMATION_TEMPLATES } from './formation.gen.ts';
import { moveCtx } from './frame.ts';
import { DOING, MODE, SELECTED, STATUS, liveOf, type UserCmd } from './live.ts';
import { clearRoute, dequeue, dropDest } from './requests.ts';
import { freePositions } from './route.ts';
import { appear, goToWork, setDoing, type MoveCtx } from './move.ts';
import { isAlive } from './fighter.ts';
import { cmdAttack } from './fight.ts';
import { formReset } from './formation-fight.ts';
import { CMD_CAST, CMD_TELEPORT, castOrder, teleportOrder } from './cast.ts';
import { dropLook } from './look.ts';
import { provLive } from './live.ts';
import { CMD_PATROL, patrolOrder, startPatrol } from './patrol.ts';
import { cloneAsCaste, demoteOf, promoteMan, promoteOf } from './capture.ts';
import { toggleItem } from './pickup.ts';
import { dropItem } from './drop.ts';
import { removeFromSlots } from '../core/index.ts';
const NO_DEMOTE = 42; // число: '*' (0x2a) — понижать/повышать некуда (vtable +0xe0 / +0xe4)

declare module '../core/command.ts' {
  interface CommandMap {
    /** Идти в клетку людей (FUN_080a85d0, userCmd 1). `men` — номера людей (Man.index) племени `tribe`. Командиру отряда —
     *  строевому — подчинённым PrepareTeamMove (Follow), нестроевому — тот же MoveTo (5.4). */
    manMove: { tribe: number; province: number; men: number[]; x: number; y: number; flag?: boolean;
      /** «Рекурсия» FUN_080a85d0 (4-й аргумент; труба 0x12, байт +0xc = левый Shift не нажат — FUN_081e0510 событие 2; этап 69).
       *  Нет — true (щелчок без Shift). false: подчинённым нестроевого командира — ничего, строевого — каждому MoveTo в его
       *  клетку строя у цели (orderMove), а не PrepareTeamMove 📖. */
      recursion?: boolean };
    /** В здание (Man_CmdToBuilding 0x80a89b0, userCmd 2): `building` — хэндл (Building.index). */
    manToBuilding: { tribe: number; province: number; men: number[]; building: number; flag?: boolean };
    /** Выйти из здания (FUN_080a8b60, userCmd 5). */
    manLeave: { tribe: number; province: number; men: number[]; flag?: boolean };
    /** Труба 0x1c (обработчик труб FUN_081de5d0, «−» людей постройки cVOBldMIB, этап 37): живой работник, чьё место работы задано и
     *  он не в нём, — снять с работы (prov vslot 0xfc) и Man_CmdStop(1); иначе (внутри места работы или без работы) —
     *  «выйти» с флагом (FUN_080a8b60(1): вышел — снят с работы) 📖. Кого — выбирает панель (app/economy-panels.ts). */
    manDismiss: { tribe: number; province: number; man: number };
    /** Стоп (Man_CmdStop 0x80a8dd0, userCmd 0xd) — Rest. */
    manStop: { tribe: number; province: number; men: number[] };
    /** Охранять на месте (FUN_080a8e50 userCmd 0xe; `strict` — Guard FUN_080a8ed0, userCmd 0xf, guardFlag 1). */
    manGuard: { tribe: number; province: number; men: number[]; strict?: boolean };
    /** Атаковать человека (FUN_080a8be0, userCmd 7 → Man_CmdAttackPerson 0x80a9ce0): `target` — Man.index цели (любого
     *  племени); подчинённым — тот же приказ (FUN_080a8be0 с рекурсией 0 — щелчок игрока). */
    manAttack: { tribe: number; province: number; men: number[]; target: number; flag?: boolean };
    /** Выделение (этап 27): набор SelectedMen провинции (+0x40de4) для племени `tribe` := `men` — Clear, затем Add каждому
     *  (cProvince 0x81c0430…0x81c053b: posFlags +0xf8 |= 0x80). Выделение — состояние интерфейса, но оригинал читает его в
     *  симуляции (охрана колдуна, fight.ts guardIdle), поэтому ввод шлёт его командой. */
    manSelect: { tribe: number; province: number; men: number[] };
    /** «Труба» 0x13 — рассыпаться (клавиша x, FUN_081e2330 case 0x23 → FUN_081c2b90; этап 69): выделенные `men` (и
     *  невыделенные подчинённые выделенных командиров) идут на 5 клеток от своей средней точки — spreadMen. */
    menSpread: { tribe: number; province: number; men: number[] };
  }
}


export const CMD = { move: 1, toBuilding: 2, pickUp: 3, leave: 5, team: 6, attack: 7, stop: 0xd, guardHere: 0xe, guard: 0xf, sit: 0x12 } as const; // число: коды userCmd (§4.3)
const FOLLOW_STEP = 0xe; // число: Follow, status 0xe — в ногу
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

/** Man_CmdToBuilding 0x80a89b0 / FUN_080a8be0 с рекурсией (щелчок игрока, как MoveTo ✅ squad/march): подчинённому строевого
 *  командира не в атаке (mode 4) — PrepareTeamMove (userCmd 6), иначе тот же приказ 📖 (рекурсия у этих приказов не сверена ❓). */
function teamOr(leader: Man, x: Man, u: UserCmd): UserCmd {
  if (x === leader || !leader.formationLeading || liveOf(x).rt.mode === MODE.attack) return u;
  return { cmd: CMD.team, flag: true };
}
const order = (m: Man, u: UserCmd) => { if (isAlive(m)) liveOf(m).mv.userCmd = u; };

/** Команды людей; true — команда этого модуля. */
export function combatCommand(s: GameState, c: Command, ctx: SimContext): boolean {
  const reject = (why: string) => { ctx.emit({ type: 'unhandled', command: c, reason: `battle: ${why}` }); return true; };
  const inProvince = (province: number) => s.screen.kind === 'province' && s.screen.province === province;
  // этап 21: отклик на приказ (FUN_081c1c30 — по выделенным, до исполнения; звук выбирает сэмпл и фильтрует племя игрока)
  if ((isCommand(c, 'manMove') || isCommand(c, 'manToBuilding') || isCommand(c, 'manAttack')) && inProvince(c.province))
    ctx.emit({ type: 'orderAck', province: c.province, tribe: c.tribe, men: selected(s, c.province, c.tribe, c.men).map(m => ({ man: m.index, caste: m.casteField, x: m.x, y: m.y })) });
  if (isCommand(c, 'manMove')) {
    if (!inProvince(c.province)) return reject('the province is not open');
    const mc = ctxFor(s, c.province, ctx);
    for (const { man, group } of members(s, c.province, c.tribe, c.men)) {
      const u = { cmd: CMD.move, x: c.x, y: c.y, flag: c.flag ?? true };
      // FUN_080a85d0 (щелчок игрока — с флагом «рекурсия» ✅ squad/march: подчинённые сразу Follow 0xd): строевой командир —
      // подчинённому в атаке (mode 4) MoveTo к месту строя у цели (командир «временно в клетке цели»), прочим PrepareTeamMove
      // (userCmd 6); нестроевой — тот же MoveTo в ту же клетку
      for (const x of group) {
        if (c.recursion === false) { // этап 69: Shift + правый щелчок — orderMove без рекурсии
          if (man.formationLeading && mc) { const p = formPos(mc, x, { x: c.x, y: c.y }); order(x, { ...u, x: p.x, y: p.y }); }
        }
        else if (!man.formationLeading) order(x, { ...u });
        else if (liveOf(x).rt.mode === MODE.attack && mc) { const p = formPos(mc, x, { x: c.x, y: c.y }); order(x, { ...u, x: p.x, y: p.y }); }
        else order(x, { cmd: CMD.team, flag: true });
      }
      // FUN_081c0fb0 (труба 0x12) — каждому выделенному, кроме подчинённого при выделенном командире: prov vslot 0xfc (снять с
      // работы; рабу — и команду носильщика), затем FUN_080a85d0 📖 ✅ b39-carrier (этап 39: «идти» носильщику — снят с работы)
      if (mc) unassignWork(mc, man);
      order(man, u);
    }
    return true;
  }
  if (isCommand(c, 'manToBuilding')) {
    if (!inProvince(c.province)) return reject('the province is not open');
    const p = s.save.game.realm.provinces.items[c.province];
    if (!p.buildings.some(b => b.index === c.building)) return reject(`no building ${c.building}`);
    for (const { man, group } of members(s, c.province, c.tribe, c.men))
      for (const x of [man, ...group]) order(x, teamOr(man, x, { cmd: CMD.toBuilding, building: c.building, flag: c.flag ?? true }));
    return true;
  }
  if (isCommand(c, 'manLeave')) {
    if (!inProvince(c.province)) return reject('the province is not open');
    for (const { man } of members(s, c.province, c.tribe, c.men)) order(man, { cmd: CMD.leave, flag: c.flag ?? true });
    return true;
  }
  if (isCommand(c, 'leaveBuilding')) { // tkhg панели постройки (этап 37, замечание 18): до этапа — без исполнителя (unhandled)
    // cVOBldPanel::Notify 0x80fab50, сообщение 0xdb 📖: каждому внутри (список +0x94) труба 8 (выделить его) и 0x1b
    // (FUN_080a8b60(1) — «выйти» с флагом: вышел — снят с работы), затем 0xf (снять выделение) — выделение не трогаем ❓
    if (!inProvince(c.province)) return reject('the province is not open');
    const p = s.save.game.realm.provinces.items[c.province];
    const b = p.buildings.find(x => x.index === c.building);
    if (!b) return reject(`no building ${c.building}`);
    const byIndex = new Map([...menOfFrame(p)].map(x => [x.man.index, x.man]));
    for (const i of b.workers) { const m = byIndex.get(i); if (m) order(m, { cmd: CMD.leave, flag: true }); }
    return true;
  }
  if (isCommand(c, 'manDismiss')) {
    if (!inProvince(c.province)) return reject('the province is not open');
    const mc = ctxFor(s, c.province, ctx);
    const m = selected(s, c.province, c.tribe, [c.man])[0]; // только живой (hp > 0, не умирает и не призрак) — проверка трубы 0x1c
    if (!m) return true;
    if (m.workBuilding && m.building !== m.workBuilding) { // в пути к работе или в чужом здании
      if (mc) unassignWork(mc, m); // prov vslot 0xfc
      order(m, { cmd: CMD.stop, flag: true }); // Man_CmdStop(1)
    } else order(m, { cmd: CMD.leave, flag: true }); // FUN_080a8b60(1)
    return true;
  }
  if (isCommand(c, 'manAttack')) {
    if (!inProvince(c.province)) return reject('the province is not open');
    const p = s.save.game.realm.provinces.items[c.province];
    if (![...menOfFrame(p)].some(x => x.man.index === c.target)) return reject(`no man ${c.target}`);
    for (const { man, group } of members(s, c.province, c.tribe, c.men))
      for (const x of [man, ...group]) order(x, teamOr(man, x, { cmd: CMD.attack, man: c.target, flag: c.flag ?? true }));
    return true;
  }
  if (isCommand(c, 'manStop') || isCommand(c, 'manGuard')) {
    if (!inProvince(c.province)) return reject('the province is not open');
    const cmd = isCommand(c, 'manStop') ? CMD.stop : c.strict ? CMD.guard : CMD.guardHere;
    for (const { man, group } of members(s, c.province, c.tribe, c.men))
      for (const x of [man, ...group]) order(x, { cmd, flag: true }); // «всем» — рекурсивно подчинённым (Man_CmdStop, 0xe, 0xf)
    return true;
  }
  if (isCommand(c, 'manSelect')) { // SelectedMen.Clear + Add (флаг 0x80 у каждого) 📖 — порядок набора не ведётся (stages/27-verify-magic/out/assumptions.md)
    const p = s.save.game.realm.provinces.items[c.province];
    const l = p?.men[c.tribe];
    if (!l) return reject('no men of this tribe');
    for (const m of menOf(l)) m.unkF8 &= ~SELECTED;
    for (const m of selected(s, c.province, c.tribe, c.men)) m.unkF8 |= SELECTED;
    return true;
  }
  if (isCommand(c, 'menSpread')) { // этап 69: «труба» 0x13 FUN_081c2b90 — по SelectedMen в момент исполнения
    if (!inProvince(c.province)) return reject('the province is not open');
    const mc = ctxFor(s, c.province, ctx);
    if (!mc) return reject('no province map');
    spreadMen(mc, selected(s, c.province, c.tribe, c.men));
    return true;
  }
  if (isCommand(c, 'manPatrol')) { // FUN_081c3910 (труба 0x18, mouseState 1) — patrol.ts
    if (!inProvince(c.province)) return reject('the province is not open');
    const mc = ctxFor(s, c.province, ctx);
    if (!mc) return reject('no province map');
    patrolOrder(mc, selected(s, c.province, c.tribe, c.men), { x: c.x, y: c.y });
    return true;
  }
  if (isCommand(c, 'manPickUp')) {
    if (!inProvince(c.province)) return reject('the province is not open');
    const p = s.save.game.realm.provinces.items[c.province];
    const o = [...menOfFrame(p)].find(x => x.man.index === c.item)?.man;
    if (!o || o.caste !== 5 || !o.mitem?.item) return reject(`no item ${c.item}`); // число: каста 5 — cMitemObj
    const m = selected(s, c.province, c.tribe, c.men)[0];
    if (m) order(m, { cmd: CMD.pickUp, x: o.x, y: o.y, man: o.index, flag: true });
    return true;
  }
  if (isCommand(c, 'itemToggle')) { // этап 85: cVOCharPanel::Notify 0x80cb0d0 (сообщение 3) — сразу, не трубой
    if (!inProvince(c.province)) return reject('the province is not open');
    const mc = ctxFor(s, c.province, ctx);
    if (!mc) return reject('no province map');
    const m = members(s, c.province, c.tribe, [c.man])[0]?.man;
    if (!m || m.doing === DOING.ghost) return reject(`no man ${c.man}`); // окно у призрака закрыто (Process 0x80cb050)
    if (!m.items[c.slot]) return reject(`no item in slot ${c.slot}`); // Notify: itemCount — слот 0 при ≥ 1, слот 1 при ≥ 2
    toggleItem(mc, m, c.slot);
    return true;
  }
  if (isCommand(c, 'dropItem')) { // этап 101 (замечание 61): cVOMagicItemPanel::Notify 0x80d3030 (0xeb / 0xec) → FUN_080a83b0 — сразу, не трубой
    if (!inProvince(c.province)) return reject('the province is not open');
    const mc = ctxFor(s, c.province, ctx);
    if (!mc) return reject('no province map');
    const m = members(s, c.province, c.tribe, [c.man])[0]?.man;
    if (!m || m.doing === DOING.ghost) return reject(`no man ${c.man}`); // панель одного у призрака не живёт
    if (!m.items[c.slot]) return reject(`no item in slot ${c.slot}`); // FUN_080a83b0: slot < itemCount
    dropItem(mc, m, c.slot); // нет места рядом — предмет остаётся (prov vslot52 вернул 0)
    return true;
  }
  if (isCommand(c, 'menGroup')) {
    if (!inProvince(c.province)) return reject('the province is not open');
    const mc = ctxFor(s, c.province, ctx);
    if (!mc) return reject('no province map');
    const sel = selected(s, c.province, c.tribe, c.men);
    if (c.group) { // команда 0x29 FUN_081c4f40: ровно один лидер (иначе Fatal у оригинала), остальные по порядку выделения
      const leaders = sel.filter(m => IS_LEADER_CASTE[m.caste]);
      if (leaders.length !== 1) return reject(`GROUP: ${leaders.length} leaders (exactly one is needed)`);
      const L = leaders[0];
      let all = true;
      for (const m of sel) if (m !== L && !addInferior(mc, L, m)) all = false;
      if (!all) ctx.emit({ type: 'warning', text: 'cSelectedMen::Group: not everyone joined the team' }); // cWarningMsg (DAT_0865a894)
      if (L.formationLeading) arrange(mc, L, FORMATION_TEMPLATES);
    } else { // 0x2a FUN_081c5500: подчинённый — RemoveFromTeam, командир — все подчинённые (с головы)
      for (const m of sel) {
        if (!IS_LEADER_CASTE[m.caste]) removeFromTeam(mc, m);
        else { const g = groupOf(mc, m); while (g && g.members.length) removeFromTeam(mc, g.members[0]); }
      }
    }
    return true;
  }
  if (isCommand(c, 'menOrder')) {
    if (c.order === 'demote') { // труба 0x24 FUN_081c60a0: каждому выделенному с кастой понижения ≠ 42 — DemoteMan (FUN_081bf000 → Man_CloneAsCaste) 📖
      if (!inProvince(c.province)) return reject('the province is not open');
      const mc = ctxFor(s, c.province, ctx);
      if (!mc) return reject('no province map');
      for (const m of selected(s, c.province, c.tribe, c.men)) { const d = demoteOf(m); if (d !== NO_DEMOTE) cloneAsCaste(mc, m, d); }
      return true;
    }
    if (c.order === 'promote') { // труба 0x23 FUN_081c5f50: каждому выделенному с кастой повышения (vtable +0xe4) ≠ 42 — PromoteMan
      // (FUN_081bf050 → Man_CloneAsCaste); условий нет: ни опыта, ни денег, ни предела числа командиров 📖 (этап 76, замечание 46)
      if (!inProvince(c.province)) return reject('the province is not open');
      const mc = ctxFor(s, c.province, ctx);
      if (!mc) return reject('no province map');
      for (const m of selected(s, c.province, c.tribe, c.men)) if (promoteOf(m) !== NO_DEMOTE) promoteMan(mc, m);
      return true;
    }
    if (c.order !== 'stop' && c.order !== 'holdpos') return false;
    if (!inProvince(c.province)) return reject('the province is not open');
    const mc = ctxFor(s, c.province, ctx);
    const sel = selected(s, c.province, c.tribe, c.men);
    const idx = new Set(sel.map(m => m.index));
    for (const m of sel) { // 0x14 FUN_081c3360 / 0x16 FUN_081c3640: подчинённый, чей строевой командир выделен, — пропуск
      const l = mc?.leaderOf(m);
      if (!IS_LEADER_CASTE[m.caste] && l && l.formationLeading && idx.has(l.index)) continue;
      const team = [m, ...(mc && IS_LEADER_CASTE[m.caste] ? groupOf(mc, m)?.members ?? [] : [])]; // Man_CmdStop(1) / FUN_080a8ed0(1) — и подчинённым
      for (const x of team) order(x, { cmd: c.order === 'stop' ? CMD.stop : CMD.guard, flag: true });
      if (c.order === 'stop' && mc && m.workBuilding) unassignWork(mc, m); // prov vslot 0xfc
    }
    return true;
  }
  return false;
}

/** FUN_080a9960 MoveTo 📖: оглушённому — ничего; уже идёт (mode 0) в ту же клетку — ничего; mode 0, status 1, unk_17f := 20,
 *  +0x1a6 := 0, путь и цель стёрты (FUN_0809c5e0), dest, из очереди пути (FUN_08153f70(…, 1)), флаг; строевому — vslot16;
 *  findRouteCounter := 0. Ранний выход, стирание пути и очередь — этап 27 (✅ запись sun5: слепой шагает MoveTo раз в 10 кадров). */
export function moveTo(c: MoveCtx, m: Man, x: number, y: number, flag: boolean): void {
  const lv = liveOf(m), rt = lv.rt, mv = lv.mv;
  if (rt.stunTimer) return;
  if (rt.mode === MODE.move && mv.destX === x && mv.destY === y) return;
  rt.mode = MODE.move; rt.status = STATUS.needRoute;
  mv.unk17f = STUCK_FRAMES; mv.teamWait = 0; // +0x1a6 := 0
  dropDest(mv); dequeue(c.p, m, true);
  mv.destX = x; mv.destY = y; mv.cmdFlag = flag;
  formReset(c, m); // FUN_080a9960: строевому — vslot16
  mv.findRouteCounter = 0;
  if (m.building) mv.userCmd = { cmd: CMD.leave, flag: true, keepWork: true }; // из здания — сначала выйти ❓ (оригинал: UI шлёт «выйти»); с работы не снимает, как до этапа 37
}

const BLIND_STEP = 10; // число: Man_BlindWander — шаг раз в 10 кадров таймера (div $0xa)
const BLIND_SPREAD = 5, BLIND_FROM = -2; // число: trunc(5·Rnd − 2) по x и по y (.rodata 0x8317808/0x8317810, RC=11 — к нулю)
/** Man_BlindWander 0x80a7fa0 📖 (cMan::Process после Man_ProcessUserCommand, если blindTimer ≠ 0; этап 27, ✅ запись sun5):
 *  таймер (u16) кратен 10 или mode ≠ 0 — MoveTo(x + trunc(5·Rnd − 2), y + trunc(5·Rnd − 2), флаг 1). */
export function blindWander(c: MoveCtx, m: Man): void {
  const rt = liveOf(m).rt;
  if (!rt.blindTimer || ((rt.blindTimer & 0xffff) % BLIND_STEP !== 0 && rt.mode === MODE.move)) return; // число: u16
  const dx = rndScaled(c.rng, BLIND_SPREAD, BLIND_FROM), dy = rndScaled(c.rng, BLIND_SPREAD, BLIND_FROM);
  moveTo(c, m, m.x + dx, m.y + dy, true);
}

/** Выделенные люди племени в провинции по номерам, в порядке номеров команды (набор выделения cSelectedMen ❓ — порядок). */
function selected(s: GameState, province: number, tribe: number, idx: readonly number[]): Man[] {
  const p = s.save.game.realm.provinces.items[province];
  const l = p?.men[tribe];
  if (!l) return [];
  const all = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
  return idx.map(i => all.find(m => m.index === i)).filter((m): m is Man => !!m && isAlive(m));
}

const MAN_X = 3; // число: клетка карты = 3 клетки людей по x и y (FUN_081ce810)

/** Контекст кадра для команды (сетка провинции — шов terrain). */
function ctxFor(s: GameState, province: number, ctx: SimContext): MoveCtx | null {
  const g = gridFor(s, province, ctx.terrain);
  return g ? moveCtx(s, province, g, ctx) : null;
}

/** FUN_080a85d0 «идти в клетку» (userCmd 1) 📖: командирской касте — подчинённым по списку: нестроевой — им то же только с
 *  «рекурсией»; строевой — без «рекурсии» или подчинённому в AttackPerson (mode 4) — в его клетку строя у цели (FUN_080a79b0
 *  при командире в цели), иначе PrepareTeamMove (userCmd 6); затем свой приказ: UserCmd_Clear, userCmd 1, клетка, флаг. */
export function orderMove(c: MoveCtx, m: Man, at: { x: number; y: number }, flag: boolean, recursion: boolean): void {
  if (IS_LEADER_CASTE[m.caste]) for (const x of groupOf(c, m)?.members ?? []) {
    if (!m.formationLeading) { if (recursion) orderMove(c, x, at, flag, recursion); }
    else if (!recursion || liveOf(x).rt.mode === MODE.attack) orderMove(c, x, formPos(c, x, at), flag, recursion);
    else liveOf(x).mv.userCmd = { cmd: CMD.team, flag: true };
  }
  liveOf(m).mv.userCmd = { cmd: CMD.move, x: at.x, y: at.y, flag };
}

const SPREAD_STEP = 5; // число: FUN_081c2b90 — lea (%edx,%edx,4): смещение ×5 / длина (≈ 5 клеток людей от центра)
const SPREAD_RND = 3, SPREAD_FROM = -1; // число: trunc(3·Rnd − 1) (.rodata 0x8388c08 = 3.0, 0x8388c10 = −1.0; RC=11 — к нулю)

/** Подчинённые командира `m`, которые сами не выделены (+0xf8 & 0x80 = 0) — их рассыпает FUN_081c2b90 вместе с командиром. */
const spreadInferiors = (c: MoveCtx, m: Man): Man[] =>
  IS_LEADER_CASTE[m.caste] ? (groupOf(c, m)?.members ?? []).filter(x => !(x.unkF8 & SELECTED)) : [];

/** «Труба» 0x13 — рассыпаться (клавиша x; FUN_081c2b90, этап 69) 📖. Пусто — ничего. Центр — средняя клетка (+0xeb, +0xed;
 *  сумма / число, деление C) выделенных и невыделенных подчинённых выделенных командиров (DAT_084c7740 — командирская каста).
 *  Затем по SelectedMen по порядку — сам человек, за ним (командир) его невыделенные подчинённые: смещение от центра
 *  (dx, dy); если dx = 0 и dy / 2 = 0 (стоит в центре) — заново, пока не (0, 0): dx = trunc(3·Rnd − 1), dy = 2·trunc(3·Rnd − 1)
 *  (ГСЧ RandomServer); длина d = trunc(√(dx² + (dy² >> 2))) (клетка людей вдвое ниже по y); цель — клетка
 *  (x + 5·dx / d, y + 5·dy / d) (деление C); приказ FUN_080a85d0(человек, цель, флаг 1, без рекурсии) — orderMove (строевой
 *  командир заодно ставит подчинённых по строю — их невыделенных тут же переписывает их собственное «рассыпаться»). */
export function spreadMen(c: MoveCtx, sel: readonly Man[]): void {
  if (!sel.length) return;
  let sx = 0, sy = 0, n = 0;
  for (const m of sel) for (const x of [m, ...spreadInferiors(c, m)]) { sx += x.x; sy += x.y; n++; }
  const cx = Math.trunc(sx / n), cy = Math.trunc(sy / n);
  const one = (m: Man) => {
    let dx = m.x - cx, dy = m.y - cy;
    if (dx === 0 && Math.trunc(dy / 2) === 0) { // число: dy / 2 (деление C)
      do { dx = rndScaled(c.rng, SPREAD_RND, SPREAD_FROM); dy = 2 * rndScaled(c.rng, SPREAD_RND, SPREAD_FROM); } while (dx === 0 && dy === 0); // число: dy = 2·r
    }
    const d = Math.trunc(Math.sqrt(dx * dx + ((dy * dy) >> 2))); // число: dy² >> 2 (sar 2), fsqrt → fistpll с RC=11
    orderMove(c, m, { x: m.x + Math.trunc((dx * SPREAD_STEP) / d), y: m.y + Math.trunc((dy * SPREAD_STEP) / d) }, true, false);
  };
  for (const m of sel) { one(m); for (const x of spreadInferiors(c, m)) one(x); }
}

/** FUN_0809c070 «отойти с места выхода» (из FUN_081b4360 cBuilding::GetLeavingPos: первое по порядку место выхода, где стоит
 *  человек) 📖: только стоящего в Rest/Guard (mode 6, 7) со status 0xd; помеченный уже (+0x28 бит 4) — Fatal. Соседи
 *  направлений dir, dir+2, dir+4, dir+6: первый без человека, где можно встать (у Guard — не его цель охраны dest) —
 *  FUN_080a85d0(клетка, флаг 0, без рекурсии); нет — первый сосед в тех же направлениях, у кого mode ≠ 0 и кто не помечен
 *  (vslot40 у всех классов 0 — «не ниже» всегда), отходит сам (рекурсия с тем же dir). Вне карты — «занято» ❓ (у оригинала
 *  Fatal «GetManDiamond: Wrong position»). */
export function pushAside(c: MoveCtx, m: Man, dir: number, marked: Set<Man> = new Set()): void {
  const lv = liveOf(m), rt = lv.rt, mv = lv.mv;
  if (!((rt.mode === MODE.rest || rt.mode === MODE.guard) && rt.status === STATUS.stand)) return;
  if (marked.has(m)) throw new Error(' Engem mar elkuldtek Yol!');
  marked.add(m);
  for (let k = 0; k < PUSH_DIRS; k += 2) { // число: шаг 2 — dir, dir+2, dir+4, dir+6
    const n = step(m.x, m.y, (dir + k) & 7); // число: & 7 — по модулю 8
    if (rt.mode !== MODE.rest && mv.destX === n.x && mv.destY === n.y) continue;
    if (freeCell(c.g, n.x, n.y)) { marked.delete(m); orderMove(c, m, n, false, false); return; }
  }
  for (let k = 0; k < PUSH_DIRS; k += 2) { // число: шаг 2
    const n = step(m.x, m.y, (dir + k) & 7); // число: & 7 — по модулю 8
    const w = manAt(c.g, n.x, n.y);
    if (w && liveOf(w).rt.mode !== MODE.move && !marked.has(w)) { pushAside(c, w, dir, marked); break; }
  }
  marked.delete(m);
}
const PUSH_DIRS = 8; // число: local_35 < 8

/** Выйти из здания (cProvince::LeaveBuilding vslot36 0x81d2ca0, реальный режим) — место FUN_081b4360 cBuilding::GetLeavingPos:
 *  места выхода типа постройки, предпочтение — клетка до входа (+0xef; x, y в постройке не обнуляются), шов экономики
 *  `c.leavingPos` (economy/work.ts leavingCell) 📖, ✅ c/hut-wait (этап 50, п. 10: клетки выхода 27 солдат из хижины 462).
 *  Нет места — остаётся внутри. Без шва экономики (только модуль боя: тесты, лаборатория на заглушках) — первое свободное у
 *  клетки человека FUN_08151160 (need 1, через постройки) ❓, как до этапа 50. */
export function leaveBuilding(c: MoveCtx, m: Man): boolean {
  const b = c.building(m.building);
  // FUN_081b4360 толкает стоящего на первом занятом месте выхода (FUN_0809c070, направление места | 1) — до выбора места
  const at = b && c.leavingPos ? c.leavingPos(b, m, (p, d) => { const w = manAt(c.g, p.x, p.y); if (w) pushAside(c, w, d); }) : leaveNear(c, m, b);
  if (!at) return false;
  if (b) { if (removeFromSlots(b, m.index) && b.menInside > 0) b.menInside--; } // FUN_081b4220: слот — дыра (этап 50, п. 16)
  m.building = 0;
  m.x = at.x; m.y = at.y;
  const i = menIndex(c.g, at.x, at.y);
  c.g.occ[i] = m.index; c.g.used.push(i);
  appear(c, m); // vslot36 → cProvince::Appear (cProvince.c 24418): «в лесу» по клетке выхода сразу, до первого шага (этап 87, Б)
  return true;
}

/** Место выхода без шва экономики: первое свободное у клетки человека (FUN_08151160) ❓; места нет (−1, −1): так у вернувшихся
 *  в постройку проходами работников при входе (FUN_081ca040 — выселены, затем AddMan; ✅ трасса s6 этапа 39: 1616, 1632,
 *  1633) — от клетки постройки (3x + (~ly & 1), 3·ly), ly = y + h/2, как FUN_081ce810 ❓. */
function leaveNear(c: MoveCtx, m: Man, b: Building | null): { x: number; y: number } | null {
  const ly = b ? b.y + (b.h >> 1) : 0;
  const from = m.x !== NO_POS || !b ? { x: m.x, y: m.y } : { x: b.x * MAN_X + (~ly & 1), y: ly * MAN_X };
  return freePositions(c.g, from, 1)[0] ?? null;
}

/** Man_ProcessUserCommand 0x80a9260 📖: перед любой командой FUN_080aa7d0 (стереть путь, снять запрос, patrol 0,
 *  Man_GoToWork(0)); затем исполнитель; UserCmd_Clear. Выход (5): FUN_080aa7d0 (таймер := 0), в постройке —
 *  выйти; не вышел — при флаге trunc(21·Rnd) в таймер (приказ остаётся, следующий кадр снова FUN_080aa7d0); вышел и флаг (+0xad) — prov vslot 0xfc (cProvince::vslot61 0x81d41f0: снять с
 *  работы) 📖 0x80a9461 — этап 37, замечание 18: «выйти» кнопок панели постройки (трубы 0x1b, 0x1c) снимает работника, и он
 *  не идёт обратно. */
export function processUserCommand(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), mv = lv.mv, u = mv.userCmd;
  if (!u) return;
  if (u.cmd === CMD.leave) {
    // case 5 (0x80a93f0…0x80a94b0): сначала, как у всех команд, FUN_08065090 и FUN_080aa7d0 — patrol := 0 и Man_GoToWork(0):
    // Rest (FUN_080aa400) или Guard (FUN_080aa450) — findRouteCounter := 0; поэтому «ждать таймер» в постройке не бывает, выход —
    // в первом кадре приказа (этап 48: ✅ запись orders — лама, выставленная из стройки, выходит через кадр после приказа, каждый
    // заход; до этапа 48 порт ждал таймер, оставшийся от запроса пути, — лама сидела в стройке до 8 кадров)
    dropLook(provLive(c.p), m);
    m.patrol[0] = 0;
    goToWork(c, m);
    if (m.building && mv.findRouteCounter === 0) {
      if (leaveBuilding(c, m)) {
        if (u.flag && !u.keepWork && m.workBuilding) unassignWork(c, m); // prov vslot 0xfc
      } else if (u.flag) mv.findRouteCounter = rndScaled(c.rng, LEAVE_RETRY);
    }
    if (m.building) return; // в постройке — приказ остаётся (return до UserCmd_Clear)
    mv.userCmd = null;
    return;
  }
  dropLook(provLive(c.p), m); // FUN_08065090 — снять осмотр
  mv.userCmd = null;
  if (u.cmd === CMD_PATROL) { // case 0x11: без FUN_080aa7d0 — сразу Man_StartPatrol (patrol.ts) ✅ P1 (иначе шаг на кадр позже)
    startPatrol(c, m, { x: u.x!, y: u.y! }, { x: u.x2!, y: u.y2! });
    if (m.doing !== DOING.stand && m.doing !== DOING.walk) setDoing(c, m, DOING.stand);
    return;
  }
  m.patrol[0] = 0; // FUN_080aa7d0: patrol := 0, путь и цель-точка сняты, Man_GoToWork(0)
  goToWork(c, m);
  const rt = lv.rt;
  switch (u.cmd) {
    case CMD.attack: { // Man_CmdAttackPerson, если цель жива
      const t = u.man ? c.g.byIndex.get(u.man) ?? null : null;
      if (t && isAlive(t)) cmdAttack(c, m, t, u.flag);
      break;
    }
    case CMD.move: // FUN_080a9960
      moveTo(c, m, u.x!, u.y!, u.flag);
      break;
    case CMD.toBuilding: // FUN_080a9a30
      rt.mode = MODE.toBuilding; rt.status = STATUS.needRouteBld; mv.destBuilding = u.building!; mv.cmdFlag = u.flag;
      break;
    case CMD.stop: rt.mode = MODE.rest; rt.status = STATUS.stand; break; // FUN_080aa400
    case CMD.pickUp: // FUN_080a9ad0: mode 3, status 1, цель — клетка предмета
      rt.mode = MODE.pickUp; rt.status = STATUS.needRoute; mv.destX = u.x!; mv.destY = u.y!; mv.cmdFlag = u.flag; mv.findRouteCounter = 0;
      break;
    case CMD.team: // FUN_080a9c80 PrepareTeamMove: Follow, status 0xd (если не идёт в ногу)
      if (rt.mode !== MODE.follow || rt.status !== FOLLOW_STEP) { rt.mode = MODE.follow; rt.status = STATUS.stand; mv.findRouteCounter = 0; }
      break;
    case CMD.sit: // FUN_080aa810: не оглушён — mode 6 (если не Follow), status 0x10
      if (!rt.stunTimer) { if (rt.mode !== MODE.follow) rt.mode = MODE.rest; rt.status = STATUS.gather; mv.findRouteCounter = 0; }
      break;
    case CMD_CAST.man: case CMD_CAST.point: case CMD_CAST.self: // колдовать (этап 9, cast.ts)
      castOrder(c, m, u);
      break;
    case CMD_TELEPORT: // FUN_080a9bb0 (Soul5 Mouth of the Void, этап 9)
      teleportOrder(c, m, u.x!, u.y!);
      break;
    case CMD.guardHere: case CMD.guard: // FUN_080aa450 / Man_Guard 0x80aa530
      rt.mode = MODE.guard; rt.status = STATUS.stand; mv.guardX = m.x; mv.guardY = m.y; rt.guardFlag = u.cmd === CMD.guard ? 1 : 0;
      formReset(c, m); // FUN_080aa450 / Man_Guard: строевому — vslot16
      break;
  }
  if (m.doing !== DOING.stand && m.doing !== DOING.walk) setDoing(c, m, DOING.stand);
}

/** Люди на карте племени в провинции (для состояний и тестов). */
export function menOnMap(s: GameState, province: number, tribe: number): Man[] {
  const p = s.save.game.realm.provinces.items[province];
  return [...menOfFrame(p)].filter(x => x.tribe === tribe && onMap(x.man)).map(x => x.man);
}
