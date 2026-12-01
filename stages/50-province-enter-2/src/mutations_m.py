"""Список мутаций сплошного прохода (этап 50, М) по правкам этапа 39. (id, файл, было, стало, что, быстрый набор)."""

T = 'tests/'
SETS = {
    'QC': [T + 'feedback-39c.test.ts', T + 'combat-lightning.test.ts', T + 'feedback-39a-branches.test.ts', T + 'feedback-36b.test.ts'],
    'QP': [T + 'feedback-39a-branches.test.ts', T + 'placemen.test.ts', T + 'feedback-39a-reach.test.ts', T + 'feedback-39a.test.ts'],
    'QE': [T + 'feedback-39a-branches.test.ts', T + 'economy-buildings.test.ts', T + 'feedback-39a-reach.test.ts', T + 'feedback-39c.test.ts'],
    'QL': [T + 'economy-place.test.ts', T + 'feedback-39a.test.ts'],
    'QA': [T + 'feedback-39c-pipe.test.ts', T + 'feedback-39b.test.ts'],
    'QB': [T + 'feedback-39b.test.ts'],
    'N50': [T + 'feedback-50-mut'],
    'FULL': [T + x + '.test.ts' for x in (
        'feedback-39a', 'feedback-39a-branches', 'feedback-39a-reach', 'feedback-39a-school', 'feedback-39a-states', 'feedback-39b',
        'feedback-39c', 'feedback-39c-oracle', 'feedback-39c-pipe', 'feedback-39c-states', 'placemen', 'economy-buildings',
        'feedback-37', 'feedback-36b', 'combat-lightning', 'feedback-35b-place')] + [T + 'feedback-50-mut']
        ,
    'WIDE': [T + 'economy-', T + 'combat-', T + 'feedback-3', T + 'ai-', T + 'realm-', T + 'sound/', T + 'app-', T + 'panels-',
             T + 'play-chain', T + 'magic-cast', T + 'missions-'],
}

E, FR, MV, OR, RQ, RT, SQ, TO = ('src/combat/enter.ts', 'src/combat/frame.ts', 'src/combat/move.ts', 'src/combat/orders.ts',
                                 'src/combat/requests.ts', 'src/combat/route.ts', 'src/combat/squad.ts', 'src/combat/tactics-ops.ts')
PM, ST = 'src/core/placemen.ts', 'src/core/step.ts'
BL, EF, EI, PL, WK = ('src/economy/buildings.ts', 'src/economy/frame.ts', 'src/economy/index.ts', 'src/economy/place.ts',
                      'src/economy/work.ts')
RP = 'src/realm/province.ts'
SE, SH, SO = 'src/app/session.ts', 'src/app/shell.ts', 'src/app/sound.ts'

# --- строки, на которые ссылаются несколько мутаций
R_GUARD = "  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST) || m.building !== 0) return;"
R_EARLY = "  if (at.x > SMALL_X - 1 && at.y > SMALL_Y - 1 && at.x < g.W - SMALL_X && at.y < g.H - SMALL_Y) return;"
R_INRECT = "  const inRect = (q: Cell) => q.x >= SMALL_X && q.y >= SMALL_Y && q.x < SMALL_X + rw && q.y < SMALL_Y + rh;"
R_TAIL = ("  m.x = ctr.x; m.y = ctr.y;\n  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);\n"
          "  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  if (m.combat) { m.combat.mv.rsFromX = ctr.x; m.combat.mv.rsFromY = ctr.y; }")
ONE = ("    if (g) removeFromGrid(g, m); // ChangeToEmuMode: posFlags & 0x80 → prov vtbl+0xc4 — с матрицы людей до всего прочего 📖\n"
       "    emuMode(c, m, leader, addMan);\n    if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);")
LOOP_G = "    for (const gr of [...l.groups]) { one(gr.leader, null); for (const m of [...gr.members]) one(m, gr.leader); }"
PICK = "    if (rt.mode === MODE.pickUp && rt.status < STATUS.walkBld && carryToDest(c, m)) {"
PICK_COND = ("      if (o && o.caste === CASTE_MITEM && o.mitem?.item && m.caste !== CASTE_LAMA && m.caste !== CASTE_JAGUAR\n"
             "        && isFighter(fighterFor(c, m)) && takeItem(c, m, o.mitem.item)) {")
EMIT = "        c.emit?.({ type: 'itemPicked', province: c.province, man: m.index, item: o.mitem.item.type, obj: o.index });"
RING = "    for (const d of RING_SIDES) for (let i = 0; i < 2 * r && !st; i++) { if (ok(q.x, q.y)) st = q; else q = step(q.x, q.y, d); }"
WAVE_IN = "          if (w < 0 || !(nd < w)) continue;"
MV_ENTER = ("  if (c.addMan) { if (!c.addMan(b, m)) return false; }\n  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n"
            "  removeFromGrid(c.g, m);")
EMU_ENTER = ("  if (addMan) { if (!addMan(b, m)) return; }\n  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n"
             "  m.building = b.index;\n}")
LB_FROM = "  const from = m.x !== NO_POS || !b ? { x: m.x, y: m.y } : { x: b.x * MAN_X + (~ly & 1), y: ly * MAN_X };"
UA = ("  if (!m.workBuilding) return;\n  const b = c.building(m.workBuilding);\n  if (b && b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;\n"
      "  m.workBuilding = 0;\n  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;")
BR = "      return p ? p.slice().reverse().map(d => (d ^ 4) & 7) : null; // число: путь хранится от цели (dir ^ 4), читать с конца\n    },\n    menReach"
MR = "    menReach: (from: ManCell, to: ManCell, free: (x: number, y: number) => boolean) => waveWindow(g, from, to, free) !== null,"
# placemen
P_ONMAP = "  const onMap = (m: Man) => { if (alive(m) && m.building === 0 && m.x !== VOID && inDiamond(m.x, m.y)) occupy(m.x, m.y); };"
P_PUT = "  const put = (m: Man, f: { x: number; y: number }) => { m.x = f.x; m.y = f.y; setSub(m, f.x, f.y); m.voidPosReason = REASON_PLACED; m.unk100 = 0; };"
P_FB = "    if (fromBuilding(m)) { placeFromBuilding(m); onMap(m); return; } // место пусто → FUN_081ce810"
P_ORDER = "    const order = [...list.groups.map(g => g.leader), ...list.singles.filter(m => !full || !working(m))];"
P_ELSE = "        } else if (m.x !== VOID || fromBuilding(m)) {\n          if (m.building === 0 && !later.has(m)) placeMan(m);"
P_OLD = "        if (!full) for (const x of list.groups.find(g => g.leader === m)?.members ?? []) if (fromBuilding(x) && alive(x)) { placeFromBuilding(x); onMap(x); }"
P_W = ("    if ((m.caste === SLAVE) !== slaves || !m.workBuilding) continue;\n    const b = bld.get(m.workBuilding);\n"
       "    if (!b) continue; // постройки работы в провинции нет (снесена) — vslot 0xf0 = 0\n    if (!hooks!.takeWorker!(b, m, cells)) {\n"
       "      m.voidPosReason = REASON_FROM_BUILDING; m.unk100 = b.index; m.x = VOID; m.y = VOID; // +0xfc = 2, +0x100, Man_SetPos(−1, −1)\n"
       "      placeFromBuilding(m); // FUN_081ce810\n    }\n    onMap(m); // Man_PlaceOnMap")
P_ENTER = "    if (!b || m.building !== 0 || m.doing === DOING_GHOST || !hooks!.addMan?.(b, m)) return;\n    m.building = b.index;"
P_L1 = "    for (const g of l.groups) if (g.leader.workBuilding && g.leader.building === 0) enter(g.leader, bld.get(g.leader.workBuilding));"
P_L2 = "    for (const g of l.groups) if (g.leader.building) for (const m of g.members) enter(m, bld.get(g.leader.building));"
P_INF = ("    if (!alive(m)) return;\n    const fp = hooks?.formPos ? hooks.formPos(m) : { x: leader.x, y: leader.y };\n    put(m, fp);\n"
         "    if (!inDiamond(m.x, m.y) || !free(m.x, m.y)) {\n      const f = search(m.x, m.y);\n"
         "      if (f) put(m, f); else res.notFound++; // «PlaceInferior : Couldn't find place for man»\n    }\n"
         "    const reach = hooks?.menReach ? hooks.menReach({ x: leader.x, y: leader.y }, { x: m.x, y: m.y }, free) : true;\n"
         "    if (!reach) {\n      const f = search(leader.x, leader.y);\n      if (f) put(m, f); else res.notFound++; // «… near to the leader»\n"
         "    }\n    res.placed++;\n    onMap(m);")
P_FA = ("      if (!m.workBuilding || here.has(m.workBuilding)) continue;\n"
        "      const b = save.game.realm.provinces.items.flatMap(q => q.buildings).find(x => x.index === m.workBuilding);\n"
        "      if (!b) continue; // постройки нет — vslot 0xf0 = 0, работник ставится как все\n"
        "      if (b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;\n      m.workBuilding = 0;")
S_HOOKS = ("          takeWorker: (b, m, cells) => eco.takeWorker!(s, c.province, b, m, cells, ctx),\n"
           "          addMan: eco.addMan ? (b, m) => eco.addMan!(s, c.province, b, m, ctx) : undefined,\n"
           "          formPos: ops ? m => ops.formPos(m) : undefined,\n"
           "          menReach: ops?.menReach ? (a, b, f) => ops.menReach!(a, b, f) : undefined,")
# work.ts
W_THINK = "  if (m.caste === C.Slave && w.cmd && !m.workBuilding) { w.cmd = null; w.goal = null; m.unkB1 = SHAPE[RES_NONE]; }"
W_ADD = "  if (!(b.menInside < roomOf(b.type, ctx.params))) return false;\n  if (!b.workers.includes(m.index)) b.workers.push(m.index);\n  b.menInside++;"
W_ENTER = "  const enter = () => { if (!addMan(b, m, ctx)) return false; m.building = b.index; return true; };"
W_NS = "  if (m.caste !== C.Slave) return b.menInside + 1 < room && enter(); // FUN_081b78e0"
W_BASE = ("  const base = n + (b.underConstruction ? b.assignedMen[C.Builder] : 0) + (master !== C.none ? b.assignedMen[master] : 0);\n"
          "  const q = Math.min(Math.trunc((base * transportPercent(b, ctx)) / PERCENT), n);")
W_IN = ("  if (b.menInside + 1 < room) {\n    const all = menOfProvince(p);\n    const inside = b.workers.filter(i => all.get(i)?.caste === C.Slave).length;\n"
        "    if (q + inside < n && enter()) return true;\n  }")
W_LOOP = "  for (let k = 0; k <= CARRY_TRIES; k++) {\n    w.cursor = w.cursor + 1 > MAX_CURSOR ? 0 : w.cursor + 1;"
W_CONS = "      if (consumes(b, r) && b.stock[r] === 0) { if (w.sources[r]) ok = carrierOnRoute(s, province, b, m, w.sources[r], RES_NONE, r, cells, ctx); }"
W_PROD = "      else if (produces(b, r) && w.store) ok = carrierOnRoute(s, province, b, m, w.store, r, RES_NONE, cells, ctx);"
W_CONSTR = "    } else if (b.needLeft[r] !== 0 && b.stock[r] === 0 && w.sources[r]) ok = carrierOnRoute(s, province, b, m, w.sources[r], RES_NONE, r, cells, ctx);"
W_END = "    if (ok) return true;\n  }\n  enter();\n  return false;"
C_AT = "    if (cells.inMen(c.x, c.y) && cells.free(c.x, c.y)) { at = c; break; }\n  }\n  mixLeaveOrder(order, ctx.rng);\n  const tb = buildingByIndex(p, target);\n  if (!at || !tb) return false;"
C_ROUTE = "  if (!route || route.length < MIN_ROUTE) return false;"
C_STEPS = "  for (let i = 0, k = rndScaled(ctx.rng, route.length - 1); i < k; i++) { const d = DIRS[c.y & 1][route[i]]; c = { x: c.x + d[0], y: c.y + d[1] }; }"
C_POS = ("  const ctr = mapCellCenter(c.x, c.y);\n  const f = cells.search(ctr.x, ctr.y);\n  if (!f) return false;\n"
         "  const sub = SUBCELL[(f.x % MX) + (f.y % MROWS) * ROW4];\n  m.x = f.x; m.y = f.y; m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n"
         "  m.unkF8 = (m.unkF8 & F8_HIGH) | ((sub[1] << SUB_SHIFT) | sub[0]);\n  const stage = rndScaled(ctx.rng, STAGES) !== 0 ? 1 : 0;\n"
         "  const w = workOf(m);\n  w.cmd = { target, res1, res2, stage };\n  w.goal = null; w.leave = false;\n  m.unkB1 = SHAPE[stage ? res2 : res1];")
L_KEY = "export const leaveListKey = (type: number): number => (ROADSTONES.has(BUILDING_TYPES[type] ?? '') ? BUILDING_TYPES.indexOf('RoadStone_E') : type);"
L_ORD = "  return (o[k] ??= [...(initialLeaveOrders().get(k) ?? leavePositions(type).map((_, i) => i))]);"
SND = "  for (const i of b.workers) { const m = byIndex.get(i); if (m) n += m.cur[0] > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST ? 2 : 1; }"
SND_BY = "  const byIndex = new Map(p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]).map(m => [m.index, m]));"
SE_PIPE = "          if (a.pipe) this.pipe.push(...cs); // этап 39: приказ правой кнопкой — в «трубу», ядру — в такт кадра провинции\n          else for (const c of cs) this.game.runner.send(c);"
SE_DUE = "      if (due && this.pipe.length) { for (const c of this.pipe) this.game.runner.send(c); this.pipe = []; }"


def sub(s, a, b):
    assert s.count(a) == 1, (a, s)
    return s.replace(a, b)


M = [
    # ================= combat/enter.ts: emuModeAll
    ('E01', E, "const addMan = ctx?.addMan ? (b: Building, m: Man) => ctx.addMan!(s, prov, b, m) : null;", "const addMan = null;", 'шов мест не взят', 'QC'),
    ('E01b', E, "(b: Building, m: Man) => ctx.addMan!(s, prov, b, m) : null;", "(b: Building, m: Man) => ctx.addMan!(s, 0, b, m) : null;", 'шов мест: провинция 0', 'QC'),
    ('E02', E, "    emuMode(c, m, leader, addMan);", "    emuMode(c, m, leader, null);", 'места не переданы emuMode', 'QC'),
    ('E50', E, ONE, sub(ONE, "    if (g) removeFromGrid(g, m);", "   "), 'ChangeToEmuMode не снимает с матрицы', 'QC'),
    ('E51', E, ONE, sub(ONE, "emuMode(c, m, leader, addMan)", "emuMode(c, m, null, addMan)"), 'подчинённому командир не передан', 'QC'),
    ('E52', E, ONE, sub(ONE, "if (g && m.x !== NO_POS) replaceToSmallMap", "if (g) replaceToSmallMap"), 'ReplaceToSmallMap и без места', 'QC'),
    ('E53', E, ONE, sub(ONE, "    if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);", "    "), 'без ReplaceToSmallMap', 'QC'),
    ('E54', E, ONE, sub(ONE, "replaceToSmallMap(g, m, c)", "replaceToSmallMap(g, m, null)"), 'ReplaceToSmallMap без ctx (смерть без kill)', 'QC'),
    ('E55', E, ONE, "    if (g) removeFromGrid(g, m);\n    if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);\n    emuMode(c, m, leader, addMan);", 'Replace до ChangeToEmuMode', 'QC'),
    ('E56', E, ONE, "    emuMode(c, m, leader, addMan);\n    if (g) removeFromGrid(g, m);\n    if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);", 'снять с матрицы после ChangeToEmuMode', 'QC'),
    ('E57', E, LOOP_G, "    for (const gr of [...l.groups]) { for (const m of [...gr.members]) one(m, gr.leader); one(gr.leader, null); }", 'подчинённые раньше командира', 'QC'),
    ('E58', E, "    for (const m of [...l.singles]) one(m, null);", "    for (const m of [...l.singles]) emuMode(c, m, null, addMan);", 'одиночки без Replace и снятия', 'QC'),
    ('E59', E, LOOP_G, "    for (const gr of [...l.groups]) { one(gr.leader, null); for (const m of [...gr.members]) emuMode(c, m, gr.leader, addMan); }", 'подчинённые без Replace', 'QC'),
    ('E60', E, LOOP_G, "    for (const gr of [...l.groups]) { emuMode(c, gr.leader, null, addMan); for (const m of [...gr.members]) one(m, gr.leader); }", 'командир без Replace', 'QC'),
    # replaceToSmallMap
    ('R01', E, R_GUARD, R_GUARD.replace("m.cur[0] > 0", "m.cur[0] >= 0"), 'Replace: мёртвый тоже', 'QC'),
    ('R02', E, R_GUARD, R_GUARD.replace(" && m.doing !== DOING_2", ""), 'Replace: умирающий тоже', 'QC'),
    ('R03', E, R_GUARD, R_GUARD.replace(" && m.doing !== DOING_GHOST", ""), 'Replace: призрак тоже', 'QC'),
    ('R04', E, R_GUARD, R_GUARD.replace(" || m.building !== 0", ""), 'Replace: и в постройке (W14)', 'QC'),
    ('R05', E, "const SMALL_X = 0x14, SMALL_Y = 0x28;", "const SMALL_X = 0x13, SMALL_Y = 0x28;", 'SMALL_X 0x13', 'QC'),
    ('R06', E, "const SMALL_X = 0x14, SMALL_Y = 0x28;", "const SMALL_X = 0x15, SMALL_Y = 0x28;", 'SMALL_X 0x15', 'QC'),
    ('R07', E, "const SMALL_X = 0x14, SMALL_Y = 0x28;", "const SMALL_X = 0x14, SMALL_Y = 0x27;", 'SMALL_Y 0x27', 'QC'),
    ('R08', E, "const SMALL_X = 0x14, SMALL_Y = 0x28;", "const SMALL_X = 0x14, SMALL_Y = 0x29;", 'SMALL_Y 0x29', 'QC'),
    ('R09', E, "const rw = g.W - 2 * SMALL_X, rh", "const rw = g.W - SMALL_X, rh", 'ширина рамки W − 0x14', 'QC'),
    ('R10', E, "rh = g.H - 2 * SMALL_Y;", "rh = g.H - SMALL_Y;", 'высота рамки H − 0x28', 'QC'),
    ('R11', E, R_INRECT, R_INRECT.replace("q.x >= SMALL_X", "q.x > SMALL_X"), 'inRect x >= → >', 'QC'),
    ('R12', E, R_INRECT, R_INRECT.replace("q.y >= SMALL_Y", "q.y > SMALL_Y"), 'inRect y >= → >', 'QC'),
    ('R13', E, R_INRECT, R_INRECT.replace("q.x < SMALL_X + rw", "q.x <= SMALL_X + rw"), 'inRect x < → <=', 'QC'),
    ('R14', E, R_INRECT, R_INRECT.replace("q.y < SMALL_Y + rh", "q.y <= SMALL_Y + rh"), 'inRect y < → <=', 'QC'),
    ('R15', E, R_EARLY, R_EARLY.replace("at.x > SMALL_X - 1", "at.x > SMALL_X"), 'ранний выход x (W10)', 'QC'),
    ('R16', E, R_EARLY, R_EARLY.replace("at.y > SMALL_Y - 1", "at.y > SMALL_Y"), 'ранний выход y', 'QC'),
    ('R17', E, R_EARLY, R_EARLY.replace("at.x < g.W - SMALL_X", "at.x <= g.W - SMALL_X"), 'ранний выход x < → <=', 'QC'),
    ('R18', E, R_EARLY, R_EARLY.replace("at.y < g.H - SMALL_Y", "at.y <= g.H - SMALL_Y"), 'ранний выход y < → <=', 'QC'),
    ('R19', E, R_EARLY, R_EARLY.replace("at.x > SMALL_X - 1 &&", "at.x > SMALL_X - 1 ||"), 'ранний выход && → ||', 'QC'),
    ('R20', E, "    if (!inRect(q)) return false;\n", "", 'FUN_081c9700 без рамки (X11)', 'QC'),
    ('R21', E, "    if (freeCell(g, ctr.x, ctr.y)) return true;\n", "", 'FUN_081c9700 без центра', 'QC'),
    ('R22', E, "for (let d = 0; d < 8; d++) { const n = step(ctr.x, ctr.y, d);", "for (let d = 0; d < 4; d++) { const n = step(ctr.x, ctr.y, d);", 'соседей 4', 'QC'),
    ('R23', E, "for (let d = 0; d < 8; d++) { const n = step(ctr.x, ctr.y, d); if (freeCell(g, n.x, n.y)) return true; }", "", 'без соседей (W11)', 'QC'),
    ('R24', E, "  const f = smallMapSearch(g, at, fits);", "  const f = smallMapSearch(g, at, inRect);", 'волна проверяет только рамку', 'QC'),
    ('R25', E, "  if (!inRect(f)) {", "  if (!fits(f)) {", 'итог: fits вместо inRect', 'QC'),
    ('R26', E, "    if (c) kill(c, m); else m.cur[0] = 0; // Man_Die", "    m.cur[0] = 0;", 'Man_Die без kill', 'QC'),
    ('R27', E, "    if (c) kill(c, m); else m.cur[0] = 0; // Man_Die", "    if (c) kill(c, m);", 'без ctx не умирает', 'QC'),
    ('R28', E, "    if (c) kill(c, m); else m.cur[0] = 0; // Man_Die\n    return;", "    if (c) kill(c, m); else m.cur[0] = 0;", 'умерший ещё и переносится', 'QC'),
    ('R29', E, R_TAIL, R_TAIL.replace("m.x = ctr.x; m.y = ctr.y;", "m.y = ctr.y;"), 'Replace: x не меняется', 'QC'),
    ('R30', E, R_TAIL, R_TAIL.replace("m.x = ctr.x; m.y = ctr.y;", "m.x = ctr.x;"), 'Replace: y не меняется', 'QC'),
    ('R31', E, R_TAIL, R_TAIL.replace("  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);\n", ""), 'Replace: без подклетки', 'QC'),
    ('R32', E, R_TAIL, R_TAIL.replace("(m.unkF8 & F8_HIGH) | subcellBits", "m.unkF8 | subcellBits"), 'Replace: старые биты подклетки', 'QC'),
    ('R33', E, R_TAIL, R_TAIL.replace("m.voidPosReason = VOID_PLACED; m.unk100 = 0;", "m.unk100 = 0;"), 'Replace: без +0xfc', 'QC'),
    ('R34', E, R_TAIL, R_TAIL.replace("m.voidPosReason = VOID_PLACED; m.unk100 = 0;", "m.voidPosReason = VOID_PLACED;"), 'Replace: без +0x100', 'QC'),
    ('R35', E, R_TAIL, R_TAIL.replace("  if (m.combat) { m.combat.mv.rsFromX = ctr.x; m.combat.mv.rsFromY = ctr.y; }", ""), 'Replace: без rsFrom', 'QC'),
    ('R36', E, R_TAIL, R_TAIL.replace("m.combat.mv.rsFromY = ctr.y;", "m.combat.mv.rsFromY = ctr.x;"), 'Replace: rsFromY := x', 'QC'),
    # smallMapSearch / smallMapStart
    ('S01', E, "  const ok = (x: number, y: number) => inMap(g, x, y) && passable(g.map[mapIndex(g, x, y)]);\n  const st = smallMapStart(g, from);",
     "  const ok = (x: number, y: number) => inMap(g, x, y);\n  const st = smallMapStart(g, from);", 'волна: без проверки типа клетки', 'QC'),
    ('S02', E, "  if (!st) return from;", "  if (!st) return { x: -1, y: -1 };", 'нет начала — не from (эквив.?)', 'QC'),
    ('S03', E, "return dist.get(mapIndex(g, q.x, q.y)) ?? FREE_COST; };", "return dist.get(mapIndex(g, q.x, q.y)) ?? 3; };", 'цена непосещённой 3', 'QC'),
    ('S04', E, "      const q = cur.pop()!;", "      const q = cur.shift()!;", 'очередь вместо стека (W13)', 'QC'),
    ('S05', E, "[[ODD_DIRS, 1, p1], [EVEN_DIRS, 2, p2]]", "[[ODD_DIRS, 2, p2], [EVEN_DIRS, 1, p1]]", 'цены переставлены (W12)', 'QC'),
    ('S06', E, "const ODD_DIRS = [7, 5, 3, 1], EVEN_DIRS = [6, 4, 2, 0];", "const ODD_DIRS = [1, 3, 5, 7], EVEN_DIRS = [6, 4, 2, 0];", 'нечётные 1,3,5,7', 'QC'),
    ('S07', E, "const ODD_DIRS = [7, 5, 3, 1], EVEN_DIRS = [6, 4, 2, 0];", "const ODD_DIRS = [7, 5, 3, 1], EVEN_DIRS = [0, 2, 4, 6];", 'чётные 0,2,4,6', 'QC'),
    ('S08', E, WAVE_IN, "          if (!(nd < w)) continue;", 'без w < 0 (эквив.? R39)', 'QC'),
    ('S09', E, WAVE_IN, "          if (w < 0 || !(nd <= w)) continue;", 'nd <= w', 'QC'),
    ('S10', E, "    for (let k = 0; k < 2; k++) { cur = p1;", "    for (let k = 0; k < 1; k++) { cur = p1;", 'сдвигов уровня 1', 'QC'),
    ('S11', E, "    for (let k = 0; k < 2; k++) { cur = p1;", "    for (let k = 0; k < 3; k++) { cur = p1;", 'сдвигов уровня 3', 'QC'),
    ('S12', E, "  }\n  return st;\n}\nconst FREE_COST", "  }\n  return from;\n}\nconst FREE_COST", 'волна исчерпана — from вместо st', 'QC'),
    ('S13', E, "  let st: Cell | null = ok(from.x, from.y) ? from : null;", "  let st: Cell | null = null;", 'начало: сама клетка не в счёт', 'QC'),
    ('S14', E, "    let q = { x: from.x - r, y: from.y };", "    let q = { x: from.x + r, y: from.y };", 'кольцо от x + r (X10)', 'QC'),
    ('S15', E, "const RING_SIDES = [1, 3, 5, 7];", "const RING_SIDES = [7, 5, 3, 1];", 'стороны кольца наоборот (X09)', 'QC'),
    ('S16', E, RING, RING.replace("i < 2 * r", "i < 2 * r - 1"), 'кольцо: 2r − 1 шагов', 'QC'),
    ('S17', E, RING, RING.replace("{ if (ok(q.x, q.y)) st = q; else q = step(q.x, q.y, d); }", "{ q = step(q.x, q.y, d); if (ok(q.x, q.y)) st = q; }"), 'кольцо: шаг до проверки', 'QC'),
    ('S18', E, "const RING_LIMIT = 0x100;", "const RING_LIMIT = 2;", 'предел колец 2', 'QC'),
    ('S19', E, "const FREE_COST = 0x7fff;", "const FREE_COST = 4;", 'FREE_COST 4', 'QC'),
    ('S20', E, "    let q = { x: from.x - r, y: from.y };", "    let q = { x: from.x - r, y: from.y - r };", 'кольцо от (x − r, y − r)', 'QC'),
    # carryToDest / emuMode (из mutate_c — повтор) и новые
    ('E04', E, "  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;", "  if (m.caste !== SLAVE) m.unkB1 = NO_LOAD_SHAPE;", 'раб === → !==', 'QC'),
    ('E06', E, "  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;\n  if (!c", "  if (!c", 'без сброса картинки раба', 'QC'),
    ('E03', E, "const SLAVE = 25;", "const SLAVE = 24;", 'каста раба 24', 'QC'),
    ('E05', E, "const NO_LOAD_SHAPE = 0;", "const NO_LOAD_SHAPE = 1;", 'картинка 1', 'QC'),
    ('E42', E, "  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;\n  if (!c || !m.combat) return;", "  if (!c || !m.combat) return;\n  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;", 'картинка раба только с картой (X31)', 'QC'),
    ('E61', E, "  m.cur[1] = m.max[1];\n  // man vslot", "  // man vslot", 'без восстановления cur[1] (до 39, контроль)', 'QC'),
    ('E07', E, "  if (!inMen(c.g, mv.destX, mv.destY) || !waveMap(", "  if (!waveMap(", 'перенос без ромба', 'QC'),
    ('E08', E, "|| !waveMap(c.g, cellOf(m), cellOf({ x: mv.destX, y: mv.destY }))) return false;", ") return false;", 'перенос без пути', 'QC'),
    ('E09', E, "  m.x = mv.destX; m.y = mv.destY;\n  m.unkF8", "  m.unkF8", 'перенос без x, y', 'QC'),
    ('E10', E, "  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);\n  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX", "  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX", 'перенос без подклетки', 'QC'),
    ('E12', E, "  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX", "  m.unk100 = 0;\n  mv.rsFromX", 'перенос без +0xfc', 'QC'),
    ('E13', E, "  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX", "  m.voidPosReason = VOID_PLACED;\n  mv.rsFromX", 'перенос без +0x100', 'QC'),
    ('E14', E, "  mv.rsFromX = mv.destX; mv.rsFromY = mv.destY;\n  return true;", "  return true;", 'перенос без rsFrom', 'QC'),
    ('E15', E, "  mv.rsFromX = mv.destX; mv.rsFromY = mv.destY;\n  return true;", "  mv.rsFromX = mv.destX; mv.rsFromY = mv.destY;\n  return false;", 'перенос → false', 'QC'),
    ('E16', E, "    if (rt.mode === MODE.move && rt.status < STATUS.walkBld) carryToDest(c, m);", "    if (rt.mode === MODE.move && rt.status <= STATUS.walkBld) carryToDest(c, m);", 'mode 0 <=', 'QC'),
    ('E17', E, "    if (rt.mode === MODE.move && rt.status < STATUS.walkBld) carryToDest(c, m);", "", 'mode 0 без переноса', 'QC'),
    ('E18', E, PICK, PICK.replace("MODE.pickUp", "MODE.move"), 'mode 3 → mode 0', 'QC'),
    ('E19', E, PICK, PICK.replace("rt.status < STATUS.walkBld", "rt.status <= STATUS.walkBld"), 'mode 3 <=', 'QC'),
    ('E20', E, PICK, PICK.replace(" && carryToDest(c, m)", ""), 'mode 3 без переноса', 'QC'),
    ('E21', E, "      const o = manAt(c.g, mv.destX, mv.destY);", "      const o = manAt(c.g, m.x + 1, m.y);", 'предмет не в клетке цели', 'QC'),
    ('E21b', E, "      const o = manAt(c.g, mv.destX, mv.destY);", "      const o = manAt(c.g, m.x, m.y);", 'предмет в клетке человека (эквив.: перенесён в цель)', 'QC'),
    ('E22', E, PICK_COND, PICK_COND.replace("o.caste === CASTE_MITEM", "o.caste !== CASTE_MITEM"), 'каста предмета !==', 'QC'),
    ('E24', E, PICK_COND, PICK_COND.replace(" && o.mitem?.item", ""), 'без «есть предмет»', 'QC'),
    ('E25', E, PICK_COND, PICK_COND.replace("m.caste !== CASTE_LAMA && ", ""), 'лама берёт (эквив. X12)', 'QC'),
    ('E26', E, PICK_COND, PICK_COND.replace(" && m.caste !== CASTE_JAGUAR", ""), 'ягуар берёт', 'QC'),
    ('E28', E, "CASTE_JAGUAR = 2;", "CASTE_JAGUAR = 3;", 'ягуар 3', 'QC'),
    ('E29', E, PICK_COND, PICK_COND.replace("isFighter(fighterFor(c, m)) && ", ""), 'не боец берёт', 'QC'),
    ('E30', E, PICK_COND, PICK_COND.replace("takeItem(c, m, o.mitem.item))", "(takeItem(c, m, o.mitem.item) || true))"), 'отказ takeItem не учтён', 'QC'),
    ('E31', E, EMIT + "\n", "", 'без события itemPicked', 'QC'),
    ('E31b', E, EMIT, EMIT.replace("obj: o.index", "obj: m.index"), 'itemPicked: obj = человек', 'QC'),
    ('E31c', E, EMIT, EMIT.replace("man: m.index", "man: o.index"), 'itemPicked: man = предмет', 'QC'),
    ('E32', E, "        o.mitem.item = null;\n", "", 'предмет не снят у cMitemObj', 'QC'),
    ('E33', E, "        o.doing = DOING_GHOST; removeFromGrid(c.g, o);", "        removeFromGrid(c.g, o);", 'без Man_Vaporize', 'QC'),
    ('E34', E, "        o.doing = DOING_GHOST; removeFromGrid(c.g, o);", "        o.doing = DOING_GHOST;", 'предмет не снят с матрицы', 'QC'),
    ('E35', E, "      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, addMan);\n    }\n    if (leader", "      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, null);\n    }\n    if (leader", 'одиночка: места не переданы', 'QC'),
    ('E36', E, "      const b = c.building(leader.building);\n      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, addMan);", "      const b = c.building(leader.building);\n      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, null);", 'подчинённый: места не переданы', 'QC'),
    ('E37', E, EMU_ENTER, EMU_ENTER.replace("if (!addMan(b, m)) return;", "if (addMan(b, m)) return;"), 'AddMan: отказ ↔ вход', 'QC'),
    ('E38', E, EMU_ENTER, EMU_ENTER.replace("if (!addMan(b, m)) return;", "addMan(b, m);"), 'AddMan: отказ не учтён', 'QC'),
    ('E39', E, EMU_ENTER, EMU_ENTER.replace("  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n", ""), 'без экономики: не в списке', 'QC'),
    ('E40', E, EMU_ENTER, EMU_ENTER.replace(" b.menInside++; }", " }"), 'без экономики: menInside не +1', 'QC'),
    ('E41', E, EMU_ENTER, EMU_ENTER.replace("  m.building = b.index;\n", ""), 'не вошёл (+0xe9)', 'QC'),
    ('E62', E, EMU_ENTER, EMU_ENTER.replace("  else if (!b.workers.includes(m.index))", "  if (!b.workers.includes(m.index))"), 'и с экономикой — ещё в список (else снят)', 'QC'),
    # ================= combat/frame.ts, move.ts
    ('F01', FR, ", addMan: ctx.addMan ? (b, m) => ctx.addMan!(s, province, b, m) : undefined };", " };", 'кадр боя: шов мест не взят', 'QC'),
    ('F02', FR, "(b, m) => ctx.addMan!(s, province, b, m)", "(b, m) => ctx.addMan!(s, 0, b, m)", 'кадр боя: провинция 0', 'QC'),
    ('M01', MV, MV_ENTER, MV_ENTER.replace("if (!c.addMan(b, m)) return false;", "if (c.addMan(b, m)) return false;"), 'кадр: отказ ↔ вход', 'QC'),
    ('M02', MV, MV_ENTER, MV_ENTER.replace("if (!c.addMan(b, m)) return false;", "c.addMan(b, m);"), 'кадр: отказ не учтён', 'QC'),
    ('M03', MV, MV_ENTER, MV_ENTER.replace("  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n", ""), 'кадр без экономики: не в списке', 'QC'),
    ('M04', MV, MV_ENTER, MV_ENTER.replace(" b.menInside++; }", " }"), 'кадр без экономики: menInside', 'QC'),
    ('M08', MV, MV_ENTER, "  removeFromGrid(c.g, m);\n" + MV_ENTER.replace("\n  removeFromGrid(c.g, m);", ""), 'снят с матрицы до проверки мест', 'QC'),
    ('M09', MV, MV_ENTER, MV_ENTER.replace("  else if (!b.workers", "  if (!b.workers"), 'и с экономикой — в список (else снят)', 'QC'),
    ('M05', MV, "  m.building = b.index;\n  return true;\n}", "  m.building = b.index;\n  return false;\n}", 'вход → false', 'QC'),
    ('M06', MV, "      else if (!enterBuilding(c, m, b)) goToWork(c, m);", "      else enterBuilding(c, m, b);", 'без Man_GoToWork', 'QC'),
    ('M07', MV, "      else if (!enterBuilding(c, m, b)) goToWork(c, m);", "      else if (enterBuilding(c, m, b)) goToWork(c, m);", 'GoToWork вошедшему', 'QC'),
    # ================= combat/orders.ts
    ('O01', OR, "      if (mc) unassignWork(mc, man);\n", "", '«идти»: без снятия с работы (V05)', 'QC'),
    ('O02', OR, "      if (mc) unassignWork(mc, man);\n      order(man, u);", "      order(man, u);\n      if (mc) unassignWork(mc, man);", 'снятие после приказа', 'QC'),
    ('O03', OR, "      if (mc) unassignWork(mc, man);\n", "      if (mc) for (const x of group) unassignWork(mc, x);\n      if (mc) unassignWork(mc, man);\n", 'снимать и подчинённых', 'QC'),
    ('O04', OR, "  const ly = b ? b.y + (b.h >> 1) : 0;", "  const ly = b ? b.y : 0;", 'выход: ly без h/2', 'QC'),
    ('O05', OR, "  const ly = b ? b.y + (b.h >> 1) : 0;", "  const ly = b ? b.y + b.h : 0;", 'выход: ly + h', 'QC'),
    ('O06', OR, LB_FROM, LB_FROM.replace("(~ly & 1)", "(ly & 1)"), 'выход: чётность (W18)', 'QC'),
    ('O07', OR, LB_FROM, LB_FROM.replace("y: ly * MAN_X }", "y: ly * MAN_X + 1 }"), 'выход: y + 1 (X15)', 'QC'),
    ('O08', OR, LB_FROM, LB_FROM.replace("x: b.x * MAN_X + (~ly & 1)", "x: b.x * MAN_X"), 'выход: без (~ly & 1)', 'QC'),
    ('O09', OR, LB_FROM, LB_FROM.replace("m.x !== NO_POS || !b ?", "!b ?"), 'выход: всегда от постройки', 'QC'),
    ('O10', OR, LB_FROM, LB_FROM.replace("m.x !== NO_POS || !b ?", "true ?"), 'выход: всегда от человека (V06)', 'QC'),
    ('O11', OR, "const MAN_X = 3;", "const MAN_X = 2;", 'MAN_X 2', 'QC'),
    # ================= combat/requests.ts
    ('Q01', RQ, "  if (check && boxedIn(g, m)) { mv.rsState = RS.fail; return; }", "  if (check && !bld && boxedIn(g, m)) { mv.rsState = RS.fail; return; }", 'к постройке «зажат» не проверять (откат 37)', 'QC'),
    # ================= combat/route.ts
    ('T01', RT, "    open(i) { return isFree(X[i], Y[i]); },", "    open(i) { return freeCell(g, X[i], Y[i]); },", 'окно: сетка боя вместо своей матрицы (V25)', 'QC'),
    ('T02', RT, "  const { graph, dist, idx } = windowGraph(g, from, isFree);", "  const { graph, dist, idx } = windowGraph(g, from);", 'windowSearch: isFree не передан (T08)', 'QC'),
    ('T03', RT, "  return windowSearch(g, from, [to], budgetOf(from, to), isFree);", "  return windowSearch(g, from, [to], budgetOf(from, to));", 'waveWindow: isFree не передан (T09)', 'QC'),
    ('T04', RT, "isFree: (x: number, y: number) => boolean = (x, y) => freeCell(g, x, y)): {", "isFree: (x: number, y: number) => boolean = () => true): {", 'умолчание: всё свободно (T07)', 'QC'),
    ('T05', RT, "    open(i) { return isFree(X[i], Y[i]); },", "    open(i) { return isFree(Y[i], X[i]); },", 'окно: x и y переставлены', 'QC'),
    # ================= combat/squad.ts
    ('U01', SQ, UA, UA.replace("  if (!m.workBuilding) return;\n", ""), 'unassignWork без проверки места (W19)', 'QC'),
    ('U02', SQ, UA, UA.replace("b.assignedMen[m.caste] > 0)", "b.assignedMen[m.caste] >= 0)"), 'назначенных >= 0', 'QC'),
    ('U03', SQ, UA, UA.replace(" b.assignedMen[m.caste]--;", " {}"), 'назначенные не уменьшаются', 'QC'),
    ('U04', SQ, UA, UA.replace("m.caste === SLAVE", "m.caste !== SLAVE"), 'раб !==', 'QC'),
    ('U05', SQ, UA, UA.replace("  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;", ""), 'картинка раба не сброшена (V04)', 'QC'),
    ('U06', SQ, UA, UA.replace("  m.workBuilding = 0;\n", ""), 'место работы не обнулено', 'QC'),
    ('U07', SQ, "const SLAVE = 25;", "const SLAVE = 24;", 'раб 24', 'QC'),
    ('U08', SQ, "const NO_LOAD_SHAPE = 0;", "const NO_LOAD_SHAPE = 2;", 'картинка 2', 'QC'),
    # ================= combat/tactics-ops.ts
    ('K01', TO, BR, BR.replace("p.slice().reverse().map", "p.slice().map"), 'bldRoute без разворота (V26)', 'QE'),
    ('K02', TO, BR, BR.replace("(d ^ 4) & 7", "d & 7"), 'bldRoute без d ^ 4 (X16)', 'QE'),
    ('K03', TO, BR, BR.replace("(d ^ 4) & 7", "(d ^ 4)"), 'bldRoute без & 7 (эквив.: d < 8)', 'QE'),
    ('K04', TO, "      const p = waveMapBuilding(g, from, b);\n      return p ? p.slice()", "      const p = waveMapBuilding(g, from, b);\n      return p && p.length > 1 ? p.slice()", 'bldRoute: путь 1 — null', 'QE'),
    ('K05', TO, MR, MR.replace("!== null", "=== null"), 'menReach инвертирован', 'QP'),
    ('K06', TO, MR, MR.replace("waveWindow(g, from, to, free)", "waveWindow(g, from, to)"), 'menReach без своей матрицы (V25)', 'QP'),
    ('K07', TO, MR, MR.replace("waveWindow(g, from, to, free)", "waveWindow(g, to, from, free)"), 'menReach: from ↔ to', 'QP'),
    ('K08', TO, MR, MR.replace("waveWindow(g, from, to, free) !== null", "true"), 'menReach всегда есть (V25c)', 'QP'),
    ('K09', TO, MR, MR.replace("waveWindow(g, from, to, free) !== null", "false"), 'menReach всегда нет (V25b)', 'QP'),
    # ================= core/placemen.ts
    ('P01', PM, "  const full = !!hooks?.takeWorker;", "  const full = !!hooks;", 'full = есть hooks', 'QP'),
    ('P02', PM, "  const full = !!hooks?.takeWorker;", "  const full = false;", 'full всегда нет', 'QP'),
    ('P03', PM, "  const working = (m: Man) => !!m.workBuilding && bld.has(m.workBuilding);", "  const working = (m: Man) => !!m.workBuilding;", 'working: и в другой провинции', 'QP'),
    ('P04', PM, "  if (full) fireAway(save, province, skip);", "", 'без fireAway (V20)', 'QP'),
    ('P05', PM, "  if (full) fireAway(save, province, skip);", "  if (full) fireAway(save, province);", 'fireAway без skip', 'QP'),
    ('P06', PM, "  if (full) fireAway(save, province, skip);", "  fireAway(save, province, skip);", 'fireAway и без экономики', 'QP'),
    ('P07', PM, "  evictFromBuildings(p, full ? () => false : working, skip);", "  evictFromBuildings(p, working, skip);", 'работники не выселяются (V24)', 'QP'),
    ('P08', PM, "  evictFromBuildings(p, full ? () => false : working, skip);", "  evictFromBuildings(p, () => false, skip);", 'без экономики выселяются все', 'QP'),
    ('P09', PM, "  evictFromBuildings(p, full ? () => false : working, skip);", "  evictFromBuildings(p, full ? () => false : working);", 'выселение без skip', 'QP'),
    ('P10', PM, "  if (!full) p.men.forEach((l, tribe) => {", "  p.men.forEach((l, tribe) => {", 'later и при full', 'QP'),
    ('P11', PM, P_ONMAP, P_ONMAP.replace("alive(m) && ", ""), 'onMap: и мёртвый', 'QP'),
    ('P12', PM, P_ONMAP, P_ONMAP.replace("m.building === 0 && ", ""), 'onMap: и в постройке', 'QP'),
    ('P13', PM, P_ONMAP, P_ONMAP.replace("m.x !== VOID && ", ""), 'onMap: и без места', 'QP'),
    ('P14', PM, P_ONMAP, P_ONMAP.replace(" && inDiamond(m.x, m.y)", ""), 'onMap: и вне ромба', 'QP'),
    ('P15', PM, P_PUT, P_PUT.replace(" setSub(m, f.x, f.y);", ""), 'put: без подклетки', 'QP'),
    ('P16', PM, P_PUT, P_PUT.replace(" m.voidPosReason = REASON_PLACED;", ""), 'put: без причины 3', 'QP'),
    ('P17', PM, P_PUT, P_PUT.replace(" m.unk100 = 0;", ""), 'put: без +0x100 := 0', 'QP'),
    ('P18', PM, P_PUT, P_PUT.replace("m.x = f.x; m.y = f.y;", "m.x = f.x;"), 'put: y не меняется', 'QP'),
    ('P19', PM, "    const b = bld.get(m.unk100);\n    if (!b) return;", "    const b = bld.get(m.unk100);\n    if (!b || !alive(m)) return;", 'placeFromBuilding: мёртвого не ставит (откат)', 'QP'),
    ('P20', PM, P_FB, "", 'placeMan: из постройки — не FUN_081ce810', 'QP'),
    ('P21', PM, P_FB, P_FB.replace(" onMap(m);", ""), 'placeMan: из постройки — не на матрицу', 'QP'),
    ('P22', PM, "      res.moved++;\n    }\n    onMap(m);", "      res.moved++;\n    }\n    occupy(m.x, m.y);", 'placeMan: occupy вместо onMap (эквив.?)', 'QP'),
    ('P23', PM, P_ORDER, P_ORDER.replace(".filter(m => !full || !working(m))", ""), 'одиночки: и работники', 'QP'),
    ('P24', PM, P_ORDER, P_ORDER.replace("!full || !working(m)", "!working(m)"), 'одиночки без работников и без экономики', 'QP'),
    ('P25', PM, P_ELSE, P_ELSE.replace("m.x !== VOID || fromBuilding(m)", "m.x !== VOID"), 'проход: из постройки не ставится (X08)', 'QP'),
    ('P26', PM, P_ELSE, P_ELSE.replace(" && !later.has(m)", ""), 'проход: и отложенные', 'QP'),
    ('P27', PM, P_ELSE, P_ELSE.replace("m.building === 0 && ", ""), 'проход: и в постройке', 'QP'),
    ('P28', PM, P_OLD, P_OLD.replace("if (!full) for", "for"), 'подчинённые из постройки сразу и при full', 'QP'),
    ('P29', PM, P_OLD, P_OLD.replace(" && alive(x)", ""), 'подчинённые из постройки: и мёртвые (без full)', 'QP'),
    ('P30', PM, P_OLD, P_OLD.replace(" onMap(x);", ""), 'подчинённые из постройки: не на матрицу (без full)', 'QP'),
    ('P31', PM, "  const tribes = p.men.map((_, i) => i).filter(i => !skip?.(i));", "  const tribes = p.men.map((_, i) => i);", 'проходы 3–5: и пропущенные племена', 'QP'),
    ('P32', PM, "    if (!alive(g.leader)) continue;\n", "", 'PlaceInferior и у мёртвого командира', 'QP'),
    ('P33', PM, "    for (const m of g.members) placeInferior(m, g.leader);", "", 'без PlaceInferior', 'QP'),
    ('P34', PM, "  const cells: EnterCells = { inMen: inDiamond, free, search };", "  const cells: EnterCells = { inMen: () => true, free, search };", 'cells.inMen всегда', 'QP'),
    ('P35', PM, "  const cells: EnterCells = { inMen: inDiamond, free, search };", "  const cells: EnterCells = { inMen: inDiamond, free: () => true, search };", 'cells.free всегда', 'QP'),
    ('P36', PM, "  for (const slaves of [false, true]) for", "  for (const slaves of [true, false]) for", 'рабы раньше (W03)', 'QP'),
    ('P37', PM, P_W, P_W.replace("(m.caste === SLAVE) !== slaves", "(m.caste === SLAVE) === slaves"), 'проход: каста наоборот', 'QP'),
    ('P38', PM, P_W, P_W.replace(" || !m.workBuilding) continue;", ") continue;"), 'проход: и без места работы', 'QP'),
    ('P39', PM, P_W, P_W.replace("if (!hooks!.takeWorker!(b, m, cells)) {", "if (false) {"), 'takeWorker всегда взят', 'QP'),
    ('P40', PM, P_W, P_W.replace("if (!hooks!.takeWorker!(b, m, cells)) {", "if (!hooks!.takeWorker!(b, m, cells) && false) {"), 'takeWorker зовётся, отказ не учтён', 'QP'),
    ('P41', PM, P_W, P_W.replace("if (!hooks!.takeWorker!(b, m, cells)) {", "if (true) {"), 'takeWorker не зовётся (W04)', 'QP'),
    ('P42', PM, P_W, P_W.replace("m.voidPosReason = REASON_FROM_BUILDING; ", ""), 'отказ: без причины 2', 'QP'),
    ('P43', PM, P_W, P_W.replace("m.unk100 = b.index; ", ""), 'отказ: без +0x100', 'QP'),
    ('P44', PM, P_W, P_W.replace("m.x = VOID; m.y = VOID; ", ""), 'отказ: место не стёрто', 'QP'),
    ('P45', PM, P_W, P_W.replace("      placeFromBuilding(m); // FUN_081ce810\n", ""), 'отказ: без FUN_081ce810', 'QP'),
    ('P46', PM, P_W, P_W.replace("    onMap(m); // Man_PlaceOnMap", ""), 'проход работников: не на матрицу (W07)', 'QP'),
    ('P47', PM, P_W, P_W.replace("m.unk100 = b.index;", "m.unk100 = m.workBuilding;"), 'отказ: +0x100 = место работы (эквив.: b = bld.get(workBuilding))', 'QP'),
    ('P48', PM, P_ENTER, P_ENTER.replace(" || m.building !== 0", ""), 'vslot35: и уже внутри', 'QP'),
    ('P49', PM, P_ENTER, P_ENTER.replace(" || m.doing === DOING_GHOST", ""), 'vslot35: и призрак (X02)', 'QP'),
    ('P50', PM, P_ENTER, P_ENTER.replace(" || !hooks!.addMan?.(b, m)", ""), 'vslot35: без AddMan', 'QP'),
    ('P51', PM, P_ENTER, P_ENTER.replace("    m.building = b.index;", ""), 'vslot35: +0xe9 не ставится', 'QP'),
    ('P52', PM, P_L1, "", 'командир-работник не входит (V23)', 'QP'),
    ('P53', PM, P_L1, P_L1.replace(" && g.leader.building === 0", ""), 'командир-работник: и уже внутри', 'QP'),
    ('P54', PM, P_L1, P_L1.replace("enter(g.leader, bld.get(g.leader.workBuilding))", "enter(g.leader, bld.get(g.leader.building))"), 'командир: в +0xe9, а не в работу', 'QP'),
    ('P55', PM, P_L2, "", 'подчинённые командира в постройке не входят (W05)', 'QP'),
    ('P56', PM, P_L2, P_L2.replace("bld.get(g.leader.building)", "bld.get(m.workBuilding ?? 0)"), 'подчинённые: в своё место работы', 'QP'),
    ('P57', PM, P_L1 + "\n" + P_L2, P_L2 + "\n" + P_L1, 'подчинённые до командиров', 'QP'),
    ('P58', PM, "  for (const l of p.men) {\n    for (const g of l.groups) if (g.leader.workBuilding", "  for (const l of tribes.map(i => p.men[i])) {\n    for (const g of l.groups) if (g.leader.workBuilding", 'шаг 6: без пропущенных племён', 'QP'),
    ('P59', PM, P_INF, P_INF.replace("    if (!alive(m)) return;\n", ""), 'PlaceInferior: мёртвый тоже (X01)', 'QP'),
    ('P60', PM, P_INF, P_INF.replace("hooks?.formPos ? hooks.formPos(m) : { x: leader.x, y: leader.y }", "{ x: leader.x, y: leader.y }"), 'PlaceInferior: клетка командира (V22)', 'QP'),
    ('P61', PM, P_INF, P_INF.replace("!inDiamond(m.x, m.y) || ", ""), 'PlaceInferior: без ромба', 'QP'),
    ('P62', PM, P_INF, P_INF.replace(" || !free(m.x, m.y)", ""), 'PlaceInferior: занятая годится (W01)', 'QP'),
    ('P63', PM, P_INF, P_INF.replace("      const f = search(m.x, m.y);\n      if (f) put(m, f); else res.notFound++; // «PlaceInferior", "      const f = search(leader.x, leader.y);\n      if (f) put(m, f); else res.notFound++; // «PlaceInferior"), 'PlaceInferior: поиск от командира', 'QP'),
    ('P64', PM, P_INF, P_INF.replace("      if (f) put(m, f); else res.notFound++; // «PlaceInferior", "      if (f && false) put(m, f); else res.notFound++; // «PlaceInferior"), 'PlaceInferior: найденное не ставится', 'QP'),
    ('P65', PM, P_INF, P_INF.replace("hooks.menReach({ x: leader.x, y: leader.y }, { x: m.x, y: m.y }, free)", "hooks.menReach({ x: m.x, y: m.y }, { x: leader.x, y: leader.y }, free)"), 'menReach: от ↔ к', 'QP'),
    ('P66', PM, P_INF, P_INF.replace("{ x: m.x, y: m.y }, free)", "{ x: m.x, y: m.y }, () => true)"), 'menReach: всё свободно', 'QP'),
    ('P67', PM, P_INF, P_INF.replace("{ x: m.x, y: m.y }, free) : true;", "{ x: m.x, y: m.y }, free) : false;"), 'без menReach — пути нет', 'QP'),
    ('P68', PM, P_INF, P_INF.replace("    if (!reach) {", "    if (reach) {"), 'reach инвертирован', 'QP'),
    ('P69', PM, P_INF, P_INF.replace("      const f = search(leader.x, leader.y);\n      if (f) put(m, f); else res.notFound++; // «… near", "      const f = search(m.x, m.y);\n      if (f) put(m, f); else res.notFound++; // «… near"), 'нет пути — поиск от строя (W02)', 'QP'),
    ('P70', PM, P_INF, P_INF.replace("    res.placed++;\n    onMap(m);", "    res.placed++;"), 'PlaceInferior: не на матрицу', 'QP'),
    ('P71', PM, P_INF, P_INF.replace("    res.placed++;\n", ""), 'PlaceInferior: placed не считает', 'QP'),
    ('P72', PM, P_FA, P_FA.replace("!m.workBuilding || ", ""), 'fireAway: и без места работы', 'QP'),
    ('P73', PM, P_FA, P_FA.replace("here.has(m.workBuilding)) continue;", "!here.has(m.workBuilding)) continue;"), 'fireAway: здешние вместо чужих', 'QP'),
    ('P74', PM, P_FA, P_FA.replace("b.assignedMen[m.caste] > 0)", "b.assignedMen[m.caste] >= 0)"), 'fireAway: >= 0', 'QP'),
    ('P75', PM, P_FA, P_FA.replace(" b.assignedMen[m.caste]--;", " {}"), 'fireAway: назначенные не уменьшаются (V21)', 'QP'),
    ('P76', PM, P_FA, P_FA.replace("      m.workBuilding = 0;", ""), 'fireAway: место работы не обнулено', 'QP'),
    ('P77', PM, "    if (!l || skip?.(tribe)) return;\n    for (const m of l.singles) {\n      if (!m.workBuilding", "    if (!l) return;\n    for (const m of l.singles) {\n      if (!m.workBuilding", 'fireAway: и пропущенные племена', 'QP'),
    ('P78', PM, "  if (!full) return res;\n", "", 'без возврата при !full', 'QP'),
    ('P79', PM, "const SLAVE = 0x19;", "const SLAVE = 0x18;", 'раб 0x18', 'QP'),
    # ================= core/step.ts
    ('S01c', ST, "    addMan: mods.economy.addMan ? (st, p, b, m) => mods.economy.addMan!(st, p, b, m, ctx) : undefined, // этап 39: vslot7 при выходе\n", "", 'ядро: шов addMan не передан (V30)', 'QC'),
    ('S02c', ST, "(st, p, b, m) => mods.economy.addMan!(st, p, b, m, ctx)", "(st, p, b, m) => mods.economy.addMan!(st, 0, b, m, ctx)", 'ядро: addMan провинция 0', 'QC'),
    ('S03c', ST, "        const hooks: EnterHooks | undefined = eco.takeWorker ? {", "        const hooks: EnterHooks | undefined = false ? {", 'hooks не собираются', 'QP'),
    ('S04c', ST, S_HOOKS, S_HOOKS.replace("eco.takeWorker!(s, c.province, b, m, cells, ctx)", "eco.takeWorker!(s, 0, b, m, cells, ctx)"), 'takeWorker: провинция 0', 'QP'),
    ('S05c', ST, S_HOOKS, S_HOOKS.replace("          addMan: eco.addMan ? (b, m) => eco.addMan!(s, c.province, b, m, ctx) : undefined,\n", ""), 'hooks.addMan не передан (X06)', 'QP'),
    ('S06c', ST, S_HOOKS, S_HOOKS.replace("eco.addMan!(s, c.province, b, m, ctx)", "eco.addMan!(s, 0, b, m, ctx)"), 'hooks.addMan: провинция 0', 'QP'),
    ('S07c', ST, S_HOOKS, S_HOOKS.replace("          formPos: ops ? m => ops.formPos(m) : undefined,\n", ""), 'formPos не передан (W08)', 'QP'),
    ('S08c', ST, S_HOOKS, S_HOOKS.replace("          menReach: ops?.menReach ? (a, b, f) => ops.menReach!(a, b, f) : undefined,", ""), 'menReach не передан (W09)', 'QP'),
    ('S09c', ST, S_HOOKS, S_HOOKS.replace("ops.menReach!(a, b, f)", "ops.menReach!(b, a, f)"), 'menReach: аргументы переставлены', 'QP'),
    ('S10c', ST, "battle ? t => t < AI_TRIBES && t !== player : undefined, hooks);", "battle ? t => t < AI_TRIBES && t !== player : undefined);", 'hooks не переданы placeVoidMen', 'QP'),
    # ================= economy/buildings.ts
    ('B01', BL, "const TENT_ROOM = 500,", "const TENT_ROOM = 499,", 'палатка 499', 'QE'),
    ('B02', BL, "ROADSTONE_ROOM = 50000;", "ROADSTONE_ROOM = 49999;", 'камень 49999', 'QE'),
    ('B03', BL, "Tent: { kind: 'plain', roomFixed: TENT_ROOM },", "Tent: { kind: 'plain' },", 'палатка без мест', 'QE'),
    ('B04', BL, "RoadStone_N: { kind: 'plain', roomFixed: ROADSTONE_ROOM },", "RoadStone_N: { kind: 'plain' },", 'RoadStone_N без мест', 'QE'),
    ('B05', BL, "RoadStone_S: { kind: 'plain', roomFixed: ROADSTONE_ROOM },", "RoadStone_S: { kind: 'plain' },", 'RoadStone_S без мест', 'QE'),
    ('B06', BL, "RoadStone_W: { kind: 'plain', roomFixed: ROADSTONE_ROOM },", "RoadStone_W: { kind: 'plain' },", 'RoadStone_W без мест', 'QE'),
    ('B07', BL, "  RoadStone_E: { kind: 'plain', roomFixed: ROADSTONE_ROOM },", "  RoadStone_E: { kind: 'plain' },", 'RoadStone_E без мест', 'QE'),
    ('B08', BL, "specOf(type).roomFixed ?? val(", "(0, val)(", 'roomOf без roomFixed', 'QE'),
    ('B09', BL, "specOf(type).roomFixed ?? val(", "specOf(type).roomFixed || val(", '?? → || (эквив. B09)', 'QE'),
    # ================= economy/frame.ts
    ('X01', EF, "if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", "if (m.caste !== C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", 'выход: не раб', 'QE'),
    ('X02', EF, "if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", "if (m.caste === C.Slave && alive(m) && m.work) m.work.cmd = null;", 'выход: без «команда есть» (эквив.)', 'QE'),
    ('X03', EF, "if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", "if (m.caste === C.Slave && m.work?.cmd) m.work.cmd = null;", 'выход: и мёртвый', 'QE'),
    ('X04', EF, "if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", "if (false) m.work!.cmd = null;", 'выход: без сброса (V13)', 'QE'),
    # ================= economy/index.ts
    ('I01', EI, "placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan };", "placeBuildings: placeBuildingsOnEnter };", 'original: без takeWorker/addMan', 'QE'),
    ('I02', EI, "placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan };", "placeBuildings: placeBuildingsOnEnter, addMan: enterAddMan };", 'original: без takeWorker', 'QE'),
    ('I03', EI, "placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan };", "placeBuildings: placeBuildingsOnEnter, takeWorker };", 'original: без addMan', 'QE'),
    ('X25', EI, "placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan,\n", "placeBuildings: placeBuildingsOnEnter,\n", 'withPeople: без takeWorker/addMan (X25)', 'QE'),
    ('I04', EI, "placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan,\n", "placeBuildings: placeBuildingsOnEnter, addMan: enterAddMan,\n", 'withPeople: без takeWorker', 'QE'),
    ('I05', EI, "placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan,\n", "placeBuildings: placeBuildingsOnEnter, takeWorker,\n", 'withPeople: без addMan', 'QE'),
    ('I06', EI, "(_s, _p, b, m, ctx) => addMan(b, m, ctx);", "() => false;", 'enterAddMan всегда false', 'QE'),
    # ================= economy/place.ts
    ('L01', PL, "'Pyramb2', 'Pyramb1',", "'Pyramb1', 'Pyramb2',", 'Pyramb2 ↔ Pyramb1', 'QL'),
    ('L02', PL, "'Tent', 'Store1', 'Farm1',", "'Tent', 'Farm1', 'Store1',", 'Store1 ↔ Farm1 (V19)', 'QL'),
    ('L03', PL, "'Mhut4', 'Mhut3',", "'Mhut3', 'Mhut4',", 'Mhut4 ↔ Mhut3 (одна длина)', 'QL'),
    ('L04', PL, "'Hosp3', 'Hosp2', 'Hosp1',", "'Hosp2', 'Hosp3', 'Hosp1',", 'Hosp3 ↔ Hosp2', 'QL'),
    ('L05', PL, "'Ring', 'Oracle',", "'Oracle', 'Ring',", 'Ring ↔ Oracle', 'QL'),
    ('L06', PL, "'Quarry', 'RoadStone_E',", "'RoadStone_E', 'Quarry',", 'Quarry ↔ RoadStone_E', 'QL'),
    ('L07', PL, "'School1', 'Mstore', 'Hut',", "'School1', 'Hut', 'Mstore',", 'Mstore ↔ Hut', 'QL'),
    ('L08', PL, "'Barracka2', 'Barracka1', 'Barrackb3',", "'Barracka1', 'Barracka2', 'Barrackb3',", 'Barracka2 ↔ Barracka1', 'QL'),
    ('L09', PL, "'Armourer', 'Blacksmith',", "'Blacksmith', 'Armourer',", 'Armourer ↔ Blacksmith', 'QL'),
    ('L10', PL, "'Store3', 'Store2',", "'Store2', 'Store3',", 'Store3 ↔ Store2', 'QL'),
    ('L11', PL, L_KEY, L_KEY.replace("ROADSTONES.has(BUILDING_TYPES[type] ?? '') ? BUILDING_TYPES.indexOf('RoadStone_E') : type", "type"), 'у камней свои списки (W33)', 'QL'),
    ('L12', PL, L_KEY, L_KEY.replace("indexOf('RoadStone_E')", "indexOf('RoadStone_N')"), 'общий ключ RoadStone_N', 'QL'),
    ('L13', PL, "const ROADSTONES = new Set(['RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']);", "const ROADSTONES = new Set(['RoadStone_N', 'RoadStone_S', 'RoadStone_W']);", 'RoadStone_E не в наборе (эквив.: ключ = свой)', 'QL'),
    ('L14', PL, "const ROADSTONES = new Set(['RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']);", "const ROADSTONES = new Set(['RoadStone_S', 'RoadStone_W', 'RoadStone_E']);", 'RoadStone_N свой список', 'QL'),
    ('L15', PL, "  if (staticOrders) return staticOrders;\n", "", 'без кэша (эквив.: детерминировано)', 'QL'),
    ('L16', PL, "  const rng = rngInit(), out", "  const rng = rngInit(), _r = rndScaled(rng, 2), out", 'зерно сдвинуто на 1', 'QL'),
    ('L17', PL, "    mixLeaveOrder(order, rng);\n    out.set(type, order);", "    out.set(type, order);", 'без перемешивания при инициализации', 'QL'),
    ('L18', PL, L_ORD, L_ORD.replace("[...(initialLeaveOrders().get(k) ?? leavePositions(type).map((_, i) => i))]", "(initialLeaveOrders().get(k) ?? leavePositions(type).map((_, i) => i)) as number[]"), 'общий статический массив без копии', 'QL'),
    ('L19', PL, L_ORD, L_ORD.replace("o[k]", "o[type]"), 'живой список по типу, не по ключу', 'QL'),
    ('L20', PL, L_ORD, L_ORD.replace("initialLeaveOrders().get(k) ?? ", ""), 'начальный — порядок построения (V18)', 'QL'),
    ('L21', PL, L_ORD, L_ORD.replace("?? leavePositions(type).map((_, i) => i)", "?? []"), 'нет в списке — пусто (мёртвая ветка?)', 'QL'),
    # ================= economy/work.ts
    ('W01', WK, W_THINK, W_THINK.replace("m.caste === C.Slave && ", ""), 'think: не только раб', 'QE'),
    ('W02', WK, W_THINK, W_THINK.replace(" && w.cmd", ""), 'think: и без команды', 'QE'),
    ('W03', WK, W_THINK, W_THINK.replace(" && !m.workBuilding", ""), 'think: и с работой', 'QE'),
    ('W04', WK, W_THINK, W_THINK.replace(" w.goal = null;", ""), 'think: цель не сброшена', 'QE'),
    ('W05', WK, W_THINK, W_THINK.replace(" m.unkB1 = SHAPE[RES_NONE];", ""), 'think: картинка не сброшена (X24)', 'QE'),
    ('W06', WK, W_THINK, W_THINK.replace("w.cmd = null; ", ""), 'think: команда не сброшена (V15)', 'QE'),
    ('W07', WK, W_ADD, W_ADD.replace("b.menInside < roomOf", "b.menInside <= roomOf"), 'AddMan <= (W32)', 'QE'),
    ('W08', WK, W_ADD, W_ADD.replace("  if (!b.workers.includes(m.index)) b.workers.push(m.index);\n", "  b.workers.push(m.index);\n"), 'AddMan: дубли в списке', 'QE'),
    ('W09', WK, W_ADD, W_ADD.replace("\n  b.menInside++;", ""), 'AddMan: menInside не +1', 'QE'),
    ('W10', WK, W_ADD, W_ADD.replace("  if (!b.workers.includes(m.index)) b.workers.push(m.index);\n", ""), 'AddMan: не в списке', 'QE'),
    ('W11', WK, W_ENTER, W_ENTER.replace(" m.building = b.index;", ""), 'takeWorker: +0xe9 не ставится', 'QE'),
    ('W12', WK, W_NS, W_NS.replace("b.menInside + 1 < room", "b.menInside < room"), 'не раб: menInside < room (X18)', 'QE'),
    ('W13', WK, W_NS, W_NS.replace("b.menInside + 1 < room", "b.menInside + 1 <= room"), 'не раб: <=', 'QE'),
    ('W14', WK, W_NS, W_NS.replace("b.menInside + 1 < room && enter()", "enter()"), 'не раб: без проверки мест', 'QE'),
    ('W15', WK, W_NS, W_NS.replace("m.caste !== C.Slave", "m.caste === C.Slave"), 'раб ↔ не раб', 'QE'),
    ('W16', WK, W_BASE, W_BASE.replace("const base = n + (", "const base = 0 + ("), 'квота без рабов', 'QE'),
    ('W17', WK, W_BASE, W_BASE.replace("(b.underConstruction ? b.assignedMen[C.Builder] : 0)", "0"), 'квота без строителей (W22)', 'QE'),
    ('W18', WK, W_BASE, W_BASE.replace("(b.underConstruction ? b.assignedMen[C.Builder] : 0)", "b.assignedMen[C.Builder]"), 'строители и не у стройки', 'QE'),
    ('W19', WK, W_BASE, W_BASE.replace(" + (master !== C.none ? b.assignedMen[master] : 0)", ""), 'квота без мастеров (X19)', 'QE'),
    ('W20', WK, W_BASE, W_BASE.replace("Math.min(Math.trunc((base * transportPercent(b, ctx)) / PERCENT), n)", "Math.trunc((base * transportPercent(b, ctx)) / PERCENT)"), 'квота без min (W23 — эквив.)', 'QE'),
    ('W21', WK, W_BASE, W_BASE.replace("Math.trunc((base", "Math.ceil((base"), 'квота ceil', 'QE'),
    ('W22', WK, W_BASE, W_BASE.replace("transportPercent(b, ctx)) / PERCENT), n);", "transportPercent(b, ctx)) / PERCENT), n) + 1;"), 'квота + 1', 'QE'),
    ('W23', WK, W_IN, W_IN.replace("  if (b.menInside + 1 < room) {", "  if (b.menInside < room) {"), 'раб: menInside < room', 'QE'),
    ('W24', WK, W_IN, W_IN.replace("  if (b.menInside + 1 < room) {", "  if (true) {"), 'раб: без проверки мест', 'QE'),
    ('W25', WK, W_IN, W_IN.replace(".filter(i => all.get(i)?.caste === C.Slave)", ""), 'внутри — все (W24)', 'QE'),
    ('W26', WK, W_IN, W_IN.replace("q + inside < n", "q + inside <= n"), 'q + inside <= n (W25)', 'QE'),
    ('W27', WK, W_IN, W_IN.replace("q + inside < n", "q < n"), 'без «внутри»', 'QE'),
    ('W28', WK, W_IN, W_IN.replace("q + inside < n", "inside < n"), 'без квоты', 'QE'),
    ('W29', WK, W_IN, W_IN.replace("if (q + inside < n && enter()) return true;", "if (q + inside < n) { enter(); return true; }"), 'отказ AddMan — всё равно true', 'QE'),
    ('W30', WK, W_LOOP, W_LOOP.replace("k <= CARRY_TRIES", "k < CARRY_TRIES"), '7 попыток (W27)', 'QE'),
    ('W31', WK, W_LOOP, W_LOOP.replace("w.cursor + 1 > MAX_CURSOR", "w.cursor + 1 >= MAX_CURSOR"), 'курсор 0…5 (W26)', 'QE'),
    ('W32', WK, W_LOOP, W_LOOP.replace("? 0 : w.cursor + 1", "? 1 : w.cursor + 1"), 'курсор сброс в 1', 'QE'),
    ('W33', WK, "const MAX_CURSOR = 6;", "const MAX_CURSOR = 7;", 'MAX_CURSOR 7', 'QE'),
    ('W34', WK, W_CONS, W_CONS.replace("consumes(b, r) && b.stock[r] === 0", "consumes(b, r)"), 'сырьё с запасом тоже (W30)', 'QE'),
    ('W35', WK, W_CONS, W_CONS.replace("{ if (w.sources[r]) ok =", "{ ok ="), 'источника нет — всё равно carrierOnRoute', 'QE'),
    ('W36', WK, W_CONS, W_CONS.replace("w.sources[r], RES_NONE, r, cells", "w.sources[r], r, RES_NONE, cells"), 'сырьё: res1 ↔ res2', 'QE'),
    ('W37', WK, W_CONS, W_CONS.replace("b.stock[r] === 0", "b.stock[r] !== 0"), 'сырьё: запас инвертирован', 'QE'),
    ('W38', WK, W_PROD, W_PROD.replace("produces(b, r) && w.store", "produces(b, r)"), 'продукция без склада', 'QE'),
    ('W39', WK, W_PROD, W_PROD.replace("w.store, r, RES_NONE, cells", "w.store, RES_NONE, r, cells"), 'продукция: res1 ↔ res2', 'QE'),
    ('W40', WK, W_PROD, W_PROD.replace("      else if (produces", "      if (produces"), 'продукция и после сырья (else снят)', 'QE'),
    ('W41', WK, W_CONSTR, W_CONSTR.replace("b.needLeft[r] !== 0 && ", ""), 'стройка без needLeft (W31)', 'QE'),
    ('W42', WK, W_CONSTR, W_CONSTR.replace(" && b.stock[r] === 0", ""), 'стройка без stock == 0', 'QE'),
    ('W43', WK, W_CONSTR, W_CONSTR.replace(" && w.sources[r]) ok", ") ok"), 'стройка без источника', 'QE'),
    ('W44', WK, W_CONSTR, W_CONSTR.replace("w.sources[r], RES_NONE, r, cells", "w.sources[r], r, RES_NONE, cells"), 'стройка: res1 ↔ res2', 'QE'),
    ('W45', WK, W_END, W_END.replace("  enter();\n", ""), 'после неудачи без AddMan (W28)', 'QE'),
    ('W46', WK, W_END, W_END.replace("  enter();\n  return false;", "  return enter();"), 'после неудачи — true, если вошёл', 'QE'),
    ('W47', WK, W_END, W_END.replace("    if (ok) return true;", "    if (ok) break;"), 'успех — дальше в AddMan', 'QE'),
    ('W48', WK, "const MIN_ROUTE = 2;", "const MIN_ROUTE = 1;", 'путь короче 2 годится (X20)', 'QE'),
    ('W49', WK, C_ROUTE, C_ROUTE.replace("route.length < MIN_ROUTE", "route.length <= MIN_ROUTE"), 'путь 2 не годится', 'QE'),
    ('W50', WK, C_AT, C_AT.replace("cells.inMen(c.x, c.y) && ", ""), 'место выхода: без ромба', 'QE'),
    ('W51', WK, C_AT, C_AT.replace(" && cells.free(c.x, c.y)", ""), 'место выхода: занятое (X22)', 'QE'),
    ('W52', WK, C_AT, C_AT.replace("{ at = c; break; }", "{ at = c; }"), 'место выхода: последнее', 'QE'),
    ('W53', WK, C_AT, C_AT.replace("  mixLeaveOrder(order, ctx.rng);\n", ""), 'не перемешивать (V17)', 'QE'),
    ('W54', WK, C_AT, C_AT.replace("  mixLeaveOrder(order, ctx.rng);\n  const tb = buildingByIndex(p, target);\n  if (!at || !tb) return false;", "  const tb = buildingByIndex(p, target);\n  if (!at || !tb) return false;\n  mixLeaveOrder(order, ctx.rng);"), 'перемешивать только при месте', 'QE'),
    ('W55', WK, C_AT, C_AT.replace("if (!at || !tb) return false;", "if (!at) return false;"), 'цели нет — дальше (падение?)', 'QE'),
    ('W56', WK, C_STEPS, C_STEPS.replace("rndScaled(ctx.rng, route.length - 1)", "rndScaled(ctx.rng, route.length)"), 'шагов Rnd·длина (W29)', 'QE'),
    ('W57', WK, C_STEPS, C_STEPS.replace("i < k; i++)", "i <= k; i++)"), 'шагов k + 1', 'QE'),
    ('W58', WK, C_STEPS, C_STEPS.replace("DIRS[c.y & 1]", "DIRS[(c.y + 1) & 1]"), 'таблица направлений чётности', 'QE'),
    ('W59', WK, C_STEPS, C_STEPS.replace("[route[i]]", "[route[k - 1 - i]]"), 'путь с конца', 'QE'),
    ('W60', WK, C_POS, C_POS.replace("const f = cells.search(ctr.x, ctr.y);", "const f = cells.free(ctr.x, ctr.y) ? ctr : cells.search(ctr.x, ctr.y);"), 'центр сам годится', 'QE'),
    ('W61', WK, C_POS, C_POS.replace("const ctr = mapCellCenter(c.x, c.y);", "const ctr = mapCellCenter(c.x, c.y + 1);"), 'центр не той клетки', 'QE'),
    ('W62', WK, C_POS, C_POS.replace(" m.voidPosReason = VOID_PLACED;", ""), 'носильщик: без +0xfc', 'QE'),
    ('W63', WK, C_POS, C_POS.replace(" m.unk100 = 0;", ""), 'носильщик: без +0x100', 'QE'),
    ('W64', WK, C_POS, C_POS.replace("(m.unkF8 & F8_HIGH) | ((sub[1]", "((sub[1]"), 'носильщик: старшие биты +0xf8 стёрты', 'QE'),
    ('W65', WK, C_POS, C_POS.replace("(sub[1] << SUB_SHIFT) | sub[0]", "(sub[0] << SUB_SHIFT) | sub[1]"), 'носильщик: подклетка переставлена', 'QE'),
    ('W66', WK, C_POS, C_POS.replace("rndScaled(ctx.rng, STAGES) !== 0 ? 1 : 0", "rndScaled(ctx.rng, STAGES) === 0 ? 1 : 0"), 'стадия наоборот (V31)', 'QE'),
    ('W67', WK, C_POS, C_POS.replace("rndScaled(ctx.rng, STAGES) !== 0 ? 1 : 0", "0"), 'стадия 0 без Rnd', 'QE'),
    ('W68', WK, C_POS, C_POS.replace("  w.goal = null; w.leave = false;\n", "  w.leave = false;\n"), 'носильщик: цель не сброшена', 'QE'),
    ('W69', WK, C_POS, C_POS.replace("  w.goal = null; w.leave = false;\n", "  w.goal = null;\n"), 'носильщик: leave не сброшен', 'QE'),
    ('W70', WK, C_POS, C_POS.replace("SHAPE[stage ? res2 : res1]", "SHAPE[stage ? res1 : res2]"), 'картинка по другой стадии (X21)', 'QE'),
    ('W71', WK, C_POS, C_POS.replace("w.cmd = { target, res1, res2, stage };", "w.cmd = { target, res1: res2, res2: res1, stage };"), 'команда: res1 ↔ res2', 'QE'),
    ('W72', WK, C_POS, C_POS.replace("  m.x = f.x; m.y = f.y;", "  m.x = f.x;"), 'носильщик: y не меняется', 'QE'),
    ('W73', WK, "const STAGES = 2;", "const STAGES = 3;", 'STAGES 3', 'QE'),
    ('W74', WK, "const route = ctx.battleOps?.(s, province)?.bldRoute?.(manToMapCell(at.x, at.y), tb) ?? null;", "const route = ctx.battleOps?.(s, province)?.bldRoute?.(manToMapCell(b.x * 3, b.y * 3), tb) ?? null;", 'путь не от места выхода', 'QE'),
    # ================= realm/province.ts
    ('V01', RP, "  b.tribe = ALWAYS_NEUTRAL.has(b.type) ? NEUTRAL_BLD_TRIBE : tribe;", "  b.tribe = tribe;", 'Tent/RoadStone не 10 (V01)', 'QB'),
    ('V02', RP, "const NEUTRAL_BLD_TRIBE = 10;", "const NEUTRAL_BLD_TRIBE = 9;", 'нейтральное племя 9', 'QB'),
    ('V03', RP, "new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map", "new Set(['RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map", 'без Tent (X26)', 'QB'),
    ('V04', RP, "new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map", "new Set(['Tent', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map", 'без RoadStone_N (X27)', 'QB'),
    ('V05', RP, "new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map", "new Set(['Tent', 'RoadStone_N', 'RoadStone_W', 'RoadStone_E'].map", 'без RoadStone_S', 'QB'),
    ('V06', RP, "new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map", "new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_E'].map", 'без RoadStone_W', 'QB'),
    ('V07', RP, "new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map", "new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W'].map", 'без RoadStone_E', 'QB'),
    ('V08', RP, "  for (const b of p.buildings) if (b.tribe === from) setBuildingTribe(b, to);", "  for (const b of p.buildings) if (b.tribe === from) b.tribe = to;", 'transferTribe: палатка не 10 (W35)', 'QB'),
    ('V09', RP, "  for (const b of p.buildings) { setBuildingTribe(b, to); if", "  for (const b of p.buildings) { b.tribe = to; if", 'changeOwner: палатка не 10 (W37)', 'QB'),
    # ================= app
    ('A01', SH, "actions.push({ type: 'command', command: c, pipe: true }); st.prov = { ...st.prov, input:", "actions.push({ type: 'command', command: c }); st.prov = { ...st.prov, input:", 'патруль мимо «трубы» (W39)', 'QA'),
    ('A02', SH, "for (const c of hit?.orders?.(st.prov, e.x, e.y) ?? []) actions.push({ type: 'command', command: c, pipe: true }); }", "for (const c of hit?.orders?.(st.prov, e.x, e.y) ?? []) actions.push({ type: 'command', command: c }); }", 'приказы мимо «трубы»', 'QA'),
    ('A03', SE, SE_PIPE, SE_PIPE.replace("if (a.pipe) this.pipe", "if (!a.pipe) this.pipe"), 'pipe ↔ панель', 'QA'),
    ('A04', SE, SE_PIPE, SE_PIPE.replace("this.pipe.push(...cs);", "{}"), 'приказ «трубы» потерян', 'QA'),
    ('A05', SE, SE_PIPE, SE_PIPE.replace("if (a.pipe) this.pipe", "if (false) this.pipe"), 'всё — сразу ядру', 'QA'),
    ('A06', SE, "        this.pipe = []; // этап 39: Escape до кадра", "        // этап 39: Escape до кадра", 'Escape не выбрасывает', 'QA'),
    ('A07', SE, SE_DUE, SE_DUE.replace("if (due && this.pipe.length)", "if (this.pipe.length)"), '«труба» в любом такте', 'QA'),
    ('A08', SE, SE_DUE, SE_DUE.replace("if (due && this.pipe.length)", "if (!due && this.pipe.length)"), 'due ↔ не due', 'QA'),
    ('A09', SE, SE_DUE, SE_DUE.replace(" this.pipe = []; }", " }"), 'не очищать после кадра', 'QA'),
    ('A10', SE, SE_DUE, SE_DUE.replace("for (const c of this.pipe) this.game.runner.send(c);", ""), 'не отдавать ядру', 'QA'),
    ('A11', SE, SE_DUE, SE_DUE.replace("this.pipe.length)", "this.pipe.length > 1)"), 'граница > 1', 'QA'),
    ('A12', SE, "...soundActions(r.actions, this.game?.state ?? null),", "...soundActions(r.actions),", 'состояние не передано в soundActions (W41)', 'QA'),
    ('A13', SO, "    else if (t === 'leaveBuilding') for (let k = 0; k < leaveAllSelects(state, a.command); k++) out.push({ kind: 'select' });\n", "", 'tkhg без звуков (X30)', 'QA'),
    ('A14', SO, "for (let k = 0; k < leaveAllSelects(state, a.command); k++)", "for (let k = 0; k <= leaveAllSelects(state, a.command); k++)", 'tkhg: звуков + 1', 'QA'),
    ('A15', SO, SND, SND.replace("? 2 : 1", "? 1 : 1"), 'живому 1 звук (W40)', 'QA'),
    ('A16', SO, SND, SND.replace("? 2 : 1", "? 2 : 0"), 'мёртвому 0 (V29)', 'QA'),
    ('A17', SO, SND, SND.replace("? 2 : 1", "? 2 : 2"), 'умирающему 2 (X29)', 'QA'),
    ('A18', SO, SND, SND.replace("m.cur[0] > 0 && ", ""), 'tkhg: hp не смотрит', 'QA'),
    ('A19', SO, SND, SND.replace(" && m.doing !== DOING_DYING", ""), 'tkhg: умирающий — живой', 'QA'),
    ('A20', SO, SND, SND.replace(" && m.doing !== DOING_GHOST", ""), 'tkhg: призрак — живой', 'QA'),
    ('A21', SO, SND, SND.replace("if (m) n +=", "n +="), 'tkhg: неизвестный номер (падение?)', 'QA'),
    ('A22', SO, SND_BY, SND_BY.replace("[g.leader, ...g.members]", "[g.leader]"), 'tkhg: подчинённые не в счёт', 'QA'),
    ('A23', SO, SND_BY, SND_BY.replace("...l.groups.flatMap(g => [g.leader, ...g.members]), ", ""), 'tkhg: только одиночки', 'QA'),
    ('A24', SO, "  if (!p || !b) return 0;", "  if (!p || !b) return 1;", 'tkhg: нет постройки — 1', 'QA'),
    ('A25', SO, "const DOING_DYING = 2, DOING_GHOST = 10;", "const DOING_DYING = 3, DOING_GHOST = 10;", 'DOING_DYING 3', 'QA'),
]
