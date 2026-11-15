#!/usr/bin/env python3
"""Таблица замера этапа 19 из сводок feedback-timing.spec.ts (out/timing/<метка>-r<N>-<режим>-1.json; «после» — out/timing/after/).
   python3 -I timing-table.py <каталог сводок>   → markdown: по прогону и средние по метке × режиму.
   render — время app.render там, где он звался (renderOnCallMs; «до» — каждый вызов). render/с — вызовов app.render в секунду (renderCalls; в сводках «до» его нет — там render звался каждый вызов: = вызовов rAF/с)."""
import json, re, sys
from pathlib import Path
from statistics import mean

d = Path(sys.argv[1])
CODE = {'pre18': '`638279f` до правки 18', 'pace18': '`7af6325` правка темпа 18', 'head': '`763099b` HEAD', 'w18': '`c37cd46` этап 18 без 17', 's17': '`1a826a3` этап 17 без 18',
        'before': '`763099b` до этапа 19', 'after': 'этап 19'}
rows = []
for f in sorted(d.glob('*-r*-*-1.json')):
    m = re.match(r'(\w+)-r(\d+)-(calm|cpu4)-1\.json', f.name)
    if not m: continue
    s = json.loads(f.read_text())
    p, a = s['province'], s['accumulator']
    iv = p['intervalMsRafTs']
    rows.append(dict(label=m[1], r=int(m[2]), mode=m[3], fps=p['fps'], frames=p['frames'], exp=p['expected'],
        eq5=round(100 - p['offHalfFramePct'], 1), sd=iv['sd'], reset=a['lostPctOfWall'], resets=a['resets'],
        put=s['putImageData']['perSec'], tickOn=s['tickOnProvinceFrameMs'], tickOff=s['tickOffProvinceFrameMs'],
        render=s.get('renderOnCallMs', s['renderMs']), loop=s['loopWorkMs'], raf=s['raf']['byTimestamp'], lb=s['load']['before'][0], la=s['load']['after'][0],
        rule=s.get('replayRule'),
        renders=s['renderCalls']['perSec'] if 'renderCalls' in s else round(s['rafCalls'] / (s['wallMs'] / 1000), 1)))
mp = lambda x: f"{x['median']} / {x['p95']}" if x['n'] else '—'
print('| режим | код | раунд | load1 до → после | кадров/с (кадров / ожид.) | = 5 кадров браузера, % | σ, мс | сброс накопителя, % времени (раз) | render/с | putImageData/с | tick на кадре пров., мед/p95 | tick вне кадра | render | цикл | период rAF, мед/среднее |')
print('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
order = {'pre18': 0, 'pace18': 1, 'head': 2, 'w18': 3, 's17': 4, 'before': 5, 'after': 6}
for x in sorted(rows, key=lambda x: (x['mode'], order[x['label']], x['r'])):
    print(f"| {'спокойно' if x['mode']=='calm' else 'CPU ×4'} | {CODE[x['label']]} | {x['r']} | {x['lb']} → {x['la']} | {x['fps']} ({x['frames']} / {x['exp']}) | "
          f"{x['eq5'] if x['mode']=='calm' else '(' + str(x['eq5']) + ')'} | {x['sd']} | {x['reset']} ({x['resets']}) | {x['renders']} | {x['put']} | {mp(x['tickOn'])} | {mp(x['tickOff'])} | "
          f"{mp(x['render'])} | {mp(x['loop'])} | {x['raf']['median']} / {x['raf']['mean']} |")
print()
print('Средние по трём раундам:')
print()
print('| режим | код | load1 до (ср.) | кадров/с | = 5, % | σ | сброс, % | render/с | putImageData/с | tick на кадре, мед | tick вне, мед | render, мед | цикл, мед | период rAF, ср. |')
print('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
for mode in ('calm', 'cpu4'):
    for lab in CODE:
        g = [x for x in rows if x['mode'] == mode and x['label'] == lab]
        if not g: continue
        f = lambda k: round(mean(k(x) for x in g), 1)
        print(f"| {'спокойно' if mode=='calm' else 'CPU ×4'} | {CODE[lab]} | {f(lambda x: x['lb'])} | {f(lambda x: x['fps'])} | {f(lambda x: x['eq5'])} | {f(lambda x: x['sd'])} | "
              f"{f(lambda x: x['reset'])} | {f(lambda x: x['renders'])} | {f(lambda x: x['put'])} | {f(lambda x: x['tickOn']['median'])} | {f(lambda x: x['tickOff']['median'] or 0)} | {f(lambda x: x['render']['median'])} | "
              f"{f(lambda x: x['loop']['median'])} | {f(lambda x: x['raf']['mean'])} |")
