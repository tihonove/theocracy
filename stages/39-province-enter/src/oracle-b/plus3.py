#!/usr/bin/env python3
"""Этап 39, Б, пункты 13б и 13г — живой сеанс эталона с журналом звуков, память только читается.

  python3 -I stages/39-province-enter/src/oracle-b/plus3.py               # сеанс b39-plus3 (блокировка — на сеанс)

Load save00 записи e37-school (Realm после первого входа и выхода) → вход в 25 → порядок одиночек племени 0 в памяти → щелчок по
школе (291, 422) → «+» раба (726, 273) ×3 по 0.3 с, как school.txt этапа 37 — кого назначило после каждого щелчка (+0x20c) →
15 с → «−» (726, 283) → 3 с → tkhg (667, 545): выделение племени 0 (cProvince+0x40de4) до и после, звуки (`--soundlog`). Итог —
work/39-province-enter/b/b39-plus3.json; журнал звуков — work/0-oracle/runs/b39-plus3/sound.log.
"""
import sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blib import *  # noqa: E402,F401

SAVES = MAIN / 'work/37-feedback-7/e37-plus1'   # save00.tsg = save00 записи e37-school (тот же файл, sha256 — manifest этапа 37)


def main():
    s = Session('b39-plus3', scen=('menu',), saves=SAVES, extra=('--soundlog',))
    out = {}
    try:
        m = s.mem
        ok = s.live('click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^Loading OK" 20',
                    'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', 'rclick 421 352',
                    'wait_log "Shell Changed to Province Shell" 30', 'sleep 2')
        if not ok:
            raise RuntimeError('не вошёл')
        out['order0'] = [x['index'] for x in m.list(0)]
        out['free0'] = [x['index'] for x in m.list(0) if x['caste'] == SLAVE and not x['work'] and not x['building'] and x['hp'] > 0]
        s.live('click 291 422', 'sleep 1.5')
        picks = []
        for k in range(3):
            s.live('click 726 273', 'sleep 0.3')
            picks.append([x['index'] for x in m.list(0) if x['caste'] == SLAVE and x['work'] == 629])
        out['picks'] = picks
        s.live('move 400 560', 'sleep 15')
        s.shot('plus3')
        out['inside15s'] = [x['index'] for x in m.list(0) if x['building'] == 629]
        s.live('click 726 283', 'sleep 0.5', 'move 400 560', 'sleep 3')
        s.shot('minus1')
        out['inside-minus'] = [x['index'] for x in m.list(0) if x['building'] == 629]
        out['selBeforeTkhg'] = m.selected()
        out['frameTkhg'] = m.frame()
        s.live('click 667 545', 'sleep 0.5')
        out['selAfterTkhg'] = m.selected()
        s.live('move 400 560', 'sleep 3')
        s.shot('tkhg')
        out['inside-tkhg'] = [x['index'] for x in m.list(0) if x['building'] == 629]
        out['work-tkhg'] = [x['index'] for x in m.list(0) if x['work'] == 629]
    finally:
        dump(WORK / 'b39-plus3.json', out)
        s.quit()
    log(json.dumps(out)[:3000])


if __name__ == '__main__':
    main()
