#!/usr/bin/env python3
"""Выжимка записи эталона x34-lamas (oracle34.py) → port/tests/data/feedback-66-34.json.

  python3 -I stages/66-feedback-14/src/digest34.py

Фазы — по приказам meta.json: окно от кадра до приказа до начала следующего действия (A — до появления погонщика, B — до
приказа C, C — до конца записи). По каждому человеку окна: клетка до и в конце, сдвигался ли хоть в одном кадре,
mode/status в конце и какие mode были в окне.
"""
import hashlib, json
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
import sys
RUN = Path(sys.argv[1]) if len(sys.argv) > 1 else MAIN / 'work/66-feedback-14/oracle34/lamas'
OUT = REPO / 'port/tests/data/feedback-66-34.json'
TRACE = 10   # кадров после приказа — покадрово (mode, status, клетка)


def main():
    meta = json.loads((RUN / 'meta.json').read_text())
    rows = [json.loads(l) for l in (RUN / 'frames.jsonl').read_text().splitlines() if l]
    lamas, drv = meta['lamas'], meta['driver']
    o = {x['tag']: x for x in meta['orders']}
    first_drv = next(r['f'] for r in rows if str(drv) in r['men'])
    wins = {
        'A-lamas-alone': (o['A-lamas-alone']['frameBefore'], first_drv - 1, lamas),
        'B-one-lama-with-driver': (o['B-one-lama-with-driver']['frameBefore'], o['C-group']['frameBefore'], lamas + [drv]),
        'C-group': (o['C-group']['frameBefore'], rows[-1]['f'], lamas + [drv]),
    }
    phases = []
    for tag, (f0, f1, who) in wins.items():
        rs = [r for r in rows if f0 <= r['f'] <= f1]
        men = {}
        for i in who:
            seq = [r['men'][str(i)] for r in rs if str(i) in r['men']]
            pos = [(v['x'], v['y']) for v in seq]
            men[str(i)] = {
                'from': list(pos[0]), 'to': list(pos[-1]), 'moved': len(set(pos)) > 1,
                'modeEnd': seq[-1]['mode'], 'statusEnd': seq[-1]['status'], 'modes': sorted({v['mode'] for v in seq}),
                'leaderEnd': seq[-1]['leader'],
            }
        tr = [[r['f'], {str(i): [r['men'][str(i)][k] for k in ('mode', 'status', 'x', 'y')] for i in who if str(i) in r['men']}]
              for r in rs if r['f'] <= o[tag]['frameAfter'] + TRACE]
        phases.append({'tag': tag, 'trace': tr, 'order': o[tag], 'frames': [rs[0]['f'], rs[-1]['f']], 'rows': len(rs),
                       'moved': [int(i) for i, v in men.items() if v['moved']],
                       'ordered': [int(i) for i, v in men.items() if 0 in v['modes']],
                       'still': [int(i) for i, v in men.items() if not v['moved']], 'men': men})
    tsg = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(RUN.glob('*.jsonl'))}
    out = {'id': 'x34-lamas', 'source': 'work/66-feedback-14/oracle34/lamas (stages/66-feedback-14/src/oracle34.py)', 'sha256': tsg,
           'lamas': lamas, 'driver': drv, 'grouped': meta['grouped'], 'clickB': meta['clickB'], 'phases': phases}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
    print(f'→ {OUT}')
    for p in phases:
        print(p['tag'], p['frames'], 'moved', p['moved'], 'still', p['still'],
              {i: (v['modeEnd'], v['statusEnd'], v['modes'], v['leaderEnd']) for i, v in p['men'].items()})


if __name__ == '__main__':
    main()
