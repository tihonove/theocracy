#!/usr/bin/env python3
"""Этап 76 (замечание 45): выжимка записей эталона oracle76p.py → port/tests/data/pyramid-priest-76-oracle.json (маленькая, в git).

  python3 -I stages/76-pyramid-priest/src/digest76p.py

По сцене: события (тег, кадр, поля), изменения по кадрам у жрецов и рабов при пирамидах ([кадр, x, y, здание, место работы, mode]),
у пирамид ([кадр, AssignedMen, внутри, стройка]), мана и сутки (изменения).
"""
import json, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
WORK = MAIN / 'work/76-pyramid-priest/pyramid'
OUT = Path(__file__).resolve().parents[3] / 'port/tests/data/pyramid-priest-76-oracle.json'
KEEP = ('tag', 'frame', 'building', 'man', 'state', 'pyr', 'men', 'cell', 'size', 'uc', 'stage', 'name', 'caste', 'b', 'w', 'sun',
        'foreign', 'jewels', 'hasHigh', 'isHigh', 'slaves', 'value', 'first', 'last', 'day', 'mana', 'priests', 'cmd')


def scene(name):
    d = WORK / name
    if not (d / 'meta.json').exists():
        return None
    meta = json.loads((d / 'meta.json').read_text())
    ev = [{k: v for k, v in e.items() if k in KEEP} for e in meta['events'] if e['tag'] not in ('place-aim',)]
    men, pyr, mana = {}, {}, []
    f = d / 'frames.jsonl'
    if f.exists():
        lines = f.read_text().splitlines()
        hdr = json.loads(lines[0])
        mk = hdr['manKeys']
        ix = [mk.index(k) for k in ('x', 'y', 'b', 'w', 'mode', 'c')]
        last = {}
        lastp = {}
        lastm = None
        for ln in lines[1:]:
            r = json.loads(ln)
            for i, v in r['men'].items():
                row = [v[k] for k in ix]
                if last.get(i) != row:
                    last[i] = row
                    men.setdefault(i, []).append([r['f'], *row])
            for i, v in r['pyr'].items():
                row = [v[0], v[1], v[2]]
                if lastp.get(i) != row:
                    lastp[i] = row
                    pyr.setdefault(i, []).append([r['f'], *row])
            mm = [r.get('day'), r['mana']]
            if mm != lastm:
                lastm = mm
                mana.append([r['f'], *mm])
    out = {k: meta[k] for k in ('pyramids', 'site', 'priests', 'foreign', 'sunPriest', 'sitePriest', 'error', 'save') if k in meta}
    out.update(events=ev, men=men, pyr=pyr, mana=mana, manKeys=['f', 'x', 'y', 'b', 'w', 'mode', 'caste'],
               pyrKeys=['f', 'assigned', 'inside', 'underConstruction'])
    for extra in ('mana.json', 'mana-realm.json'):
        if (d / extra).exists():
            out[extra.split('.')[0]] = json.loads((d / extra).read_text())
    return out


def main():
    res = {}
    for name in ('a-newgame', 'b-load', 'c-ceremony', 'd-educate'):
        sc = scene(name)
        if sc:
            res[name] = sc
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(res, ensure_ascii=False, separators=(',', ':')))
    print(f'{OUT}: {", ".join(res)} ({OUT.stat().st_size} байт)')


if __name__ == '__main__':
    sys.exit(main())
