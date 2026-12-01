#!/usr/bin/env python3
"""Этап 39, реализатор А: сплошной проход мутациями по правкам поведения части А в port/src.

  python3 -I stages/39-province-enter/src/mutate_a.py <корень worktree> [номер…] [--check]

Запускать во ВРЕМЕННОМ worktree (git worktree add --detach /tmp/…/wt39a HEAD; node_modules — ссылкой): каждая мутация —
точная замена одной уникальной строки (подстроки) в файле, прогон `npx vitest run <тесты> --maxWorkers=2`, возврат файла.
--check — только проверить, что каждая заменяемая подстрока встречается ровно один раз. Итог — JSON в stdout построчно и
таблица в конце (номер, файл:строка, мутация, итог). EQ — эквивалентность доказана (тест не нужен), причина — в списке.
"""
import json, subprocess, sys
from pathlib import Path

A = ['tests/feedback-39a.test.ts', 'tests/feedback-39a-branches.test.ts', 'tests/feedback-39a-reach.test.ts', 'tests/feedback-39a-states.test.ts']
X = A + ['tests/combat-lightning.test.ts', 'tests/magic-cast.test.ts', 'tests/economy-place.test.ts']
R = A + ['tests/combat-route.test.ts', 'tests/combat-walk-exact.test.ts', 'tests/combat-move.test.ts']
S37 = A + ['tests/feedback-37.test.ts']
EI = 'src/economy/index.ts'
PM, ST, WK, PL, EN, OR, TO, RT = ('src/core/placemen.ts', 'src/core/step.ts', 'src/economy/work.ts', 'src/economy/place.ts',
                                  'src/combat/enter.ts', 'src/combat/orders.ts', 'src/combat/tactics-ops.ts', 'src/combat/route.ts')
EQ = 'EQ'
# (номер, файл, было, стало, тесты или (EQ, причина))
M = [
    # ---- core/placemen.ts — placeVoidMen (FUN_081ca040)
    ('P01', PM, 'const full = !!hooks?.takeWorker;', 'const full = false;', A),
    ('P02', PM, '  if (full) fireAway(save, province, skip);', '  // MUT', A),
    ('P03', PM, 'evictFromBuildings(p, full ? () => false : working, skip);', 'evictFromBuildings(p, working, skip);', A),
    ('P04', PM, '  if (!full) p.men.forEach((l, tribe) => {', '  if (true) p.men.forEach((l, tribe) => {', A),
    ('P05', PM, 'if (alive(m) && m.building === 0 && m.x !== VOID && inDiamond(m.x, m.y)) occupy(m.x, m.y); };',
     'if (alive(m) && m.x !== VOID && inDiamond(m.x, m.y)) occupy(m.x, m.y); };', A),
    ('P06', PM, 'if (alive(m) && m.building === 0 && m.x !== VOID && inDiamond(m.x, m.y)) occupy(m.x, m.y); };',
     'if (m.building === 0 && m.x !== VOID && inDiamond(m.x, m.y)) occupy(m.x, m.y); };', A),
    ('P07', PM, 'if (alive(m) && m.building === 0 && m.x !== VOID && inDiamond(m.x, m.y)) occupy(m.x, m.y); };',
     'if (alive(m) && m.building === 0 && inDiamond(m.x, m.y)) occupy(m.x, m.y); };',
     (EQ, 'x = 0xffff вне ромба (inDiamond: x < 3W ≤ 3·0x1000) — условие уже ложно')),
    ('P08', PM, '    const f = search(b.x * MAN_X + (~ly & 1), ly * MAN_X);', '    const f = search(b.x * MAN_X + (ly & 1), ly * MAN_X);', A),
    ('P09', PM, '    const ly = b.y + (b.h >> 1);\n    const f = search(', '    const ly = b.y;\n    const f = search(', A),
    ('P10', PM, '    const b = bld.get(m.unk100);\n    if (!b) return;', '    const b = bld.get(m.unk100);\n    if (!b || !alive(m)) return;', A),
    ('P10b', PM, 'if (fromBuilding(x) && alive(x)) { placeFromBuilding(x); onMap(x); }', 'if (fromBuilding(x)) { placeFromBuilding(x); onMap(x); }', A + ['tests/placemen.test.ts', 'tests/feedback-35b-place.test.ts']),
    ('P11', PM, '    if (fromBuilding(m)) { placeFromBuilding(m); onMap(m); return; }', '    if (fromBuilding(m)) { placeFromBuilding(m); return; }', A),
    ('P12', PM, '...list.singles.filter(m => !full || !working(m))]', '...list.singles.filter(m => !working(m))]', A + ['tests/placemen.test.ts']),
    ('P13', PM, '        } else if (m.x !== VOID || fromBuilding(m)) {', '        } else if (m.x !== VOID) {', A),
    ('P14', PM, '        if (!full) for (const x of list.groups', '        if (true) for (const x of list.groups', A),
    ('P15', PM, '  if (!full) return res;', '  if (false) return res;', A + ['tests/placemen.test.ts']),
    ('P16', PM, '    if (!alive(g.leader)) continue;\n    for (const m of g.members) placeInferior',
     '    for (const m of g.members) placeInferior',
     (EQ, 'у мёртвого командира подчинённых нет: FUN_080974d0 при смерти выводит их из отряда (leaveSquad); в .tsg отряд мёртвого не пишется')),
    ('P17', PM, 'for (const slaves of [false, true])', 'for (const slaves of [true, false])', A),
    ('P18', PM, '    if ((m.caste === SLAVE) !== slaves || !m.workBuilding) continue;', '    if ((m.caste === SLAVE) !== slaves) continue;',
     (EQ, 'workBuilding 0/undefined → bld.get(0) нет (хэндлы ≥ 1) → следующая строка continue')),
    ('P19', PM, '    if (!b) continue; // постройки работы в провинции нет (снесена) — vslot 0xf0 = 0', '    // MUT', A),
    ('P20', PM, '      placeFromBuilding(m); // FUN_081ce810\n    }\n    onMap(m); // Man_PlaceOnMap', '    }\n    onMap(m); // Man_PlaceOnMap', A),
    ('P21', PM, 'm.voidPosReason = REASON_FROM_BUILDING; m.unk100 = b.index; m.x = VOID; m.y = VOID; // +0xfc = 2',
     'm.voidPosReason = REASON_FROM_BUILDING; m.unk100 = 0; m.x = VOID; m.y = VOID; // +0xfc = 2', A),
    ('P22', PM, '    }\n    onMap(m); // Man_PlaceOnMap\n  }', '    }\n  }', A),
    ('P23', PM, '    if (!b || m.building !== 0 || m.doing === DOING_GHOST', '    if (!b || m.doing === DOING_GHOST', A),
    ('P24', PM, '    if (!b || m.building !== 0 || m.doing === DOING_GHOST', '    if (!b || m.building !== 0', A),
    ('P25', PM, '    m.building = b.index;\n  };', '  };', A),
    ('P26', PM, 'if (g.leader.workBuilding && g.leader.building === 0) enter(', 'if (g.leader.workBuilding) enter(',
     (EQ, 'enter() сам выходит при m.building ≠ 0 (P23)')),
    ('P27', PM, 'for (const g of l.groups) if (g.leader.building) for (const m of g.members)', 'for (const g of l.groups) for (const m of g.members)',
     (EQ, 'building = 0 → bld.get(0) нет → enter() выходит на !b')),
    ('P28', PM, '  function placeInferior(m: Man, leader: Man): void {\n    if (!alive(m)) return;', '  function placeInferior(m: Man, leader: Man): void {', A),
    ('P29', PM, 'const fp = hooks?.formPos ? hooks.formPos(m) : { x: leader.x, y: leader.y };', 'const fp = hooks?.formPos ? hooks.formPos(m) : { x: 0, y: 0 };', A),
    ('P30', PM, '    if (!inDiamond(m.x, m.y) || !free(m.x, m.y)) {', '    if (!free(m.x, m.y)) {',
     (EQ, 'free() вне ромба ложно: тип клетки — mapByte → null вне карты → standable = false')),
    ('P31', PM, '      if (f) put(m, f); else res.notFound++; // «PlaceInferior', '      if (f) put(m, f); // «PlaceInferior',
     (EQ, 'счётчик PlaceResult: step.ts его не читает (правила не меняются), читают только тесты расстановки')),
    ('P32', PM, '{ x: m.x, y: m.y }, free) : true;', '{ x: m.x, y: m.y }, free) : false;', A),
    ('P33', PM, '      const f = search(leader.x, leader.y);', '      const f = search(m.x, m.y);', A),
    ('P34', PM, '    res.placed++;\n    onMap(m);\n  }', '    onMap(m);\n  }', (EQ, 'счётчик PlaceResult (см. P31)')),
    ('P35', PM, '    if (!l || skip?.(tribe)) return;\n    for (const m of l.singles) {', '    if (!l) return;\n    for (const m of l.singles) {', A),
    ('P36', PM, '      if (!m.workBuilding || here.has(m.workBuilding)) continue;', '      if (here.has(m.workBuilding ?? 0)) continue;',
     (EQ, 'workBuilding 0 → find(index 0) нет (хэндлы ≥ 1) → continue')),
    ('P37', PM, '      if (b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;', '      b.assignedMen[m.caste]--;', A),
    ('P38', PM, '      m.workBuilding = 0;\n    }\n  });', '    }\n  });', A),
    ('P39', PM, '      if (!b) continue; // постройки нет — vslot 0xf0 = 0, работник ставится как все', '      if (!b) { m.workBuilding = 0; continue; }', A),
    # ---- core/step.ts — швы
    ('S01', ST, 'const hooks: EnterHooks | undefined = eco.takeWorker ? {', 'const hooks: EnterHooks | undefined = false ? {', A),
    ('S02', ST, "          addMan: eco.addMan ? (b, m) => eco.addMan!(s, c.province, b, m, ctx) : undefined,", '          addMan: undefined,', A),
    ('S03', ST, '          formPos: ops ? m => ops.formPos(m) : undefined,', '          formPos: undefined,', A),
    ('S04', ST, '          menReach: ops?.menReach ? (a, b, f) => ops.menReach!(a, b, f) : undefined,', '          menReach: undefined,', A),
    # ---- economy/index.ts — связки швов в обоих вариантах сборки (original / withPeople — реестр registry.ts)
    ('X01', EI, 'placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan };', 'placeBuildings: placeBuildingsOnEnter, addMan: enterAddMan };', A),
    ('X02', EI, 'placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan };', 'placeBuildings: placeBuildingsOnEnter, takeWorker };', A),
    ('X03', EI, 'placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan,\n', 'placeBuildings: placeBuildingsOnEnter, addMan: enterAddMan,\n', A),
    ('X04', EI, 'placeBuildings: placeBuildingsOnEnter, takeWorker, addMan: enterAddMan,\n', 'placeBuildings: placeBuildingsOnEnter, takeWorker,\n', A),
    ('X05', EI, '(_s, _p, b, m, ctx) => addMan(b, m, ctx);', '(_s, _p, _b, _m, _ctx) => false;', A),
    # ---- economy/work.ts — AddMan, Building_CanTakeWorker, FUN_081b7c40
    ('E01', WK, '  if (!(b.menInside < roomOf(b.type, ctx.params))) return false;', '  if (!(b.menInside <= roomOf(b.type, ctx.params))) return false;', A),
    ('E02', WK, '  if (!b.workers.includes(m.index)) b.workers.push(m.index);\n  b.menInside++;', '  b.workers.push(m.index);\n  b.menInside++;',
     (EQ, 'в проходах работника нет в списке людей постройки — выселены все (шаг 1 FUN_081ca040)')),
    ('E03', WK, '  if (!b.workers.includes(m.index)) b.workers.push(m.index);\n  b.menInside++;', '  if (!b.workers.includes(m.index)) b.workers.push(m.index);', A),
    ('E04', WK, '  const enter = () => { if (!addMan(b, m, ctx)) return false; m.building = b.index; return true; };',
     '  const enter = () => { if (!addMan(b, m, ctx)) return false; return true; };', A),
    ('E05', WK, '  if (m.caste !== C.Slave) return b.menInside + 1 < room && enter(); // FUN_081b78e0',
     '  if (m.caste !== C.Slave) return b.menInside + 1 <= room && enter(); // FUN_081b78e0', A),
    ('E06', WK, '  if (m.caste !== C.Slave) return b.menInside + 1 < room && enter(); // FUN_081b78e0',
     '  if (m.caste !== C.Slave) return b.menInside + 1 < room; // FUN_081b78e0', A),
    ('E07', WK, 'const base = n + (b.underConstruction ? b.assignedMen[C.Builder] : 0) + (master !== C.none ? b.assignedMen[master] : 0);\n  const q = Math.min(',
     'const base = n + 0 + (master !== C.none ? b.assignedMen[master] : 0);\n  const q = Math.min(', A),
    ('E08', WK, 'const base = n + (b.underConstruction ? b.assignedMen[C.Builder] : 0) + (master !== C.none ? b.assignedMen[master] : 0);\n  const q = Math.min(',
     'const base = n + (b.underConstruction ? b.assignedMen[C.Builder] : 0) + 0;\n  const q = Math.min(', A),
    ('E09', WK, 'const q = Math.min(Math.trunc((base * transportPercent(b, ctx)) / PERCENT), n);',
     'const q = Math.trunc((base * transportPercent(b, ctx)) / PERCENT);',
     (EQ, 'q входит только в q + inside < n: при ⌊…⌋ ≥ n и q = n, и q = ⌊…⌋ дают «нет» (inside ≥ 0)')),
    ('E10', WK, 'const q = Math.min(Math.trunc((base * transportPercent(b, ctx)) / PERCENT), n);',
     'const q = Math.min(Math.round((base * transportPercent(b, ctx)) / PERCENT), n);', A),
    ('E11', WK, '  if (b.menInside + 1 < room) {\n    const all', '  if (b.menInside + 1 <= room) {\n    const all', A),
    ('E12', WK, 'const inside = b.workers.filter(i => all.get(i)?.caste === C.Slave).length;', 'const inside = b.workers.length;', A),
    ('E13', WK, '    if (q + inside < n && enter()) return true;', '    if (q + inside <= n && enter()) return true;', A),
    ('E14', WK, '    w.cursor = w.cursor + 1 > MAX_CURSOR ? 0 : w.cursor + 1;', '    w.cursor = w.cursor + 1 > MAX_CURSOR - 1 ? 0 : w.cursor + 1;', A),
    ('E15', WK, '  for (let k = 0; k <= CARRY_TRIES; k++) {', '  for (let k = 0; k < CARRY_TRIES; k++) {', A),
    ('E16', WK, '      if (consumes(b, r) && b.stock[r] === 0) {', '      if (consumes(b, r)) {', A),
    ('E17', WK, '{ if (w.sources[r]) ok = carrierOnRoute(', '{ ok = carrierOnRoute(', A),
    ('E18', WK, '      else if (produces(b, r) && w.store) ok', '      else if (produces(b, r)) ok', A),
    ('E19', WK, '    } else if (b.needLeft[r] !== 0 && b.stock[r] === 0 && w.sources[r]) ok', '    } else if (b.stock[r] === 0 && w.sources[r]) ok', A),
    ('E20', WK, '    } else if (b.needLeft[r] !== 0 && b.stock[r] === 0 && w.sources[r]) ok', '    } else if (b.needLeft[r] !== 0 && w.sources[r]) ok', A),
    ('E21', WK, '    if (ok) return true;\n  }\n  enter();', '  }\n  enter();', A),
    ('E22', WK, '    if (ok) return true;\n  }\n  enter();', '    if (ok) return true;\n  }\n  // MUT', A),
    ('E23', WK, '    if (cells.inMen(c.x, c.y) && cells.free(c.x, c.y)) { at = c; break; }', '    if (cells.free(c.x, c.y)) { at = c; break; }',
     (EQ, 'настоящая free() (placemen cellTools) вне ромба ложна (тип клетки null) — inMen лишь повторяет её')),
    ('E24', WK, '    if (cells.inMen(c.x, c.y) && cells.free(c.x, c.y)) { at = c; break; }', '    if (cells.inMen(c.x, c.y) && cells.free(c.x, c.y)) { at = c; }', A),
    ('E25', WK, '  mixLeaveOrder(order, ctx.rng);\n  const tb', '  const tb', A),
    ('E26', WK, '  if (!at || !tb) return false;', '  if (!at) return false;',
     (EQ, 'цель — источник/склад из findNearestSources по постройкам этой же провинции: buildingByIndex её находит')),
    ('E27', WK, '  if (!route || route.length < MIN_ROUTE) return false;', '  if (!route || route.length < MIN_ROUTE - 1) return false;', A),
    ('E28', WK, 'k = rndScaled(ctx.rng, route.length - 1); i < k; i++)', 'k = rndScaled(ctx.rng, route.length); i < k; i++)', A),
    ('E29', WK, 'i < k; i++) { const d = DIRS[c.y & 1][route[i]];', 'i < k; i++) { const d = DIRS[0][route[i]];', A),
    ('E30', WK, '  const f = cells.search(ctr.x, ctr.y);\n  if (!f) return false;', '  const f = cells.search(ctr.x, ctr.y) ?? ctr;', A),
    ('E31', WK, 'm.x = f.x; m.y = f.y; m.voidPosReason = VOID_PLACED; m.unk100 = 0;', 'm.x = f.x; m.y = f.y; m.unk100 = 0;', A),
    ('E32', WK, 'm.x = f.x; m.y = f.y; m.voidPosReason = VOID_PLACED; m.unk100 = 0;', 'm.x = f.x; m.y = f.y; m.voidPosReason = VOID_PLACED;', A),
    ('E33', WK, '  m.unkF8 = (m.unkF8 & F8_HIGH) | ((sub[1] << SUB_SHIFT) | sub[0]);\n  const stage', '  const stage', A),
    ('E34', WK, 'const stage = rndScaled(ctx.rng, STAGES) !== 0 ? 1 : 0;', 'const stage = rndScaled(ctx.rng, STAGES) !== 0 ? 0 : 1;', A),
    ('E35', WK, '  w.goal = null; w.leave = false;\n  m.unkB1', '  m.unkB1',
     (EQ, 'resetWork при входе удаляет m.work до расстановки — workOf() отдаёт goal = null, leave = false')),
    ('E36', WK, '  m.unkB1 = SHAPE[stage ? res2 : res1];', '  m.unkB1 = SHAPE[res1];', A),
    # ---- economy/place.ts — места выхода
    ('L01', PL, "'Armourer', 'Blacksmith', 'Goldsmith1', 'Quarry', 'RoadStone_E', 'Tent', 'Store1', 'Farm1',",
     "'Armourer', 'Blacksmith', 'Goldsmith1', 'Quarry', 'RoadStone_E', 'Tent', 'Farm1', 'Store1',", A),
    ('L02', PL, "? BUILDING_TYPES.indexOf('RoadStone_E') : type);", '? type : type);', A),
    ('L03', PL, '  const rng = rngInit(), out = new Map<number, readonly number[]>();', '  const rng = rngInit(1), out = new Map<number, readonly number[]>();', A),
    ('L04', PL, '  if (staticOrders) return staticOrders;\n', '', (EQ, 'чистая функция: пересчёт даёт тот же результат (свой ГСЧ с зерна)')),
    ('L05', PL, 'return (o[k] ??= [...(initialLeaveOrders().get(k) ?? leavePositions(type).map((_, i) => i))]);',
     'return (o[k] ??= (initialLeaveOrders().get(k) as number[] ?? leavePositions(type).map((_, i) => i)));', A),
    ('L06', PL, 'return (o[k] ??= [...(initialLeaveOrders().get(k) ?? leavePositions(type).map((_, i) => i))]);',
     'return (o[k] ??= leavePositions(type).map((_, i) => i));', A),
    ('L07', PL, '    mixLeaveOrder(order, rng);\n    out.set(type, order);', '    out.set(type, order);', A),
    # ---- combat/enter.ts — выход: снятие с матрицы и ReplaceToSmallMap FUN_081c98d0
    ('R01', EN, '    if (g) removeFromGrid(g, m); // ChangeToEmuMode', '    // MUT', X),
    ('R02', EN, '    if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);', '    if (g) replaceToSmallMap(g, m, c);', X),
    ('R03', EN, '    if (g && m.x !== NO_POS) replaceToSmallMap(g, m, c);', '    // MUT', X),
    ('R04', EN, '  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST) || m.building !== 0) return;',
     '  if (!(m.doing !== DOING_2 && m.doing !== DOING_GHOST) || m.building !== 0) return;', X),
    ('R05', EN, '  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST) || m.building !== 0) return;',
     '  if (!(m.cur[0] > 0 && m.doing !== DOING_GHOST) || m.building !== 0) return;', X),
    ('R06', EN, '  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST) || m.building !== 0) return;',
     '  if (!(m.cur[0] > 0 && m.doing !== DOING_2) || m.building !== 0) return;', X),
    ('R07', EN, '  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST) || m.building !== 0) return;',
     '  if (!(m.cur[0] > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST)) return;', X),
    ('R08', EN, 'const rw = g.W - 2 * SMALL_X, rh', 'const rw = g.W - SMALL_X, rh', X),
    ('R09', EN, ', rh = g.H - 2 * SMALL_Y;', ', rh = g.H - SMALL_Y;', X),
    ('R10', EN, 'const inRect = (q: Cell) => q.x >= SMALL_X && q.y', 'const inRect = (q: Cell) => q.x > SMALL_X && q.y', X),
    ('R11', EN, '&& q.y >= SMALL_Y && q.x < SMALL_X + rw', '&& q.y > SMALL_Y && q.x < SMALL_X + rw', X),
    ('R12', EN, '&& q.x < SMALL_X + rw && q.y < SMALL_Y + rh;', '&& q.x <= SMALL_X + rw && q.y < SMALL_Y + rh;', X),
    ('R13', EN, '&& q.x < SMALL_X + rw && q.y < SMALL_Y + rh;', '&& q.x < SMALL_X + rw && q.y <= SMALL_Y + rh;', X),
    ('R14', EN, '  if (at.x > SMALL_X - 1 && at.y', '  if (at.x > SMALL_X && at.y', X),
    ('R15', EN, ' && at.y > SMALL_Y - 1 && at.x', ' && at.y > SMALL_Y && at.x', X),
    ('R16', EN, ' && at.x < g.W - SMALL_X && at.y', ' && at.x <= g.W - SMALL_X && at.y', X),
    ('R17', EN, ' && at.y < g.H - SMALL_Y) return;', ' && at.y <= g.H - SMALL_Y) return;', X),
    ('R18', EN, '    if (!inRect(q)) return false;\n    const ctr', '    const ctr', X),
    ('R19', EN, '    if (freeCell(g, ctr.x, ctr.y)) return true;\n    for (let d', '    for (let d', X),
    ('R20', EN, '    for (let d = 0; d < 8; d++) { const n = step(ctr.x, ctr.y, d); if (freeCell(g, n.x, n.y)) return true; }', '', X),
    ('R21', EN, '    for (let d = 0; d < 8; d++) { const n = step(ctr.x, ctr.y, d);', '    for (let d = 0; d < 7; d++) { const n = step(ctr.x, ctr.y, d);', X),
    ('R22', EN, '    if (c) kill(c, m); else m.cur[0] = 0; // Man_Die', '    if (c) kill(c, m); // Man_Die', X),
    ('R23', EN, '    if (c) kill(c, m); else m.cur[0] = 0; // Man_Die', '    m.cur[0] = 0; // Man_Die', X),
    ('R24', EN, '    if (c) kill(c, m); else m.cur[0] = 0; // Man_Die\n    return;', '    if (c) kill(c, m); else m.cur[0] = 0; // Man_Die', X),
    ('R25', EN, '  m.x = ctr.x; m.y = ctr.y;\n  m.unkF8', '  m.unkF8', X),
    ('R26', EN, '  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);\n  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  if (m.combat)', '  m.unkF8 = subcellBits(m.x, m.y);\n  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  if (m.combat)', X),
    ('R27', EN, '  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);\n  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  if (m.combat)', '  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  if (m.combat)', X),
    ('R28', EN, '  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  if (m.combat)', '  m.unk100 = 0;\n  if (m.combat)', X),
    ('R29', EN, '  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  if (m.combat)', '  m.voidPosReason = VOID_PLACED;\n  if (m.combat)', X),
    ('R30', EN, '  if (m.combat) { m.combat.mv.rsFromX = ctr.x; m.combat.mv.rsFromY = ctr.y; }', '', X),
    ('R31', EN, '  let st: Cell | null = ok(from.x, from.y) ? from : null;', '  let st: Cell | null = from;', X),
    ('R32', EN, '  for (let r = 1; !st && r < RING_LIMIT; r++) {', '  for (let r = 2; !st && r < RING_LIMIT; r++) {', X),
    ('R33', EN, '    let q = { x: from.x - r, y: from.y };', '    let q = { x: from.x + r, y: from.y };', X),
    ('R34', EN, 'for (let i = 0; i < 2 * r && !st; i++) { if (ok(q.x, q.y)) st = q;', 'for (let i = 0; i < r && !st; i++) { if (ok(q.x, q.y)) st = q;', X),
    ('R35', EN, "const RING_SIDES = [1, 3, 5, 7];", "const RING_SIDES = [7, 5, 3, 1];", X),
    ('R36', EN, '  if (!st) return from;\n  const dist', '  const dist',
     (EQ, 'RING_LIMIT = 256 колец: на карте провинции (≤ 0x100 клеток) годная клетка находится всегда, если она есть вообще')),
    ('R37', EN, 'const cost = (q: Cell) => { if (!ok(q.x, q.y)) return -1; return', 'const cost = (q: Cell) => { return', X),
    ('R38', EN, '          if (w < 0 || !(nd < w)) continue;', '          if (w < 0 || !(nd <= w)) continue;', X),
    ('R39', EN, '          if (w < 0 || !(nd < w)) continue;', '          if (!(nd < w)) continue;',
     (EQ, 'барьер — цена −1, а nd = уровень + 1 или + 2 ≥ 1: nd < −1 ложно — continue и без проверки w < 0')),
    ('R40', EN, '          dist.set(mapIndex(g, n.x, n.y), nd);\n          (into', '          (into', X),
    ('R41', EN, '      const q = cur.pop()!;', '      const q = cur.shift()!;', X),
    ('R42', EN, 'for (const [dirs, add, into] of [[ODD_DIRS, 1, p1], [EVEN_DIRS, 2, p2]] as const)', 'for (const [dirs, add, into] of [[ODD_DIRS, 2, p2], [EVEN_DIRS, 1, p1]] as const)', X),
    ('R43', EN, "const ODD_DIRS = [7, 5, 3, 1], EVEN_DIRS = [6, 4, 2, 0];", "const ODD_DIRS = [1, 3, 5, 7], EVEN_DIRS = [0, 2, 4, 6];", X),
    ('R44', EN, '    for (let k = 0; k < 2; k++) { cur = p1; p1 = p2; p2 = []; level++; if (cur.length) break; }',
     '    for (let k = 0; k < 1; k++) { cur = p1; p1 = p2; p2 = []; level++; if (cur.length) break; }', X),
    ('R45', EN, '  }\n  return st;\n}\nconst FREE_COST', '  }\n  return from;\n}\nconst FREE_COST',
     (EQ, 'волна обошла все проходимые клетки, годной нет → и st, и from вне рамки (st — на кольцах у from, from вне рамки, иначе ReplaceToSmallMap не зовёт поиск) → Man_Die в обоих случаях')),
    # ---- combat/orders.ts — выход без места
    ('O01', OR, '  const from = m.x !== NO_POS || !b ? { x: m.x, y: m.y }', '  const from = m.x !== NO_POS ? { x: m.x, y: m.y }', A),
    ('O02', OR, '{ x: b.x * MAN_X + (~ly & 1), y: ly * MAN_X };', '{ x: b.x * MAN_X + (ly & 1), y: ly * MAN_X };', A),
    ('O03', OR, '  const ly = b ? b.y + (b.h >> 1) : 0;', '  const ly = b ? b.y : 0;', A),
    ('O04', OR, '  const from = m.x !== NO_POS || !b ? { x: m.x, y: m.y }', '  const from = true ? { x: m.x, y: m.y }', S37),
    # ---- combat/tactics-ops.ts, route.ts — пути со своей матрицей
    ('T01', TO, '      return p ? p.slice().reverse().map(d => (d ^ 4) & 7) : null; // число: путь хранится от цели (dir ^ 4), читать с конца\n    },\n    menReach',
     '      return p ? p.slice().map(d => (d ^ 4) & 7) : null;\n    },\n    menReach', A),
    ('T02', TO, '      return p ? p.slice().reverse().map(d => (d ^ 4) & 7) : null; // число: путь хранится от цели (dir ^ 4), читать с конца\n    },\n    menReach',
     '      return p ? p.slice().reverse().map(d => d & 7) : null;\n    },\n    menReach', A),
    ('T03', TO, '      const p = waveMapBuilding(g, from, b);', '      const p = waveMap(g, from, { x: b.x, y: b.y });', A),
    ('T04', TO, 'waveWindow(g, from, to, free) !== null, // FUN_0814fd20', 'waveWindow(g, from, to) !== null, // FUN_0814fd20', A),
    ('T05', TO, 'waveWindow(g, from, to, free) !== null, // FUN_0814fd20', 'waveWindow(g, to, from, free) !== null, // FUN_0814fd20',
     (EQ, 'волна по неориентированной 8-связной сетке, цены по направлению; окно ±48 и бюджет — от разности клеток (u, v → −u, −v): путь A→B ⇔ B→A; перебор 3000 случайных матриц у края окна — ни одного различия')),
    ('T06', RT, '    open(i) { return isFree(X[i], Y[i]); },', '    open(i) { return freeCell(g, X[i], Y[i]); },', A),
    ('T07', RT, 'isFree: (x: number, y: number) => boolean = (x, y) => freeCell(g, x, y)):', 'isFree: (x: number, y: number) => boolean = () => true):', R),
    ('T08', RT, '  const { graph, dist, idx } = windowGraph(g, from, isFree);', '  const { graph, dist, idx } = windowGraph(g, from);', A),
    ('T09', RT, '  return windowSearch(g, from, [to], budgetOf(from, to), isFree);', '  return windowSearch(g, from, [to], budgetOf(from, to));', A),
]


def line_of(src, old):
    return src[:src.index(old)].count('\n') + 1


def main():
    root = Path(sys.argv[1]) / 'port'
    want = [a for a in sys.argv[2:] if not a.startswith('--')]
    check = '--check' in sys.argv
    rows = []
    for mid, f, old, new, tests in M:
        if want and mid not in want:
            continue
        p = root / f
        src = p.read_text()
        n = src.count(old)
        if n != 1:
            rows.append((mid, f, '?', f'строка встречается {n} раз', 'ОШИБКА СПИСКА'))
            print(json.dumps(rows[-1], ensure_ascii=False), flush=True)
            continue
        ln = line_of(src, old)
        if isinstance(tests, tuple):
            rows.append((mid, f'{f}:{ln}', old.strip()[:60], new.strip()[:60], f'эквивалентна: {tests[1]}'))
            print(json.dumps(rows[-1], ensure_ascii=False), flush=True)
            continue
        if check:
            continue
        p.write_text(src.replace(old, new, 1))
        try:
            r = subprocess.run(['npx', 'vitest', 'run', *tests, '--maxWorkers=2'], cwd=root, capture_output=True, text=True, timeout=3000)
            out = r.stdout + r.stderr
            fails = [l.strip() for l in out.splitlines() if l.strip().startswith('×')]
            verdict = f'красная ({len(fails)}): {fails[0][2:90] if fails else "ошибка прогона"}' if r.returncode else 'ВЫЖИЛА'
        finally:
            p.write_text(src)
        rows.append((mid, f'{f}:{ln}', old.strip()[:60], new.strip()[:60], verdict))
        print(json.dumps(rows[-1], ensure_ascii=False), flush=True)
    print('ИТОГ', len(rows), 'красных', sum(1 for r in rows if r[4].startswith('красная')),
          'эквивалентных', sum(1 for r in rows if r[4].startswith('эквив')), 'выжили', [r[0] for r in rows if r[4] == 'ВЫЖИЛА'])


if __name__ == '__main__':
    main()
