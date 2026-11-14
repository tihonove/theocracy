#!/usr/bin/env python3
"""Отряд под командиром (кусок В2, п. 3): собрать отряд кнопкой GROUP, снять leadPct и поля подчинённых, марш и бой отряда.

  python3 -I stages/8-combat/src/squad.py setup             # новая партия → squad/start.tsg (+ кадры панели отряда)
  python3 -I stages/8-combat/src/squad.py march [--reps 2]  # Load → рамка (выделяет ведущего) → правый клик в точку → запись
  python3 -I stages/8-combat/src/squad.py fight [--reps 2]  # Load → консолью 5 врагов-мечников рядом → запись боя
  python3 -I stages/8-combat/src/squad.py summary           # → stages/8-combat/out/records/squad.json

setup: Prophecy → провинция 25 → `killtribe 0` → консолью `man commander 0 1`, `man swordsman 0 5` у (300,470) (подмостки) →
рамка вокруг всех → кнопка GROUP боковой панели (720,446; этап 14, набор a5-new) → поля leader/lead/max из памяти →
Realm → сохранение. GROUP = команда провинции 0x29 (mechanics.md §5.2).
"""
import argparse, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

ROOT = WORK / 'squad'
START = ROOT / 'start.tsg'
REC = REPO / 'stages/8-combat/out/records'
CAL = (400, 300)
SPAWN = (300, 470)
GROUP_BTN = (720, 446)
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'speed', 'st', 'mst', 'hp', 'mhp', 'att', 'matt', 'def', 'mdef', 'xp',
          'leader', 'lead', 'tribe', 'caste', 'dir', 'target', 'atkTarget', 'cooldown', 'destX', 'destY'}
MARCH_TO = (560, 400)      # точка экрана для марша: открытая трава правее статуи (≈ 10 клеток вправо, 6 рядов вверх)
FOE_AT = (560, 500)        # точка появления врагов в бою отряда


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.8')


def setup():
    ROOT.mkdir(parents=True, exist_ok=True)
    s = Session('s8-squad-setup', scen=('menu', 'prophecy', 'province'))
    meta = dict(console=[])
    try:
        m = s.mem
        s.console('killtribe 0', at=(400, 300))
        meta['console'].append('killtribe 0')
        s.live('sleep 2')
        k0 = set(m.men())
        s.console('man commander 0 1', 'created', at=SPAWN)
        comm = sorted(set(m.men()) - k0)
        k1 = set(m.men())
        s.console('man swordsman 0 5', 'created', at=SPAWN)
        sw = sorted(set(m.men()) - k1)
        meta['console'] += [f'man commander 0 1 @ {SPAWN}', f'man swordsman 0 5 @ {SPAWN}']
        meta['commander'], meta['swordsmen'] = comm, sw
        idx = set(comm + sw)
        meta['before'] = m.men(idx, fields=FIELDS)
        xs = [v['x'] for v in meta['before'].values()]
        ys = [v['y'] for v in meta['before'].values()]
        c = s.rclick_cell(*CAL)
        ox, oy = c[4] - CAL[0], c[5] - CAL[1]
        meta['calib'] = [ox, oy]
        s.live('move 600 590', 'sleep 0.3', 'key space', 'sleep 0.8')   # пробел — показать боковую панель (этап 14, a5-new)
        box(s, 32 * min(xs) - ox - 30, 10 * min(ys) - oy - 50, 32 * max(xs) - ox + 30, 10 * max(ys) - oy + 15)
        s.shot('sel-all', park=(600, 590))
        s.mark()
        s.live(f'move {GROUP_BTN[0]} {GROUP_BTN[1]}', 'sleep 0.3', f'click {GROUP_BTN[0]} {GROUP_BTN[1]}', 'sleep 1.5')
        meta['groupLog'] = [l for l in s.since().splitlines() if l.strip()][:20]
        s.shot('lead-panel', park=(600, 590))
        time.sleep(1)
        meta['after'] = m.men(idx, fields=FIELDS)
        log('после GROUP', {i: (v['leader'] != 0, v['lead'], v['mhp'], v['mst'], v['matt'], v['mdef']) for i, v in meta['after'].items()})
        s.to_realm()
        put(s.save(0), START)
        meta['ok'] = True
    finally:
        s.quit()
    for f in ('sel-all.png', 'lead-panel.png', 'game.log'):
        if (s.dir / f).exists():
            put(s.dir / f, ROOT / f'setup-{f}')
    meta['run'] = str(s.dir.relative_to(MAIN))
    (ROOT / 'setup.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))


def session_from_start(name, D):
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    put(START, D / 'in' / 'save00.tsg')
    s = Session(name, scen=('menu',), saves=D / 'in')
    s.load(0)
    f = s.mem.frame()
    s.to_province()
    c = s.rclick_cell(*CAL)
    return s, f + 1, [c[4] - CAL[0], c[5] - CAL[1]]


def march(rep):
    sj = json.loads((ROOT / 'setup.json').read_text())
    comm, sw = sj['commander'], sj['swordsmen']
    idx = set(comm + sw)
    D = ROOT / 'march' / f'rep{rep}'
    s, fe, (ox, oy) = session_from_start(f's8-squad-march-r{rep}', D)
    meta = dict(kind='march', rep=rep, frameEnter=fe, calib=[ox, oy], commander=comm, swordsmen=sw)
    tr = None
    try:
        m = s.mem
        mm = m.men(idx)
        xs = [v['x'] for v in mm.values()]
        ys = [v['y'] for v in mm.values()]
        meta['start'] = {i: [v['x'], v['y'], v['mode'], v['status'], v['leader'] != 0] for i, v in mm.items()}
        box(s, 32 * min(xs) - ox - 30, 10 * min(ys) - oy - 50, 32 * max(xs) - ox + 30, 10 * max(ys) - oy + 15)
        s.shot('selected', park=(600, 590))
        tr = Tracer(m, D / 'trace.jsonl', idx=idx, fields=FIELDS, period=0.001)
        time.sleep(0.3)
        s.mark()
        meta['frameClickBefore'] = m.frame()
        s.live(f'move {MARCH_TO[0]} {MARCH_TO[1]}', 'sleep 0.2', f'rclick {MARCH_TO[0]} {MARCH_TO[1]}', 'sleep 0.3')
        meta['frameClickAfter'] = m.frame()
        meta['rclickLog'] = [l for l in s.since().splitlines() if 'Actual position' in l or 'NAME' in l]
        # до остановки: все в Rest/Follow-0xd 60 кадров подряд или 60 с
        t0 = time.time()
        still = 0
        last = None
        while time.time() - t0 < 60:
            mm = m.men(idx, fields={'x', 'y'})
            pos = tuple(sorted((i, v['x'], v['y']) for i, v in mm.items()))
            still = still + 1 if pos == last else 0
            last = pos
            if still >= 40 and time.time() - t0 > 5:
                break
            time.sleep(0.05)
        tr.stop(); tr = None
        s.shot('arrived', park=(700, 590))
        meta['end'] = {i: [v['x'], v['y'], v['mode'], v['status'], v['dir']] for i, v in m.men(idx).items()}
        s.to_realm()
        put(s.save(1), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = repr(e)
        log('ОШИБКА', e)
    finally:
        if tr:
            tr.stop()
        s.quit()
    finish(s, D, meta)


def fight(rep):
    sj = json.loads((ROOT / 'setup.json').read_text())
    comm, sw = sj['commander'], sj['swordsmen']
    idx = set(comm + sw)
    D = ROOT / 'fight' / f'rep{rep}'
    s, fe, (ox, oy) = session_from_start(f's8-squad-fight-r{rep}', D)
    meta = dict(kind='fight', rep=rep, frameEnter=fe, calib=[ox, oy], commander=comm, swordsmen=sw, console=[])
    tr = None
    try:
        m = s.mem
        known = set(m.men())
        tr = Tracer(m, D / 'trace.jsonl', idx=idx, fields=FIELDS, period=0.001, known=known)
        f0 = m.frame()
        s.console('man swordsman 1 5', 'created', at=FOE_AT)
        meta['console'].append(f'man swordsman 1 5 @ {FOE_AT}')
        meta['foe'] = sorted(set(m.men()) - known)
        meta['spawn'] = dict(frameBefore=f0, frameAfter=m.frame(), screen=list(FOE_AT))
        s.mark()
        meta['battleEndLog'] = s.live('wait_log "Battle situation end" 150')
        s.live('wait_log "Shell Restored to Realm Shell" 20', 'sleep 1.5')
        tr.stop(); tr = None
        s.shot('summary')
        s.live('click 400 423', 'sleep 2.5')
        s.shot('after-ok', park=REALM_PARK)
        txt = s.since()
        meta['log'] = [l for l in txt.splitlines() if re.search(r'Battle|GAME OVER|surrender|Died', l) and 'Frame Left' not in l]
        meta['gameOver'] = 'GAME OVER' in txt
        if not meta['gameOver']:
            put(s.save(1), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = repr(e)
        log('ОШИБКА', e)
    finally:
        if tr:
            tr.stop()
        s.quit()
    finish(s, D, meta)


def finish(s, D, meta):
    for f in list(s.dir.glob('*.png')) + [s.dir / 'game.log']:
        if f.exists() and not f.name.startswith(('menu', 'wait_frame')):
            put(f, D / f.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(meta.get('kind'), meta.get('rep'), meta.get('ok'), meta.get('error'))


def analyse_march(D, idx):
    rows = [json.loads(l) for l in open(D / 'trace.jsonl')]
    out = {}
    for i in idx:
        k = str(i)
        start = next(r['f'] for r in rows if k in r['men'] and r['men'][k]['mode'] not in (6,) and r['men'][k]['status'] != 13) \
            if any(k in r['men'] and r['men'][k]['status'] != 13 for r in rows) else None
        path, last = [], None
        for r in rows:
            v = r['men'].get(k)
            if v and (v['x'], v['y']) != last:
                path.append([r['f'], v['x'], v['y'], v['mode'], v['status'], v['doing'], v['speed']])
                last = (v['x'], v['y'])
        out[k] = dict(firstNotIdle=start, path=path, last=[rows[-1]['men'][k][f] for f in ('x', 'y', 'mode', 'status', 'dir')])
    return dict(men=out, frameFirst=rows[0]['f'], frameLast=rows[-1]['f'], missing=rows[-1]['f'] - rows[0]['f'] + 1 - len(rows))


def summary():
    sys.path.insert(0, str(HERE))
    from battles import analyse  # noqa — тот же разбор боя, что у B1–B9
    sj = json.loads((ROOT / 'setup.json').read_text())
    idx = sj['commander'] + sj['swordsmen']
    out = dict(setup={k: sj[k] for k in ('console', 'commander', 'swordsmen', 'before', 'after', 'groupLog') if k in sj},
               start='squad/start.tsg', march=[], fight=[])
    for D in sorted((ROOT / 'march').glob('rep*')):
        mm = json.loads((D / 'meta.json').read_text())
        r = {k: mm.get(k) for k in ('rep', 'ok', 'error', 'start', 'end', 'rclickLog', 'frameClickBefore', 'frameClickAfter')}
        if (D / 'trace.jsonl').exists():
            r.update(analyse_march(D, idx))
        out['march'].append(r)
    for D in sorted((ROOT / 'fight').glob('rep*')):
        mm = json.loads((D / 'meta.json').read_text())
        r = {k: mm.get(k) for k in ('rep', 'ok', 'error', 'console', 'foe', 'spawn', 'log', 'gameOver')}
        if (D / 'trace.jsonl').exists() and mm.get('foe'):
            a = analyse(D / 'trace.jsonl', idx, mm['foe'])
            r.update({k: a[k] for k in ('frameOrder', 'frameEnd', 'frames', 'survivors', 'deaths', 'converted', 'final', 'events', 'missing')})
        out['fight'].append(r)
    (REC / 'squad.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    log('march', [(r.get('frameClickAfter'), r.get('missing')) for r in out['march']])
    log('fight', [(r.get('frames'), r.get('survivors')) for r in out['fight']])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['setup', 'march', 'fight', 'summary'])
    ap.add_argument('--reps', type=int, default=2)
    ap.add_argument('--from-rep', type=int, default=1)
    a = ap.parse_args()
    if a.task == 'setup':
        stop_check()
        setup()
    elif a.task in ('march', 'fight'):
        for k in range(a.from_rep, a.from_rep + a.reps):
            stop_check()
            (march if a.task == 'march' else fight)(k)
    else:
        summary()


if __name__ == '__main__':
    main()
