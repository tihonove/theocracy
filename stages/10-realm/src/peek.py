#!/usr/bin/env python3
"""Разведка: чтение памяти идущей игры (только чтение). python3 -I peek.py blds|men|prov [--all]"""
import argparse, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from rlib import *  # noqa
ap = argparse.ArgumentParser(); ap.add_argument('what'); ap.add_argument('--all', action='store_true'); ap.add_argument('--tribe', type=int)
a = ap.parse_args()
m = Mem(find_game_pid())
P = m.prov()
if a.what == 'prov': print(P)
elif a.what == 'blds':
    for i, b in m.blds().items():
        if a.all or (P and b['prov'] == P['ptr']):
            print(i, b['name'], 'tribe', b['tribe'], 'at', (b['bx'], b['by']), 'wh', (b['bw'], b['bh']), 'in', b['menInside'])
else:
    for i, v in m.men(fields={'x','y','tribe','caste','hp','prov','mode','building'}).items():
        if (a.all or (P and v['prov'] == P['ptr'])) and (a.tribe is None or v['tribe'] == a.tribe): print(i, v)
