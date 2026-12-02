"""Заход №2 реализатора К (этап 50, после вердикта №1): враждебный проход по ВСЕМ правкам этапа 50 в port/src в нынешнем виде —
связки и швы (лямбды-прокладки, `?.`, аргументы через шов, значения по умолчанию, заглушечные ветки), повтор мутаций К по
швам (тесты могли пойти другим путём после Н и Т), «проходимость» прокладок (подмена на throw). Запуск:
MUTLIST=mutations_k2 python3 -I stages/50-province-enter-2/src/mutate_k.py . --out=results-k2.jsonl"""

T = 'tests/'
Q = [T + 'feedback-50-', T + 'feedback-39c.test.ts', T + 'combat-move.test.ts', T + 'combat-economy-route.test.ts', T + 'app-slots-race.test.ts']
SETS = {
    'Q2': Q,
    'FULL': Q + [T + x + '.test.ts' for x in (
        'feedback-39a', 'feedback-39a-branches', 'feedback-39a-reach', 'feedback-39a-school', 'feedback-39a-states', 'feedback-39b',
        'feedback-39c-oracle', 'feedback-39c-pipe', 'feedback-39c-states', 'placemen', 'economy-buildings', 'economy-place',
        'economy-commands', 'feedback-37', 'feedback-36b', 'combat-lightning', 'feedback-35b-place', 'dragon-lab', 'ai-men')],
    'WIDE': [T + 'economy-', T + 'combat-', T + 'feedback-3', T + 'ai-', T + 'realm-', T + 'sound/', T + 'app-', T + 'panels-',
             T + 'play-chain', T + 'magic-', T + 'missions-', T + 'b41-'],
}
FR, MV, OR, TO, EN = 'src/combat/frame.ts', 'src/combat/move.ts', 'src/combat/orders.ts', 'src/combat/tactics-ops.ts', 'src/combat/enter.ts'
ST, EI, PL, WK, EC, EP = 'src/core/step.ts', 'src/economy/index.ts', 'src/economy/place.ts', 'src/economy/work.ts', 'src/economy/commands.ts', 'src/app/economy-panels.ts'
SL, CO = 'src/core/slots.ts', 'src/core/save/codec.ts'
THROW = "(() => { throw new Error('мутант: прокладка пройдена'); })()"

W256 = "  const e = leavingCell(st, province, b, m, ctx, (at, d) => ctx.battleOps?.(st, province)?.pushAside?.(at, d));"
F69 = "leavingPos: ctx.leavingPos ? (b, m, push) => ctx.leavingPos!(s, province, b, m, push) : undefined };"
F68 = "addMan: ctx.addMan ? (b, m) => ctx.addMan!(s, province, b, m) : undefined,"
S84 = "    leavingPos: mods.economy.leavingPos ? (st, p, b, m, push) => mods.economy.leavingPos!(st, p, b, m, ctx, push) : undefined,"
E16 = "const leavingPos: NonNullable<EconomyModule['leavingPos']> = (s, p, b, m, ctx, push) => leavingCell(s, p, b, m, ctx, push);"
T137 = "    enterBuilding: (m: Man, b: Building) => enterInFrame(c, m, b),"
T149 = "    pushAside(at: ManCell, dir: number) { const w = manAt(g, at.x, at.y); if (w) pushAside(c, w, dir); },"
T188 = "    buildingAccepts: (b: Building, m: Man) => buildingAccepts(b, m),"
O317 = "  const at = b && c.leavingPos ? c.leavingPos(b, m, (p, d) => { const w = manAt(c.g, p.x, p.y); if (w) pushAside(c, w, d); }) : leaveNear(c, m, b);"
LC_T = "  const t = ctx.terrain?.(province) ?? null;\n  const W = t ? t.w : NO_MAP"
LC_R = "  return leavingPos(st, b.type, b.x, b.y, { x: m.x, y: m.y }, w3, h3, standable, menCells(p, w3), push);"
STB = "    return q.x >= 0 && q.y >= 0 && q.y < H && q.x < W && STANDABLE[flags[W * q.y + q.x + (q.y >> 1)]] !== 0;"
MV191 = "  if (c.addMan) { if (!c.addMan(b, m)) return false; }\n  else if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }\n  removeFromGrid(c.g, m);"
TOUCH = "  const touch = b ? () => enterStep(p, m, b, province, ctx) : undefined;"
SW = "  const dir = ctx.stepToward?.(st, province, m, b ? { building: b.index, ...order } : { ...to, ...order }, touch) ?? moveToward({ x: m.x, y: m.y }, to);"
ARR = "    if (!arrive || !b || freeCell(c.g, n.x, n.y) || !inFootprintOf(c.g, b, n.x, n.y)) { dir = x.dir; return true; }"

M = [
    # --- W38/W44 валидатора (теперь с тестом) и «проходимость» прокладки
    ('V01', WK, W256, "  const e = leavingCell(st, province, b, m, ctx, undefined);", 'W38: выход экономики без толчка', 'Q2'),
    ('V02', WK, W256, W256.replace("ctx.battleOps?.(st, province)?.pushAside?.(at, d)", THROW), 'прокладка толчка экономики — throw (проходима?)', 'Q2'),
    ('V03', WK, "  if (!e) return false; // места нет", "  if (!e) { workOf(m).leave = false; return false; } // места нет", 'W44: нет места — «выйти» снят', 'Q2'),
    ('V04', WK, W256, W256.replace("pushAside?.(at, d)", "pushAside?.(at, (d + 2) & 7)"), 'экономика: направление толчка другое', 'Q2'),
    # --- швы места выхода: moveCtx, ядро, экономика
    ('V05', FR, F69, "leavingPos: ctx.leavingPos ? (b, m, push) => " + THROW + " : undefined };", 'moveCtx.leavingPos — throw (проходима?)', 'Q2'),
    ('V06', FR, F69, "leavingPos: undefined };", 'moveCtx: шов мест выхода не передан', 'Q2'),
    ('V07', FR, F69, F69.replace("ctx.leavingPos!(s, province, b, m, push)", "ctx.leavingPos!(s, province, b, m)"), 'moveCtx: толчок не передан', 'Q2'),
    ('V08', FR, F69, F69.replace("ctx.leavingPos!(s, province, b, m, push)", "ctx.leavingPos!(s, 0, b, m, push)"), 'moveCtx: провинция 0', 'Q2'),
    ('V09', FR, F68, F68.replace("ctx.addMan!(s, province, b, m)", "ctx.addMan!(s, 0, b, m)"), 'moveCtx: AddMan провинция 0', 'Q2'),
    ('V10', FR, F68, "addMan: undefined,", 'moveCtx: шов AddMan не передан', 'Q2'),
    ('V11', ST, S84, "    leavingPos: mods.economy.leavingPos ? (st, p, b, m, push) => " + THROW + " : undefined,", 'ядро: шов мест — throw', 'Q2'),
    ('V12', ST, S84, S84.replace("(st, p, b, m, ctx, push)", "(st, p, b, m, ctx)"), 'ядро: толчок не передан', 'Q2'),
    ('V13', ST, S84, S84.replace("(st, p, b, m, ctx, push)", "(st, 0, b, m, ctx, push)"), 'ядро: провинция 0', 'Q2'),
    ('V14', EI, E16, E16.replace("leavingCell(s, p, b, m, ctx, push)", "leavingCell(s, p, b, m, ctx)"), 'экономика: шов без толчка', 'Q2'),
    ('V15', EI, E16, E16.replace("leavingCell(s, p, b, m, ctx, push)", "null"), 'экономика: шов — «мест нет»', 'Q2'),
    # --- tactics-ops: прокладки ИИ
    ('V16', TO, T137, "    enterBuilding: (m: Man, b: Building) => " + THROW + ",", 'ИИ enterBuilding — throw (проходима?)', 'Q2'),
    ('V17', TO, T137, "    enterBuilding: (m: Man, b: Building) => { m.building = b.index; return true; },", 'ИИ: вход без vslot35', 'Q2'),
    ('V18', TO, T149, "    pushAside() { " + THROW + "; },", 'шов боя pushAside — throw (проходима?)', 'Q2'),
    ('V19', TO, T149, "    pushAside() {},", 'шов боя pushAside пуст', 'Q2'),
    ('V20', TO, T149, T149.replace("pushAside(c, w, dir)", "pushAside(c, w, (dir + 2) & 7)"), 'шов боя: направление другое', 'Q2'),
    ('V21', TO, T188, "    buildingAccepts: (b: Building, m: Man) => true,", 'ИИ: vslot11 всегда да', 'Q2'),
    ('V22', TO, T188, "    buildingAccepts: (b: Building, m: Man) => false,", 'ИИ: vslot11 всегда нет', 'Q2'),
    # --- orders.ts: прокладка толчка у боя
    ('V23', OR, O317, O317.replace("if (w) pushAside(c, w, d);", "if (w) " + THROW + ";"), 'бой: толчок — throw (проходима?)', 'Q2'),
    ('V24', OR, O317, O317.replace("(p, d) => { const w = manAt(c.g, p.x, p.y); if (w) pushAside(c, w, d); }", "undefined"), 'бой: без толчка', 'Q2'),
    ('V25', OR, O317, O317.replace("const w = manAt(c.g, p.x, p.y)", "const w = manAt(c.g, p.y, p.x)"), 'бой: толчок — x, y переставлены', 'Q2'),
    # --- leavingCell: заглушечные ветки и аргументы
    ('V26', WK, LC_T, LC_T.replace("ctx.terrain?.(province) ?? null", "null"), 'leavingCell: без карты («можно встать» везде)', 'Q2'),
    ('V27', WK, LC_R, LC_R.replace("menCells(p, w3)", "new Set<number>()"), 'leavingCell: людей не видит', 'Q2'),
    ('V28', WK, LC_R, LC_R.replace("w3, h3, standable", "h3, w3, standable"), 'leavingCell: w3 ↔ h3', 'Q2'),
    ('V29', WK, STB, STB.replace("q.y < H && q.x < W && ", ""), 'standable: без границ карты', 'Q2'),
    ('V30', WK, LC_T, LC_T.replace("ctx.terrain?.(province)", "ctx.terrain?.(0)"), 'leavingCell: карта провинции 0', 'Q2'),
    # --- вход в кадре: ветка без шва экономики
    ('V31', MV, MV191, MV191.replace("  else if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }\n", ""), 'вход без шва: в список не заносится', 'Q2'),
    ('V32', EN, "  else if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }\n  m.building = b.index;", "  m.building = b.index;", 'emu-вход без шва: в список не заносится', 'Q2'),
    # --- экономика: шов stepToward и касание (Н), повтор через нынешние тесты
    ('V33', WK, TOUCH, "  const touch = b ? () => " + THROW + " : undefined;", 'касание (arrive) — throw (проходима?)', 'Q2'),
    ('V34', WK, SW, SW.replace("{ building: b.index, ...order }", "{ building: b.index }"), 'шов: приказ (order) к постройке не передан', 'Q2'),
    ('V35', WK, SW, SW.replace("{ ...to, ...order }", "{ ...to }"), 'шов: приказ (order) к точке не передан', 'Q2'),
    ('V36', WK, SW, SW.replace("?? moveToward({ x: m.x, y: m.y }, to)", "?? STEP_WAIT"), 'без шва боя: жадный шаг не идёт', 'Q2'),
    ('V37', FR, "  if (goal.order || mv.goalKey !== key", "  if (mv.goalKey !== key", 'stepToward: новый приказ не начинает путь заново', 'Q2'),
    ('V38', FR, ARR, ARR.replace("freeCell(c.g, n.x, n.y) || ", ""), 'касание: свободная клетка — тоже arrive', 'Q2'),
    ('V39', FR, ARR, ARR.replace(" || !inFootprintOf(c.g, b, n.x, n.y)", ""), 'касание: не след — тоже arrive', 'Q2'),
    ('V40', FR, "    goToWork(c, x); mv.goalKey = key;", "    goToWork(c, x);", 'не вошёл: ключ цели стёрт', 'Q2'),
    ('V41', WK, "const workOf = (m: Man): ManWork => (m.work ??= { cmd: null, goal: null, stepAcc: 0, frame: 0, speed: 0, leave: false });",
     "const workOf = (m: Man): ManWork => (m.work ??= { cmd: null, goal: null, stepAcc: 0, frame: 0, speed: 0, leave: true });", 'по умолчанию «выйти»', 'Q2'),
    # --- «+» = стоп (Н): прокладка команды
    ('V42', EC, "    if (c.stop) for (const m of assignedTo(p, b, c.caste)) if (!was.has(m)) stopOrder(m);", "", '«+»: стоп не ставится', 'Q2'),
    ('V43', EC, "    if (c.stop) for (const m of assignedTo(p, b, c.caste)) if (!was.has(m)) stopOrder(m);",
     "    if (c.stop) for (const m of assignedTo(p, b, c.caste)) stopOrder(m);", '«+»: стоп всем назначенным', 'Q2'),
    ('V44', EP, "count: now + 1, stop: true }];", "count: now + 1 }];", 'панель: «+» без стопа', 'Q2'),
    # --- слоты (Н): сохранение и хвост
    ('V45', CO, "  const inside = v ? v.workers.filter(i => i !== 0) : undefined;", "  const inside = v ? v.workers : undefined;", 'сохранение: дыры пишутся', 'Q2'),
    ('V46', SL, "  while (b.workers.length && b.workers[b.workers.length - 1] === 0) b.workers.pop();\n", "", 'слоты: хвост дыр не срезается', 'Q2'),
]
