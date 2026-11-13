#!/usr/bin/env python3
"""Разведка 3: мечник консолью в виде 1, выбор рамкой, вид 2, приказ в лес, запись по кадрам."""
import json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

out = WORK / 'probe'
s = Session('s8-probe3', scen=('menu', 'prophecy', 'province'))
try:
    m = s.mem
    before = set(m.men())
    log(s.console('man swordsman 0 1', 'created', at=(400, 450)))
    new = sorted(set(m.men()) - before)
    log('новые', new, {k: (v['x'], v['y']) for k, v in m.men(set(new)).items()})
    x, y = 400, 450
    s.live(f'move {x - 40} {y - 60}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {x} {y - 30}', 'sleep 0.2',
           f'move {x + 40} {y + 15}', 'sleep 0.3', 'up', 'sleep 0.5')
    log(s.console('maninfo', 'XP: ', at=(700, 560)))
    s.mark(); s.live('click 186 13', 'wait_log "Set View 2" 5', 'sleep 1.5')
    s.shot('v2sel', park=(700, 590))
    tr = Tracer(m, out / 'probe3-trace.jsonl', idx=set(new))
    s.live('move 385 400', 'sleep 0.2', 'rclick 385 400')
    time.sleep(25)
    fr = tr.stop()
    ks = sorted(fr)
    log('кадров', len(ks), ks[0], ks[-1], 'пропусков', ks[-1] - ks[0] + 1 - len(ks))
    prev = None
    for k in ks:
        v = fr[k][1].get(new[0])
        cur = (v['x'], v['y'], v['mode'], v['status'], v['doing'], v['speed'], v['st'], v['destX'], v['destY'], v['routePos'], v['routeLen'], v['dir'])
        if cur[:6] != (prev or (None,)*6)[:6] or cur[7:9] != prev[7:9]:
            log(k, cur)
        prev = cur
    s.shot('after', park=(700, 590))
finally:
    s.quit()
