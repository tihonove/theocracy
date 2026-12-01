"""Список мутаций сплошного прохода реализатора Н (этап 50, п. 13 и 16) по своим правкам port/src.
(id, файл, было, стало, что, быстрый набор). Каждая добавленная строка/условие/аргумент: удалить, инвертировать, подменить, откатить."""

T = 'tests/'
N_TESTS = [T + 'feedback-50-n.test.ts', T + 'feedback-50-n16.test.ts', T + 'feedback-50-n13.test.ts', T + 'feedback-50-states.test.ts']
SETS = {
    'QN': N_TESTS + [T + 'combat-move.test.ts'],
    'FULL': N_TESTS + [T + x + '.test.ts' for x in (
        'feedback-39a', 'feedback-39a-branches', 'feedback-39a-reach', 'feedback-39a-school', 'feedback-39a-states', 'feedback-39b',
        'feedback-39c', 'feedback-39c-oracle', 'feedback-39c-pipe', 'feedback-39c-states', 'placemen', 'economy-buildings', 'economy-place',
        'feedback-37', 'feedback-36b', 'combat-move', 'combat-economy-route', 'feedback-50-k', 'feedback-50-hutwait', 'feedback-50-ranchfull',
        'save', 'economy-panels', 'panels-v2-nm', 'ai-men', 'magic-lab')] + [T + 'feedback-50-mut'],
    'WIDE': [T + 'economy-', T + 'combat-', T + 'feedback-3', T + 'ai-', T + 'realm-', T + 'sound/', T + 'app-', T + 'panels-',
             T + 'playthrough/play-chain', T + 'magic-', T + 'missions-'],
}

WK, FR, MV, CI, ST, SE = 'src/economy/work.ts', 'src/combat/frame.ts', 'src/combat/move.ts', 'src/combat/index.ts', 'src/core/step.ts', 'src/core/seams.ts'
SL, CO, EC, EP = 'src/core/slots.ts', 'src/core/save/codec.ts', 'src/economy/commands.ts', 'src/app/economy-panels.ts'

GATE = "    if (w.frame < w.end && !w.goal && !w.leave && !w.stop && ((m.index + w.frame) & GATE_MASK) !== 0) return;"
STAND = "  if (old <= w.frame || m.doing !== 0 || old !== w.end) w.frame = 0;"
TOUCH = "  const touch = b ? () => enterStep(p, m, b, province, ctx) : undefined;"
ARRIVE_CHK = "    if (!arrive || !b || freeCell(c.g, n.x, n.y) || !inFootprintOf(c.g, b, n.x, n.y)) { dir = x.dir; return true; }"
REM = "if (removeFromSlots(b, m.index) && b.menInside > 0) b.menInside--;"
REM_OLD = "{ const i = b.workers.indexOf(m.index); if (i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; } }"

M = [
    # --- п. 13: ворота cMan::Process (economy/work.ts manFrame, standUp; шов animLength)
    ('N01', WK, GATE, "", 'без ворот (думает каждый кадр — до правки)', 'QN'),
    ('N02', WK, GATE, GATE.replace('& GATE_MASK', '& 1'), 'ворота & 1 вместо & 3', 'QN'),
    ('N03', WK, GATE, GATE.replace(' && !w.goal', ''), 'ворота и у идущего (status ≠ 0xd)', 'QN'),
    ('N04', WK, GATE, GATE.replace(' && !w.leave', ''), '«выйти» не открывает ворота', 'QN'),
    ('N05', WK, GATE, GATE.replace(' && !w.stop', ''), '«стоп» («+») не открывает ворота', 'QN'),
    ('N06', WK, GATE, GATE.replace('w.frame < w.end && ', ''), 'конец анимации стояния не открывает', 'QN'),
    ('N07', WK, GATE, GATE.replace('!== 0) return', '=== 0) return'), 'ворота наоборот', 'QN'),
    ('N08', WK, "    w.frame++;\n    if (w.frame < w.end", "    if (w.frame < w.end", 'кадр стояния не растёт', 'QN'),
    ('N09', WK, "  standUp(m, w, ctx); // FUN_0809bf60(this, 0) в начале логики", "  m.doing = 0;", 'без SetDoing(0) (кадр не сбрасывается)', 'QN'),
    ('N10', WK, STAND, STAND.replace('old <= w.frame || ', ''), 'SetDoing(0): кончилась — не сброс', 'QN'),
    ('N11', WK, STAND, STAND.replace('m.doing !== 0 || ', ''), 'SetDoing(0): после шага — не сброс', 'QN'),
    ('N12', WK, STAND, STAND.replace(' || old !== w.end', ''), 'SetDoing(0): длина сменилась — не сброс', 'QN'),
    ('N13', WK, "  w.end = ctx.animLength?.(m, 0) ?? 1; // число: doing 0 — стоит; нет шва — длина 1",
     "  w.end = 1; // число: doing 0 — стоит; нет шва — длина 1", 'SetDoing(0): длина 1', 'QN'),
    ('N14', WK, "  w.end ??= ctx.animLength?.(m, 0) ?? 1; // число: doing 0 — стоит; нет шва — 1",
     "  w.end ??= 1; // число: doing 0 — стоит; нет шва — 1", 'вход: длина стояния 1', 'QN'),
    ('N15', WK, "{ cmd: null, goal: null, stepAcc: 0, frame: 0, speed: 0, leave: false }",
     "{ cmd: null, goal: null, stepAcc: 0, frame: 8, speed: 0, leave: false }", 'вход: кадр 8 (как до правки, E)', 'QN'),
    ('N16', WK, "  w.stepAcc = STEP_START; w.frame = 0; w.end = E;\n}", "  w.stepAcc = STEP_START; w.frame = 0;\n}", 'шаг: длина не E', 'QN'),
    ('N17', MV, "export const animLength = (m: Man, d: number): number => animOf(m, d)?.n ?? 1;",
     "export const animLength = (m: Man, d: number): number => 1 + 0 * d + 0 * m.index;", 'шов: длина 1', 'QN'),
    ('N18', MV, "export const animLength = (m: Man, d: number): number => animOf(m, d)?.n ?? 1;",
     "export const animLength = (m: Man, d: number): number => animOf(m, 1 - d)?.n ?? 1;", 'шов: не та анимация (ходьбы)', 'QN'),
    ('N19', CI, "stepToward, ordered, animLength, spellBody,", "stepToward, ordered, spellBody,", 'модуль боя не отдаёт шов', 'QN'),
    ('N20', ST, "    animLength: mods.combat.animLength ? (m, d) => mods.combat.animLength!(m, d) : undefined,",
     "    animLength: undefined,", 'ядро не передаёт шов', 'QN'),
    # --- п. 13: путь через кадр (combat/frame.ts stepToward)
    ('N21', FR, "    rt.status = bld ? STATUS.walkBld : STATUS.walk;\n    return wait;\n  }", "    rt.status = bld ? STATUS.walkBld : STATUS.walk;\n  }",
     'status 3 → 2 и шаг в том же кадре (до правки)', 'QN'),
    # --- п. 13: приказ заново, касание — простой
    ('N22', FR, "  if (goal.order || mv.goalKey !== key || rt.mode === MODE.rest) {", "  if (mv.goalKey !== key || rt.mode === MODE.rest) {",
     'приказ: та же цель — путь не заново', 'QN'),
    ('N23', WK, "  if (w.goal) w.order = true; // Man_CmdToBuilding: приказ — путь заново (mode 1 status 3)\n", "", 'vslot52 не приказ', 'QN'),
    ('N24', WK, "  const order = w.order ? { order: true as const } : {};", "  const order = {};", 'приказ не передаётся шву', 'QN'),
    ('N25', WK, "  w.order = false;\n  const touch", "  const touch", 'приказ не гасится (каждый кадр заново)', 'QN'),
    ('N26', WK, "  w.goal = { x: cell.x, y: cell.y }; w.order = true;", "  w.goal = { x: cell.x, y: cell.y };", 'sendToCell не приказ', 'QN'),
    ('N27', WK, "    return; //  выдаст vslot52 в кадр ворот (этап 50, п. 13 ✅ c/walk)",
     "    w.goal = { building: m.workBuilding ?? 0 };\n    return;", 'касание цели — сразу обратно (до правки)', 'QN'),
    ('N28', WK, "    if (b.assignedMen[C.Slave] <= q && sendCarrier(p, b, m)) { w.leave = false; return; }",
     "    if (b.assignedMen[C.Slave] <= q && sendCarrier(p, b, m)) { w.leave = false; w.goal = { building: w.cmd!.target }; return; }",
     'DispatchCarriersFor — сразу к цели (до правки)', 'QN'),
    # --- п. 13: TryStep в след цели (StepArrive)
    ('N29', WK, TOUCH, "  const touch = undefined;", 'шов без arrive (касание как шаг)', 'QN'),
    ('N30', WK, "  if (dir === STEP_WAIT) return;\n  if (dir < 0)", "  if (dir < -2) return;\n  if (dir < 0)", 'после касания / ожидания — ещё и шаг', 'QN'),
    ('N31', FR, ARRIVE_CHK, ARRIVE_CHK.replace('freeCell(c.g, n.x, n.y) || ', ''), 'свободная клетка следа — тоже касание', 'QN'),
    ('N32', FR, ARRIVE_CHK, "    if (true) { dir = x.dir; return true; }", 'arrive не зовётся', 'QN'),
    ('N33', FR, "    if (arrive()) return true;", "    if (arrive()) return false;", 'вошёл — TryStep 0', 'QN'),
    ('N34', FR, "    goToWork(c, x); mv.goalKey = key;\n    return false;", "    mv.goalKey = key;\n    return false;", 'касание без Man_GoToWork', 'QN'),
    ('N35', FR, "    goToWork(c, x); mv.goalKey = key;\n    return false;", "    goToWork(c, x);\n    return false;", 'ключ цели стёрт (ведёт бой)', 'QN'),
    ('N36', FR, "    goToWork(c, x); mv.goalKey = key;\n    return false;", "    goToWork(c, x); mv.goalKey = key;\n    return true;", 'касание — не упор', 'QN'),
    ('N37', ST, "(st, p, m, g, a) => mods.combat.stepToward!(st, p, m, g, ctx, a)", "(st, p, m, g) => mods.combat.stepToward!(st, p, m, g, ctx)",
     'ядро не передаёт arrive', 'QN'),
    ('N38', WK, "  m.doing = DOING_WALK; w.stepAcc = STEP_START; w.frame = 0; w.end = E;\n  return true;", "  return true;",
     'вход без шага (анимация не доигрывает)', 'QN'),
    ('N39', WK, "  w.speed = speedOf(m, province, ctx); // Man_UpdateSpeed в начале WalkToTarget — по клетке до входа\n", "",
     'вход: скорость не считана', 'QN'),
    ('N40', WK, "  if (m.building === 0) return false;\n  m.doing = DOING_WALK;", "  if (m.building === 0) return true;\n  m.doing = DOING_WALK;",
     'касание — «вошёл»', 'QN'),
    ('N41', WK, "{ m.dir = dir; enterStep(p, m, b, province, ctx); return; }", "{ m.dir = dir; arrive(p, m, b, ctx); return; }",
     'жадный шаг: вход без шага', 'QN'),
    # --- п. 13: подклетка при шаге
    ('N42', WK, "  const sub = SUBCELL[(m.x % MX) + (m.y % MROWS) * ROW4];\n  m.unkF8 = (m.unkF8 & F8_HIGH) | ((sub[1] << SUB_SHIFT) | sub[0]);\n  w.stepAcc",
     "  w.stepAcc", 'шаг без подклетки (до правки)', 'QN'),
    ('N43', WK, "  m.unkF8 = (m.unkF8 & F8_HIGH) | ((sub[1] << SUB_SHIFT) | sub[0]);\n  w.stepAcc",
     "  m.unkF8 = (m.unkF8 & F8_HIGH) | ((sub[0] << SUB_SHIFT) | sub[1]);\n  w.stepAcc", 'подклетка: a и b местами', 'QN'),
    # --- п. 16: «+» — Man_CmdStop
    ('N44', WK, "  w.stop = false; // Man_ProcessUserCommand", "  // Man_ProcessUserCommand", '«стоп» не гасится', 'QN'),
    ('N45', WK, "export function stopOrder(m: Man): void { workOf(m).stop = true; }", "export function stopOrder(m: Man): void { workOf(m).stop = false; }",
     'stopOrder ничего', 'QN'),
    ('N46', EC, "    if (c.stop) for (const m of assignedTo(p, b, c.caste)) if (!was.has(m)) stopOrder(m);",
     "    if (false) for (const m of assignedTo(p, b, c.caste)) if (!was.has(m)) stopOrder(m);", 'команда «+» без стоп', 'QN'),
    ('N47', EC, "    if (c.stop) for (const m of assignedTo(p, b, c.caste)) if (!was.has(m)) stopOrder(m);",
     "    if (c.stop) for (const m of assignedTo(p, b, c.caste)) stopOrder(m);", 'стоп и ранее назначенным', 'QN'),
    ('N48', EP, "count: now + 1, stop: true }];", "count: now + 1 }];", 'панель «+» без стоп', 'QN'),
    # --- п. 16: слоты с дырами (core/slots.ts, codec, читатели)
    ('N49', SL, "  if (i >= 0) b.workers[i] = man; else b.workers.push(man);", "  b.workers.push(man);", 'AddMan — в конец (до правки)', 'QN'),
    ('N50', SL, "  b.workers[i] = 0;\n", "  b.workers.splice(i, 1);\n", 'выход — без дыры (до правки)', 'QN'),
    ('N51', SL, "  while (b.workers.length && b.workers[b.workers.length - 1] === 0) b.workers.pop();\n", "", 'хвостовые дыры остаются', 'QN'),
    ('N52', SL, "  const i = man !== 0 ? b.workers.indexOf(man) : -1;", "  const i = b.workers.indexOf(man);", 'удалить «человека 0» — дыру', 'QN'),
    ('N53', SL, "export const insideCountOf = (b: Pick<Building, 'workers'>): number => b.workers.reduce((n, i) => n + (i !== 0 ? 1 : 0), 0);",
     "export const insideCountOf = (b: Pick<Building, 'workers'>): number => b.workers.length;", 'счёт с дырами', 'QN'),
    ('N54', SL, "export const insideOf = (b: Pick<Building, 'workers'>): number[] => b.workers.filter(i => i !== 0);",
     "export const insideOf = (b: Pick<Building, 'workers'>): number[] => [...b.workers];", 'список с дырами', 'QN'),
    ('N55', CO, "  const inside = v ? v.workers.filter(i => i !== 0) : undefined;", "  const inside = v ? v.workers : undefined;", '.tsg: дыры пишутся', 'QN'),
    ('N56', 'src/app/warnings.ts', "  return roomOf(b.type, params) < insideCountOf(b) + sent;", "  return roomOf(b.type, params) < b.workers.length + sent;",
     'warning_manytobld: счёт с дырами', 'QN'),
    ('N57', 'src/app/magic-values.ts', "inside: insideCountOf(b),", "inside: b.workers.length,", 'панель пирамиды: счёт с дырами', 'QN'),
    ('N58', 'src/view/province/bldanim.ts', "  if (C.s6 === V6.scroll) return insideCountOf(b) > 0;", "  if (C.s6 === V6.scroll) return b.workers.length > 0;",
     'анимация свитка: длина (хвост отброшен — экв.?)', 'QN'),
    ('N59', 'src/view/panels/province/bld-common.ts', "export const insideCount = (b: Building): number => insideCountOf(b);",
     "export const insideCount = (b: Building): number => b.workers.length;", 'панель: счёт с дырами', 'QN'),
    ('N60', 'src/sound/buildings.ts', "export const insideCount = (b: Building): number => insideCountOf(b);",
     "export const insideCount = (b: Building): number => b.workers.length;", 'звук: счёт с дырами', 'QN'),
    # места выхода — дыра (каждый вызов: откат к splice)
    ('N61', 'src/combat/orders.ts', "  if (b) { " + REM + " }", "  if (b) " + REM_OLD, 'бой, выход по приказу: без дыры', 'QN'),
    ('N62', 'src/combat/enter.ts', "    if (b) { " + REM + " }", "    if (b) " + REM_OLD, 'выход из провинции, «выйти»: без дыры', 'QN'),
    ('N63', 'src/combat/tactics-ops.ts', "      if (b) { " + REM + " }", "      if (b) " + REM_OLD, 'боевой ИИ: без дыры', 'QN'),
    ('N64', 'src/core/placemen.ts', "    if (b && removeFromSlots(b, m.index) && b.menInside > 0) b.menInside--;", "    if (b && b.workers.indexOf(m.index) >= 0 && (b.workers.splice(b.workers.indexOf(m.index), 1), true) && b.menInside > 0) b.menInside--;",
     'расстановка: выселение без дыры', 'QN'),
    ('N65', 'src/economy/men.ts', "  " + REM + " // FUN_081b4220: слот — дыра (этап 50, п. 16)\n  m.building = 0;",
     "  { const i = b.workers.indexOf(m.index); if (i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; } }\n  m.building = 0;",
     'выход в закрытой провинции: без дыры', 'QN'),
    ('N66', WK, "  " + REM + " // FUN_081b4220: слот — дыра (этап 50, п. 16)\n  const s = SUBCELL",
     "  { const i = b.workers.indexOf(m.index); if (i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; } }\n  const s = SUBCELL",
     'выход в открытой (экономика): без дыры', 'QN'),
    ('N67', 'src/magic/men.ts', "  " + REM, "  { const k = b.workers.indexOf(m.index); if (k >= 0) { b.workers.splice(k, 1); if (b.menInside > 0) b.menInside--; } }",
     'магия (смерть/вынос): без дыры', 'QN'),
    # места входа — в первую дыру (каждый вызов: откат к push)
    ('N68', MV, "  else if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }",
     "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }", 'бой без шва экономики: вход в конец', 'QN'),
    ('N69', 'src/combat/enter.ts', "  else if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }",
     "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }", 'выход из провинции без шва: вход в конец', 'QN'),
    ('N70', 'src/economy/men.ts', "  if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }",
     "  if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }", 'экономика (закрытая): вход в конец', 'QN'),
    ('N71', WK, "  addToSlots(b, m.index); // первый пустой слот", "  b.workers.push(m.index); // первый пустой слот", 'AddMan экономики: в конец', 'QN'),
    ('N72', 'src/ai/men.ts', "  if (inside) { m.building = b.index; addToSlots(b, m.index); b.menInside++; }",
     "  if (inside) { m.building = b.index; b.workers.push(m.index); b.menInside++; }", 'ИИ: вход в конец', 'QN'),
    ('N73', 'src/realm/enter.ts', "    addToSlots(tent, m.index); tent.menInside++;", "    tent.workers.push(m.index); tent.menInside++;",
     'палатка Realm: в конец (новая палатка — экв.?)', 'QN'),
]
