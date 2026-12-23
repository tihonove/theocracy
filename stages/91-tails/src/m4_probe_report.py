#!/usr/bin/env python3
"""Этап 91, часть А: разбор probe.jsonl (m4_probe.py) — ход прохода провинций суток 523576 и жизнь пустого отряда М4.
  python3 -I stages/91-tails/src/m4_probe_report.py"""
import json
from pathlib import Path

D = Path.home() / 'workspace/theocracy/work/91-tails/m4/scenes/b-m4'
rows = [json.loads(l) for l in open(D / 'probe.jsonl')]
print(f'опросов с изменением: {len(rows)}')
print('— сутки 523576: t мс, ГСЧ, курсоры [vslot57, третий, EatHealBirth], провинций с eat = сутки / всего —')
r0 = next(r for r in rows if r['day'] == 523576)
seen = None
for r in rows:
    if r['day'] != 523576:
        continue
    n = sum(e == 523576 for e in r['eat'])
    key = (r['rng'][0], *r['cur'], n)
    if key != seen:
        seen = key
        print(f'{(r["t"] - r0["t"]) * 1000:9.2f}  {r["rng"][0]:3d}/{r["rng"][1]}  {r["cur"]}  {n}/{len(r["eat"])}')
print('— отряды (армия, племя, провинция, город, едоки «оба»/мясо/кукуруза, команд): изменения состава —')
prev = None
for r in rows:
    # едоки меняются сотнями строк при заселении — печатаем смену числа отрядов и нуль/не нуль едоков
    key = [[u[0] > 0, u[1], u[2], u[3], sum(u[4:7]) > 0, u[7]] for u in r['units']]
    if key != prev:
        prev = key
        print(f'{(r["t"] - r0["t"]) * 1000:10.1f} мс  день {r["day"]}  ГСЧ {r["rng"][0]}  {r["units"]}')
print('— day.jsonl:', [(j['day'], j['rng']['count']) for j in map(json.loads, open(D / 'day.jsonl'))])
print('— события:', [(e['kind'], e['day'], e['rng']['count']) for e in json.loads((D / 'run.json').read_text())['events']])
