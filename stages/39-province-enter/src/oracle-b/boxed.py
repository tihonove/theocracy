#!/usr/bin/env python3
"""Этап 39, Б, пункт 14 — «зажат ли» (FUN_08153360): живой сеанс эталона, память только читается.

  python3 -I stages/39-province-enter/src/oracle-b/boxed.py               # сеанс b39-boxed (блокировка — на сеанс)

Load save00 записи e37-school → вход в 25 → матрица людей (curMap+0x40098: W, H, данные; клетка — 3 байта: тип, u16 человек):
у раба 794 и у каждого свободного раба у школы — 8 соседей (DAT_085c1060/64): тип, человек, DAT_084c9320[тип]; байты типа под
следом школы 629 (клетки людей её прямоугольника); таблица DAT_084c9320. Затем щелчок по школе, «+» ×1 (берёт 794, ✅ e37-plus1)
и место 794 и его соседей, состояние запроса пути (+0x14c) каждые 0.5 с 30 с. Итог — work/39-province-enter/b/b39-boxed.json.
"""
import sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blib import *  # noqa: E402,F401

SAVES = MAIN / 'work/37-feedback-7/e37-plus1'
CURMAP = 0x84c943c
PASS_TABLE = 0x84c9320
DIRS = [[(0, -2), (1, -1), (1, 0), (1, 1), (0, 2), (0, 1), (-1, 0), (0, -1)],
        [(0, -2), (0, -1), (1, 0), (0, 1), (0, 2), (-1, 1), (-1, 0), (-1, -1)]]


def matrix(m):
    cm = m.u32(CURMAP)
    base = cm + 0x40098
    w, h, data = m.i32(base), m.i32(base + 4), m.u32(base + 8)
    return w, h, data


def cell(m, mx, x, y):
    w, h, data = mx
    off = (y * w + x + (y >> 1)) * 3
    b = m.read(data + off, 3)
    return b[0], struct.unpack('<H', b[1:3])[0]


def main():
    s = Session('b39-boxed', scen=('menu',), saves=SAVES, extra=('--mute',))
    out = {}
    try:
        m = s.mem
        ok = s.live('click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^Loading OK" 20',
                    'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', 'rclick 421 352',
                    'wait_log "Shell Changed to Province Shell" 30', 'sleep 2')
        if not ok:
            raise RuntimeError('не вошёл')
        table = list(m.read(PASS_TABLE, 256))
        out['passTable'] = {i: v for i, v in enumerate(table) if v}
        mx = matrix(m)
        out['matrix'] = {'w': mx[0], 'h': mx[1]}
        men = m.list(0)
        out['men'] = {x['index']: [x['x'], x['y']] for x in men}
        near = [x for x in men if x['caste'] == SLAVE and not x['work'] and not x['building'] and 105 <= x['x'] <= 125 and 225 <= x['y'] <= 250]
        out['nbr'] = {}
        for x in near:
            nb = []
            for dx, dy in DIRS[x['y'] & 1]:
                t, who = cell(m, mx, x['x'] + dx, x['y'] + dy)
                nb.append({'x': x['x'] + dx, 'y': x['y'] + dy, 'type': t, 'man': who, 'pass': table[t]})
            t0, who0 = cell(m, mx, x['x'], x['y'])
            out['nbr'][x['index']] = {'at': [x['x'], x['y'], t0, who0], 'boxed': all(n['man'] or not n['pass'] for n in nb), 'n': nb}
        # след школы: клетки людей прямоугольника (39, 78) 3×3 клетки карты → 9×9 клеток людей от (3·39 + (~78 & 1), 3·78 − 2)
        x0, y0 = 3 * 39 + (~78 & 1), 3 * 78 - 2
        out['school'] = [[cell(m, mx, x0 + i, y0 + j)[0] for i in range(-3, 12)] for j in range(-3, 12)]
        out['schoolOrigin'] = [x0 - 3, y0 - 3]
        s.live('click 291 422', 'sleep 1.5', 'click 726 273', 'sleep 0.3')
        track = []
        ptr794 = m.u32(MANS_ADDR + 4 * 794)
        watch = [794] + [n['man'] for n in out['nbr'].get(794, {}).get('n', []) if n['man']]
        for k in range(60):   # 30 с: место 794 и его соседей, состояние запроса пути (+0x128 + 0x24 = +0x14c)
            ms = {y['index']: y for y in m.list(0)}
            x = ms[794]
            rs = m.i32(ptr794 + 0x14c)
            track.append([round(k * 0.5, 1), m.frame(), x['x'], x['y'], x['building'], x['work'], x['mode'], x['status'], rs,
                          {i: [ms[i]['x'], ms[i]['y'], ms[i]['building']] for i in watch[1:] if i in ms}])
            time.sleep(0.5)
        out['track794'] = track
    finally:
        dump(WORK / 'b39-boxed.json', out)
        s.quit()
    log(json.dumps({k: out.get(k) for k in ('passTable', 'matrix')}))
    for t in out.get('track794', []):
        log(json.dumps(t))
    for i, v in out.get('nbr', {}).items():
        log(i, v['at'], 'boxed' if v['boxed'] else '', [(n['type'], n['man'], n['pass']) for n in v['n']])


if __name__ == '__main__':
    main()
