#!/usr/bin/env python3
"""Этап 109: сохранения ~/compare-109/ в эталоне — Load из списка слотов, вход в 25, 10 с покоя, марш, Stop / Hold; кадры и трасса.

  ORACLE_LOCK_TIMEOUT=14400 python3 -I stages/109-squad-stop/src/compare109.py [сцена-приказ …]     # по умолчанию — все 6
Прогоны — work/109-squad-stop/compare/<сцена>-<s|h>/: load.png, ready.png, after.png, end.png, trace.jsonl, meta.json.
Сами сохранения — compare109.ts."""
import json, shutil, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import oracle109 as O
from olib109 import *  # noqa

FILES = Path.home() / 'compare-109'
OUT = MAIN / 'work/109-squad-stop/compare'
SLOT = {'s109-march': 0, 's109-foe-far': 1, 's109-foe-near': 2}
IDLE, MARCH, AFTER = 120, {'s109-march': 58, 's109-foe-far': 74, 's109-foe-near': 60}, 330   # кадров


def men_state(m):
    d, sq = O.squad_now(m, m.u32(CURPROV_ADDR))
    foes = {i: v for i, v in d.items() if v['tribe'] not in (0, 9) and v['hp'] > 0}
    return d[O.COMM], sq, foes


def run(name, key):
    D = OUT / f'{name}-{key}'
    shutil.rmtree(D, ignore_errors=True)
    (D / 'in').mkdir(parents=True)
    for f in FILES.glob('save*.tsg'):
        put(f, D / 'in' / f.name)
    s = Session(f'c109-{name}-{key}', scen=('menu',), saves=D / 'in', idle=900)
    meta = dict(id=name, prov=25, slot=SLOT[name], events=[], pokes=[], spawns=[], orders=[], _t0=time.time())
    tr = None
    grab = lambda n: put(s.shot(n), D / f'{n}.png')
    try:
        s.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5')
        grab('load')
        s.mark()
        n = SLOT[name]
        if not s.live(f'click 400 {SLOT_Y[n]}', f'wait_log "^load: save/save{n:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                      'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1'):
            raise RuntimeError('загрузка не прошла')
        m = s.mem
        tr = O.ProvTracer(m)
        s.to_province()
        s.live('key space', 'sleep 1.2')
        f0 = m.frame()
        a = men_state(m)
        O.wait_until(s, meta, lambda: m.frame() >= f0 + IDLE, 60, 'idle')
        b = men_state(m)
        cell = lambda q: [[q[0]['x'], q[0]['y']], *[sorted([i, v['x'], v['y']] for i, v in w.items()) for w in q[1:]]]
        meta['ready'], meta['stood'] = cell(b), cell(a) == cell(b)
        O.cam(s, *O.VIEW, meta=meta)
        O.select_one(s, meta, O.COMM)
        grab('ready')
        O.march(s, meta, O.DEST)
        f0 = m.frame()
        O.wait_until(s, meta, lambda: m.frame() >= f0 + MARCH[name], 60, 'march')
        O.press(s, meta, key)
        f = m.frame()
        c = men_state(m)[0]
        O.cam(s, c['x'], c['y'], meta=meta)
        O.wait_until(s, meta, lambda: m.frame() >= f + 45, 60, 'after')
        grab('after')
        O.wait_until(s, meta, lambda: m.frame() >= f + AFTER, 60, 'end')
        grab('end')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
    finally:
        if tr:
            meta['frames'] = tr.stop(D / 'trace.jsonl')
        s.quit()
    if (s.dir / 'game.tlog').exists():
        put(s.dir / 'game.tlog', D / 'game.tlog')
    meta.pop('_t0', None)
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False, default=str))
    log(name, key, 'ok' if meta['ok'] else meta['error'], 'покой:', meta.get('stood'), 'приказы', [(o['cmd'], o['frames']) for o in meta['orders']])


if __name__ == '__main__':
    todo = [a.rsplit('-', 1) for a in sys.argv[1:]] or [(n, k) for n in SLOT for k in 'sh']
    for n, k in todo:
        stop_check()
        run(n, k)
