#!/usr/bin/env python3
"""Выжимки записей oracle50.py (п. 16, 11, 15) → JSON в stdout.
  analyze50.py plus3t | hutfull | sqenter
"""
import json, sys
from pathlib import Path

W = Path.home() / 'workspace/theocracy/work/50-province-enter-2'


def frames(p):
    for line in open(p):
        r = json.loads(line)
        if 'men' in r:
            yield r


def slots_run(name, bld='629'):
    D = W / name
    meta = json.loads((D / 'meta.json').read_text())
    prev, ev, first = None, [], None
    refused = []
    pm = {}
    for r in frames(D / 'trace.jsonl'):
        bs = (r.get('bslots') or {}).get(bld)
        if bs and bs != prev:
            ev.append({'f': r['f'], **bs})
            prev = bs
        for k, m in r['men'].items():
            p = pm.get(k)
            pm[k] = m
            if p and p['mode'] == 1 and p.get('destBld') == int(bld) and not m['building'] and m['mode'] == 6:
                refused.append({'f': r['f'], 'man': int(k), 'cell': [m['x'], m['y']], 'inside': bs and bs['inside'],
                                'stage': m.get('sStage'), 'target': m.get('sTarget')})
    keys = ('fEnter', 'fPlus', 'picks', 'work0', 'slotsBefore', 'fMinus', 'slotsAfter', 'workAfter', 'fEsc', 'bld', 'ok', 'error')
    return {'meta': {k: meta.get(k) for k in keys}, 'slots': ev, 'toBldThenMode6': refused}


def sqenter():
    D = W / 'sqenter'
    meta = json.loads((D / 'meta.json').read_text())
    out = {'meta': {k: meta.get(k) for k in ('squad', 'fOrder', 'fEsc', 'fEsc2', 'ok', 'error')}}
    sq = {'280', '281', '284', '285', '286', '287'}
    for t in ('trace.jsonl', 'trace2.jsonl'):
        fs = list(frames(D / t)) if (D / t).exists() else []
        out[t] = [{'f': r['f'], 'men': {k: [r['men'][k]['x'], r['men'][k]['y'], r['men'][k]['mode'], r['men'][k]['status'],
                                             r['men'][k]['leader'] != 0] for k in sorted(sq) if k in r['men']}} for r in fs[:3]]
        if fs:
            out[t].append({'f': fs[-1]['f'], 'men': {k: [fs[-1]['men'][k]['x'], fs[-1]['men'][k]['y']] for k in sorted(sq) if k in fs[-1]['men']}})
    return out


if __name__ == '__main__':
    n = sys.argv[1]
    print(json.dumps(sqenter() if n == 'sqenter' else slots_run(n), ensure_ascii=False, indent=1))
