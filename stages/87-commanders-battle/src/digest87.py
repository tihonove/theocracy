#!/usr/bin/env python3
"""Этап 87 (А): выжимка записей эталона для теста порта без work/ — port/tests/data/commanders-87.json.

  python3 -I stages/87-commanders-battle/src/digest87.py kill far other leave

По сцене (work/87-commanders-battle/oracle/<сцена>/, oracle87.py):
  orders  — [{who, target, frame, exec}]: exec — первый кадр записи, где у командира mode 4 и +0x10f = цель; frame = exec − 1 —
            кадр ввода (у эталона подчинённые получают цель уже в нём; порт: команда перед телом кадра frame — ✅ kill);
  spawns  — [{frame, ids, f, men}]: консоль `man …` — кадр конструкторов cMan (FUN_081beb80 вне тела кадра, pf), номера, и
            первая строка трассы с ними (f, поля людей — для tests/lib/rng-battles.ts spawnConsole);
  rng     — [[кадр, count после вызовов кадра pf = кадр]] (тело кадра + контрольная сумма следующего; tests/lib/rng-battles.ts);
  keys    — поля строки человека; men — {номер: [[кадр, …поля]]}: командир 280, отряд, все из консоли и все не племени 0/9 —
            строка, только когда что-то из полей сменилось (последняя строка держится до следующей); last — последний кадр сверки.
"""
import json, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
REPO = Path(__file__).resolve().parents[3]
WORK = MAIN / 'work/87-commanders-battle/oracle'
OUT = REPO / 'port/tests/data/commanders-87.json'
KEYS = ['x', 'y', 'hp', 'mode', 'status', 'doing', 'atkTarget', 'dir']
SPAWN_KEYS = ['x', 'y', 'dir', 'xp', 'food', 'hp', 'st', 'att', 'def', 'mhp', 'mst', 'matt', 'mdef', 'bonus', 'lead', 'mode',
              'status', 'frame', 'endFrame', 'caste', 'tribe']
COMM, SQUAD = 280, [281, 284, 285, 286, 287]


def arrival(rows, who, target, sent, exec_):
    """Кадр прихода приказа — как arrival() в port/tests/lib/commanders-87.ts."""
    prev = None
    for r in rows:
        if r['f'] > sent and prev:
            for i, m in r['men'].items():
                if int(i) != who and m.get('leader') != who:
                    continue
                o = prev.get(i)
                if not o:
                    continue
                if (m['atkTarget'] == target and o['atkTarget'] != target) or (m['mode'] != o['mode'] and m['mode'] in (4, 10)):
                    return r['f']
        if r['f'] >= exec_:
            return exec_
        prev = r['men']
    return exec_


def digest(name):
    D = WORK / name
    meta = json.loads((D / 'meta.json').read_text())
    trace = [json.loads(l) for l in open(D / 'trace.jsonl')]
    calls = [json.loads(l) for l in open(D / 'rnd.jsonl')]
    calls = [c for c in calls if c['obj'] == 'S']
    i0 = max(k for k, c in enumerate(calls) if c['count'] == 1)
    calls = calls[i0:]
    last = {}
    for c in calls:
        last[c['pf']] = c['count']
    ctor = sorted({c['pf'] for c in calls if any((a or '').startswith('FUN_081beb80') for a in c['at'])
                   and not any((a or '').startswith('FUN_081da420') for a in c['at'])})
    spawns = []
    for sp in meta['spawns']:   # кадр консоли — в окне команды (позже бывают клоны капитуляции)
        fs = [f for f in ctor if sp['frames'][0] <= f <= sp['frames'][1]]
        assert len(fs) == 1, (name, sp, ctor)
        f = fs[0]
        ids = sorted(sp['ids'])
        row = next(r for r in trace if all(str(i) in r['men'] for i in ids))
        spawns.append({'frame': f, 'ids': ids, 'f': row['f'],
                       'men': {str(i): {k: row['men'][str(i)][k] for k in SPAWN_KEYS} for i in ids}})
    orders = []
    for o in meta.get('orders') or ([meta['order']] if meta.get('order') else []):
        r = next(r for r in trace if (m := r['men'].get(str(o['who']))) and m['mode'] == 4 and m['atkTarget'] == o['target'])
        orders.append({'who': o['who'], 'target': o['target'], 'frame': arrival(trace, o['who'], o['target'], o.get('sentAt', r['f'] - 1), r['f']), 'exec': r['f']})
    ids = {COMM, *SQUAD, *(i for sp in spawns for i in sp['ids'])}
    for r in trace:
        ids |= {int(i) for i, v in r['men'].items() if v['tribe'] not in (0, 9)}
    men = {}
    for r in trace:
        for i in sorted(ids):
            v = r['men'].get(str(i))
            row = [r['f'], *(v[k] for k in KEYS)] if v else [r['f'], None]
            rows = men.setdefault(str(i), [])
            if not rows or rows[-1][1:] != row[1:]:
                rows.append(row)
    lastF = trace[-1]['f'] - 1   # последний снимок — во время выхода
    return {'prov': meta['prov'], 'start': meta['start'], 'orders': orders, 'spawns': spawns, 'last': lastF,
            'frames': [r['f'] for r in trace if r['f'] <= lastF],
            'rng': sorted([f, c] for f, c in last.items() if 0 < f <= lastF), 'keys': KEYS, 'men': men,
            'roles': meta.get('roles')}


if __name__ == '__main__':
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    for n in sys.argv[1:]:
        old[n] = digest(n)
        print(n, len(json.dumps(old[n])), 'байт', old[n]['orders'], [(s['frame'], s['ids']) for s in old[n]['spawns']])
    OUT.write_text(json.dumps(old, separators=(',', ':')) + '\n')
