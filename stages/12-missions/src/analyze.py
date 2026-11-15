#!/usr/bin/env python3
"""Срезы для тестов порта из записей съёмки (work/12-missions/scenarios/<id>/) → stages/12-missions/out/records/<id>.json.

  python3 -I stages/12-missions/src/analyze.py [id…]

В срезе: события сеанса (owner/date/брифинги/входы, ГСЧ в момент), трасса обработчика миссий по суткам (строка — только когда
изменились поля миссий/таймеров, владельцы, испанские отряды или счётчик высадок; ГСЧ — на каждой строке), вехи .tsg с полями
обработчика миссий из .tsg (кодек порта: g.missions, r.unk838 = счётчик высадок) и missionstat (разобранный).
Формат миссии в трассе: [день, complete, active, initialized, timeIsActive, endDelay, finished, firstTime] (mlib.mh_state).
Таймер: [день, missionNo, fired, armed, landingsLeft]. День — номер суток (год·365 + месяц·20 + день, с нуля).
"""
import json, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from mlib import WORK, REPO, fmt_day, MISSION_NAMES, TIMER_NAMES  # noqa: E402
from mission_oracle import parse_missionstat  # noqa: E402

SC = WORK / 'scenarios'
OUT = REPO / 'stages/12-missions/out/records'


def tsg_missions(p):
    r = subprocess.run(['node', '--import', './register.mjs', 'peek-tsg.ts', str(p),
                        '({day: r.day, spainEntered: r.unk838, owners: r.provinces.items.map(p => p.owner), mh: g.missions,'
                        ' same: JSON.stringify(g.missions) === JSON.stringify(r.missions2)})'],
                       cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        return {'err': r.stderr[-300:]}
    return json.loads(r.stdout)


def ms_brief(p):
    """missionstat (parse_missionstat) → кратко."""
    if not p:
        return None
    return {'cur': p.get('cur'),
            'timers': [[t.get('Time'), t.get('MissionID'), t.get('Activated'), t.get('Initialized')] for t in p.get('timers', [])],
            'missions': {m['name']: [m.get('TimeCond'), m.get('Complete'), m.get('Active'), m.get('Initialized'),
                                     m.get('TimeIsActive'), m.get('FirstTime')] for m in p.get('missions', [])}}


def trace(D):
    f = D / 'mh.jsonl'
    if not f.exists():
        return []
    rows, last = [], None
    for l in f.read_text().splitlines():
        r = json.loads(l)
        h = r['mh']
        sp = [[u['armies'], u['prov'], u['town'], u['dst']] for u in r['units'] if u['tribe'] == 6]
        key = json.dumps([h['missions'], h['timers'], h['spainEntered'], r['owners'], sp])
        row = {'day': r['day'], 'date': fmt_day(r['day']), 'cur': h['cur'], 'rng': [r['rng']['count'], r['rng']['x']]}
        if key != last:
            row.update(missions=h['missions'], timers=h['timers'], spainEntered=h['spainEntered'], owners=r['owners'], spain=sp)
            last = key
        rows.append(row)
    return rows


def tsg_prov(p, P):
    """Б2: провинция P из .tsg (кодек порта): владелец, globalTable, люди по племени:касте, герои (касты 33…35, имя/предметы),
    предметы на земле (племя 9), здания по племенам, склады с непустым запасом."""
    js = (f'const p = r.provinces.items[{P}], all = []; p.men.forEach((t, ti) => {{ if (!t) return; '
          'for (const g of t.groups) { all.push([ti, g.leader]); for (const m of g.members) all.push([ti, m]); } '
          'for (const m of t.singles) all.push([ti, m]); }); const by = {}; for (const [t, m] of all) { const k = t + ":" + m.caste; '
          'by[k] = (by[k] || 0) + 1; } const bt = {}; for (const b of p.buildings) bt[b.tribe] = (bt[b.tribe] || 0) + 1; '
          '({owner: p.owner, jewel: g.tribes[0].jewel, mana: g.tribes[0].mana, globalTable: p.globalTable, byTribeCaste: by, '
          'heroes: all.filter(([t, m]) => m.caste >= 33 && m.caste <= 35).map(([t, m]) => ({tribe: t, caste: m.caste, x: m.x, y: m.y, '
          'items: m.items, hp: m.cur[0]})), '
          'ground: all.filter(([t, m]) => t === 9).map(([t, m]) => ({caste: m.caste, x: m.x, y: m.y, items: m.items})), '
          'buildingsByTribe: bt, stocks: p.buildings.filter(b => b.stock.some(v => v)).map(b => [b.type, b.tribe, b.stock])})')
    r = subprocess.run(['node', '--import', './register.mjs', 'peek-tsg.ts', str(p), js], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        return {'err': r.stderr[-300:]}
    return json.loads(r.stdout)


def placed(snap):
    """Люди снимка провинции: [племя, каста, x, y, число] (клетки), по убыванию числа."""
    c = {}
    for v in snap.get('men', {}).values():
        k = (v['tribe'], v['caste'], v['x'], v['y'])
        c[k] = c.get(k, 0) + 1
    return sorted([[*k, n] for k, n in c.items()], key=lambda r: (r[0], r[1], r[2], r[3]))


def frames(D):
    """Б2: покадровая трасса исхода (frames.jsonl) — строки, где изменились поля миссии, число окон или флаги боя."""
    f = D / 'frames.jsonl'
    if not f.exists():
        return None
    out, last = [], None
    for l in f.read_text().splitlines():
        r = json.loads(l)
        k = json.dumps([r['m'], r['L'], r['prov']])
        if k != last:
            out.append([r['f'], r['m'], r['L'], r['prov']])
            last = k
    return {'cols': ['frame', 'mission[day,complete,active,initialized,timeIsActive,endDelay,finished,firstTime]', 'scrolls',
                     'prov[owner,battleSituation,battleEnding,battleStatFrames,hostilesPresent]'], 'rows': out}


def slim_event(e):
    e = dict(e)
    if 'log' in e:
        e['log'] = e['log'][-12:]
    return e


def analyze(sid):
    D = SC / sid
    meta = json.loads((D / 'meta.json').read_text())
    rec = {'id': sid, 'src': meta.get('src'), 'edited': meta.get('edited'), 'err': meta.get('err'),
           'gameEnd': meta.get('gameEnd'), 'missionNames': MISSION_NAMES[1:], 'timerNames': TIMER_NAMES,
           'events': [slim_event(e) for e in meta.get('events', [])], 'trace': trace(D), 'missed': meta.get('missed')}
    # missionstat — из файлов ответа как есть (missionstat-<метка>.txt; метки времени журнала срезаются)
    rec['missionstat'] = {}
    for f in sorted(D.glob('missionstat-*.txt')):
        lines = [re.sub(r'^\[\s*[\d.]+\] ', '', l) for l in f.read_text().splitlines()]
        rec['missionstat'][f.stem[12:]] = ms_brief(parse_missionstat(lines))
    rec['saves'] = []
    for s in meta.get('saves', []):
        s = dict(s)
        s['tsg'] = tsg_missions(D / s['file'])
        if meta.get('target') or sid == 'm3-win':
            s['prov'] = tsg_prov(D / s['file'], meta.get('target') or 28)
        rec['saves'].append(s)
    for k in ('landings', 'outcomes', 'exitHow', 'outcomeFrame0', 'frameBeforeExit', 'frameAfterExit', 'rngBeforeEnter',
              'frameBeforeEnter', 'mhBefore', 'mhInside', 'mhAfterExit', 'mhAfter2', 'exitLog', 'enterLog', 'logInside',
              'killtribe', 'rng0', 'mh0', 'dateTo', 'kill', 'log', 'man',
              'target', 'town', 'cmds', 'rngInside', 'objectivesLog', 'rngBeforeCmd', 'mhBeforeCmd', 'mhAtOutcome', 'outcomeFrame',
              'cmdLog', 'outcomeLog', 'ownersAfter', 'noOutcome', 'ownersEnd', 'mhEnd', 'afterOk', 'steps', 'menuAfterCredits',
              'winDay', 'winLog'):
        if k in meta:
            rec[k] = meta[k]
    for p in sorted(D.glob('province*.json')):
        snaps = json.loads(p.read_text())
        snaps = snaps if isinstance(snaps, list) else [snaps]
        rec.setdefault('province', {})[p.stem] = [{**{k: s[k] for k in ('frame', 'rng', 'flags', 'byTribeCaste', 'lists')},
                                                   'placed': placed(s)} for s in snaps]
    rec['frames'] = frames(D)
    if 'landings' in rec:
        for L in rec['landings']:
            for k in ('mhPre', 'mhPost'):
                L.pop(k, None)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{sid}.json').write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(sid, 'trace', len(rec['trace']), 'saves', len(rec['saves']), 'events', len(rec['events']))


if __name__ == '__main__':
    ids = sys.argv[1:] or sorted(p.name for p in SC.iterdir() if p.is_dir() and not p.name.startswith('_') and (p / 'meta.json').exists())
    for i in ids:
        analyze(i)
