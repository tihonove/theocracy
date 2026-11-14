#!/usr/bin/env python3
"""Разведка строя: консолью командир (Comm1) и 5 мечников, рамка вокруг всех, кадр панели; поля leader/lead из памяти."""
import json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

out = WORK / 'formation-probe'
out.mkdir(parents=True, exist_ok=True)
s = Session('s8-formation-probe', scen=('menu', 'prophecy', 'province'))
try:
    m = s.mem
    s.console('killtribe 0', at=(400, 300))
    s.live('sleep 2')
    before = set(m.men())
    s.console('man swordsman 0 5', 'created', at=(300, 470))
    s.console('man commander 0 1', 'created', at=(340, 440))
    new = sorted(set(m.men()) - before)
    log('новые', {i: (v['caste'], v['x'], v['y'], v['leader'], v['lead'], v['matt'], v['mdef'], v['mst']) for i, v in m.men(set(new)).items()})
    s.live('move 240 380', 'sleep 0.2', 'down', 'sleep 0.2', 'move 320 450', 'sleep 0.2', 'move 400 500', 'sleep 0.3', 'up', 'sleep 1')
    s.shot('sel-all', park=(400, 590))
    time.sleep(1)
    log('после рамки', {i: (v['leader'], v['lead'], v['matt'], v['mdef'], v['mst']) for i, v in m.men(set(new)).items()})
    (out / 'men.json').write_text(json.dumps(m.men(set(new))))
finally:
    s.quit()
for f in ('sel-all.png', 'game.log'):
    if (s.dir / f).exists():
        put(s.dir / f, out / f)
