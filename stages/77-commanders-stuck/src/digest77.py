#!/usr/bin/env python3
"""Этап 77: дайджест записей эталона (work/77-commanders-stuck/oracle/<прогон>/frames.jsonl) → stages/77-commanders-stuck/out/oracle/<прогон>.json.

  python3 -I stages/77-commanders-stuck/src/digest77.py one early box

В дайджесте:
  orderFrame — кадр провинции, на котором пришёл приказ (первый кадр, где у 760 mode стал 0); firstFrame — первый записанный;
  all0 — все люди игрока (вне построек) на первом записанном кадре: [номер, каста, x, y, mode, status, rs, лидер];
  allOrder — то же на кадре перед приказом;
  squad — командир 760 и его 32 подчинённых по кадрам: {номер: [[кадр, x, y, mode, status, doing, rs, destX, destY, bw, tw], …]},
          строка пишется, только когда что-то из полей поменялось (иначе — как в прошлой строке);
  moved — сколько людей игрока сменили клетку к кадру относительно первого записанного: [[кадр, n], …] раз в 5 кадров;
  sel — выделение при рамке (box);
  orderExec — кадр, в котором приказ исполнен (MoveTo у 760: +0x17f = 20); orderFrame бывает на кадр позже — фоновый поток снимает
          кадр посреди такта (часть людей ещё в прошлом кадре), см. research.md «Снято посреди такта»;
  cells — клетки всех людей игрока по кадрам: {номер: [[кадр, x, y], …]}, строка — когда клетка сменилась;
  frames — снятые кадры (поток пропускает кадры: между соседними строками бывает 2–3 кадра).
Выжимки для теста порта — port/tests/data/commanders-77-cells.json (cells и orderExec всех прогонов RUNS) и
port/tests/data/commanders-77.json (отряд 760: кадр, x, y, mode, status); пишутся вместе с дайджестом.
bw (+0x164) и acc — младшие 16 бит (дальше — скорость +0x166).
"""
import json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
WORK = Path.home() / 'workspace/theocracy/work/77-commanders-stuck/oracle'
OUT = REPO / 'stages/77-commanders-stuck/out/oracle'
COMM = 760
RUNS = ('one', 'early', 'box', 'ord144')   # ord144 — приказ исполнен на кадре 144 (целились в 137, ввод запоздал), этап 77
SQ = ('x', 'y', 'mode', 'st', 'do', 'rs', 'destX', 'destY', 'bw', 'tw')


def digest(run):
    lines = (WORK / run / 'frames.jsonl').read_text().splitlines()
    keys = json.loads(lines[0])['keys']
    ix = {k: i for i, k in enumerate(keys)}
    rows = {r['f']: r['men'] for r in map(json.loads, lines[1:])}
    meta = json.loads((WORK / run / 'meta.json').read_text())
    F = sorted(rows)

    def val(v, k):
        x = v[ix[k]]
        return x & 0xffff if k == 'bw' else x

    own = lambda f: {int(i): v for i, v in rows[f].items() if v[ix['tribe']] == 0}
    order = next((f for f in F if rows[f].get(str(COMM)) and val(rows[f][str(COMM)], 'mode') == 0), None)
    first = own(F[0])
    members = sorted(i for i, v in first.items() if v[ix['leader']] == COMM)
    flat = lambda d: sorted([i, v[ix['caste']], v[ix['x']], v[ix['y']], v[ix['mode']], v[ix['st']], v[ix['rs']], v[ix['leader']]]
                            for i, v in d.items())
    squad = {}
    for i in [COMM] + members:
        seq, last = [], None
        for f in F:
            v = rows[f].get(str(i))
            if not v:
                continue
            t = [val(v, k) for k in SQ]
            if t != last:
                seq.append([f] + t)
                last = t
        squad[i] = seq
    moved = []
    for f in F[::5]:
        o = own(f)
        moved.append([f, sum(1 for i, v in first.items() if i in o and (o[i][ix['x']], o[i][ix['y']]) != (v[ix['x']], v[ix['y']]))])
    cells = {}
    for f in F:
        for i, v in own(f).items():
            seq = cells.setdefault(i, [])
            if not seq or seq[-1][1:] != [v[ix['x']], v[ix['y']]]:
                seq.append([f, v[ix['x']], v[ix['y']]])
    o760 = rows[order][str(COMM)] if order is not None else None
    order_exec = order - (20 - o760[ix['u17f']]) if o760 is not None else None  # число: +0x17f := 20 в MoveTo
    pre = max(f for f in F if order is None or f < order)
    d = {'run': run, 'save': meta.get('save'), 'events': meta.get('events'), 'pokes': meta.get('pokes'),
         'firstFrame': F[0], 'lastFrame': F[-1], 'orderFrame': order, 'target': [21, 203], 'squadKeys': ['f', *SQ],
         'allKeys': ['i', 'caste', 'x', 'y', 'mode', 'st', 'rs', 'leader'], 'all0': flat(first), 'allOrder': flat(own(pre)),
         'allOrderFrame': pre, 'squad': squad, 'moved': moved,
         'orderExec': order_exec, 'cells': cells, 'frames': F}
    if meta.get('selBox') is not None:
        d['sel'] = sorted(meta['selBox'])
    OUT.mkdir(parents=True, exist_ok=True)
    p = OUT / f'{run}.json'
    p.write_text(json.dumps(d, separators=(',', ':')))
    print(f'{run}: кадры {F[0]}..{F[-1]}, приказ {order}, отряд {len(members)}, {p.stat().st_size} байт → {p}')


def squad_for_port():
    """port/tests/data/commanders-77.json: отряд 760 по кадрам [кадр, x, y, mode, status], строка — когда что-то из них сменилось."""
    d = {}
    for r in RUNS:
        g = json.loads((OUT / f'{r}.json').read_text())
        sq = {}
        for i, rows in g['squad'].items():
            out, last = [], None
            for row in rows:
                t = row[:5]
                if last is None or t[1:] != last[1:]:
                    out.append(t)
                    last = t
            sq[i] = out
        d[r] = {'orderFrame': g['orderFrame'], 'lastFrame': g['lastFrame'], 'target': g['target'], 'sel': g.get('sel'), 'squad': sq}
    p = REPO / 'port/tests/data/commanders-77.json'
    p.write_text(json.dumps(d, separators=(',', ':')))
    print(f'выжимка отряда → {p} ({p.stat().st_size} байт)')


def cells_for_port():
    d = {}
    for r in RUNS:
        g = json.loads((OUT / f'{r}.json').read_text())
        d[r] = {'orderExec': g['orderExec'], 'lastFrame': g['lastFrame'], 'target': g['target'], 'sel': g.get('sel'), 'frames': g['frames'], 'cells': g['cells']}
    p = REPO / 'port/tests/data/commanders-77-cells.json'
    p.write_text(json.dumps(d, separators=(',', ':')))
    print(f'выжимка клеток → {p} ({p.stat().st_size} байт)')


if __name__ == '__main__':
    for r in sys.argv[1:]:
        digest(r)
    cells_for_port()
    squad_for_port()
