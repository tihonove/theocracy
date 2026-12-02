"""Список мутаций сплошного прохода реализатора К (этап 50) по своим правкам port/src. (id, файл, было, стало, что, быстрый набор)."""

T = 'tests/'
K_TESTS = [T + 'feedback-50-k.test.ts', T + 'feedback-50-k11.test.ts', T + 'feedback-50-k-tail.test.ts', T + 'feedback-50-hutwait.test.ts',
           T + 'feedback-50-ranchfull.test.ts', T + 'feedback-50-states.test.ts', T + 'feedback-50-k-wave.test.ts']
SETS = {
    'QK': K_TESTS + [T + 'feedback-39c.test.ts', T + 'combat-move.test.ts'],
    'FULL': K_TESTS + [T + x + '.test.ts' for x in (
        'feedback-39a', 'feedback-39a-branches', 'feedback-39a-reach', 'feedback-39a-school', 'feedback-39a-states', 'feedback-39b',
        'feedback-39c', 'feedback-39c-oracle', 'feedback-39c-pipe', 'feedback-39c-states', 'placemen', 'economy-buildings', 'economy-place',
        'feedback-37', 'feedback-36b', 'combat-lightning', 'feedback-35b-place', 'combat-move', 'feedback-50-squad', 'dragon-lab')] + [T + 'feedback-50-mut'],
    'WIDE': [T + 'economy-', T + 'combat-', T + 'feedback-3', T + 'ai-', T + 'realm-', T + 'sound/', T + 'app-', T + 'panels-',
             T + 'play-chain', T + 'magic-cast', T + 'missions-'],
}

SY, FR, MV, OR, TO = 'src/combat/stay.ts', 'src/combat/frame.ts', 'src/combat/move.ts', 'src/combat/orders.ts', 'src/combat/tactics-ops.ts'
ST, EI, PL, WK = 'src/core/step.ts', 'src/economy/index.ts', 'src/economy/place.ts', 'src/economy/work.ts'

LEAVE = "{ cmd: CMD.leave, flag: true }"
MAY = "  if (!mayStay(b, m, isFighter(fighterFor(c, m)), !!provLive(c.p).battle?.hostiles)) liveOf(m).mv.userCmd = { cmd: CMD.leave, flag: true };"
WITH1 = "    const withLeader = (leader.building !== 0 && leader.building === m.building)\n"
WITH2 = "      || (lr.rt.mode === MODE.toBuilding && lr.mv.destBuilding === m.building);"
GATE = "  if (!((rt.mode === MODE.rest || rt.mode === MODE.guard) && rt.status === STATUS.stand)) return;"
L1 = "    if (freeCell(c.g, n.x, n.y)) { marked.delete(m); orderMove(c, m, n, false, false); return; }"
L2 = "    if (w && liveOf(w).rt.mode !== MODE.move && !marked.has(w)) { pushAside(c, w, dir, marked); break; }"
PUSHCB = "(p, d) => { const w = manAt(c.g, p.x, p.y); if (w) pushAside(c, w, d); }"
LPUSH = "    } else if (st && busy < 0) { busy = k; push?.(c, leaveDir(type, order[k]) | 1); }"
ENTER_E = "  if (!addMan(b, m, ctx)) { m.doing = 0; return; }"
OLD_AI = ("    enterBuilding(m: Man, b: Building) {\n      vacate(m);\n      m.building = b.index;\n"
          "      if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n      return true;\n    },")

M = [
    # --- stay.ts: FUN_081b4140, vslot34
    ('K01', SY, "  if (b.tribe !== m.tribe) return fighter;", "  if (b.tribe !== m.tribe) return true;", 'чужое племя — всегда да', 'QK'),
    ('K02', SY, "  if (b.tribe !== m.tribe) return fighter;", "  if (b.tribe !== m.tribe) return !fighter;", 'чужое — не боец', 'QK'),
    ('K03', SY, "  if (b.tribe !== m.tribe) return fighter;", "", 'без ветки «чужое племя»', 'QK'),
    ('K04', SY, "  if (!fighter && hostiles && buildingAccepts(b, m)) return true;", "", 'без «не боец при врагах»', 'QK'),
    ('K05', SY, "  if (!fighter && hostiles && buildingAccepts(b, m)) return true;", "  if (!fighter && buildingAccepts(b, m)) return true;", 'не боец — без врагов тоже', 'QK'),
    ('K06', SY, "  if (!fighter && hostiles && buildingAccepts(b, m)) return true;", "  if (!fighter && hostiles) return true;", 'без vslot11 при врагах', 'QK'),
    ('K07', SY, "  if ((fighter && hostiles) || b.unkB9 !== 0) return false;", "  if (b.unkB9 !== 0) return false;", 'боец при врагах остаётся', 'QK'),
    ('K08', SY, "  if ((fighter && hostiles) || b.unkB9 !== 0) return false;", "  if (fighter && hostiles) return false;", 'снесённая держит', 'QK'),
    ('K09', SY, "  if ((fighter && hostiles) || b.unkB9 !== 0) return false;", "  if ((fighter || hostiles) || b.unkB9 !== 0) return false;", '&& → ||', 'QK'),
    ('K10', SY, "  if (!b.underConstruction) return buildingAccepts(b, m);", "  return buildingAccepts(b, m);", 'стройка — как не стройка', 'QK'),
    ('K11', SY, "  return (m.caste === SLAVE || m.caste === BUILDER) && (m.workBuilding ?? 0) === b.index;",
     "  return m.caste === SLAVE && (m.workBuilding ?? 0) === b.index;", 'стройка: строитель не держится', 'QK'),
    ('K12', SY, "  return (m.caste === SLAVE || m.caste === BUILDER) && (m.workBuilding ?? 0) === b.index;",
     "  return m.caste === SLAVE || m.caste === BUILDER;", 'стройка: без места работы', 'QK'),
    ('K13', SY, "export const isExitBuilding = (b: Building): boolean => EXIT_TYPES.has(BUILDING_TYPES[b.type] ?? '');",
     "export const isExitBuilding = (b: Building): boolean => BUILDING_TYPES[b.type] === 'Tent';", 'выход — только палатка', 'QK'),
    # --- frame.ts: cMan::Process в постройке
    ('K14', FR, "  if (m.building) { inBuilding(c, m); return; }", "  if (m.building) { return; }", 'откат: в постройке ничего (до этапа 50)', 'QK'),
    ('K15', FR, MAY, "", 'FUN_081b4140 не спрашивается', 'QK'),
    ('K16', FR, MAY, MAY.replace("flag: true", "flag: false"), 'выйти без флага +0xad', 'QK'),
    ('K17', FR, MAY, MAY.replace("!!provLive(c.p).battle?.hostiles", "false"), 'враги не передаются', 'QK'),
    ('K18', FR, MAY, MAY.replace("isFighter(fighterFor(c, m))", "false"), 'боец не передаётся', 'QK'),
    ('K19', FR, "  if (leader && !IS_LEADER_CASTE[m.caste]) {", "  if (leader) {", 'командирская каста как подчинённый', 'QK'),
    ('K20', FR, "  if (leader && !IS_LEADER_CASTE[m.caste]) {", "  if (false) {", 'без ветки подчинённого', 'QK'),
    ('K21', FR, WITH1, "    const withLeader = false\n", 'командир в той же — не в счёт', 'QK'),
    ('K22', FR, WITH2, "      || false;", 'командир идёт сюда — не в счёт', 'QK'),
    ('K23', FR, WITH2, "      || (lr.mv.destBuilding === m.building);", 'без mode 1', 'QK'),
    ('K24', FR, "    if (!withLeader) { liveOf(m).mv.userCmd = { cmd: CMD.leave, flag: true }; return; }", "    if (!withLeader) { return; }",
     'подчинённому без командира — не выходить', 'QK'),
    ('K25', FR, "    if (!withLeader) { liveOf(m).mv.userCmd = { cmd: CMD.leave, flag: true }; return; }",
     "    if (!withLeader) { liveOf(m).mv.userCmd = { cmd: CMD.leave, flag: true }; }", 'после «выйти» — ещё и FUN_081b4140', 'QK'),
    ('K26', FR, WITH1, "    const withLeader = (leader.building === m.building)\n", 'командир снаружи (0) = «в той же»? (m.building ≠ 0 — экв.)', 'QK'),
    ('K27', FR, "  const b = c.building(m.building);\n  if (!b) return;\n  const leader = c.leaderOf(m);",
     "  const b = c.building(m.building);\n  if (!b) { liveOf(m).mv.userCmd = { cmd: CMD.leave, flag: true }; return; }\n  const leader = c.leaderOf(m);", 'нет постройки — выйти', 'QK'),
    # --- move.ts: TryStep / vslot35
    ('K28', MV, "      else return true; // vslot35 = 1", "      else return false; // vslot35 = 1", 'вход без шага (TryStep 0, до этапа 50)', 'QK'),
    ('K29', MV, "  if (provLive(c.p).battle?.hostiles && isExitBuilding(b)) return false;\n", "", 'без отказа «враги и выход»', 'QK'),
    ('K30', MV, "  if (provLive(c.p).battle?.hostiles && isExitBuilding(b)) return false;", "  if (isExitBuilding(b)) return false;", 'выход не пускает и без врагов', 'QK'),
    ('K31', MV, "  if (provLive(c.p).battle?.hostiles && isExitBuilding(b)) return false;", "  if (provLive(c.p).battle?.hostiles) return false;", 'при врагах — никуда', 'QK'),
    # --- tactics-ops.ts: Asylums, толчок через шов
    ('K32', TO, "    enterBuilding: (m: Man, b: Building) => enterInFrame(c, m, b),", OLD_AI, 'откат: ИИ входит без мест', 'QK'),
    ('K33', TO, "    pushAside(at: ManCell, dir: number) { const w = manAt(g, at.x, at.y); if (w) pushAside(c, w, dir); },", "    pushAside() {},",
     'шов боя не толкает', 'QK'),
    # --- orders.ts: vslot36 через шов, FUN_0809c070, FUN_080a85d0
    ('K34', OR, "  const at = b && c.leavingPos ? c.leavingPos(", "  const at = false && c.leavingPos ? c.leavingPos(", 'откат: выход от места человека', 'QK'),
    ('K35', OR, PUSHCB, "() => {}", 'выход без толчка', 'QK'),
    ('K36', OR, PUSHCB, "(p, d) => { const w = manAt(c.g, p.x, p.y); if (w) pushAside(c, w, (d + 1) & 7); }", 'толчок: направление + 1', 'QK'),
    ('K37', OR, "  if (IS_LEADER_CASTE[m.caste]) for (const x of groupOf(c, m)?.members ?? []) {", "  if (false) for (const x of groupOf(c, m)?.members ?? []) {",
     'FUN_080a85d0: подчинённым ничего', 'QK'),
    ('K38', OR, "    if (!m.formationLeading) { if (recursion) orderMove(c, x, at, flag, recursion); }",
     "    if (!m.formationLeading) { orderMove(c, x, at, flag, recursion); }", 'нестроевой: и без рекурсии', 'QK'),
    ('K39', OR, "    else if (!recursion || liveOf(x).rt.mode === MODE.attack) orderMove(", "    else if (!recursion) orderMove(", 'строевой: без AttackPerson', 'QK'),
    ('K40', OR, "    else if (!recursion || liveOf(x).rt.mode === MODE.attack) orderMove(", "    else if (liveOf(x).rt.mode === MODE.attack) orderMove(", 'строевой: без «нет рекурсии»', 'QK'),
    ('K41', OR, "orderMove(c, x, formPos(c, x, at), flag, recursion);", "orderMove(c, x, at, flag, recursion);", 'строевой: в клетку цели, не строя', 'QK'),
    ('K42', OR, "    else liveOf(x).mv.userCmd = { cmd: CMD.team, flag: true };", "", 'без PrepareTeamMove', 'QK'),
    ('K43', OR, "  liveOf(m).mv.userCmd = { cmd: CMD.move, x: at.x, y: at.y, flag };", "  liveOf(m).mv.userCmd = { cmd: CMD.move, x: at.x, y: at.y, flag: true };", 'флаг всегда', 'QK'),
    ('K44', OR, GATE, "  if (!(rt.mode === MODE.rest && rt.status === STATUS.stand)) return;", 'Guard не толкается', 'QK'),
    ('K45', OR, GATE, "  if (!(rt.mode === MODE.rest || rt.mode === MODE.guard)) return;", 'без status 0xd', 'QK'),
    ('K46', OR, GATE, "", 'толкается любой', 'QK'),
    ('K47', OR, "  if (marked.has(m)) throw new Error(' Engem mar elkuldtek Yol!');\n", "", 'без Fatal (недостижим — экв.?)', 'QK'),
    ('K48', OR, "  for (let k = 0; k < PUSH_DIRS; k += 2) { // число: шаг 2 — dir, dir+2, dir+4, dir+6",
     "  for (let k = 0; k < PUSH_DIRS; k += 1) { // число: шаг 2 — dir, dir+2, dir+4, dir+6", 'все 8 направлений', 'QK'),
    ('K49', OR, "    if (rt.mode !== MODE.rest && mv.destX === n.x && mv.destY === n.y) continue;\n", "", 'Guard: цель охраны берётся', 'QK'),
    ('K50', OR, "    if (rt.mode !== MODE.rest && mv.destX === n.x && mv.destY === n.y) continue;", "    if (mv.destX === n.x && mv.destY === n.y) continue;", 'и в Rest пропуск dest', 'QK'),
    ('K51', OR, L1, L1.replace("orderMove(c, m, n, false, false)", "orderMove(c, m, n, true, false)"), 'толчок с флагом', 'QK'),
    ('K52', OR, L1, L1.replace("orderMove(c, m, n, false, false)", "orderMove(c, m, n, false, true)"), 'толчок с рекурсией', 'QK'),
    ('K53', OR, L1, L1.replace("freeCell(c.g, n.x, n.y)", "!manAt(c.g, n.x, n.y)"), 'без «можно встать»', 'QK'),
    ('K54', OR, L2, L2.replace("liveOf(w).rt.mode !== MODE.move && ", ""), 'соседа в mode 0 тоже', 'QK'),
    ('K55', OR, L2, L2.replace(" break; }", " }"), 'без break — все соседи', 'QK'),
    ('K56', OR, L2, "", 'без рекурсии', 'QK'),
    ('K57', OR, "  }\n  marked.delete(m);\n}\nconst PUSH_DIRS", "  }\n}\nconst PUSH_DIRS", 'отметка не снимается', 'QK'),
    # --- place.ts: FUN_081b4360
    ('K58', PL, LPUSH, "    } else if (st && busy < 0) { busy = k; }", 'без толчка', 'QK'),
    ('K59', PL, LPUSH, LPUSH.replace(" | 1);", ");"), 'направление без | 1', 'QK'),
    ('K60', PL, LPUSH, LPUSH.replace("leaveDir(type, order[k])", "leaveDir(type, k)"), 'направление не того места', 'QK'),
    ('K61', PL, "  return exact >= 0 || free >= 0 ? leaveCell(x, y, pos[chosen]) : null;", "  return leaveCell(x, y, pos[chosen]);",
     'откат: только занятые — клетка занятого', 'QK'),
    ('K62', PL, "  const cx = (f.w * MAN_X + 2) >> 1, cy = (f.h * MAN_X + 2) >> 1;", "  const cx = (f.h * MAN_X + 2) >> 1, cy = (f.w * MAN_X + 2) >> 1;",
     'центр: w ↔ h', 'QK'),
    ('K63', PL, "  if (dy & 1) { if ((cy & 1) === 0) b++; else a++; }\n  let fl", "  let fl", 'без поправки нечётного Δy', 'QK'),
    ('K64', PL, "  if (dy & 1) { if ((cy & 1) === 0) b++; else a++; }", "  if (dy & 1) { if ((cy & 1) === 0) a++; else b++; }", 'поправка наоборот', 'QK'),
    # --- work.ts: leavingCell, вход экономики, AddMan
    ('K65', WK, "menCells(p, w3), push);", "menCells(p, w3));", 'leavingCell не толкает', 'QK'),
    ('K66', WK, "  const e = leavingCell(st, province, b, m, ctx, (at, d) => ctx.battleOps?.(st, province)?.pushAside?.(at, d));",
     "  const e = leavingCell(st, province, b, m, ctx);", 'экономика без толчка', 'QK'),
    ('K67', WK, "  return leavingPos(st, b.type, b.x, b.y, { x: m.x, y: m.y },", "  return leavingPos(st, b.type, b.x, b.y, { x: -1, y: -1 },", 'без предпочтения клетки до входа', 'QK'),
    ('K68', WK, ENTER_E, "  addMan(b, m, ctx);", 'откат: экономика входит без мест', 'QK'),
    ('K69', WK, ENTER_E, "  if (!addMan(b, m, ctx)) { return; }", 'отказ: doing не сброшен', 'QK'),
    ('K70', WK, ENTER_E, "  if (!addMan(b, m, ctx)) { m.doing = 0; }", 'отказ — всё равно внутрь', 'QK'),
    ('K71', WK, "  b.workers.push(m.index);", "  if (!b.workers.includes(m.index)) b.workers.push(m.index);", 'вернуть includes (мёртвый код)', 'QK'),
    # --- швы
    ('K72', ST, "mods.economy.leavingPos!(st, p, b, m, ctx, push)", "mods.economy.leavingPos!(st, p, b, m, ctx)", 'шов ядра: без толчка', 'QK'),
    ('K73', ST, "    leavingPos: mods.economy.leavingPos ? (st, p, b, m, push) =>", "    leavingPos: false ? (st, p, b, m, push) =>", 'шов ядра не передан', 'QK'),
    ('K74', FR, "ctx.leavingPos!(s, province, b, m, push)", "ctx.leavingPos!(s, province, b, m)", 'moveCtx: без толчка', 'QK'),
    ('K75', FR, "ctx.leavingPos!(s, province, b, m, push)", "ctx.leavingPos!(s, 0, b, m, push)", 'moveCtx: провинция 0', 'QK'),
    ('K76', EI, "=> leavingCell(s, p, b, m, ctx, push);", "=> leavingCell(s, p, b, m, ctx);", 'экономика: шов без толчка', 'QK'),
    ('K77', EI, "takeWorker, addMan: enterAddMan, leavingPos };", "takeWorker, addMan: enterAddMan };", 'экономика: шов не отдан', 'QK'),
]
