#!/usr/bin/env python3
"""Таблица замера темпа этапа 25 (сводки feedback-timing.spec.ts): python3 -I stages/25-animations/src/timing-table.py stages/25-animations/out/timing"""
import json, sys, glob, os, re
rows = {}
for p in sorted(glob.glob(os.path.join(sys.argv[1], '*-r*-*-1.json'))):
    m = re.match(r'(\w+)-r(\d)-(calm|cpu4)-1\.json', os.path.basename(p))
    if not m: continue
    s = json.load(open(p))
    rows.setdefault((m[3], m[1]), []).append((int(m[2]), s))
print('| режим | код | раунд | load1 до | кадров/с | σ, мс | сброс, % | tick на кадре, мед | render, мед | цикл p95 |')
print('|---|---|---|---|---|---|---|---|---|---|')
avg = {}
for (mode, code), xs in sorted(rows.items()):
    for r, s in sorted(xs, key=lambda x: x[0]):
        v = (s['province']['fps'], s['province']['intervalMsRafTs']['sd'], s['accumulator']['lostPctOfWall'], s['tickOnProvinceFrameMs']['median'], s['renderOnCallMs']['median'], s['loopWorkMs']['p95'])
        avg.setdefault((mode, code), []).append(v)
        print(f"| {mode} | {code} | {r} | {s['load']['before'][0]} | " + ' | '.join(str(x) for x in v) + ' |')
print('\nСредние:\n\n| режим | код | кадров/с | σ | сброс, % | tick, мед | render, мед | цикл p95 |\n|---|---|---|---|---|---|---|---|')
for k, vs in sorted(avg.items()):
    print(f'| {k[0]} | {k[1]} | ' + ' | '.join(f'{sum(v[i] for v in vs) / len(vs):.1f}' for i in range(6)) + ' |')
