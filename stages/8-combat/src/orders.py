#!/usr/bin/env python3
"""Атака по приказу и бег (кусок В2, п. 2): свой мечник далеко от стоящего врага, приказ правым кликом по врагу → mode 4.

  python3 -I stages/8-combat/src/orders.py run A1 [A2] [--reps 2]
  python3 -I stages/8-combat/src/orders.py summary          # → stages/8-combat/out/records/orders.json

Старт — battles/B1/start.tsg (новая партия, killtribe 0, свой мечник №280 в (118,240), mode 6). Прогон: Load → провинция 25 →
калибровка вида 1 → консолью враг-мечник (племя 1) в клетке (x+dx, y+dy) от своего (подмостки) → рамка вокруг своего →
правый клик по врагу → запись по кадрам до гибели одного (или 60 с) → Realm → after.tsg (если не GAME OVER).
"""
import argparse, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

ROOT = WORK / 'orders'
START = WORK / 'battles/B1/start.tsg'
OWN = 280
REC = REPO / 'stages/8-combat/out/records'
CAL = (400, 300)
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'speed', 'st', 'mst', 'hp', 'mhp', 'att', 'def', 'xp', 'target', 'atkTarget',
          'cooldown', 'tribe', 'caste', 'dir', 'run', 'tire', 'destX', 'destY', 'routePos', 'routeLen'}
# постановка: смещение врага от своего в клетках (dx, dy), описание
SETUPS = {
    'A1': ((0, -32), 'враг выше на 32 ряда (16 шагов «вертикали»), вне радиуса Guard; стоит'),
    'A2': ((2, -30), 'враг выше-правее: +2 по x, −30 рядов, вне радиуса Guard; стоит'),
}


def box(s, x, y):
    s.live(f'move {x - 22} {y - 48}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {x} {y - 20}', 'sleep 0.2',
           f'move {x + 22} {y + 10}', 'sleep 0.3', 'up', 'sleep 0.5')


def run(aid, rep):
    (dx, dy), desc = SETUPS[aid]
    D = ROOT / aid / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    put(START, D / 'in' / 'save00.tsg')
    s = Session(f's8-ord-{aid}-r{rep}', scen=('menu',), saves=D / 'in')
    meta = dict(setup=aid, rep=rep, desc=desc, start='battles/B1/start.tsg', own=OWN, console=[])
    tr = None
    try:
        m = s.mem
        s.load(0)
        meta['frameEnter'] = m.frame() + 1
        s.to_province()
        c = s.rclick_cell(*CAL)
        ox, oy = c[4] - CAL[0], c[5] - CAL[1]
        meta['calib'] = dict(mm=list(c[2:4]), pp=list(c[4:6]), offset=[ox, oy])
        a = m.men({OWN})[OWN]
        sx, sy = 32 * a['x'] - ox, 10 * a['y'] - oy
        box(s, sx, sy)                       # выделить своего ДО появления врага
        tx, ty = a['x'] + dx, a['y'] + dy
        ex, ey = 32 * tx - ox, 10 * ty - oy
        known = set(m.men())
        tr = Tracer(m, D / 'trace.jsonl', idx={OWN}, fields=FIELDS, period=0.001, known=known)
        f0 = m.frame()
        s.console('man swordsman 1 1', 'created', at=(ex, ey))
        meta['console'].append(f'man swordsman 1 1 @ ({ex},{ey})')
        foe = sorted(set(m.men()) - known)
        meta['foe'] = foe
        e = m.men(set(foe))[foe[0]]
        meta['spawn'] = dict(screen=[ex, ey], wantCell=[tx, ty], cell=[e['x'], e['y']], frameBefore=f0, frameAfter=m.frame())
        # правый клик по врагу: курсор над клеткой врага
        px, py = 32 * e['x'] - ox + 10, 10 * e['y'] - oy + 3   # клетка ног врага (MM журнала = клетка врага)
        s.mark()
        meta['frameClickBefore'] = m.frame()
        s.live(f'move {px} {py}', 'sleep 0.2', f'rclick {px} {py}', 'sleep 0.3')
        meta['frameClickAfter'] = m.frame()
        meta['rclick'] = [px, py]
        meta['rclickLog'] = [l for l in s.since().splitlines() if 'NAME' in l or 'Actual position' in l]
        t0 = time.time()
        while time.time() - t0 < 60:
            mm = m.men({OWN, foe[0]})
            if any(v['hp'] <= 0 for v in mm.values()):
                break
            time.sleep(0.1)
        s.live('sleep 2')
        tr.stop(); tr = None
        s.shot('end', park=(700, 590))
        s.mark()
        s.live('wait_log "Shell Restored to Realm Shell" 20', 'sleep 1.5')
        s.live('click 400 423', 'sleep 2')
        txt = s.since()
        meta['gameOver'] = 'GAME OVER' in txt
        if not meta['gameOver']:
            put(s.save(1), D / 'after.tsg')
        meta['ok'] = True
    except Exception as ex_:  # noqa
        meta['ok'] = False
        meta['error'] = repr(ex_)
        log('ОШИБКА', ex_)
    finally:
        if tr:
            tr.stop()
        s.quit()
    for f in ('end.png', 'game.log'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    if (D / 'trace.jsonl').exists() and meta.get('foe'):
        meta.update(analyse(D / 'trace.jsonl', meta['foe'][0]))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(aid, rep, {k: meta.get(k) for k in ('ok', 'error', 'frameOrder', 'frameFirstHit', 'runFrames', 'path')})
    return meta


def analyse(path, foe):
    """Приказ — первый кадр mode 4 у своего; путь до первого удара: [кадр, x, y, speed, ST, run]; удары: [кадр, кто, HP до, после]."""
    rows = [json.loads(l) for l in open(path)]
    own, foe = str(OWN), str(foe)
    order = next((r['f'] for r in rows if own in r['men'] and r['men'][own]['mode'] == 4), None)
    path, hits, last, prev = [], [], None, None
    for r in rows:
        mm = r['men']
        if prev:
            for i in (own, foe):
                if i in mm and i in prev and mm[i]['hp'] != prev[i]['hp']:
                    hits.append([r['f'], int(i), prev[i]['hp'], mm[i]['hp']])
        v = mm.get(own)
        if v and order and r['f'] >= order and (v['x'], v['y']) != last:
            path.append([r['f'], v['x'], v['y'], v['speed'], v['st'], v['run'], v['mode'], v['status']])
            last = (v['x'], v['y'])
        prev = mm
    first_hit = hits[0][0] if hits else None
    runf = [r['f'] for r in rows if own in r['men'] and r['men'][own]['run']]
    f0 = rows[0]['f']
    return dict(frameOrder=order, frameFirstHit=first_hit, hits=hits,
                path=[p for p in path if not first_hit or p[0] <= first_hit],
                runFrames=[runf[0], runf[-1], len(runf)] if runf else None,
                missing=rows[-1]['f'] - f0 + 1 - len(rows))


def summary():
    out = {}
    for aid in SETUPS:
        reps = []
        for D in sorted((ROOT / aid).glob('rep*')):
            if (D / 'meta.json').exists():
                mm = json.loads((D / 'meta.json').read_text())
                if (D / 'trace.jsonl').exists() and mm.get('foe'):
                    mm.update(analyse(D / 'trace.jsonl', mm['foe'][0]))
                    (D / 'meta.json').write_text(json.dumps(mm, indent=1, ensure_ascii=False))
                reps.append({k: mm.get(k) for k in ('rep', 'ok', 'console', 'foe', 'spawn', 'rclick', 'rclickLog', 'frameClickBefore',
                                                     'frameClickAfter', 'frameOrder', 'frameFirstHit', 'hits', 'path', 'runFrames',
                                                     'missing', 'gameOver', 'error')})
        out[aid] = dict(desc=SETUPS[aid][1], offset=SETUPS[aid][0], start='battles/B1/start.tsg', own=OWN, reps=reps)
    (REC / 'orders.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    for aid, b in out.items():
        log(aid, [(r['frameOrder'], r['frameFirstHit'], r['runFrames'], len(r['path'] or [])) for r in b['reps']])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'summary'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--reps', type=int, default=2)
    ap.add_argument('--from-rep', type=int, default=1)
    a = ap.parse_args()
    if a.task == 'run':
        for aid in a.ids or list(SETUPS):
            for k in range(a.from_rep, a.from_rep + a.reps):
                stop_check()
                run(aid, k)
    else:
        summary()


if __name__ == '__main__':
    main()
