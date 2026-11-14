#!/usr/bin/env python3
"""Разведка вручную: прочитать из памяти идущей игры (только чтение) людей, здания, провинцию.
  python3 -I stages/8-combat/src/peek.py men [--tribe T] [--caste C] [--idx 1,2]
  python3 -I stages/8-combat/src/peek.py blds [--all]      # здания текущей провинции (или все)
  python3 -I stages/8-combat/src/peek.py prov
"""
import argparse, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

ap = argparse.ArgumentParser()
ap.add_argument('what', choices=['men', 'blds', 'prov'])
ap.add_argument('--tribe', type=int)
ap.add_argument('--caste', type=int)
ap.add_argument('--idx')
ap.add_argument('--all', action='store_true')
ap.add_argument('--fields', default='x,y,tribe,caste,hp,mhp,st,mst,att,matt,def,mdef,xp,mode,status,doing,leader,lead,building,target,atkTarget,speed')
a = ap.parse_args()
m = Mem(find_game_pid())
print('frame', m.frame())
if a.what == 'prov':
    print(m.prov())
elif a.what == 'blds':
    p = m.prov()
    for i, b in m.blds().items():
        if a.all or (p and b['prov'] == p['ptr']):
            print(i, b['name'], 'tribe', b['tribe'], 'at', (b['bx'], b['by']), 'wh', (b['bw'], b['bh']), 'stage', b['stage'],
                  'in', b['menInside'], 'stock', b['stock'])
else:
    idx = set(map(int, a.idx.split(','))) if a.idx else None
    f = set(a.fields.split(','))
    P = m.prov()
    for i, v in m.men(idx, fields=f | {'tribe', 'caste', 'hp', 'doing', 'prov'}).items():
        if not a.all and P and v['prov'] != P['ptr']:
            continue
        if a.tribe is not None and v['tribe'] != a.tribe:
            continue
        if a.caste is not None and v['caste'] != a.caste:
            continue
        print(i, json.dumps({k: v[k] for k in v if k in f}))
