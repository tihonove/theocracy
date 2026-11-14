#!/usr/bin/env python3
"""Срезы записей этапа 11 → stages/11-ai/out/records/*.json (числа для тестов порта; ничего не считает «по формуле»,
кроме явно помеченных полей check*, где запись сравнивается с формулой ai.md).

  python3 -I stages/11-ai/src/analyze.py

Вход — ~/workspace/theocracy/work/11-ai/scenarios/<id>/ (ai.jsonl, meta.json, aiprov.json, province.json, *.tsg).
"""
import json, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
SC = MAIN / 'work/11-ai/scenarios'
OUT = REPO / 'stages/11-ai/out/records'
NAMES = ['Atlan', 'Axocopan', 'Yaxuna', 'Huatepec', 'Iztahuacan', 'Teotitlan', 'Spanish', 'Neutral']
CASTES = None


def jl(p):
    return [json.loads(l) for l in open(p)] if Path(p).exists() else []


def node(script, *a):
    r = subprocess.run(['node', '--import', './register.mjs', script, *map(str, a)], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-1500:])
    return json.loads(r.stdout)


def cap(days, capital, fade):
    """ai.md §4 — только для сверки записи с формулой (поле checkCap)."""
    if days == 0:
        return capital
    return max(50, capital * (fade - days) // fade) if fade else capital


def own_rows(rec, t):
    """Свои провинции племени t на дату: [prov, army, rem, days, timer, unit]."""
    o = rec['owners']
    tr = rec['tribes'][t].get('ai')
    if not tr:
        return []
    return [[p[7], p[0], p[1], p[2], p[6], p[5]] for p in tr['provs'] if o[p[7]] == t]


def compact_day(rec):
    """Сутки кратко: ГСЧ, шаг автомата (у всех племён один — иначе по племенам), Σармий, отряды ИИ, владельцы."""
    st = [rec['tribes'][t].get('ai', {}).get('state') for t in range(1, 8)]
    return {
        'day': rec['day'], 'rng': [rec['rng']['count'], rec['rng']['x']],
        'state': st[0] if len(set(st)) == 1 else st,
        'army': {t: sum(r[1] for r in own_rows(rec, t)) for t in range(1, 8)},
        'units': [[u['k'], u['tribe'], u['armies'], u['town'], u['prov'], u['men']] for u in rec['units']],
    }


def full_day(rec):
    return {
        'day': rec['day'], 'rng': [rec['rng']['count'], rec['rng']['x']], 'owners': rec['owners'],
        'tribes': {t['id']: {'jewel': t['jewel'], 'relation': t['relation'], 'modification': t['modification'],
                             **({'state': t['ai']['state'], 'lastGrowthTime': t['ai']['lastGrowthTime'],
                                 'own': own_rows(rec, t['id'])} if 'ai' in t else {})} for t in rec['tribes']},
        'units': [{k: u[k] for k in ('k', 'tribe', 'armies', 'town', 'prov', 'men', 'exit', 'x', 'y')} for u in rec['units']],
    }


def events(recs):
    """Смены между соседними сутками: владельцы, отношения, казна, появление/исчезновение отрядов, таймеры → 0."""
    ev = []
    for a, b in zip(recs, recs[1:]):
        d = b['day']
        for i, (x, y) in enumerate(zip(a['owners'], b['owners'])):
            if x != y:
                ev.append([d, 'owner', i, x, y])
        for ta, tb in zip(a['tribes'], b['tribes']):
            if ta['relation'] != tb['relation']:
                ev.append([d, 'relation', ta['id'], ta['relation'], tb['relation']])
            if ta['jewel'] != tb['jewel']:
                ev.append([d, 'jewel', ta['id'], ta['jewel'], tb['jewel']])
        ka = {u['ptr']: u for u in a['units']}
        kb = {u['ptr']: u for u in b['units']}
        for p in kb.keys() - ka.keys():
            u = kb[p]
            ev.append([d, 'unit+', u['tribe'], u['armies'], u['town'], u['men']])
        for p in ka.keys() - kb.keys():
            u = ka[p]
            ev.append([d, 'unit-', u['tribe'], u['armies'], u['prov'], u['men']])
    return ev


def growth_steps(recs):
    """Шаги роста (lastGrowthTime сменился): Δt и армии своих провинций до/после — для сверки AIProvince_Grow."""
    out = []
    for a, b in zip(recs, recs[1:]):
        for t in range(1, 8):
            A, B = a['tribes'][t].get('ai'), b['tribes'][t].get('ai')
            if A and B and A['lastGrowthTime'] != B['lastGrowthTime']:
                out.append({'day': b['day'], 'tribe': t, 'dt': B['lastGrowthTime'] - A['lastGrowthTime'],
                            'before': own_rows(a, t), 'after': own_rows(b, t)})
    return out


def scenario_trace(sid, every_full=None):
    D = SC / sid
    recs = jl(D / 'ai.jsonl')
    meta = json.loads((D / 'meta.json').read_text()) if (D / 'meta.json').exists() else {}
    if not recs:
        return None
    full = recs if every_full is None else [r for r in recs if (r['day'] - recs[0]['day']) % every_full == 0]
    return {
        'id': sid, 'from': meta.get('src') or meta.get('before'), 'edited': meta.get('edited'),
        'saves': [{k: s[k] for k in ('file', 'day', 'date')} for s in meta.get('saves', [])],
        'missedDays': meta.get('missed'),
        'days': [compact_day(r) for r in recs],
        'full': [full_day(r) for r in full],
        'events': events(recs),
        'growth': growth_steps(recs),
    }


def aiprov_record():
    D = SC / 'long'
    ap = json.loads((D / 'aiprov.json').read_text())
    recs = {r['day']: r for r in jl(D / 'ai.jsonl')}
    marks = []
    for day, provs in sorted(ap.items(), key=lambda x: int(x[0])):
        day = int(day)
        rec = recs[day]
        rows, bad = [], []
        for i, con in sorted(provs.items(), key=lambda x: int(x[0])):
            i = int(i)
            o = rec['owners'][i]
            c = con.get(NAMES[o])
            p = rec['tribes'][o]['ai']['provs'][i]      # [army, rem, days, cap, fade, unit, timer, prov]
            row = {'prov': i, 'owner': o, 'console': c, 'memory': [p[2], cap(p[2], p[3], p[4]), p[0]],
                   'allTribes': con}
            rows.append(row)
            if not c or c[0] != p[2] or c[2] != p[0] or c[1] != cap(p[2], p[3], p[4]):
                bad.append(i)
        marks.append({'day': day, 'date': f'{day // 365}/{day % 365 // 20 + 1:02d}/{day % 365 % 20 + 1:02d}',
                      'provinces': rows, 'mismatch': bad})
    return {'source': 'work/11-ai/scenarios/long (aiprov.json — консоль; memory — ai.jsonl той же даты)',
            'columns': {'console': '[дни от столицы, OPTIMAL FORCE, ACTUAL FORCE] строки владельца',
                        'memory': '[days, cap по формуле ai.md §4 из полей cAIProvince, army]'},
            'marks': marks}


def enter_record(sid):
    D = SC / sid
    if not (D / 'province.json').exists():
        return None
    meta = json.loads((D / 'meta.json').read_text())
    snaps = json.loads((D / 'province.json').read_text())
    owner = meta['owner']
    out = {k: meta.get(k) for k in ('id', 'src', 'prov', 'how', 'owner', 'armyBefore', 'armyInside', 'armyAfterOldOwner',
                                     'ownerAfter', 'armyAfter', 'rngBefore', 'aliveLastSnap', 'err')}
    out['exitLog'] = [l for l in meta.get('exitLog', []) if 'Before' in l or 'After' in l or 'surr' in l or 'Battle' in l]
    out['snapshots'] = []
    for s in snaps:
        men = s['men']
        ai = {int(i): v for i, v in men.items() if v['tribe'] == owner}
        by_caste = {}
        for v in ai.values():
            by_caste[v['caste']] = by_caste.get(v['caste'], 0) + 1
        bld = {}
        for v in ai.values():
            if v['building'] and v['building'] != 0xffff:
                bld.setdefault(v['building'], []).append(v['caste'])
        out['snapshots'].append({
            'frame': s['frame'], 'rng': s['rng'], 'lists': s['lists'],
            'aiMen': len(ai), 'aiByCaste': dict(sorted(by_caste.items())),
            'aiInBuildings': {b: {'name': s['buildings'].get(str(b), {}).get('name'), 'castes': sorted(c)}
                              for b, c in sorted(bld.items())},
            'men': {i: {k: v[k] for k in ('caste', 'tribe', 'xp', 'hp', 'mhp', 'att', 'def', 'building', 'x', 'y', 'leader', 'sphere')}
                    for i, v in sorted(men.items(), key=lambda x: int(x[0]))},
        })
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    w = lambda name, obj: (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n')
    if (SC / 'long/aiprov.json').exists():
        w('aiprov.json', aiprov_record())
    t = scenario_trace('daily')
    if t:
        w('trace-daily.json', t)
    t = scenario_trace('long', every_full=50)
    if t:
        w('trace-long.json', t)
    for sid in ('attack-neutral', 'attack-player-empty', 'attack-player-men', 'declare-war', 'date-jump'):
        t = scenario_trace(sid, every_full=5)
        if t:
            w(f'{sid}.json', t)
    ent = [e for e in (enter_record(s) for s in sorted(p.name for p in SC.iterdir() if p.name.startswith('enter-'))) if e]
    if ent:
        w('enter.json', ent)
    for p in sorted(OUT.glob('*.json')):
        print(p.name, p.stat().st_size)


if __name__ == '__main__':
    main()
