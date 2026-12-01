#!/usr/bin/env python3
"""Этап 41, кусок А (критерий 9): мирное присоединение — Province_ChangeOwner с флагом 0 (люди переходят как есть).

  python3 -I stages/41-verify-tails/src/annex_oracle.py <сцена…>      # сеансы эталона (под блокировкой этапа 0)
  python3 -I stages/41-verify-tails/src/annex_oracle.py list
  python3 -I stages/41-verify-tails/src/part_a.py slice-annex          # срезы → stages/41-verify-tails/out/records-a/<сцена>.json
  python3 -I stages/41-verify-tails/src/annex_oracle.py lab [сцена…]   # → port/states/battles/a41-<сцена>.json

Сцены:
  a-annex — союзник ≥ ALLIED_JOIN_YEARS лет отдаёт провинцию (Realm_DailyTick 0x81f94a0 → Province_Annex 0x81d69a0:
            AISpawnArmy + AIPlaceWorkers, ChangeOwner(…, 0), Governor_Run) — закрытая провинция; подмостки — правка .tsg:
            союз игрока с Axocopan (1) с датой «3653 суток назад» (через сутки — 3654 = 7·522). После присоединения —
            сохранение annexed.tsg (люди провинции по .tsg), вход в неё (что видит играющий) и выход.
  a-m9    — развязка М9 (cMission_Josda_Pre Start 0x821ce60: ChangeOwner(38, игрок, 0)) в ОТКРЫТОЙ провинции с чужими:
            подмостки — правка .tsg: владелец 38 — игрок, люди 38 остаются нейтралами (племя 7), как при входе отрядом
            в нейтральную 38; вход → Start → люди 38 переходят к игроку как есть.
Механика — съёмщик этапа 28 (stages/28-verify-late/src/late_oracle.py, вызывается как модуль, не правится), как у куска Б
(b_oracle.py). Своё: шаги until_annex / enter_annexed, снимок провинции с постройкой и местом работы каждого человека.
Память игры только читается.
"""
import json, struct, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
S28 = REPO / 'stages/28-verify-late/src'
sys.path.insert(0, str(S28))
import llib  # noqa: E402
llib.WORK = llib.MAIN / 'work/41-verify-tails/a'
import late_oracle as L  # noqa: E402

MAIN = llib.MAIN
WA = llib.WORK
L.SC = WA / 'scenes'
OUT = REPO / 'stages/41-verify-tails/out'
RECS = OUT / 'records-a'
W12 = MAIN / 'work/12-missions/scenarios'
LAB = REPO / 'port/states/battles'
log = llib.log

ALLY = 1                      # Axocopan: знаком игроку в m11-m9/after (relation 3), 7 провинций
JOIN_DAYS = 3653              # ALLIED_JOIN_YEARS·365 = 3650; 3654 = 7·522 — первые сутки с «кратно 7» после правки


def cur_prov(m):
    return m.u32(llib.CURPROV_ADDR)


def snap_people(s):
    """Люди открытой провинции: списки (отряды, одиночки по номерам) и человек — племя, каста, здоровье, doing, постройка
    (+0xe9, хэндл здания), место работы (+0x100? — нет в llib; не снимается), клетка."""
    m = s.mem
    P = cur_prov(m)
    men = {}
    for i, v in m.men(fields={'hp', 'tribe', 'caste', 'prov', 'x', 'y', 'index', 'doing', 'building', 'leader'}).items():
        if v['prov'] != P:
            continue
        v.pop('prov')
        men[str(v['index'])] = v
    return dict(frame=m.frame(), rng=llib.rng(m), lists={str(k): v for k, v in llib.prov_lists(m, P).items()}, men=men,
                flags={k: x for k, x in m.prov().items() if k != 'ptr'})


def my_inside(s, where, wait=3.0):
    Dd = s.dir_scene
    snap0 = L.prov_snapshot(s)
    snap0['people'] = snap_people(s)
    (Dd / f'province-{where}-0.json').write_text(json.dumps(snap0, separators=(',', ':')))
    s.ev('inside0', where=where, by=snap0['by'], pframe=snap0['frame'], mh=s.mh())
    L.dismiss_scrolls(s, where)
    s.live(f'sleep {wait}')
    L.dismiss_scrolls(s, where)
    snap1 = L.prov_snapshot(s)
    snap1['people'] = snap_people(s)
    (Dd / f'province-{where}-1.json').write_text(json.dumps(snap1, separators=(',', ':')))
    s.shot(f'inside-{where}', park=(400, 560))
    s.ev('inside1', where=where, by=snap1['by'], mh=s.mh())
    out = L.exit_province(s)
    s.ev('exited', where=where, log=out[-40:], mh=s.mh(), owners=llib.owners(s.mem))


L.inside = my_inside
_do_step = L.do_step


def do_step(s, st, meta):
    kind = st[0]
    if kind == 'until_annex':
        n0 = llib.owners(s.mem).count(0)
        own0 = llib.owners(s.mem)
        s.run_until(lambda x: llib.owners(s.mem).count(0) > n0, label='annex', timeout=st[1] if len(st) > 1 else 600)
        own1 = llib.owners(s.mem)
        got = [i for i, (a, b) in enumerate(zip(own0, own1)) if a != b and b == 0]
        s.annexed = got[0] if got else None
        s.ev('annexed', prov=s.annexed, owners=own1, log=L.clean(s.since())[-20:])
        L.milestone(s, s.dir_scene, meta, 'annexed')
        row = dict(step=['until_annex', s.annexed], day=s.day(), date=llib.fmt_day(s.day()), rng=llib.rng(s.mem), frame=s.mem.frame())
        meta['steps'].append(row)
        log(f'  шаг until_annex → {row["date"]}: провинция {s.annexed}')
        return
    if kind == 'enter_annexed':
        return _do_step(s, ('enter', s.annexed, st[1] if len(st) > 1 else 3.0), meta)
    return _do_step(s, st, meta)


L.do_step = do_step

ANNEX_JS = (f'const me = g.tribes[0], t = g.tribes[{ALLY}]; me.relation[{ALLY}] = 5; t.relation[0] = 5; '
            f'me.modification[{ALLY}] = r.day - {JOIN_DAYS}; t.modification[0] = r.day - {JOIN_DAYS};')
M9_JS = 'r.provinces.items[38].owner = 0;'

SCENES = {
    'a-annex': dict(desc='Мирное присоединение: m11-m9/after этапа 12 + правка (союз с Axocopan 3653 суток) → сутки → Province_Annex: провинция Axocopan — игроку (annexed.tsg) → вход в неё → выход',
                    base=W12 / 'm11-m9' / 'after.tsg', js=ANNEX_JS, prep=None, run=[('until_annex', 600), ('enter_annexed', 4.0), ('days', 1)]),
    'a-m9': dict(desc='Развязка М9 в открытой провинции с чужими: m11-m9/after этапа 12 + правка (38 — игроку, люди 38 — нейтралы) → вход в 38: Start М9 → ChangeOwner(38, 0, 0) → выход',
                 base=W12 / 'm11-m9' / 'after.tsg', js=M9_JS, prep=None, run=[('enter', 38, 4.0), ('days', 1)]),
}
L.SCENES.update(SCENES)


def run_scene(sid):
    sc = SCENES[sid]
    Dd = L.fresh(sid)
    js = f'r.msPerDay = {L.MS_PER_DAY};' + (sc.get('js') or '')
    L.edit_tsg(sc['base'], Dd / 'base.tsg', js)
    (Dd / 'scene.json').write_text(json.dumps(dict(id=sid, desc=sc['desc'], base=str(Path(sc['base']).relative_to(MAIN)),
                                                   edited=js, prep=sc['prep'], run=sc['run']), ensure_ascii=False, indent=1) + '\n')
    orig = L.load_session

    def ls(rid, src, idle=900):
        s = orig(rid.replace('s28-', 's41a-'), src, idle)
        s.sid = sid
        return s
    L.load_session = ls
    try:
        L.put(Dd / 'base.tsg', Dd / 'before.tsg')
        L.session(sid, Dd, 'run', Dd / 'before.tsg', sc['run'], True)
    finally:
        L.load_session = orig


def slice_scene(sid):
    """Срез сцены: как у этапа 28 (шаги, события, сутки) + снимки людей провинции с постройкой (people)."""
    import shutil
    Dd = L.SC / sid
    L.OUT = OUT / '_tmp-a'
    L.slice_scene(sid)
    p = L.OUT / 'records' / f'{sid}.json'
    rec = json.loads(p.read_text())
    shutil.rmtree(L.OUT)
    people = {}
    for q in sorted(Dd.glob('province-*.json')):
        d = json.loads(q.read_text())
        if 'people' in d:
            pp = d['people']
            people[q.stem] = dict(frame=pp['frame'], rng=pp['rng'], lists=pp['lists'],
                                  men={k: [v['tribe'], v['caste'], 1 if v['hp'] > 0 and v['doing'] not in (2, 10) else 0, v['building']]
                                       for k, v in pp['men'].items()})
    rec['people'] = people
    RECS.mkdir(parents=True, exist_ok=True)
    q = RECS / f'{sid}.json'
    q.write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    log(f'{q}: {len(rec["daily"])} суток, {len(rec["events"])} событий, снимков людей {len(people)}, {q.stat().st_size} байт')


def slice_all():
    for p in sorted(L.SC.iterdir()):
        if (p / 'run.json').exists():
            slice_scene(p.name)


def lab_desc(sid):
    Dd = L.SC / sid
    sc = json.loads((Dd / 'scene.json').read_text())
    files = {'X': Dd / 'before.tsg', 'annexed': Dd / 'annexed.tsg', 'after': Dd / 'after.tsg'}
    d = dict(name=f'a41/{sid}', description=f'Этап 41 (кусок А): {sc["desc"]}. X — сохранение эталона перед событием (before.tsg), '
                                             f'annexed — сразу после присоединения (если есть), after — после прогона эталона.',
             origin='oracle', recreate=f'python3 -I stages/41-verify-tails/src/annex_oracle.py {sid} && '
                                       f'python3 -I stages/41-verify-tails/src/annex_oracle.py lab {sid}',
             files={k: dict(file=str(p.relative_to(MAIN / 'work')), sha256=L.sha(p)) for k, p in files.items() if p.exists()})
    (LAB / f'a41-{sid}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    log(f'a41/{sid}: {list(d["files"])}')


if __name__ == '__main__':
    args = sys.argv[1:]
    done = lambda: [p.name for p in sorted(L.SC.iterdir()) if (p / 'run.json').exists()]
    if not args or args == ['list']:
        print('\n'.join(f'{k}: {v["desc"]}' for k, v in SCENES.items()))
    elif args[0] == 'lab':
        for a in args[1:] or done():
            lab_desc(a)
    elif args[0] == 'slice':
        for a in args[1:] or done():
            slice_scene(a)
    else:
        for a in args:
            llib.stop_check()
            log(f'=== {a}')
            run_scene(a)
