#!/usr/bin/env python3
"""Этап 39, реализатор В: сплошной проход мутациями по строкам поведения коммитов В в port/src (пункты 12, 16).

  python3 -I stages/39-province-enter/src/mutate_c.py <worktree> [id…]   # в ОТДЕЛЬНОМ worktree (общий не трогаем)

Каждая мутация: подмена строки (должна встречаться ровно раз) → `npx vitest run <тесты> --maxWorkers=2` → возврат файла.
Сначала быстрый набор (юнит feedback-39c), если он зелёный — полный (все feedback-39c*, economy-buildings, feedback-34b).
Итог — таблица в stdout и work/39-province-enter/c/mut/result.json (вход для out/mutations-c.md)."""
import json, subprocess, sys, time
from pathlib import Path

E, MV, FR, ST, BL, EF, SH, SE = ('src/combat/enter.ts', 'src/combat/move.ts', 'src/combat/frame.ts', 'src/core/step.ts',
                                 'src/economy/buildings.ts', 'src/economy/frame.ts', 'src/app/shell.ts', 'src/app/session.ts')
UNIT = ['tests/feedback-39c.test.ts']
PIPE = ['tests/feedback-39c-pipe.test.ts']
FULL = ['tests/feedback-39c.test.ts', 'tests/feedback-39c-oracle.test.ts', 'tests/feedback-39c-pipe.test.ts',
        'tests/feedback-39c-states.test.ts', 'tests/economy-buildings.test.ts', 'tests/feedback-34b.test.ts']
# id, файл, было, стало, что (быстрый набор; None — сразу полный)
M = [
    # combat/enter.ts — emuModeAll: шов мест
    ('E01', E, "const addMan = ctx?.addMan ? (b: Building, m: Man) => ctx.addMan!(s, prov, b, m) : null;", "const addMan = null;", 'шов мест не взят', UNIT),
    ('E02', E, "    emuMode(c, m, leader, addMan);", "    emuMode(c, m, leader, null);", 'места не переданы emuMode', UNIT),
    # раб
    ('E03', E, "const SLAVE = 25;", "const SLAVE = 24;", 'каста раба 25 → 24', UNIT),
    ('E04', E, "  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;", "  if (m.caste !== SLAVE) m.unkB1 = NO_LOAD_SHAPE;", '=== → !==', UNIT),
    ('E05', E, "const NO_LOAD_SHAPE = 0;", "const NO_LOAD_SHAPE = 1;", 'картинка 0 → 1', UNIT),
    ('E06', E, "  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;\n", "", 'удалить сброс картинки', UNIT),
    # carryToDest
    ('E07', E, "  if (!inMen(c.g, mv.destX, mv.destY) || !waveMap(", "  if (!waveMap(", 'без проверки ромба', UNIT),
    ('E08', E, "|| !waveMap(c.g, cellOf(m), cellOf({ x: mv.destX, y: mv.destY }))) return false;", ") return false;", 'без проверки пути', UNIT),
    ('E09', E, "  m.x = mv.destX; m.y = mv.destY;\n  m.unkF8", "  m.unkF8", 'не переносить x, y', UNIT),
    ('E10', E, "  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);\n  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX",
     "  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX", 'без подклетки', UNIT),
    ('E11', E, "  m.unkF8 = (m.unkF8 & F8_HIGH) | subcellBits(m.x, m.y);\n  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX",
     "  m.unkF8 = m.unkF8 | subcellBits(m.x, m.y);\n  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX", 'старые младшие биты не стёрты', UNIT),
    ('E12', E, "  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX", "  m.unk100 = 0;\n  mv.rsFromX", 'без +0xfc 3', UNIT),
    ('E13', E, "  m.voidPosReason = VOID_PLACED; m.unk100 = 0;\n  mv.rsFromX", "  m.voidPosReason = VOID_PLACED;\n  mv.rsFromX", 'без +0x100 := 0', UNIT),
    ('E14', E, "  mv.rsFromX = mv.destX; mv.rsFromY = mv.destY;\n  return true;", "  return true;", 'без rsFrom', UNIT),
    ('E15', E, "  mv.rsFromX = mv.destX; mv.rsFromY = mv.destY;\n  return true;", "  mv.rsFromX = mv.destX; mv.rsFromY = mv.destY;\n  return false;", 'перенос → false', UNIT),
    # emuMode: mode 0 / 3
    ('E16', E, "    if (rt.mode === MODE.move && rt.status < STATUS.walkBld) carryToDest(c, m);", "    if (rt.mode === MODE.move && rt.status <= STATUS.walkBld) carryToDest(c, m);", 'mode 0: < → <=', UNIT),
    ('E17', E, "    if (rt.mode === MODE.move && rt.status < STATUS.walkBld) carryToDest(c, m);", "", 'mode 0: удалить перенос', UNIT),
    ('E18', E, "if (rt.mode === MODE.pickUp && rt.status < STATUS.walkBld && carryToDest(c, m)) {", "if (rt.mode === MODE.move && rt.status < STATUS.walkBld && carryToDest(c, m)) {", 'mode 3 → mode 0', UNIT),
    ('E19', E, "if (rt.mode === MODE.pickUp && rt.status < STATUS.walkBld && carryToDest(c, m)) {", "if (rt.mode === MODE.pickUp && rt.status <= STATUS.walkBld && carryToDest(c, m)) {", 'mode 3: < → <=', UNIT),
    ('E20', E, "if (rt.mode === MODE.pickUp && rt.status < STATUS.walkBld && carryToDest(c, m)) {", "if (rt.mode === MODE.pickUp && rt.status < STATUS.walkBld) {", 'mode 3: без переноса', UNIT),
    ('E21', E, "      const o = manAt(c.g, mv.destX, mv.destY);", "      const o = manAt(c.g, m.x + 1, m.y);", 'предмет не в клетке цели', UNIT),
    ('E22', E, "o.caste === CASTE_MITEM && o.mitem?.item &&", "o.caste !== CASTE_MITEM && o.mitem?.item &&", 'каста предмета ===→!==', UNIT),
    ('E23', E, "const CASTE_MITEM = 5,", "const CASTE_MITEM = 4,", 'каста предмета 5 → 4', UNIT),
    ('E24', E, "o.caste === CASTE_MITEM && o.mitem?.item && m.caste", "o.caste === CASTE_MITEM && m.caste", 'без проверки «есть предмет»', UNIT),
    ('E25', E, "m.caste !== CASTE_LAMA && m.caste !== CASTE_JAGUAR", "m.caste !== CASTE_JAGUAR", 'без ламы', UNIT),
    ('E26', E, "m.caste !== CASTE_LAMA && m.caste !== CASTE_JAGUAR", "m.caste !== CASTE_LAMA", 'без ягуара', UNIT),
    ('E27', E, "CASTE_LAMA = 28,", "CASTE_LAMA = 29,", 'лама 28 → 29', UNIT),
    ('E28', E, "CASTE_JAGUAR = 2;", "CASTE_JAGUAR = 3;", 'ягуар 2 → 3', UNIT),
    ('E29', E, "        && isFighter(fighterFor(c, m)) && takeItem", "        && takeItem", 'без «боец»', UNIT),
    ('E30', E, "&& takeItem(c, m, o.mitem.item)) {", "&& (takeItem(c, m, o.mitem.item) || true)) {", 'результат FUN_080a8120 не учтён', UNIT),
    ('E31', E, "        c.emit?.({ type: 'itemPicked', province: c.province, man: m.index, item: o.mitem.item.type, obj: o.index });\n", "", 'без события itemPicked', UNIT),
    ('E32', E, "        o.mitem.item = null;\n", "", 'предмет у cMitemObj не снят', UNIT),
    ('E33', E, "        o.doing = DOING_GHOST; removeFromGrid(c.g, o);", "        removeFromGrid(c.g, o);", 'без Man_Vaporize (doing 10)', UNIT),
    ('E34', E, "        o.doing = DOING_GHOST; removeFromGrid(c.g, o);", "        o.doing = DOING_GHOST;", 'предмет не снят с матрицы', None),
    ('E42', E, "  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;\n  if (!c || !m.combat) return;", "  if (!c || !m.combat) return;\n  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;", 'картинка раба — только с картой и живым состоянием (X31, W17)', UNIT),
    # emuMode: вход
    ('E35', E, "      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, addMan);\n    }\n    if (leader",
     "      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, null);\n    }\n    if (leader", 'командир/одиночка: места не переданы', UNIT),
    ('E36', E, "      const b = c.building(leader.building);\n      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, addMan);",
     "      const b = c.building(leader.building);\n      if (b && waveMapBuilding(c.g, cellOf(m), b)) enterEmu(c, m, b, null);", 'подчинённый: места не переданы', UNIT),
    ('E37', E, "  if (addMan) { if (!addMan(b, m)) return; }", "  if (addMan) { if (addMan(b, m)) return; }", 'AddMan: отказ ↔ вход', UNIT),
    ('E38', E, "  if (addMan) { if (!addMan(b, m)) return; }", "  if (addMan) { addMan(b, m); }", 'AddMan: отказ не учтён', UNIT),
    ('E39', E, "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n  m.building = b.index;\n}",
     "  m.building = b.index;\n}", 'без экономики: не в списке людей', UNIT),
    ('E40', E, "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n  m.building = b.index;\n}",
     "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); }\n  m.building = b.index;\n}", 'без экономики: menInside не +1', UNIT),
    ('E41', E, "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n  m.building = b.index;\n}",
     "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n}", 'не вошёл (+0xe9)', UNIT),
    # combat/move.ts, frame.ts
    ('M01', MV, "  if (c.addMan) { if (!c.addMan(b, m)) return false; }", "  if (c.addMan) { if (c.addMan(b, m)) return false; }", 'кадр: отказ ↔ вход', UNIT),
    ('M02', MV, "  if (c.addMan) { if (!c.addMan(b, m)) return false; }", "  if (c.addMan) { c.addMan(b, m); }", 'кадр: отказ не учтён', UNIT),
    ('M03', MV, "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n  removeFromGrid(c.g, m);",
     "  removeFromGrid(c.g, m);", 'кадр без экономики: не в списке людей', UNIT),
    ('M04', MV, "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }\n  removeFromGrid(c.g, m);",
     "  else if (!b.workers.includes(m.index)) { b.workers.push(m.index); }\n  removeFromGrid(c.g, m);", 'кадр без экономики: menInside не +1', UNIT),
    ('M05', MV, "  m.building = b.index;\n  return true;\n}", "  m.building = b.index;\n  return false;\n}", 'кадр: вход → false (GoToWork вошедшему)', UNIT),
    ('M06', MV, "      else if (!enterBuilding(c, m, b)) goToWork(c, m);", "      else enterBuilding(c, m, b);", 'без Man_GoToWork', UNIT),
    ('M07', MV, "      else if (!enterBuilding(c, m, b)) goToWork(c, m);", "      else if (enterBuilding(c, m, b)) goToWork(c, m);", 'GoToWork вошедшему', UNIT),
    ('F01', FR, ", addMan: ctx.addMan ? (b, m) => ctx.addMan!(s, province, b, m) : undefined };", " };", 'кадр боя: шов мест не взят', UNIT),
    # core/step.ts
    ('S01', ST, "    addMan: mods.economy.addMan ? (st, p, b, m) => mods.economy.addMan!(st, p, b, m, ctx) : undefined, // этап 39: vslot7 при выходе\n", "", 'ядро: шов мест не передан', UNIT),
    # economy/buildings.ts
    ('B01', BL, "const TENT_ROOM = 500,", "const TENT_ROOM = 499,", 'палатка 500 → 499', ['tests/feedback-39c.test.ts', 'tests/economy-buildings.test.ts']),
    ('B02', BL, "ROADSTONE_ROOM = 50000;", "ROADSTONE_ROOM = 49999;", 'камень 50000 → 49999', ['tests/feedback-39c.test.ts', 'tests/economy-buildings.test.ts']),
    ('B03', BL, "Tent: { kind: 'plain', roomFixed: TENT_ROOM },", "Tent: { kind: 'plain' },", 'палатка без мест', UNIT),
    ('B04', BL, "RoadStone_N: { kind: 'plain', roomFixed: ROADSTONE_ROOM },", "RoadStone_N: { kind: 'plain' },", 'RoadStone_N без мест', UNIT),
    ('B05', BL, "RoadStone_S: { kind: 'plain', roomFixed: ROADSTONE_ROOM },", "RoadStone_S: { kind: 'plain' },", 'RoadStone_S без мест', UNIT),
    ('B06', BL, "RoadStone_W: { kind: 'plain', roomFixed: ROADSTONE_ROOM },", "RoadStone_W: { kind: 'plain' },", 'RoadStone_W без мест', UNIT),
    ('B07', BL, "RoadStone_E: { kind: 'plain', roomFixed: ROADSTONE_ROOM },", "RoadStone_E: { kind: 'plain' },", 'RoadStone_E без мест', UNIT),
    ('B08', BL, "specOf(type).roomFixed ?? val(", "(0, val)(", 'roomOf без roomFixed', UNIT),
    ('B09', BL, "specOf(type).roomFixed ?? val(", "specOf(type).roomFixed || val(", '?? → ||', UNIT),
    # economy/frame.ts
    ('X01', EF, "if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", "if (m.caste !== C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", 'раб ===→!==', UNIT),
    ('X02', EF, "if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", "if (m.caste === C.Slave && alive(m)) m.work!.cmd = null;", 'без «команда есть»', UNIT),
    ('X03', EF, "if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", "if (m.caste === C.Slave && m.work?.cmd) m.work.cmd = null;", 'без «живой»', UNIT),
    ('X04', EF, "if (m.caste === C.Slave && m.work?.cmd && alive(m)) m.work.cmd = null;", "if (false) m.work!.cmd = null;", 'удалить сброс', None),
    # app/shell.ts, session.ts
    ('A01', SH, "actions.push({ type: 'command', command: c, pipe: true }); st.prov = { ...st.prov, input:", "actions.push({ type: 'command', command: c }); st.prov = { ...st.prov, input:", 'патруль мимо «трубы» (W39)', PIPE),
    ('A02', SH, "for (const c of hit?.orders?.(st.prov, e.x, e.y) ?? []) actions.push({ type: 'command', command: c, pipe: true }); }",
     "for (const c of hit?.orders?.(st.prov, e.x, e.y) ?? []) actions.push({ type: 'command', command: c }); }", 'приказы мимо «трубы»', PIPE),
    ('A03', SE, "if (a.pipe) this.pipe.push(...cs);", "if (!a.pipe) this.pipe.push(...cs);", 'pipe ↔ панель', PIPE),
    ('A04', SE, "if (a.pipe) this.pipe.push(...cs);", "if (a.pipe) {}", 'приказ «трубы» потерян', PIPE),
    ('A05', SE, "if (a.pipe) this.pipe.push(...cs);", "if (false) this.pipe.push(...cs);", 'всё — сразу ядру', PIPE),
    ('A06', SE, "        this.pipe = []; // этап 39: Escape до кадра", "        // этап 39: Escape до кадра", 'Escape не выбрасывает', PIPE),
    ('A07', SE, "if (due && this.pipe.length) {", "if (this.pipe.length) {", 'в любом такте', PIPE),
    ('A08', SE, "if (due && this.pipe.length) {", "if (!due && this.pipe.length) {", 'due ↔ не due', PIPE),
    ('A09', SE, "for (const c of this.pipe) this.game.runner.send(c); this.pipe = []; }", "for (const c of this.pipe) this.game.runner.send(c); }", 'не очищать после кадра', PIPE),
    ('A10', SE, "for (const c of this.pipe) this.game.runner.send(c); this.pipe = []; }", "this.pipe = []; }", 'не отдавать ядру', PIPE),
    ('A11', SE, "if (due && this.pipe.length) {", "if (due && this.pipe.length > 1) {", 'граница: > 1', PIPE),
]


def vitest(wt, tests):
    r = subprocess.run(['npx', 'vitest', 'run', *tests, '--maxWorkers=2'], cwd=wt, capture_output=True, text=True, timeout=3600)
    out = r.stdout + r.stderr
    fails = [l.strip() for l in out.splitlines() if l.strip().startswith('×')]
    return r.returncode != 0, fails


def main():
    wt = Path(sys.argv[1]) / 'port'
    only = set(sys.argv[2:])
    res = []
    for mid, f, a, b, what, quick in M:
        if only and mid not in only:
            continue
        p = wt / f
        s = p.read_text()
        n = s.count(a)
        if n != 1:
            res.append(dict(id=mid, file=f, what=what, result=f'НЕ НАЙДЕНО ({n})'))
            print(mid, 'НЕ НАЙДЕНО', n, flush=True)
            continue
        line = s[:s.index(a)].count('\n') + 1
        p.write_text(s.replace(a, b))
        t0 = time.time()
        try:
            red, fails, used = False, [], quick or FULL
            if quick:
                red, fails = vitest(wt, quick)
            if not red:
                used = FULL
                red, fails = vitest(wt, FULL)
        finally:
            p.write_text(s)
        res.append(dict(id=mid, file=f, line=line, what=what, result='красная' if red else 'ЗЕЛЁНАЯ', tests=used, fails=fails[:3], sec=round(time.time() - t0)))
        print(mid, f'{f}:{line}', what, '→', res[-1]['result'], fails[:1], flush=True)
    out = Path.home() / 'workspace/theocracy/work/39-province-enter/c/mut'
    out.mkdir(parents=True, exist_ok=True)
    name = 'result.json' if not only else f'result-{"-".join(sorted(only))}.json'
    (out / name).write_text(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
