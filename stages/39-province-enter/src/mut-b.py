#!/usr/bin/env python3
"""Этап 39, реализатор Б: сплошной проход мутациями по строкам поведения своих коммитов в port/src.

  python3 -I stages/39-province-enter/src/mut-b.py <каталог port ОТДЕЛЬНОГО worktree> [номер…]

Каждая мутация — замена ровно одного вхождения строки в файле → `npx vitest run <тесты> --maxWorkers=2 --bail=1` → возврат файла
(сверка содержимого). Итог — строка на мутацию (killed / SURVIVED / error) и work/39-province-enter/b/mut-b.jsonl.
Мутировать только в отдельном worktree (общий — у реализаторов А и В)."""
import json, subprocess, sys, time
from pathlib import Path

T_B = ['tests/feedback-39b.test.ts']
T_37 = ['tests/feedback-39b.test.ts', 'tests/feedback-37.test.ts']

# (№, файл, было, стало, тесты, что)
M = [
    # realm/province.ts — FUN_081b0680
    ('B01', 'src/realm/province.ts', "const NEUTRAL_BLD_TRIBE = 10;", "const NEUTRAL_BLD_TRIBE = 9;", T_B, 'племя 10 → 9'),
    ('B02', 'src/realm/province.ts', "new Set(['Tent', 'RoadStone_N',", "new Set(['RoadStone_N',", T_B, 'без Tent'),
    ('B03', 'src/realm/province.ts', "'RoadStone_N', 'RoadStone_S',", "'RoadStone_S',", T_B, 'без RoadStone_N'),
    ('B04', 'src/realm/province.ts', "'RoadStone_S', 'RoadStone_W',", "'RoadStone_W',", T_B, 'без RoadStone_S'),
    ('B05', 'src/realm/province.ts', "'RoadStone_W', 'RoadStone_E']", "'RoadStone_E']", T_B, 'без RoadStone_W'),
    ('B06', 'src/realm/province.ts', "'RoadStone_W', 'RoadStone_E']", "'RoadStone_W']", T_B, 'без RoadStone_E'),
    ('B07', 'src/realm/province.ts', "ALWAYS_NEUTRAL.has(b.type) ? NEUTRAL_BLD_TRIBE : tribe", "!ALWAYS_NEUTRAL.has(b.type) ? NEUTRAL_BLD_TRIBE : tribe", T_B, 'условие наоборот'),
    ('B08', 'src/realm/province.ts', "  src.groups = []; src.singles = [];\n  for (const b of p.buildings) if (b.tribe === from) setBuildingTribe(b, to);",
     "  src.groups = []; src.singles = [];\n  for (const b of p.buildings) if (b.tribe === from) b.tribe = to;", T_B, 'transferTribe: мимо setBuildingTribe'),
    ('B09', 'src/realm/province.ts', "  src.groups = []; src.singles = [];\n  for (const b of p.buildings) if (b.tribe === from) setBuildingTribe(b, to);",
     "  src.groups = []; src.singles = [];\n  for (const b of p.buildings) if (b.tribe !== from) setBuildingTribe(b, to);", T_B, 'transferTribe: === → !=='),
    ('B10', 'src/realm/province.ts', "  src.groups = []; src.singles = [];\n  for (const b of p.buildings) if (b.tribe === from) setBuildingTribe(b, to);",
     "  src.groups = []; src.singles = [];", T_B, 'transferTribe: постройки не переводятся'),
    ('B11', 'src/realm/province.ts', "for (const b of p.buildings) { setBuildingTribe(b, to); if (to === SPAIN)", "for (const b of p.buildings) { b.tribe = to; if (to === SPAIN)", T_B, 'changeOwner: мимо setBuildingTribe'),
    ('B12', 'src/realm/province.ts', "for (const b of p.buildings) { setBuildingTribe(b, to); if (to === SPAIN)", "for (const b of p.buildings) { if (to === SPAIN)", T_B, 'changeOwner: постройки не переводятся'),
    # economy/work.ts think — cMan_Slave::vslot61
    ('B13', 'src/economy/work.ts', "if (m.caste === C.Slave && w.cmd && !m.workBuilding) {", "if (m.caste !== C.Slave && w.cmd && !m.workBuilding) {", T_B, 'не раб'),
    ('B14', 'src/economy/work.ts', "if (m.caste === C.Slave && w.cmd && !m.workBuilding) {", "if (m.caste === C.Slave && !m.workBuilding) {", T_B, 'без «есть команда»'),
    ('B15', 'src/economy/work.ts', "if (m.caste === C.Slave && w.cmd && !m.workBuilding) {", "if (m.caste === C.Slave && w.cmd && m.workBuilding) {", T_B, 'место работы наоборот'),
    ('B16', 'src/economy/work.ts', "{ w.cmd = null; w.goal = null; m.unkB1 = SHAPE[RES_NONE]; }", "{ w.goal = null; m.unkB1 = SHAPE[RES_NONE]; }", T_B, 'команда не сброшена'),
    ('B17', 'src/economy/work.ts', "{ w.cmd = null; w.goal = null; m.unkB1 = SHAPE[RES_NONE]; }", "{ w.cmd = null; m.unkB1 = SHAPE[RES_NONE]; }", T_B, 'цель не сброшена'),
    ('B18', 'src/economy/work.ts', "{ w.cmd = null; w.goal = null; m.unkB1 = SHAPE[RES_NONE]; }", "{ w.cmd = null; w.goal = null; }", T_B, 'картинка не сброшена'),
    ('B19', 'src/economy/work.ts', "{ w.cmd = null; w.goal = null; m.unkB1 = SHAPE[RES_NONE]; }", "{ w.cmd = null; w.goal = null; m.unkB1 = SHAPE[0]; }", T_B, 'картинка ресурса 0, не «нет»'),
    # combat/squad.ts unassignWork
    ('B20', 'src/combat/squad.ts', "  if (!m.workBuilding) return;\n", "", T_B, 'без проверки места работы (W19)'),
    ('B21', 'src/combat/squad.ts', "if (b && b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;", "if (b && b.assignedMen[m.caste] >= 0) b.assignedMen[m.caste]--;", T_B, '> 0 → >= 0'),
    ('B22', 'src/combat/squad.ts', "if (b && b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;", "", T_B, 'назначенных не −1'),
    ('B23', 'src/combat/squad.ts', "  m.workBuilding = 0;\n  if (m.caste === SLAVE)", "  if (m.caste === SLAVE)", T_B, 'место работы не 0'),
    ('B24', 'src/combat/squad.ts', "if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;", "if (m.caste !== SLAVE) m.unkB1 = NO_LOAD_SHAPE;", T_B, 'не раб'),
    ('B25', 'src/combat/squad.ts', "const NO_LOAD_SHAPE = 0;", "const NO_LOAD_SHAPE = 1;", T_B, 'картинка 0 → 1'),
    ('B26', 'src/combat/squad.ts', "const SLAVE = 25;", "const SLAVE = 24;", T_B, 'каста 25 → 24'),
    # combat/orders.ts manMove — FUN_081c0fb0
    ('B27', 'src/combat/orders.ts', "      if (mc) unassignWork(mc, man);\n", "", T_37, '«идти» не снимает с работы'),
    ('B28', 'src/combat/orders.ts', "      if (mc) unassignWork(mc, man);\n", "      if (!mc) unassignWork(mc!, man);\n", T_37, 'условие наоборот'),
    # combat/requests.ts boxedIn — FUN_08153360
    ('B29', 'src/combat/requests.ts', "    if (freeCell(g, n.x, n.y)) return false;", "    if (!freeCell(g, n.x, n.y)) return false;", T_37, 'свободен наоборот'),
    ('B30', 'src/combat/requests.ts', "  for (let d = 0; d < NDIR; d++) {\n    const n = step(m.x, m.y, d);\n    if (freeCell", "  for (let d = 0; d < NDIR - 1; d++) {\n    const n = step(m.x, m.y, d);\n    if (freeCell", T_37, '7 соседей'),
    ('B31', 'src/combat/requests.ts', "  for (let d = 0; d < NDIR; d++) {\n    const n = step(m.x, m.y, d);\n    if (freeCell", "  for (let d = 1; d < NDIR; d++) {\n    const n = step(m.x, m.y, d);\n    if (freeCell", T_37, 'без соседа 0'),
    ('B32', 'src/combat/requests.ts', "    if (freeCell(g, n.x, n.y)) return false;\n  }\n  return true;", "    if (freeCell(g, n.x, n.y)) return false;\n  }\n  return false;", T_37, 'никогда не зажат'),
    ('B33', 'src/combat/requests.ts', "if (check && boxedIn(g, m)) {", "if (!check && boxedIn(g, m)) {", T_37, 'check наоборот'),
    # app/sound.ts — tkhg
    ('B34', 'src/app/sound.ts', "else if (t === 'leaveBuilding') for", "else if (t === 'leaveBuildingX') for", T_B, 'ветка tkhg не срабатывает'),
    ('B35', 'src/app/sound.ts', "for (let k = 0; k < leaveAllSelects(state, a.command); k++)", "for (let k = 0; k <= leaveAllSelects(state, a.command); k++)", T_B, '< → <='),
    ('B36', 'src/app/sound.ts', "  if (!p || !b) return 0;", "  if (!p || !b) return 1;", T_B, 'нет постройки — 1'),
    ('B37', 'src/app/sound.ts', "n += m.cur[0] > 0 &&", "n += m.cur[0] >= 0 &&", T_B, 'hp > 0 → >= 0'),
    ('B38', 'src/app/sound.ts', " && m.doing !== DOING_DYING && ", " && ", T_B, 'без «умирает»'),
    ('B39', 'src/app/sound.ts', " && m.doing !== DOING_GHOST ? 2 : 1;", " ? 2 : 1;", T_B, 'без «призрак»'),
    ('B40', 'src/app/sound.ts', "DOING_GHOST ? 2 : 1;", "DOING_GHOST ? 2 : 0;", T_B, 'мёртвому 0'),
    ('B41', 'src/app/sound.ts', "DOING_GHOST ? 2 : 1;", "DOING_GHOST ? 1 : 1;", T_B, 'живому 1 (W40)'),
    ('B42', 'src/app/sound.ts', "const DOING_DYING = 2, DOING_GHOST = 10;", "const DOING_DYING = 3, DOING_GHOST = 10;", T_B, 'умирает 2 → 3'),
    ('B43', 'src/app/sound.ts', "const DOING_DYING = 2, DOING_GHOST = 10;", "const DOING_DYING = 2, DOING_GHOST = 11;", T_B, 'призрак 10 → 11'),
    # app/session.ts — состояние партии для счёта звуков
    ('B44', 'src/app/session.ts', "...soundActions(r.actions, this.game?.state ?? null),", "...soundActions(r.actions),", T_B, 'состояние не передано (W41)'),
]


def main():
    port = Path(sys.argv[1]).resolve()
    only = set(sys.argv[2:])
    out = Path.home() / 'workspace/theocracy/work/39-province-enter/b/mut-b.jsonl'
    out.parent.mkdir(parents=True, exist_ok=True)
    res = []
    for no, f, old, new, tests, what in M:
        if only and no not in only:
            continue
        if (Path.home() / 'workspace/theocracy/sprints/STOP').exists():
            sys.exit('STOP')
        p = port / f
        src = p.read_text()
        if src.count(old) != 1:
            r = {'no': no, 'file': f, 'what': what, 'result': f'error: вхождений {src.count(old)}'}
        else:
            p.write_text(src.replace(old, new))
            t0 = time.time()
            try:
                pr = subprocess.run(['npx', 'vitest', 'run', *tests, '--maxWorkers=2', '--bail=1'], cwd=port, capture_output=True, text=True, timeout=1500)
                failed = [l.strip() for l in pr.stdout.splitlines() if l.strip().startswith('×')]
                ok = pr.returncode == 0
                r = {'no': no, 'file': f, 'what': what, 'result': 'SURVIVED' if ok else 'killed', 'tests': failed[:4], 'sec': round(time.time() - t0)}
            finally:
                p.write_text(src)
            assert p.read_text() == src
        res.append(r)
        print(json.dumps(r, ensure_ascii=False), flush=True)
    with open(out, 'a') as fo:
        for r in res:
            fo.write(json.dumps(r, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()
