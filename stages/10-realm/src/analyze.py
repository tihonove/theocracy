#!/usr/bin/env python3
"""Сжатые записи съёмки для тестов порта (без эталона): work/10-realm/scenarios → stages/10-realm/out/records/*.json.

  python3 -I stages/10-realm/src/analyze.py [routes|battles|dip|time|all]

Числа берутся из сохранений эталона (кодек порта, summ.ts) и записей памяти (trace.jsonl, frames.jsonl), ничего не считается
«по формуле» — это наблюдения.
"""
import json, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
SC = MAIN / 'work/10-realm/scenarios'
OUT = REPO / 'stages/10-realm/out/records'


def summ(p, provs=()):
    r = subprocess.run(['node', '--import', './register.mjs', 'summ.ts', str(p), ','.join(map(str, provs))], cwd=HERE,
                       capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-1500:])
    return json.loads(r.stdout)


def fmt(n):
    y, r = divmod(n, 365)
    return f'{y:04d}/{r // 20 + 1:02d}/{r % 20 + 1:02d}'


def unit_view(u):
    return dict(cmds=u['cmds'], fields=u['fields'], tail=u['tail'], store=u.get('store'), groups=u['groups'],
                men=[{k: m[k] for k in ('i', 'c', 'food', 'hp', 'cargo')} for m in u['men']])


def routes():
    out = {}
    for d in sorted(SC.glob('m*')):
        if not (d / 'meta.json').exists():
            continue
        meta = json.loads((d / 'meta.json').read_text())
        if meta.get('err'):
            out[d.name] = dict(err=meta['err'])
            continue
        tr = [json.loads(l) for l in open(d / 'trace.jsonl')]
        moving = meta['moving']
        provs = sorted({c[1] for c in meta['cmds']} | {c[2] for c in meta['cmds']})
        b, a = summ(d / 'before.tsg', provs), summ(d / 'after.tsg', provs)
        per = {}
        ptrs = meta.get('movingPtr') or [next(u['ptr'] for u in tr[-1]['units'] if u['k'] == k) for k in moving]
        st1 = next(r for r in tr if r['roadUnits'])
        for k in moving:
            ptr = st1['units'][k]['ptr']
            path, dep, stops, gone = [], None, [], None
            last = None
            for r in tr:
                u = next((x for x in r['units'] if x['ptr'] == ptr), None)
                ru = [x for x in r['roadUnits'] if u and x['unit'] == u['k']]
                cur = (ru[0]['road'], ru[0]['pos'], ru[0]['dir']) if ru else None
                if cur and dep is None:
                    dep = r['day']
                if cur and (last is None or cur != last[1]):
                    path.append([r['day'], *cur])
                if dep is not None and not ru and u and u['town'] is not None:
                    stops.append(dict(day=r['day'], town=u['town'], exit=u['exit']))
                if dep is not None and u is None and gone is None:
                    gone = r['day']
                last = (r['day'], cur)
            roads = []
            for day, road, pos, dr in path:
                if not roads or roads[-1]['road'] != road:
                    roads.append(dict(road=road, firstDay=day, firstPos=pos, dir=dr))
                roads[-1]['lastDay'], roads[-1]['lastPos'] = day, pos
            st = []
            for x in stops:
                if not st or st[-1]['town'] != x['town']:
                    st.append(dict(x, lastDay=x['day']))
                st[-1]['lastDay'] = x['day']
            arr = st[-1] if st else None
            per[k] = dict(day0=meta['day0'], departDay=dep, arrive=arr, townStops=st, unitGoneDay=gone, daysInTransit=(arr['day'] - meta['day0']) if arr else None,
                          roads=roads, before=unit_view(b['units'][k]) if k < len(b['units']) else None)
        out[d.name] = dict(cmds=meta['cmds'], units=per, milestones=[dict(file=s['file'], day=s['day'], date=s['date'],
                                                                          roadUnits=s['roadUnits']) for s in meta['saves']],
                           after=dict(units=[unit_view(u) for u in a['units'] if u['men'] or u['fields'][4] == 0],
                                      provinces={k: {kk: v[kk] for kk in ('owner', 'stock', 'men')} for k, v in a['provinces'].items()},
                                      day=a['day']),
                           beforeProvinces={k: {kk: v[kk] for kk in ('owner', 'stock', 'men')} for k, v in b['provinces'].items()})
    return out


BRX = re.compile(r'Battle turn started|Before|After|Player|Enemy')


def battles():
    out = {}
    for d in sorted(list(SC.glob('a*')) + list(SC.glob('e1-*'))):
        if not (d / 'meta.json').exists():
            continue
        meta = json.loads((d / 'meta.json').read_text())
        rec = {k: meta.get(k) for k in ('own', 'enemy', 'mana', 'how', 'console', 'err', 'frames', 'realmUnits', 'roadUnits', 'arrived')}
        rec['log'] = meta.get('log')
        turns = []
        for l in meta.get('log') or []:
            m = re.search(r'Player\s*:\s*(\d+)\s*Enemy\s*:\s*(\d+)', l)
            if 'Battle turn started' in l:
                turns.append({})
            if m and turns:
                key = 'before' if 'Before' in l else 'after' if 'After' in l else 'x'
                turns[-1][key] = [int(m.group(1)), int(m.group(2))]
        rec['turns'] = turns
        if (d / 'after.tsg').exists():
            a = summ(d / 'after.tsg', [25, 31, 19])
            rec['after'] = dict(day=a['day'], jewel=[t['jewel'] for t in a['tribes']], mana0=a['tribes'][0]['mana'],
                                relation0=a['tribes'][0]['relation'], owners={k: v['owner'] for k, v in a['provinces'].items()},
                                men={k: v['men'] for k, v in a['provinces'].items()},
                                units=[unit_view(u) for u in a['units'] if u['men']])
        fr = d / 'frames.jsonl'
        if fr.exists():
            rows = [json.loads(l) for l in open(fr)]
            if rows:
                last = rows[-1]
                rec['lastFrame'] = dict(f=last['f'], rng=last['rng'], men=last['men'])
                rec['firstFrame'] = dict(f=rows[0]['f'], rng=rows[0]['rng'])
                if len(rows) > 1:  # последний кадр перед Emulate/Escape: люди и ГСЧ «до» (сверка автобоя порта)
                    pre = rows[-2]
                    rec['preFrame'] = dict(f=pre['f'], rng=pre['rng'], men=pre['men'])
        out[d.name] = rec
    return out


def dips():
    out = {}
    for d in sorted(SC.glob('d*')):
        if not (d / 'meta.json').exists():
            continue
        m = json.loads((d / 'meta.json').read_text())
        tb, ta = m.get('tribesBefore') or [], m.get('tribesAfter') or []
        pick = lambda t: {k: t[k] for k in ('jewel', 'relation', 'modification', 'provinces')}
        b, a = summ(d / 'before.tsg'), summ(d / 'after.tsg') if (d / 'after.tsg').exists() else None
        out[d.name] = dict(before=m['before'], jewelsSet=m['jewels'], jewelConsole=m.get('jewelConsole'), err=m['err'],
                           day=b['day'], tribesBefore=[pick(t) for t in tb], tribesAfter=[pick(t) for t in ta],
                           log=[l for l in m.get('log') or [] if not l.startswith('SinglePalette')])
    return out


def times():
    out = {}
    for d in sorted(SC.glob('t*')):
        if (d / 'meta.json').exists():
            m = json.loads((d / 'meta.json').read_text())
            out[d.name] = dict(results=m['results'], err=m['err'])
    return out


def caravans():
    """Караван с торговцем (c*): по каждому сохранению — дата, отряд-караван (k = 3), запасы провинций A и B."""
    out = {}
    for d in sorted(SC.glob('c[0-9]*')):
        if not (d / 'meta.json').exists():
            continue
        m = json.loads((d / 'meta.json').read_text())
        rows = []
        for f in ['before.tsg'] + [x['file'] for x in m['saves']]:
            a = summ(d / f, [25, 31])
            u = a['units'][3] if len(a['units']) > 3 else None
            rows.append(dict(file=f, day=a['day'], unit=unit_view(u) | dict(currentCmd=u['currentCmd'], town=u['town1'], unk28=u['unk28'], unk2e=u['unk2e']) if u else None,
                             stock={k: v['stock'] for k, v in a['provinces'].items()}))
        out[d.name] = dict(here=m['here'], there=m['there'], eat1=m['eat1'], eat2=m['eat2'], err=m['err'], saves=rows,
                           log=[l for l in m.get('log') or [] if 'Req' in l or 'Days' in l or 'eat' in l or 'OVERLOAD' in l][-20:])
    return out


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in (('routes', routes), ('battles', battles), ('diplomacy', dips), ('time', times), ('caravans', caravans)):
        if what in (name, 'all'):
            (OUT / f'{name}.json').write_text(json.dumps(fn(), ensure_ascii=False, indent=1) + '\n')
            print('→', OUT / f'{name}.json')


if __name__ == '__main__':
    main()
