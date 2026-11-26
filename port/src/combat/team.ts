// Отряд и строй: команды окна построений TeamHandler, панели строя и клавиш групп (этап 32, кусок А). Источник —
// theocracy.real 📖 (✅ — сверено с эталоном, tests/team-oracle.test.ts):
//
// «Труба» команд провинции FUN_081dfdb0 (cProvince::Do) — команды отряда CCT_TEAM_* (имена — функции печати 0x817cde0…0x817d1c0):
//   0x2b AddInferiorToLeader(Inferior +3, Leader +5) — оба живые (HP > 0, doing ≠ 2, ≠ 10), CanLead (FUN_08099190: каста
//        подчинённого в строке каст командира) → Man_AddInferior 0x80a7470 (без раскладки сеток);
//   0x2c RemoveInferiorFromTeam(Inferior) — живой → RemoveFromTeam 0x80a7870;
//   0x2d ChangePosInForm(Man, NewPos x +5, y +9) — живой → FUN_080a7cf0 (клетка активной сетки командира, хозяин клетки —
//        на прежнее место);
//   0x2e ChangeDefFormation(Man, Form +5, Num +9) — живой → FUN_081a62e0(командир, сетка Num, шаблон Form);
//   0x2f SetActFormation(Leader, Formation) — живой: строй < 4 — vslot35(1) (formationLeading := 1), +0x1bc := строй,
//        FUN_081a6280 (раскладка сетки по её шаблону), AssembleFormation 0x80a77d0; иначе vslot35(0). Звук — событие teamSound;
//   0x30 CopyFormation(Leader, From, To) — живой командир: у подчинённых место[To] := место[From]; клетки сетки To :=
//        клетки сетки From (FUN_08190460 → FUN_08190120; шаблон сетки To и место командира в To не меняются);
//   0x31 TurnRight / 0x32 TurnLeft (Leader) — живой: +0x1bd := (+0x1bd ± 1) mod 8, AssembleFormation; звук — игроку всегда;
//   0x33 AssembleFormation(Leader) — живой → FUN_080a77d0.
// Наборы-группы (cManSet: cProvince +0x400fc + 200·племя — 10 массивов u16 номеров по 0x14 байт; бит группы — Man +0xfa):
//   «труба» 6 (Ctrl + цифра, FUN_081e2120 → FUN_081d0ed0) → FUN_081bf900 — запомнить: если выделенных нет — ничего; иначе
//        у прежних членов набора бит снят, набор пуст, затем каждый выделенный (по ячейкам SelectedMen) живой — в конец
//        набора и бит; командирская каста — и все его подчинённые (без проверки «живой»);
//   «труба» 7 (Alt + цифра, FUN_081e1aa0 → FUN_081d0e20) → FUN_081bf5d0 — вызвать: мёртвые выброшены (FUN_081bf500), каждый
//        член набора — Add в SelectedMen (cProvince::vslot48 → FUN_081c03f0; выделение не сбрасывается) — у оболочки (app);
//   вход в провинцию (Man_PlaceOnMap 0x8095860): у живого с битами +0xfa & 0x1ff — FUN_081e20f0 → FUN_081bf6c0 по битам 0…8
//        (группа 9 — клавиша 0 — после входа не восстанавливается 📖); выход (cProvince::vslot2) — наборы всех племён пусты.
//   «труба» 0x25 (Ctrl + d) → FUN_081c2ac0 — Man_Die каждому выделенному.

import { IS_LEADER_CASTE, isCommand, type Command, type GameState, type Man, type Province, type SimContext } from '../core/index.ts';
import { gridFor, menOfFrame } from './grid.ts';
import { moveCtx } from './frame.ts';
import { DOING, provLive } from './live.ts';
import type { MoveCtx } from './move.ts';
import { addInferior, assemble, gridsOf, groupOf, kill, layoutGrid, moveToPlace, placeOf, removeFromTeam } from './squad.ts';
import { FORMATION_TEMPLATES } from './formation.gen.ts';
import { canLead } from './tactics-ops.ts';

declare module '../core/command.ts' {
  interface CommandMap {
    /** 0x2b CCT_TEAM_AddInferiorToLeader: `man` — в отряд `leader` (окно построений: cVOLdrWndClient, FUN_081c…). */
    teamAdd: { tribe: number; province: number; leader: number; man: number };
    /** 0x2d CCT_TEAM_ChangePosInForm: `man` — в клетку (x, y) активной сетки своего командира (cVOInfWindowF). */
    teamPlace: { tribe: number; province: number; man: number; x: number; y: number };
    /** 0x2e CCT_TEAM_ChangeDefFormation: сетку `grid` командира разложить по шаблону `template` (0…5; −1 — «своя»). */
    teamLayout: { tribe: number; province: number; leader: number; grid: number; template: number };
    /** 0x30 CCT_TEAM_CopyFormation: сетку `from` — в сетку `to`. */
    teamCopy: { tribe: number; province: number; leader: number; from: number; to: number };
    /** Окно построений (FUN_08180230, радио 4 строев DAT_08646850): +0x1bc := `grid` прямой записью, без «трубы» и без
     *  раскладки (с Shift окно перед этим шлёт 0x30 CopyFormation(текущая → `grid`)). */
    teamSetGrid: { tribe: number; province: number; leader: number; grid: number };
    /** Окно построений, сетка строя (cVOInfWindowF::vslot2 0x81866a0, нажатие на клетке с человеком): шаблон активной
     *  сетки лидера окна (+0xc сетки) := −1 прямой записью, без «трубы» (раскладка не меняется). */
    teamGridCustom: { tribe: number; province: number; leader: number };
    /** 0x33 CCT_TEAM_AssembleFormation. */
    teamAssemble: { tribe: number; province: number; leader: number };
    /** «Труба» 6 (Ctrl + цифра): набор `set` (0…9) := выделенные `men` по ячейкам SelectedMen. */
    manSetStore: { tribe: number; province: number; set: number; men: number[] };
    /** «Труба» 0x25 (Ctrl + d): Man_Die выделенным `men`. */
    menKill: { tribe: number; province: number; men: number[] };
  }
  interface EventMap {
    /** Звук команд строя (FUN_081dfdb0 0x2f, 0x31, 0x32): `formation` — строй 0…3 (≥ 4 — без строя) или поворот. */
    teamSound: { province: number; tribe: number; man: number; x: number; y: number; act: 'set' | 'turnRight' | 'turnLeft'; formation?: number; done: boolean };
  }
}

declare module './live.ts' {
  interface ProvinceCombat {
    /** Наборы-группы cManSet по племени: 10 массивов номеров людей (у оригинала — в cProvince, в .tsg их нет). */
    manSets?: (number[][] | undefined)[];
  }
}

export const MAN_SETS = 10; // число: наборов на племя (FUN_081bf4d0: 10 по 0x14; «cManSet overload» при номере ≥ 10)
const RESTORED_BITS = 9; // число: Man_PlaceOnMap — биты +0xfa & 0x1ff, 9 штук
const GRIDS = 4; // число: сеток строя (SetActFormation: «bad formation index» при > 3)
const DOING_GHOST = 10; // число: cMan.doing 10 — призрак
const U16 = 0xffff; // число: +0xfa — u16
const NO_TEMPLATE = -1; // число: шаблон «свой» (+0xc сетки = 0xffffffff)

/** Сетки командира для показа (окно построений): свои или те, что создал бы cFormationLeader (gridsOf) — без записи в
 *  человека (копия). */
export function gridsPeek(leader: Man): NonNullable<Man['grids']> {
  return leader.grids ?? gridsOf({ ...leader, grids: null, unk1be: [...leader.unk1be] });
}

/** «Живой» команд трубы: HP > 0, doing ≠ 2 (умирает), ≠ 10 (призрак) 📖. */
export const teamAlive = (m: Man | null | undefined): m is Man => !!m && m.cur[0] > 0 && m.doing !== DOING.dying && m.doing !== DOING_GHOST;

/** Наборы племени (10 массивов). */
export function manSetsOf(p: Province, tribe: number): number[][] {
  const pc = provLive(p);
  const all = (pc.manSets ??= []);
  return (all[tribe] ??= Array.from({ length: MAN_SETS }, () => []));
}

const manByIndex = (p: Province): Map<number, Man> => {
  const m = new Map<number, Man>();
  for (const x of menOfFrame(p)) m.set(x.man.index, x.man);
  return m;
};

/** FUN_081bf6c0 / тело FUN_081bf900: живой `m` — в конец набора и бит; командирская каста — и подчинённые (бит каждому). */
function setAdd(p: Province, set: number[], k: number, m: Man): void {
  if (!teamAlive(m)) return;
  if (k >= MAN_SETS) return; // «cManSet overload...»
  set.push(m.index);
  m.unkFa = (m.unkFa | (1 << k)) & U16;
  if (!IS_LEADER_CASTE[m.caste]) return;
  for (const x of p.men[m.tribe]?.groups.find(g => g.leader === m)?.members ?? []) {
    set.push(x.index);
    x.unkFa = (x.unkFa | (1 << k)) & U16;
  }
}

/** FUN_081bf900 — запомнить набор `k` (Ctrl + цифра). Пустое выделение — ничего. */
export function manSetStore(p: Province, tribe: number, k: number, men: readonly Man[]): void {
  if (!men.length) return;
  const sets = manSetsOf(p, tribe), by = manByIndex(p);
  for (const i of sets[k] ?? []) { const m = by.get(i); if (m) m.unkFa &= ~(1 << k) & U16; }
  sets[k] = [];
  for (const m of men) setAdd(p, sets[k], k, m);
}

/** FUN_081bf500 + обход FUN_081bf5d0: живые члены набора `k` по порядку (без повторов не чистится — Add их отсеет). */
export function manSetMembers(p: Province, tribe: number, k: number): Man[] {
  const by = manByIndex(p);
  return (manSetsOf(p, tribe)[k] ?? []).map(i => by.get(i)).filter(teamAlive);
}

/** Man_PlaceOnMap при входе: наборы заново из битов 0…8 (+0xfa) по порядку обхода людей провинции 📖 (порядок обхода —
 *  menOfFrame ❓). */
export function manSetsRebuild(p: Province): void {
  provLive(p).manSets = [];
  for (const { man, tribe } of menOfFrame(p)) {
    if (!teamAlive(man)) continue;
    const bits = man.unkFa & ((1 << RESTORED_BITS) - 1);
    for (let k = 0; k < RESTORED_BITS; k++) if (bits & (1 << k)) setAdd(p, manSetsOf(p, tribe)[k], k, man);
  }
}

/** cProvince::vslot2 (выход): наборы всех племён пусты. */
export function manSetsClear(p: Province): void { provLive(p).manSets = undefined; }

// ------------------------------------------------------------------ строй: SetActFormation, поворот, копия

/** 0x2f SetActFormation (FUN_081dfdb0) 📖: строй < 4 — formationLeading := 1, активная сетка, раскладка по её шаблону, сбор;
 *  иначе formationLeading := 0. */
export function setActFormation(c: MoveCtx, leader: Man, k: number): void {
  if (k < GRIDS) {
    leader.formationLeading = 1;
    leader.unk1bc = k;
    const t = gridsOf(leader).tail[k];
    layoutGrid(c, leader, k, t === undefined ? -1 : t | 0, FORMATION_TEMPLATES); // FUN_081a6280: шаблон сетки (+0xc, s16), нет сетки — −1
    assemble(c, leader);
  } else leader.formationLeading = 0;
}

/** 0x31 / 0x32: поворот строя на 1/8 (+0x1bd по модулю 8) и сбор 📖. */
export function turnFormation(c: MoveCtx, leader: Man, dir: 1 | -1): void {
  leader.unk1bd = (leader.unk1bd + dir) & 7; // число: & 7 — по модулю 8 (7 → 0, 0 → 7)
  assemble(c, leader);
}

/** 0x30 CopyFormation (FUN_080ace20) 📖: у подчинённых место[to] := место[from]; клетки сетки to := клетки from. */
export function copyFormation(c: MoveCtx, leader: Man, from: number, to: number): void {
  if (from >= GRIDS || to >= GRIDS) return;
  for (const m of groupOf(c, leader)?.members ?? []) {
    const p = placeOf(m, from);
    while (m.unk1be.length < 2 * GRIDS) m.unk1be.push(0); // число: пара (x, y) на сетку
    m.unk1be[2 * to] = p.x >>> 0; m.unk1be[2 * to + 1] = p.y >>> 0; // число: пара (x, y) на сетку
  }
  const g = gridsOf(leader);
  g.cells[to] = [...g.cells[from]];
}

// ------------------------------------------------------------------ команды

/** Команды отряда, строя и наборов; true — команда этого модуля. */
export function teamCommand(s: GameState, c: Command, ctx: SimContext): boolean {
  const known = isCommand(c, 'teamAdd') || isCommand(c, 'teamPlace') || isCommand(c, 'teamLayout') || isCommand(c, 'teamCopy')
    || isCommand(c, 'teamAssemble') || isCommand(c, 'teamSetGrid') || isCommand(c, 'teamGridCustom') || isCommand(c, 'formation') || isCommand(c, 'leaveSquad') || isCommand(c, 'manSetStore') || isCommand(c, 'menKill');
  if (!known) return false;
  const reject = (why: string) => { ctx.emit({ type: 'unhandled', command: c, reason: `отряд: ${why}` }); return true; };
  if (s.screen.kind !== 'province' || s.screen.province !== c.province) return reject('провинция не открыта');
  const p = s.save.game.realm.provinces.items[c.province];
  const g = gridFor(s, c.province, ctx.terrain);
  if (!p || !g) return reject('нет карты провинции');
  const mc = moveCtx(s, c.province, g, ctx);
  const by = manByIndex(p);
  const man = (i: number) => { const m = by.get(i); return teamAlive(m) ? m : null; };

  if (isCommand(c, 'manSetStore')) {
    if (c.set < 0 || c.set >= MAN_SETS) return reject(`набор ${c.set}`);
    manSetStore(p, c.tribe, c.set, c.men.map(i => by.get(i)).filter((m): m is Man => !!m));
    return true;
  }
  if (isCommand(c, 'menKill')) { for (const i of c.men) { const m = man(i); if (m) kill(mc, m); } return true; }
  if (isCommand(c, 'leaveSquad')) { for (const i of c.men) { const m = man(i); if (m) removeFromTeam(mc, m); } return true; } // 0x2c по каждому
  if (isCommand(c, 'teamAdd')) {
    const m = man(c.man), L = man(c.leader);
    if (!m || !L) return true;
    if (!IS_LEADER_CASTE[L.caste]) return reject('CanLead: not leader'); // Fatal у оригинала
    if (canLead(L, m.casteField)) addInferior(mc, L, m);
    return true;
  }
  if (isCommand(c, 'teamPlace')) {
    const m = man(c.man);
    if (!m) return true;
    const L = IS_LEADER_CASTE[m.caste] ? m : mc.leaderOf(m);
    if (!L) return reject('нет командира'); // у оригинала — разыменование нуля
    moveToPlace(mc, L, m, { x: c.x | 0, y: c.y | 0 });
    return true;
  }
  if (isCommand(c, 'teamLayout')) { const L = man(c.leader); if (L) layoutGrid(mc, L, c.grid, c.template, FORMATION_TEMPLATES); return true; }
  if (isCommand(c, 'teamSetGrid')) {
    const L = by.get(c.leader);
    if (!L || !IS_LEADER_CASTE[L.caste]) return reject('SetActFormation: not leader');
    if (c.grid < 0 || c.grid >= GRIDS) return reject('bad formation index');
    L.unk1bc = c.grid;
    return true;
  }
  if (isCommand(c, 'teamGridCustom')) {
    const L = by.get(c.leader);
    if (!L || !IS_LEADER_CASTE[L.caste]) return reject('GetActFormation: not leader');
    gridsOf(L).tail[L.unk1bc] = NO_TEMPLATE >>> 0; // +0xc сетки := 0xffffffff
    return true;
  }
  if (isCommand(c, 'teamAssemble')) { const L = man(c.leader); if (L) assemble(mc, L); return true; }
  if (isCommand(c, 'teamCopy')) {
    const L = man(c.leader);
    if (!L) return true;
    if (!IS_LEADER_CASTE[L.caste]) return reject('CopyFormation: not leader');
    copyFormation(mc, L, c.from, c.to);
    return true;
  }
  if (isCommand(c, 'formation')) { // 0x2f / 0x31 / 0x32 (cVOFormationPanel::Notify 0x80df470; окно построений)
    const m = man(c.man), any = by.get(c.man);
    // звук — и без исполнения: проверка «игрок» у оригинала — вне ветки «живой» (LAB_081e01af)
    const snd = (act: 'set' | 'turnRight' | 'turnLeft', done: boolean, formation?: number) => { if (any) ctx.emit({ type: 'teamSound', province: c.province, tribe: c.tribe, man: c.man, x: any.x, y: any.y, act, formation, done }); };
    if (c.turn) {
      if (m) turnFormation(mc, m, c.turn === 'j' ? 1 : -1);
      snd(c.turn === 'j' ? 'turnRight' : 'turnLeft', !!m);
      return true;
    }
    const k = c.formation ?? 0;
    if (m && k < GRIDS && !IS_LEADER_CASTE[m.caste]) return reject('SetActFormation: not leader');
    if (m) setActFormation(mc, m, k);
    snd('set', !!m, k);
    return true;
  }
  return false;
}
