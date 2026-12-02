#!/usr/bin/env python3
"""Входы и выходы людей из построек по трассе эталона (ProvTracer этапа 39): кадр, человек, каста, было → стало, клетка,
mode/status/doing до и после. Вывод — JSON (список событий) в stdout.
  bld_events.py <trace.jsonl> [--bld N] [--from F] [--to F]
Пример (п. 10): bld_events.py ~/workspace/theocracy/work/39-province-enter/c/hut-wait/trace.jsonl --bld 462
"""
import argparse, json

ap = argparse.ArgumentParser()
ap.add_argument('trace'); ap.add_argument('--bld', type=int); ap.add_argument('--from', dest='f0', type=int, default=0)
ap.add_argument('--to', dest='f1', type=int, default=1 << 30)
a = ap.parse_args()
prev, ev = {}, []
K = ('x', 'y', 'mode', 'status', 'doing')
for line in open(a.trace):
    r = json.loads(line)
    if 'men' not in r: continue
    f = r['f']
    for k, m in r['men'].items():
        p = prev.get(k)
        prev[k] = m
        if not p or p['building'] == m['building'] or not (a.f0 <= f <= a.f1): continue
        if a.bld and a.bld not in (p['building'], m['building']): continue
        ev.append({'f': f, 'man': int(k), 'caste': m['caste'], 'from': p['building'], 'to': m['building'],
                   'before': [p.get(x) for x in K], 'after': [m.get(x) for x in K]})
print(json.dumps(ev, separators=(',', ':')))
