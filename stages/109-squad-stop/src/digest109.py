#!/usr/bin/env python3
"""Этап 109: выжимка записей эталона для теста порта — port/tests/data/squad-stop-109.json.

  python3 -I stages/109-squad-stop/src/digest109.py [сцена …]    # по умолчанию — все 7

По сцене (work/109-squad-stop/oracle/<сцена>/, oracle109.py):
  orders  — [[кадр, 'move' | 'stop' | 'holdpos', x?, y?]]: кадр прихода приказа (виден у людей в снимке этого кадра);
  spawns  — враги консоли, как в digest87.py (кадр конструкторов cMan, номера, поля первой строки трассы);
  rng     — [[кадр, count]] — только кадры, где count вырос не на 1 (иначе +1 к прошлому: контрольная сумма);
  frames  — пропуски трассы; men — {номер: [[кадр, …поля keys]]}: командир, отряд, враги — строка при изменении; last — конец.
"""
import json, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
WORK = Path.home() / 'workspace/theocracy/work/109-squad-stop/oracle'
OUT = REPO / 'port/tests/data/squad-stop-109.json'
ALL = ['stop-far', 'hold-far', 'stop-near', 'hold-near', 'stop-none', 'stop-held', 'stop-spam']
KEYS = ['x', 'y', 'hp', 'mode', 'status', 'doing', 'dir', 'atkTarget', 'destX', 'destY']
SPAWN_KEYS = ['x', 'y', 'dir', 'xp', 'food', 'hp', 'st', 'att', 'def', 'mhp', 'mst', 'matt', 'mdef', 'bonus', 'lead', 'mode',
              'status', 'frame', 'endFrame', 'caste', 'tribe']
COMM, SIT = 280, 0x12
CODE = {'stop': 0xd, 'hold': 0xf}


def arrivals(trace, meta):
    """Кадры прихода: «идти» — командир стал mode 0; Stop / Hold — двое и больше идущих встали разом; повторное нажатие
    (записи с ucmd) — ещё у шестерых и больше разом ждёт приказ или его следствие «сесть»."""
    out = []
    for o in meta['orders']:
        prev, last = None, 0
        for r in trace:
            if r['f'] > o['frames'][1] + 40:
                break
            sq = {i: m for i, m in r['men'].items() if int(i) == COMM or m['leader'] == COMM}
            if prev and r['f'] >= o['frames'][0]:
                if o['cmd'] == 'move':
                    if sq[str(COMM)]['mode'] == 0 and prev[str(COMM)]['mode'] != 0:
                        out.append([r['f'], 'move', *o['dest']])
                        break
                else:
                    stood = sum(1 for i, m in sq.items() if i in prev and prev[i]['mode'] in (0, 10) and m['mode'] in (6, 7) and m['status'] == 13)
                    wait = lambda q: sum(1 for i in sq if i in q and q[i].get('ucmd') in (CODE[o['cmd']], SIT))
                    if (not last and stood >= 2) or (last and wait(r['men']) - wait(prev) >= 6):
                        last = r['f']
                        out.append([r['f'], 'stop' if o['cmd'] == 'stop' else 'holdpos'])
            prev = r['men']
    return out


def digest(name):
    D = WORK / name
    meta = json.loads((D / 'meta.json').read_text())
    trace = [json.loads(l) for l in open(D / 'trace.jsonl')]
    calls = [c for c in map(json.loads, open(D / 'rnd.jsonl')) if c['obj'] == 'S']
    calls = calls[max(k for k, c in enumerate(calls) if c['count'] == 1):]
    after = {}
    for c in calls:
        after[c['pf']] = c['count']
    ctor = sorted({c['pf'] for c in calls if any((a or '').startswith('FUN_081beb80') for a in c['at'])
                   and not any((a or '').startswith('FUN_081da420') for a in c['at'])})
    spawns = []
    for sp in meta['spawns']:
        fs = [f for f in ctor if sp['frames'][0] <= f <= sp['frames'][1]]
        assert len(fs) == 1, (name, sp, ctor)
        ids = sorted(sp['ids'])
        row = next(r for r in trace if all(str(i) in r['men'] for i in ids))
        spawns.append({'frame': fs[0], 'ids': ids, 'f': row['f'], 'men': {str(i): {k: row['men'][str(i)][k] for k in SPAWN_KEYS} for i in ids}})
    last = trace[-1]['f'] - 1   # последний снимок — во время выхода
    ids = {str(COMM), *(str(i) for sp in spawns for i in sp['ids'])}
    for r in trace:
        ids |= {i for i, v in r['men'].items() if v['leader'] == COMM or v['tribe'] not in (0, 9)}
    men, seen = {}, [r['f'] for r in trace if r['f'] <= last]
    for r in trace:
        for i in sorted(ids, key=int):
            v = r['men'].get(i)
            row = [r['f'], *(v[k] for k in KEYS)] if v else [r['f'], None]
            rows = men.setdefault(i, [])
            if r['f'] <= last and (not rows or rows[-1][1:] != row[1:]):
                rows.append(row)
    rng, prev = [], None
    for f in range(1, last + 1):
        assert f in after, (name, f)     # контрольная сумма — каждый кадр
        if prev is None or after[f] != prev + 1:
            rng.append([f, after[f]])
        prev = after[f]
    return {'prov': meta['prov'], 'orders': arrivals(trace, meta), 'spawns': spawns, 'last': last,
            'missing': sorted(set(range(1, last + 1)) - set(seen)), 'rng': rng, 'keys': KEYS, 'men': men}


if __name__ == '__main__':
    out = json.loads(OUT.read_text()) if OUT.exists() else {}
    for n in sys.argv[1:] or ALL:
        out[n] = digest(n)
        print(n, len(json.dumps(out[n], separators=(',', ':'))), 'байт', out[n]['orders'], [(s['frame'], s['ids']) for s in out[n]['spawns']])
    OUT.write_text(json.dumps(out, separators=(',', ':')) + '\n')
