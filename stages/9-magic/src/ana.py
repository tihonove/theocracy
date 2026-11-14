#!/usr/bin/env python3
"""Разбор trace.jsonl (MTracer): жизнь каждого заклинания (кадр появления, смены фазы, исчезновение), смены маны,
HP/опыта/полей магии людей.  python3 -I ana.py <trace.jsonl> [--men 1,2] [--fields hp,xp]"""
import json, sys


def load(p):
    return [json.loads(l) for l in open(p)]


def spells_life(rows):
    life = {}
    for r in rows:
        f = r['f']
        cur = set()
        for x in r['spells']:
            k = x['ptr']
            cur.add(k)
            L = life.setdefault(k, dict(no=x['no'], caster=x['caster'], target=x['target'], cost=x['cost'], anim=x['anim'],
                                        first=f, phases=[], last=f, tx=x['tx'], ty=x['ty']))
            if L['no'] != x['no']:
                # тот же адрес — новый объект
                k2 = (k, f)
                life[k2] = L
                L = life[k] = dict(no=x['no'], caster=x['caster'], target=x['target'], cost=x['cost'], anim=x['anim'],
                                   first=f, phases=[], last=f, tx=x['tx'], ty=x['ty'])
            if not L['phases'] or L['phases'][-1][1] != x['phase']:
                L['phases'].append([f, x['phase'], x['pf']])
            L['last'] = f
            L['total'] = x['total']
    return life


def events(rows, men=None, fields=('hp', 'xp')):
    ev = []
    prev = None
    for r in rows:
        if prev:
            if r['mana'] != prev['mana']:
                for t in r['mana']:
                    a, b = prev['mana'].get(t), r['mana'][t]
                    if a and a != b:
                        ev.append([r['f'], 'mana', int(t), [y - x for x, y in zip(a, b)], b])
            for i, v in r['men'].items():
                if men and int(i) not in men:
                    continue
                p = prev['men'].get(i)
                if not p:
                    ev.append([r['f'], 'new', int(i), {k: v.get(k) for k in ('caste', 'tribe', 'x', 'y', 'hp')}])
                    continue
                for k in fields:
                    if v.get(k) != p.get(k):
                        ev.append([r['f'], k, int(i), p.get(k), v.get(k)])
        prev = r
    return ev


if __name__ == '__main__':
    a = sys.argv[1:]
    rows = load(a[0])
    men = set(map(int, a[a.index('--men') + 1].split(','))) if '--men' in a else None
    fields = a[a.index('--fields') + 1].split(',') if '--fields' in a else ['hp', 'xp']
    print('кадры', rows[0]['f'], '…', rows[-1]['f'], 'пропусков', rows[-1]['f'] - rows[0]['f'] + 1 - len(rows))
    for k, L in spells_life(rows).items():
        print('spell', L)
    for e in events(rows, men, fields):
        print(*e)
