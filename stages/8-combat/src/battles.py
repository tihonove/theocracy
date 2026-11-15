#!/usr/bin/env python3
"""Бои «N на N» (критерий 8): своё войско против племени 1 в провинции 25, запись по кадрам из памяти игры.

  python3 -I stages/8-combat/src/battles.py setup B1 [B2…]     # новая партия, killtribe 0, консолью две стороны, Realm, start.tsg
  python3 -I stages/8-combat/src/battles.py run B1 [B2…] [--reps 3]
  python3 -I stages/8-combat/src/battles.py summary             # → stages/8-combat/out/records/battles.json
  python3 -I stages/8-combat/src/battles.py list

setup: Prophecy → провинция 25 (вид 1) → консоль `killtribe 0` (иначе одиночный враг сразу сдаётся, этап 4) → своя сторона
`man <каста> 0 <n>` у точки L, враги `man <каста> 1 <n>` у точки R (≈12 клеток, вне обзора — проверяется по памяти: никто
не двинулся за 3 с) → [предмет: `mitem`, подобрать правым кликом] → Realm → сохранение → work/8-combat/battles/<B>/start.tsg.
run: Load start.tsg → провинция → калибровка вида 1 → рамка вокруг своих (проверка maninfo) → правый клик по врагу
(приказ «атаковать») → запись по кадрам всех людей боя до гибели одной стороны (или 150 с) → Realm → after.tsg.
"""
import argparse, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

ROOT = WORK / 'battles'
REC = REPO / 'stages/8-combat/out/records'
L, R = (250, 470), (500, 470)
CAL = (400, 300)

# бой: (своя сторона [(каста, n)], враг [(каста, n)], предметы своим [(mitem id)], описание)
BATTLES = {
    'B1': ([('swordsman', 1)], [('swordsman', 1)], [], '1 на 1 мечники'),
    'B2': ([('swordsman', 5)], [('swordsman', 5)], [], '5 на 5 мечники'),
    'B3': ([('archer', 5)], [('swordsman', 5)], [], '5 лучников против 5 мечников'),
    'B4': ([('swordsman', 5), ('archer', 3), ('spearman', 2)], [('swordsman', 5), ('archer', 3), ('spearman', 2)], [],
           '10 на 10 смешанный: 5 мечников, 3 лучника, 2 копейщика'),
    'B5': ([('swordsman', 1)], [('swordsman', 1)], [15], '1 на 1 мечники, у своего Axe of Nature (mitem 15)'),
    'B6': ([('archer', 1)], [('swordsman', 1)], [34], 'лучник со Snake Bow (mitem 34, яд) против мечника'),
    'B7': ([('swordsman', 1)], [('swordsman', 2)], [9], 'мечник с Immortal Shield (mitem 9, HP +300, потолок 300) против 2 мечников'),
    'B8': ([('swordsman', 1)], [('archer', 3)], [10], 'мечник с Shield of Four Winds (mitem 10) против 3 лучников'),
    'B9': ([('swordsman', 1)], [('swordsman', 2)], [43], 'мечник с Earring of Life (mitem 43, +1 HP/кадр) против 2 мечников'),
}
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'speed', 'st', 'mst', 'hp', 'mhp', 'att', 'matt', 'def', 'mdef', 'xp',
          'target', 'atkTarget', 'cooldown', 'tribe', 'caste', 'appeared', 'building', 'dir', 'poisoned', 'bonus', 'lead',
          'nitems', 'stun'}


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.5')


def maninfo(s):
    t = s.console('maninfo', 'Index', at=(780, 580))
    d = {}
    for l in t:
        for k, v in re.findall(r'(\w+) : (-?\d+)', l):
            d[k] = int(v)
        m = re.search(r'XP: (\d+)  HP: (\d+)/(\d+)  ST: (\d+)/(\d+)  ATT: (\d+)/(\d+)  DEF: (\d+)/(\d+)', l)
        if m:
            d['stats'] = list(map(int, m.groups()))
    return d


def setup(bid):
    """Своя сторона (после killtribe 0) и предметы → Realm → start.tsg. Враги — в прогоне (консолью), иначе бой начнётся
    до сохранения: «Battle situation begin» сразу, как враг появился в обзоре (разведка s8-B1-setup)."""
    own, foe, items, desc = BATTLES[bid]
    D = ROOT / bid
    D.mkdir(parents=True, exist_ok=True)
    s = Session(f's8-{bid}-setup', scen=('menu', 'prophecy', 'province'))
    try:
        m = s.mem
        s.console('killtribe 0', at=(400, 300))
        s.live('sleep 3')
        idx = []
        for k, (caste, n) in enumerate(own):
            before = set(m.men())
            s.console(f'man {caste} 0 {n}', 'created', at=(L[0] + 40 * k, L[1] - 25 * k))
            idx += sorted(set(m.men()) - before)
        notes = {}
        if items:
            # предметы: у указателя (сдвиг ≈ −15, −18, этап 4); свой выбран рамкой → правый клик по предмету
            box(s, L[0] - 60, L[1] - 70, L[0] + 60, L[1] + 20)
            for k, it in enumerate(items):
                px, py = L[0] + 60 + 50 * k, L[1] + 30
                s.console(f'mitem {it}', 'added', at=(px, py))
                s.live(f'move {px - 15} {py - 18}', 'sleep 0.3', f'rclick {px - 15} {py - 18}', 'sleep 6')
            notes['maninfo'] = maninfo(s)
        notes['men'] = m.men(set(idx))
        s.shot('setup', park=(700, 590))
        put(s.dir / 'setup.png', D / 'setup.png')
        s.to_realm()
        put(s.save(0), D / 'start.tsg')
        (D / 'setup.json').write_text(json.dumps(dict(id=bid, desc=desc, own=idx, foe=foe, notes=notes,
                                                      run=str(s.dir.relative_to(MAIN))), indent=1, ensure_ascii=False))
        log(bid, 'свои', idx)
    finally:
        s.quit()


def run(bid, rep):
    sj = json.loads((ROOT / bid / 'setup.json').read_text())
    own = sj['own']
    D = ROOT / bid / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    tmp = D / 'in'
    put(ROOT / bid / 'start.tsg', tmp / 'save00.tsg')
    s = Session(f's8-{bid}-r{rep}', scen=('menu',), saves=tmp)
    meta = dict(battle=bid, rep=rep, desc=sj['desc'], start=f'battles/{bid}/start.tsg', own=own)
    tr = None
    try:
        m = s.mem
        s.load(0)
        meta['frameEnter'] = m.frame() + 1
        s.to_province()
        known = set(m.men())
        tr = Tracer(m, D / 'trace.jsonl', idx=set(own), fields=FIELDS, period=0.001, known=known)
        meta['spawn'] = []
        for k, (caste, n) in enumerate(sj['foe']):
            at = (R[0] - 40 * k, R[1] - 25 * k)
            f0 = m.frame()
            s.console(f'man {caste} 1 {n}', 'created', at=at)
            meta['spawn'].append(dict(cmd=f'man {caste} 1 {n}', screen=list(at), frameBefore=f0, frameAfter=m.frame()))
        meta['foe'] = sorted(set(m.men()) - known)
        t0 = time.time()
        s.mark()
        ok = s.live('wait_log "Battle situation end" 150')
        meta['battleEndLog'] = ok
        meta['frameBattleEndSeen'] = m.frame()
        s.live('wait_log "Shell Restored to Realm Shell" 20', 'sleep 1.5')
        tr.stop()
        tr = None
        s.shot('summary')
        s.live('click 400 423', 'sleep 2.5')
        s.shot('after-ok', park=REALM_PARK)
        txt = s.since()
        meta['log'] = [l for l in txt.splitlines() if re.search(r'Battle|GAME OVER|MESSAGE|Shell|surrender|Died', l)]
        meta['gameOver'] = 'GAME OVER' in txt
        if not meta['gameOver']:
            put(s.save(1), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = str(e)
        log('ОШИБКА', bid, rep, e)
        if tr:
            tr.stop()
    finally:
        s.quit()
    for f in ('summary.png', 'after-summary.png', 'after-ok.png', 'game.log'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    if (D / 'trace.jsonl').exists():
        meta.update(analyse(D / 'trace.jsonl', own, meta.get('foe', [])))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(bid, rep, {k: meta.get(k) for k in ('ok', 'frameOrder', 'frameEnd', 'frames', 'survivors', 'gameOver', 'missing')})
    return meta


def dead(v):
    return v['hp'] <= 0 or v['doing'] in (2, 10)


def analyse(path, own, foe):
    rows = [json.loads(l) for l in open(path)]
    seq = [(r['f'], {int(k): v for k, v in r['men'].items()}) for r in rows]
    fs = [f for f, _ in seq]
    # начало боя — первый кадр, где есть живой враг (появился консолью)
    order = next((f for f, mm in seq if any(i in mm and not dead(mm[i]) for i in foe)), None)
    end = None
    deaths, hits = {}, []
    prev = None
    for f, mm in seq:
        if prev:
            for i, v in mm.items():
                p = prev.get(i)
                if p and v['hp'] != p['hp']:
                    hits.append([f, i, p['hp'], v['hp'], v['xp'] - p['xp']])
                if p and v['xp'] != p['xp'] and v['hp'] == p['hp']:
                    hits.append([f, i, v['hp'], v['hp'], v['xp'] - p['xp']])
                if p and dead(v) and not dead(p):
                    deaths[i] = f
        so = [i for i in own if i in mm and not dead(mm[i]) and mm[i]['tribe'] == 0]
        sf = [i for i in foe if i in mm and not dead(mm[i]) and mm[i]['tribe'] == 1]
        if end is None and order and f > order and (not so or not sf):
            end = f
        prev = mm
    last = seq[-1][1]
    fin = {i: {k: last[i][k] for k in ('tribe', 'caste', 'hp', 'mhp', 'st', 'mst', 'att', 'matt', 'def', 'mdef', 'xp', 'doing',
                                       'x', 'y')} for i in last}
    first_tribe = {}
    for f, mm in seq:
        for i, v in mm.items():
            first_tribe.setdefault(i, (v['tribe'], v['caste']))
    converted = {i: dict(frame=next(f for f, mm in seq if i in mm and mm[i]['tribe'] != first_tribe[i][0]),
                         was=first_tribe[i], now=[last[i]['tribe'], last[i]['caste']])
                 for i in last if last[i]['tribe'] != first_tribe[i][0] and not dead(last[i])}
    return dict(frameFirst=fs[0], frameLast=fs[-1], frameOrder=order, frameEnd=end,
                frames=(end - order) if (end and order) else None,
                survivors=dict(own=[i for i in own if i in last and not dead(last[i]) and i not in converted],
                               foe=[i for i in foe if i in last and not dead(last[i]) and i not in converted]),
                converted=converted,
                deaths=deaths, final=fin, events=hits, missing=fs[-1] - fs[0] + 1 - len(fs))


def summary():
    out = {}
    for bid in BATTLES:
        if not (ROOT / bid / 'setup.json').exists():
            continue
        sj = json.loads((ROOT / bid / 'setup.json').read_text())
        sj['sides'] = dict(own=sj['own'], foe=sj['foe'])
        reps = []
        for D in sorted((ROOT / bid).glob('rep*')):
            if (D / 'meta.json').exists():
                mm = json.loads((D / 'meta.json').read_text())
                if (D / 'trace.jsonl').exists() and mm.get('foe'):
                    mm.update(analyse(D / 'trace.jsonl', mm['own'], mm['foe']))
                    (D / 'meta.json').write_text(json.dumps(mm, indent=1, ensure_ascii=False))
                reps.append({k: mm.get(k) for k in ('rep', 'ok', 'frameEnter', 'frameOrder', 'frameEnd', 'frames', 'survivors',
                                                     'deaths', 'converted', 'final', 'events', 'missing', 'spawn', 'foe', 'gameOver', 'log', 'error')})
        out[bid] = dict(desc=sj['desc'], sides=sj['sides'], start={str(i): v for i, v in sj['notes']['men'].items()},
                        setupNotes={k: v for k, v in sj['notes'].items() if k != 'men'}, reps=reps)
        out[bid]['sides'] = dict(own=sj['own'], foe=sj['foe'])
    REC.mkdir(parents=True, exist_ok=True)
    (REC / 'battles.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    for bid, b in out.items():
        log(bid, b['desc'], [(r.get('frames'), r.get('survivors'), r.get('missing')) for r in b['reps']])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['setup', 'run', 'summary', 'list'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--reps', type=int, default=3)
    ap.add_argument('--from-rep', type=int, default=1)
    a = ap.parse_args()
    ids = a.ids or list(BATTLES)
    if a.task == 'setup':
        for b in ids:
            stop_check()
            setup(b)
    elif a.task == 'run':
        for b in ids:
            for k in range(a.from_rep, a.from_rep + a.reps):
                stop_check()
                run(b, k)
    elif a.task == 'summary':
        summary()
    else:
        for k, v in BATTLES.items():
            print(k, v)


if __name__ == '__main__':
    main()
