#!/usr/bin/env python3
"""Этап 48: сверка фазы Realm — эталон NN-realm.jsonl против порта port-NN-realm.jsonl (port25.ts), по суткам.
  python3 -I stages/48-feedback-10/src/compare25.py <эталон.jsonl> <порт.jsonl>
Сравнивается: склад отрядов игрока, люди (касты 28/30): груз, картинка, здание, командир; постройки (стройки, склады):
stock, need, ticks, cres; resTotal провинции; ГСЧ {count, x} — отдельной строкой (сведения)."""
import json, sys

MEN = ('caste', 'cargo', 'shape', 'building', 'leader')
BLD = ('stock', 'need', 'ticks', 'cres', 'uc', 'dem')


def view(r, port):
    men = {str(i): {k: v.get('shape' if k == 'shape' else k) for k in MEN} for i, v in r['men'].items()}
    blds = {str(i): {k: b[k] for k in BLD} for i, b in r['blds'].items() if str(i) != 'tent'}
    units = [u['store'] for u in r['units'] if u['tribe'] == 0]
    return {'men': men, 'blds': blds, 'units': units, 'res': r['res']}


def main(a, b):
    O = {json.loads(l)['d']: json.loads(l) for l in open(a)}
    P = {json.loads(l)['d']: json.loads(l) for l in open(b)}
    bad = 0
    for d in sorted(set(O) & set(P)):
        o, p = view(O[d], False), view(P[d], True)
        diffs = []
        for k in o:
            if o[k] != p[k]:
                if isinstance(o[k], dict):
                    for i in sorted(set(o[k]) | set(p[k])):
                        if o[k].get(i) != p[k].get(i):
                            diffs.append(f'{k}[{i}]: эталон {o[k].get(i)} порт {p[k].get(i)}')
                else:
                    diffs.append(f'{k}: эталон {o[k]} порт {p[k]}')
        rng = f"ГСЧ эталон {O[d]['rng']} порт {P[d]['rng']}"
        print(d, 'OK' if not diffs else f'{len(diffs)} расхождений', rng)
        for x in diffs[:12]:
            print('   ', x)
        bad += bool(diffs)
    print('суток:', len(set(O) & set(P)), 'с расхождениями:', bad)


if __name__ == '__main__':
    main(*sys.argv[1:3])
