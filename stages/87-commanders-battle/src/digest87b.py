#!/usr/bin/env python3
"""Этап 87 (Б): выжимки записей oracle87b.py для тестов порта → port/tests/data/appear-87-<сцена>.json.

  python3 -I stages/87-commanders-battle/src/digest87b.py hut win

hut: выходы из хижины 462 (кадр, человек, клетка, +0xe8, hideTime, байт карты) — в кадре, где человек впервые снят вне постройки.
win: люди, сменившие племя после консоли `win` — в первом снятом кадре после смены (+0xe8, hideTime, revealTime, байт карты, каста).
Обе: «закон» по всей записи — у людей на карте (не в постройке, не призраки) +0xe8 == (байт клетки == 3) — сколько кадров/людей
нарушают (у эталона ожидается 0: признак ставят только Appear и Step, оба по клетке).
"""
import json, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
WORK = MAIN / 'work/87-commanders-battle/oracle-b'
REPO = Path(__file__).resolve().parents[3]
DATA = REPO / 'port/tests/data'
HUT = 462


def frames(kind):
    rows = (WORK / kind / 'frames.jsonl').read_text().splitlines()
    head = json.loads(rows[0])
    K = head['keys']
    state = {}
    for r in rows[1:]:
        d = json.loads(r)
        for i, v in d['men'].items():
            state[int(i)] = dict(zip(K, v))
        yield d['f'], state


def law(st):
    bad = []
    for i, m in st.items():
        if m['bld'] or m['x'] < 0 or m['do'] == 10 or m['cell'] < 0:
            continue
        if m['e8'] != (1 if m['cell'] == 3 else 0):
            bad.append(i)
    return bad


def hut():
    was, out, viol, n = {}, [], {}, 0
    for f, st in frames('hut'):
        n += 1
        for i, m in st.items():
            if was.get(i) == HUT and m['bld'] == 0:
                out.append({'f': f, 'man': i, 'x': m['x'], 'y': m['y'], 'e8': m['e8'], 'hide': m['hide'], 'cell': m['cell'],
                            'do': m['do'], 'mode': m['mode']})
            was[i] = m['bld']
        b = law(st)
        if b:
            viol[f] = b
    return {'scene': 'hut', 'exits': out, 'framesSeen': n, 'lawViolations': {str(k): v for k, v in list(viol.items())[:50]},
            'lawViolationFrames': len(viol)}


def win():
    meta = json.loads((WORK / 'win' / 'meta.json').read_text())
    f0 = meta.get('frameBeforeConsole', 0)
    base, out, viol, n = None, {}, {}, 0
    for f, st in frames('win'):
        n += 1
        if f <= f0 or base is None:
            base = {i: (m['tribe'], m['caste']) for i, m in st.items()}
            continue
        for i, m in st.items():
            # do 10: призрак — у Man_CloneAsCaste номера меняются местами (manByIndex), а трасса до пересканирования (раз в 25
            # снимков) читает старый объект по старому указателю; берём первую строку перешедшего **живого** объекта
            if i in out or i not in base or base[i][0] == m['tribe'] or m['do'] == 10:
                continue
            out[i] = {'f': f, 'man': i, 'from': list(base[i]), 'tribe': m['tribe'], 'caste': m['caste'], 'x': m['x'], 'y': m['y'],
                      'bld': m['bld'], 'e8': m['e8'], 'hide': m['hide'], 'reveal': m['reveal'], 'cell': m['cell'], 'hp': m['hp'], 'do': m['do']}
        b = law(st)
        if b:
            viol[f] = b
    return {'scene': 'win', 'frameBeforeConsole': f0, 'changed': sorted(out.values(), key=lambda r: r['man']), 'framesSeen': n,
            'lawViolations': {str(k): v for k, v in list(viol.items())[:50]}, 'lawViolationFrames': len(viol)}


if __name__ == '__main__':
    for k in sys.argv[1:]:
        d = {'hut': hut, 'win': win}[k]()
        d['src'] = f'work/87-commanders-battle/oracle-b/{k}/frames.jsonl (stages/87-commanders-battle/src/oracle87b.py)'
        p = DATA / f'appear-87-{k}.json'
        p.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n')
        rows = d.get('exits') or d.get('changed')
        print(p.relative_to(REPO), len(rows), 'строк; нарушений закона в кадрах:', d['lawViolationFrames'])
