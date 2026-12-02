#!/usr/bin/env python3
"""Этап 51, кусок Р (критерий 9): срезы эталона для расстановки при входе (рамка края мира).

Источник — сцены этапа 41 (work/41-verify-tails/b/scenes/b-m8, b-m7: снимки province-enter*-0.json, before.tsg, after.tsg);
новой съёмки нет. Выход — stages/51-verify-tails-2/out/records-r/<сцена>.json (маленькие срезы в git) и манифест
out/manifest-part-r.sha256 (sha256 жирных входов). Запуск из корня worktree:
    python3 -I stages/51-verify-tails-2/src/r_records.py
"""
import hashlib
import json
import os
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
WORK = os.path.expanduser('~/workspace/theocracy/work/41-verify-tails/b/scenes')
PEEK = os.path.join(ROOT, 'stages/41-verify-tails/src')  # запуск чужого скрипта (не правка): peek-tsg.ts
OUT = os.path.join(ROOT, 'stages/51-verify-tails-2/out')


def peek(tsg, expr):
    r = subprocess.run(['node', '--import', './register.mjs', 'peek-tsg.ts', tsg, expr], cwd=PEEK,
                       capture_output=True, text=True, check=True)
    return json.loads(r.stdout.strip().splitlines()[-1])


# люди провинции из .tsg: номер → [patrol[0], x, y, номер командира (0 — сам командир или одиночка)]
MEN = ("(()=>{const p=r.provinces.items[%d];const o={};p.men.forEach(l=>{if(!l)return;"
       "l.groups.forEach(g=>{o[g.leader.index]=[g.leader.patrol[0],g.leader.x,g.leader.y,0,g.leader.caste,g.leader.voidPosReason,g.leader.unkF8];"
       "g.members.forEach(m=>o[m.index]=[m.patrol[0],m.x,m.y,g.leader.index,m.caste,m.voidPosReason,m.unkF8])});"
       "l.singles.forEach(m=>o[m.index]=[m.patrol[0],m.x,m.y,0,m.caste,m.voidPosReason,m.unkF8])});return o})()")


def snap(scene, prov):
    d = json.load(open(os.path.join(WORK, scene, 'province-enter%d-0.json' % prov)))
    return d['frame'], [[m['index'], m['tribe'], m['caste'], m['x'], m['y'], m['doing']] for m in sorted(d['men'].values(), key=lambda m: m['index'])]


def main():
    os.makedirs(os.path.join(OUT, 'records-r'), exist_ok=True)
    used = []
    # b-m8: misi008 (племя 7) при входе в 11 — кадр снимка эталона; герой М8 после выхода (after.tsg)
    fr, men = snap('b-m8', 11)
    after = peek(os.path.join(WORK, 'b-m8', 'after.tsg'), MEN % 11)
    hero = [[int(i)] + v[1:3] + v[5:7] for i, v in after.items() if v[4] == 34]  # число: каста 34 — герой-копейщик М8
    rec8 = {'scene': 'b-m8', 'prov': 11, 'frame': fr, 'flags': json.load(open(os.path.join(WORK, 'b-m8', 'province-enter11-0.json')))['flags'],
            'tribe7': [m for m in men if m[1] == 7], 'heroAfter': hero}
    used += ['b-m8/province-enter11-0.json', 'b-m8/after.tsg']
    # b-m7: все люди 5 при входе; патрульные (patrol[0] ≠ 0) и люди патрульных командиров — из before.tsg
    fr, men = snap('b-m7', 5)
    before = peek(os.path.join(WORK, 'b-m7', 'before.tsg'), MEN % 5)
    patrol = sorted(int(i) for i, v in before.items() if v[0] != 0 or (v[3] and before[str(v[3])][0] != 0))
    rec7 = {'scene': 'b-m7', 'prov': 5, 'frame': fr, 'flags': json.load(open(os.path.join(WORK, 'b-m7', 'province-enter5-0.json')))['flags'],
            'men': men, 'patrol': patrol, 'saved': {i: before[i][1:3] for i in sorted(before, key=int)}}
    used += ['b-m7/province-enter5-0.json', 'b-m7/before.tsg']
    for r in (rec8, rec7):
        with open(os.path.join(OUT, 'records-r', r['scene'] + '.json'), 'w') as f:
            json.dump(r, f, separators=(',', ':'))
            f.write('\n')
    with open(os.path.join(OUT, 'manifest-part-r.sha256'), 'w') as f:
        for u in used:
            p = os.path.join(WORK, u)
            f.write('%s  work/41-verify-tails/b/scenes/%s\n' % (hashlib.sha256(open(p, 'rb').read()).hexdigest(), u))
    print('ok', len(rec8['tribe7']), rec8['heroAfter'], len(rec7['men']), len(rec7['patrol']))


if __name__ == '__main__':
    sys.exit(main())
