#!/usr/bin/env python3
"""Церемония верховного жреца — съёмка с эталона (кусок В этапа 9). Снято живым сеансом (`repl.py`) 2026-11-14 этими же
шагами; скрипт повторяет их.
  python3 -I stages/9-magic/src/ceremony.py base    # mana/start.tsg (High Moon Pyramid №714) → `man moonpriest 0 1` → Realm → base.tsg
  python3 -I stages/9-magic/src/ceremony.py run     # base.tsg + опыт жреца 1000 (tsgedit.ts) → Load → жрец в пирамиду →
                                                    # панель пирамиды → Ceremony (708,473) дважды → ceremony/result.json
Числа — из памяти: драгоценности cTribe+0x1, hasHighPriest cTribe+0x51[5], isHighPriest cMan_JudasPriest+0x210."""
import json, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mlib import *  # noqa

D = WORK / 'ceremony'


def base():
    put(WORK / 'mana/start.tsg', D / 'in' / 'save00.tsg')
    s = Session('s9-ceremony-base', scen=('menu',), saves=D / 'in')
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        s.live('key F2', 'sleep 1', 'move 180 500', 'sleep 0.3', 'key F1', 'sleep 1')
        b = set(m.men())
        s.console('man moonpriest 0 1', 'created', at=(150, 520))
        pr = sorted(set(m.men()) - b)
        s.to_realm()
        put(s.save(0), D / 'base.tsg')
        (D / 'base.json').write_text(json.dumps(dict(priest=pr), indent=1))
    finally:
        s.quit()


def run():
    pr = json.loads((D / 'base.json').read_text())['priest'][0] if (D / 'base.json').exists() else 285
    r = subprocess.run(['node', '--import', './register.mjs', 'tsgedit.ts', str(D / 'base.tsg'), str(D / 'start.tsg'),
                        json.dumps({'xp': {str(pr): 1000}})], cwd=Path(__file__).resolve().parent, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    s = Session('s9-ceremony', scen=('menu',), saves=D / 'in')
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        s.live('key F2', 'sleep 1', 'move 180 500', 'sleep 0.3', 'key F1', 'sleep 1')
        # жрец — щелчком по фигуре, правый щелчок по пирамиде (точки — по кадру c2 разведки; вид после Load другой, чем при F1 в base)
        s.live('move 400 398', 'sleep 0.3', 'click 400 398', 'sleep 0.5', 'move 650 260', 'sleep 0.3', 'rclick 650 260', 'sleep 12')
        s.live('click 650 260', 'sleep 1')
        gi = m.u32(GAMEINFO_PTR)
        t = m.u32(gi)

        def st():
            p = m.man_ptrs()[pr]
            v = m.man(p)
            return dict(frame=m.frame(), jewel=struct.unpack('<i', m.read(t + 1, 4))[0], hasHigh=m.high_flags(), isHigh=m.is_high(p),
                        man={k: v[k] for k in ('xp', 'hp', 'mhp', 'mst', 'matt', 'mdef', 'magicRes', 'building', 'mode', 'doing', 'caste')})
        res = {'priest': pr, 'before': st()}
        s.live('click 708 473', 'sleep 1.5')
        res['after'] = st()
        s.live('click 708 473', 'sleep 1.5')
        res['second'] = st()
        (D / 'result.json').write_text(json.dumps(res, indent=1))
        log(res)
    finally:
        s.quit()


if __name__ == '__main__':
    stop_check()
    {'base': base, 'run': run}[sys.argv[1]]()
