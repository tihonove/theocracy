// Команды ИИ и строй (cAITeam): тип команды, «можно ли вступить», чистка и повышение в Comm1, раскладка по шаблону
// data/descr/forms/tribe%d.dsc — notes-battleai.md §3.7, §6 (функции 0x8054fb0, 0x80551c0, 0x8056ef0, 0x80554b0, 0x8057190).

import { IS_LEADER_CASTE, type BattleOps, type Man } from '../../core/index.ts';
import { alive, type AiNode, type AiTeam } from './state.ts';

export const NONE = 42; // число: '*' (0x2a) — касты нет (vtable +0xe0/+0xe4)
export const NO_TYPE = 9; // число: тип команды «не определён» (+0x28 := 9)
const SIDE = 11; // число: формация 11×11 (cBattleFormations)
const SWORD = 26, SPEAR = 1, ARCHER = 6, HORSE = 17, MUSKET = 18, CORTES = 13; // число: касты (0x1a, 1, 6, 0x11, 0x12, 0xd)
const CH_O = 'O', CH_LEADER = '0';
const isPlace = (ch: string | undefined): boolean => !!ch && ch >= '1' && ch <= '9';

/** Ёмкость формации — число клеток '1'…'9' (FUN_08054b60). */
export const capacity = (forms: readonly string[], f: number): number => [...(forms[f] ?? '')].filter(isPlace).length;
/** Символ формации f в клетке (a, b) сетки строя (в памяти [f][a·11 + b], a — номер символа строки файла, b — строка). */
export const formChar = (forms: readonly string[], f: number, a: number, b: number): string => forms[f]?.[a * SIDE + b] ?? CH_O;

/** Формация командира по типу (0x80554b0, switch): 0→0, 1→1, 2→2, 3→3, 4→4, 5→5, 6→7, 7→9, 8→11. */
const LEADER_FORM = [0, 1, 2, 3, 4, 5, 7, 9, 11]; // число: номера формаций (смещения 0x79·k в 0x80554b0)
/** Формация члена по типу и касте (0x80554b0, 0x8057190) или −1. */
export function memberForm(type: number, caste: number): number {
  const t: Record<number, Record<number, number>> = { // число: тип → каста → формация (0x80554b0)
    0: { [SWORD]: 0 }, 1: { [SPEAR]: 1 }, 2: { [ARCHER]: 2 }, 3: { [HORSE]: 3 }, 4: { [MUSKET]: 4 }, // число: формации 0…4
    5: { [SWORD]: 5, [SPEAR]: 6 }, 6: { [SWORD]: 7, [ARCHER]: 8 }, 7: { [SPEAR]: 9, [ARCHER]: 10 }, 8: { [HORSE]: 11, [MUSKET]: 12 }, // число: формации 5…12
  };
  return t[type]?.[caste] ?? -1;
}

/** cAITeam::GetLeader 0x8054f40: последний член лидерской касты (несколько — оригинал печатает и берёт последнего). */
export function teamLeader(t: AiTeam, man: (i: number) => Man | null): Man | null {
  let l: Man | null = null;
  for (const n of t.men) { const m = man(n.man); if (m && IS_LEADER_CASTE[m.caste]) l = m; }
  return l;
}

/** cAITeam::UpdateType 0x8054fb0 (при каждом добавлении) 📖. */
export function updateType(t: AiTeam, man: (i: number) => Man | null, ops: Pick<BattleOps, 'canLead'>): void {
  const cnt = new Array<number>(NONE).fill(0);
  for (const n of t.men) { const m = man(n.man); if (m) cnt[m.caste]++; }
  t.type = NO_TYPE;
  const l = teamLeader(t, man);
  if (l) {
    if (l.caste === CORTES) { t.type = 8; return; } // число: тип 8 — Кортес
    for (let k = 0; k < NONE; k++) if (!ops.canLead(l, k)) cnt[k] = 0;
  }
  let S = cnt[SWORD], P = cnt[SPEAR], A = cnt[ARCHER];
  if (S) {
    if (P && A) {
      if (S < A || P < A) { if (S < P || A < P) S = 0; else P = 0; } else A = 0;
    }
    if (S) { if (P) { t.type = 5; return; } if (A) { t.type = 6; return; } } // число: типы 5, 6
  }
  if (P && A) { t.type = 7; return; } // число: тип 7
  if (S) t.type = 0;
  else if (P) t.type = 1;
  else if (A) t.type = 2; // число: тип 2
  else if (cnt[HORSE]) t.type = 3; // число: тип 3
  else if (cnt[MUSKET]) t.type = 4; // число: тип 4
}

/** cAITeam::CanJoin 0x80551c0 📖 (таблица notes-battleai.md §6.2). */
export function canJoin(t: AiTeam, m: Man, forms: readonly string[], man: (i: number) => Man | null, ops: Pick<BattleOps, 'canLead'>): boolean {
  const c = m.caste, l = teamLeader(t, man);
  if (l && !ops.canLead(l, c)) return false;
  const cnt = new Array<number>(NONE).fill(0);
  for (const n of t.men) { const x = man(n.man); if (x) cnt[x.caste]++; }
  const le = (k: number, f: number) => cnt[k] <= capacity(forms, f), lt = (k: number, f: number) => cnt[k] < capacity(forms, f);
  switch (t.type) {
    case 0: return c === SWORD ? le(SWORD, 0) : c === SPEAR ? le(SWORD, 5) : c === ARCHER ? le(SWORD, 7) : false; // число: формации 0, 5, 7
    case 1: return c === SPEAR ? le(SPEAR, 1) : c === SWORD ? le(SPEAR, 6) : c === ARCHER ? le(SPEAR, 9) : false; // число: формации 1, 6, 9
    case 2: return c === ARCHER ? le(ARCHER, 2) : c === SWORD ? le(ARCHER, 8) : c === SPEAR ? le(ARCHER, 10) : false; // число: формации 2, 8, 10
    case 3: return c === HORSE && le(HORSE, 3); // число: формация 3
    case 4: return c === MUSKET && le(MUSKET, 4); // число: формация 4
    case 5: return c === SWORD ? lt(SWORD, 5) : c === SPEAR ? lt(SPEAR, 6) : false; // число: формации 5, 6
    case 6: return c === SWORD ? lt(SWORD, 7) : c === ARCHER ? lt(ARCHER, 8) : false; // число: формации 7, 8
    case 7: return c === SPEAR ? lt(SPEAR, 9) : c === ARCHER ? lt(ARCHER, 10) : false; // число: формации 9, 10
    case 8: return c === HORSE ? lt(HORSE, 11) : c === MUSKET ? lt(MUSKET, 12) : false; // число: формации 11, 12
    default: return false;
  }
}

/** cAITeam::Add 0x8054ef0: в конец, пересчёт типа. */
export function teamAdd(t: AiTeam, node: AiNode, man: (i: number) => Man | null, ops: Pick<BattleOps, 'canLead'>): void {
  t.men.push(node);
  updateType(t, man, ops);
}

/** Позиция '0' в формации (FUN_08054a90): обход a, затем b; нет — null. */
function leaderPos(forms: readonly string[], f: number): { x: number; y: number } | null {
  for (let a = 0; a < SIDE; a++) for (let b = 0; b < SIDE; b++) if (formChar(forms, f, a, b) === CH_LEADER) return { x: a, y: b };
  return null;
}

/** cAITeam::SetupFormation 0x80554b0 📖 (§6.3). */
export function setupFormation(t: AiTeam, forms: readonly string[], man: (i: number) => Man | null, ops: BattleOps): void {
  const l = teamLeader(t, man);
  if (t.type === NO_TYPE || !l) throw new Error('cAITeam::SetupFormation : нет типа или командира');
  for (let m = firstInferior(l, man, ops); m; m = firstInferior(l, man, ops)) ops.removeFromTeam(m);
  const cap = (f: number) => capacity(forms, f);
  let lp: { x: number; y: number } | null;
  for (;;) {
    lp = leaderPos(forms, LEADER_FORM[t.type] ?? -1);
    if (lp) break;
    if (t.type === 0) { // число: тип 0 — подмена (формации 5, 7)
      if (cap(5)) { t.type = cap(5) < cap(7) ? 6 : 5; continue; } // число: формации 5, 7; типы 5, 6
      if (cap(7)) { t.type = 6; continue; } // число: формация 7, тип 6
    } else if (t.type === 1) { // тип 1 — формации 6, 9
      if (cap(6)) { t.type = cap(9) > cap(6) ? 7 : 5; continue; } // число: формации 6, 9; типы 5, 7
      if (cap(9)) { t.type = 7; continue; } // число: формация 9, тип 7
    } else if (t.type === 2) { // число: тип 2 — формации 8, 10
      if (cap(8)) { t.type = cap(10) > cap(8) ? 7 : 6; continue; } // число: формации 8, 10; типы 6, 7
      if (cap(10)) { t.type = 7; continue; } // число: формация 10, тип 7
    }
    throw new Error(`cAITeam::SetupFormation : No position for leader (formtype:${t.type})`);
  }
  ops.setPlace(l, l, lp.x, lp.y);
  for (const n of t.men) {
    const m = man(n.man);
    if (!m || !ops.canLead(l, m.caste)) continue;
    const f = memberForm(t.type, m.caste);
    let best: { x: number; y: number } | null = null, bestCh = '';
    for (let a = 0; a < SIDE; a++) for (let b = 0; b < SIDE; b++) {
      const ch = f >= 0 ? formChar(forms, f, a, b) : CH_O;
      if (!isPlace(ch) || ops.placeMan(l, a, b) !== 0) continue;
      if (!best || ch > bestCh) { best = { x: a, y: b }; bestCh = ch; }
    }
    ops.addInferior(l, m);
    if (best) ops.setPlace(l, m, best.x, best.y);
  }
}

function firstInferior(l: Man, man: (i: number) => Man | null, ops: BattleOps): Man | null {
  void man;
  return ops.inferiors(l)[0] ?? null;
}

/** Слоты каст RefreshFormation (.rodata 0x82f3bea). */
const SLOTS = [SWORD, SPEAR, ARCHER, HORSE, MUSKET]; // число: касты слотов 0…4

/** cAITeam::RefreshFormation 0x8057190 📖 (§6.4): подтянуть людей с худших занятых клеток на лучшие пустые. */
export function refreshFormation(t: AiTeam, forms: readonly string[], man: (i: number) => Man | null, ops: BattleOps): void {
  const l = teamLeader(t, man);
  if (!l || !ops.isFormationLeader(l)) return;
  const fs = SLOTS.map(c => memberForm(t.type, c));
  for (;;) {
    const bestEmpty = SLOTS.map(() => CH_LEADER), bestPos = SLOTS.map(() => ({ x: 0, y: 0 }));
    const worst = SLOTS.map(() => '9'), worstPos = SLOTS.map(() => ({ x: 0, y: 0 }));
    for (let a = 0; a < SIDE; a++) for (let b = 0; b < SIDE; b++) {
      const idx = ops.placeMan(l, a, b), who = idx ? man(idx) : null;
      if (!who) {
        fs.forEach((f, k) => {
          if (f < 0) return;
          let ch = formChar(forms, f, a, b); if (ch === CH_O) ch = CH_LEADER;
          if (ch !== CH_LEADER && bestEmpty[k] < ch) { bestEmpty[k] = ch; bestPos[k] = { x: a, y: b }; }
        });
      } else {
        const k = SLOTS.indexOf(who.caste);
        if (k < 0 || fs[k] < 0) continue;
        let ch = formChar(forms, fs[k], a, b); if (ch === CH_O) ch = CH_LEADER;
        if (ch !== CH_LEADER && ch < worst[k]) { worst[k] = ch; worstPos[k] = { x: a, y: b }; }
      }
    }
    let pick = -1, top = CH_LEADER;
    for (let k = 0; k < SLOTS.length; k++) if (top < bestEmpty[k] && worst[k] < bestEmpty[k]) { pick = k; top = bestEmpty[k]; }
    if (pick < 0 || top < '1') return;
    const who = man(ops.placeMan(l, worstPos[pick].x, worstPos[pick].y));
    if (!who) return; // оригинал: Fatal «Gaz van!»
    ops.setPlace(l, who, bestPos[pick].x, bestPos[pick].y);
  }
}

/** cAITeam::Refresh 0x8056ef0 📖 (§3.7): чистка, повышение лучшего по опыту в командира (PromoteMan), строй. Возврат: не пуст. */
export function refreshTeam(t: AiTeam, tribe: number, forms: readonly string[], man: (i: number) => Man | null, ops: BattleOps): boolean {
  t.men = t.men.filter(n => { const m = man(n.man); return alive(m) && m.tribe === tribe; });
  let leaders = 0, promotable = 0;
  for (const n of t.men) {
    const m = man(n.man)!;
    if (IS_LEADER_CASTE[m.caste]) leaders++; else if (ops.promoteCaste(m) !== NONE) promotable++;
  }
  if (!leaders && promotable) {
    let best = man(t.men[0].man)!;
    for (const n of t.men.slice(1)) {
      const m = man(n.man)!;
      if (ops.promoteCaste(m) !== NONE && (m.xp >>> 0) > (best.xp >>> 0)) best = m;
    }
    const to = ops.promoteCaste(best);
    if (to === NONE) throw new Error('PromoteMan : Can\'t promote');
    ops.cloneAsCaste(best, to);
    if (t.type !== NO_TYPE) setupFormation(t, forms, man, ops);
  } else if (leaders === 1) refreshFormation(t, forms, man, ops);
  return t.men.length > 0;
}
