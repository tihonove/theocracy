#!/usr/bin/env python3
"""Этап 47, замечание 21: события по суткам у эталона (NN-realm.jsonl) и порта (port-NN-realm.jsonl) и их расхождения.

  python3 -I stages/47-feedback-9/src/compare21.py <каталог записи> [--md]

Событие — изменение «ключа» логова за сутки: внутри (menInside), места (номера людей по порядку, без пустых), назначено
(AssignedMen), и люди логова: (номер, каста, здание, командир, место работы). Таймеры (learnTimer, birthTimer) — в строке
события. Печать: для каждой фазы Realm — события эталона и порта рядом и первое расхождение.
"""
import json, sys
from pathlib import Path


WORKERS = (25, 29, 30)  # касты cWorker с полем +0x20c, нужные здесь


def rows(p):
    return {r['d']: r for r in map(json.loads, open(p))} if p.exists() else None


def key(r):
    L = r['lair']
    # место работы (+0x20c) — только у cWorker (раб, погонщик, хозяин ягуаров); у ламы эталон читает чужое поле
    men = tuple(sorted((int(i), v['caste'], v['building'], v['leader'], v['work'] if v['caste'] in WORKERS else 0,
                        v.get('reason')) for i, v in r['men'].items()
                       if v.get('hp', 1) > 0 and v.get('tribe', 0) == 0))
    return (L['inside'], tuple(x for x in L['slots'] if x), tuple(sorted((int(k), v) for k, v in L['as'].items())), men,
            L['learnTimer'], L['birthTimer'])


def show(r):
    L = r['lair']
    men = {}
    for i, v in r['men'].items():
        if v.get('hp', 1) <= 0 or v.get('tribe', 0) != 0:
            continue
        men.setdefault(v['caste'], []).append(f"{i}{'@' if v['building'] == L['index'] else ''}{'^' + str(v['leader']) if v['leader'] else ''}")
    name = {25: 'раб', 28: 'лама', 30: 'погонщик'}
    ms = '; '.join(f"{name.get(c, c)} {len(v)}: {' '.join(v)}" for c, v in sorted(men.items()))
    return (f"внутри {L['inside']}, места {[x for x in L['slots'] if x]}, назн. {L['as']}, "
            f"учёба {L['learnTimer'] // 86400 if L['learnTimer'] is not None else '-'} сут, "
            f"рожд. {L['birthTimer'] // 86400 if L['birthTimer'] is not None else '-'} сут | {ms}")


def events(R):
    out, prev = [], None
    for d in sorted(R):
        k = key(R[d])[:4]
        if k != prev:
            out.append((d, k, show(R[d])))
        prev = k
    return out


def main():
    D = Path(sys.argv[1])
    meta = json.loads((D / 'meta.json').read_text())
    for k, ph in enumerate(meta['phases']):
        if ph['kind'] != 'realm':
            continue
        O = rows(D / f'{k:02d}-realm.jsonl')
        P = rows(D / f'port-{k:02d}-realm.jsonl')
        print(f'\n## Фаза {k}: Realm {ph.get("from")} → {ph.get("to")} (сохранение {ph["save"]})')
        print('### эталон')
        for d, _k, s in events(O):
            print(f'  {d - ph["from"]:5d}  {s}')
        if P is None:
            print('### порт: нет прогона')
            continue
        print('### порт')
        for d, _k, s in events(P):
            print(f'  {d - ph["from"]:5d}  {s}')
        first = None
        for d in sorted(set(O) & set(P)):
            if key(O[d]) != key(P[d]):
                first = d
                break
        miss = sorted(set(O) ^ set(P))
        print(f'### первое расхождение: {"нет" if first is None else first - ph["from"]}'
              + (f'; сутки только у одного: {miss[:5]}…' if miss else ''))


if __name__ == '__main__':
    main()
