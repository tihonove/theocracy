#!/usr/bin/env python3
"""Этап 73: выжимка записей эталона (work/73-slaves-attack/oracle/<сцена>/frames*.jsonl, meta.json) для тестов порта.

  python3 -I stages/73-slaves-attack/src/digest73.py      # → port/tests/data/slaves-attack-73.json

По сцене: кадр старта сверки (кадр до тревоги или после «+»), кадры начала/конца тревоги (hostilesPresent) и конца боя
(battleSituation), отслеживаемые рабы (с местом работы на старте) — строка на старте целиком, дальше по кадрам только
изменения; чужие при появлении (племя, каста, клетка, hp); смены племени/«внутри» построек; рабы без работы — сколько
сдвинулось/вошло в здания к концу. Поля раба: SK ниже.
"""
import json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
WORK = MAIN / 'work/73-slaves-attack/oracle'
OUT = REPO / 'port/tests/data/slaves-attack-73.json'
SK = ['b', 'w', 'mode', 'st', 'do', 'sh', 'tg', 'r1', 'r2', 'sg', 'x', 'y', 'hp', 'db']

# сцена: (каталог, файл кадров, старт: 'flag' — кадр до первой тревоги | 'after:<событие>' — кадр после события meta,
#         кадров после старта (None — до конца записи), какие рабы: 'work' — с местом работы на старте | список построек)
SCENES = {
    'A1': ('a-newgame', 'frames.jsonl', 'flag', None, 'work'),
    'V1': ('a-visits', 'frames.jsonl', 'flag', None, 'work'),
    'V2': ('a-visits', 'frames2.jsonl', 'flag', None, 'work'),
    'C1': ('c-capture', 'frames.jsonl', 'after:plus', None, [474, 476]),
    'H1': ('h-spain', 'frames.jsonl', 'flag', None, 'work'),
}


def load(d, fn):
    rows = [json.loads(l) for l in open(d / fn)]
    return rows[0], rows[1:]


def digest(key, spec):
    dname, fn, start, n, which = spec
    d = WORK / dname
    if not (d / fn).exists():
        print(f'{key}: нет {d / fn}')
        return None
    hdr, rows = load(d, fn)
    meta = json.loads((d / 'meta.json').read_text())
    keys = hdr['slaveKeys']
    ix = [keys.index(k) for k in SK]
    pick = lambda v: [v[i] for i in ix]
    on = next((r['f'] for r in rows if r['prov']['hp']), None)
    if start == 'flag':
        if on is None:
            print(f'{key}: тревоги нет')
            return None
        f0 = max(r['f'] for r in rows if r['f'] < on)
    else:
        ev = [e for e in meta['events'] if e['tag'] == start.split(':')[1]]
        if not ev:
            print(f'{key}: нет события {start}')
            return None
        f0 = min(r['f'] for r in rows if r['f'] >= ev[-1]['frame'])
    r0 = next(r for r in rows if r['f'] == f0)
    if which == 'work':
        tracked = sorted(int(i) for i, v in r0['slaves'].items() if v[keys.index('w')] and v[keys.index('tr')] == 0)
    else:
        tracked = sorted(int(i) for i, v in r0['slaves'].items() if v[keys.index('w')] in which)
    free = sorted(int(i) for i, v in r0['slaves'].items() if not v[keys.index('w')] and v[keys.index('tr')] == 0
                  and v[keys.index('hp')] > 0)
    last = rows[-1]['f'] if n is None else f0 + n
    off = next((r['f'] for r in rows if r['f'] > (on or f0) and not r['prov']['hp']), None)
    bend = next((r['f'] for r in rows if r['f'] > (on or f0) and not r['prov']['bs']), None)
    out = {'dir': dname, 'file': fn, 'start': f0, 'last': last, 'flagOn': on, 'flagOff': off, 'battleEnd': bend,
           'tracked': tracked, 'slave0': {i: pick(r0['slaves'][str(i)]) for i in tracked}, 'frames': [],
           'events': [{k: e[k] for k in ('tag', 'frame') if k in e} | ({'cmd': e['cmd']} if 'cmd' in e else {}) for e in meta['events']]}
    prev = {i: out['slave0'][i] for i in tracked}
    pb = r0['blds']
    foes_seen = {i: [f0] + v for i, v in r0['foes'].items()}
    gaps = 0
    pf = f0
    for r in rows:
        f = r['f']
        if f <= f0 or f > last:
            continue
        if f != pf + 1:
            gaps += f - pf - 1
        pf = f
        ch = {}
        for i in tracked:
            v = r['slaves'].get(str(i))
            v = pick(v) if v else None
            if v != prev[i]:
                ch[i] = v
                prev[i] = v
        bch = {i: b for i, b in r['blds'].items() if pb.get(i) != b}
        pb = r['blds']
        for i, v in r['foes'].items():
            if i not in foes_seen:
                foes_seen[i] = [f] + v
        alive = sum(1 for v in r['foes'].values() if v[4] > 0 and v[1] != 5)
        out['frames'].append([f, r['prov']['hp'], r['prov']['bs'], alive, ch, bch])
    rl = next(r for r in rows if r['f'] == pf)
    moved = [i for i in free if str(i) in rl['slaves'] and (rl['slaves'][str(i)][0], rl['slaves'][str(i)][1]) !=
             (r0['slaves'][str(i)][0], r0['slaves'][str(i)][1])]
    inb = [i for i in free if str(i) in rl['slaves'] and rl['slaves'][str(i)][keys.index('b')]]
    dead = [i for i in free if str(i) in rl['slaves'] and rl['slaves'][str(i)][keys.index('hp')] <= 0]
    out['free'] = {'n': len(free), 'moved': moved, 'inBuilding': inb, 'dead': dead}
    out['foes'] = {i: v for i, v in sorted(foes_seen.items(), key=lambda kv: kv[1][0])[:40]}
    out['nFoes'] = len(foes_seen)
    out['gaps'] = gaps
    out['blds0'] = {i: b for i, b in r0['blds'].items()}
    print(f'{key}: старт {f0}, тревога {on}…{off}, конец боя {bend}, до {last}, рабов {len(tracked)}, без работы {len(free)}, '
          f'пропусков кадров {gaps}, чужих {len(foes_seen)}')
    return out


def main():
    res = {'slaveKeys': SK, 'scenes': {}}
    for k, spec in SCENES.items():
        d = digest(k, spec)
        if d:
            res['scenes'][k] = d
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(res, separators=(',', ':')))
    print(f'→ {OUT} ({OUT.stat().st_size} байт)')


if __name__ == '__main__':
    main()
