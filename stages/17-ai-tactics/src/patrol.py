#!/usr/bin/env python3
"""Патруль человека (mode 8) и K34 против эталона (этап 17, кусок Г): приказ patrol кнопкой командной панели, покадровая
трасса людей провинции (src/rnd.py ProvTracer: клетка, mode/status, ST, патруль +0x189…, findRouteCounter +0x1a4) и
ГСЧ с адресами (rndshim).

  python3 -I stages/17-ai-tactics/src/patrol.py run P1 P2 P3
  python3 -I stages/17-ai-tactics/src/patrol.py summary          # → out/records/patrol.json

P1 — один мечник (старт S1 капитуляции: killtribe 0 + мечник №280 у точки L): пробел (боковая панель) → рамка → кнопка
     patrol → правый щелчок в точку T → 30 с → Escape в Realm → сохранение patrolled.tsg → снова в 25 → 6 с (Man_PlaceOnMap,
     ветка патруля: случайная точка пути и ST := maxSt·MIN_WALK_STAMINA_PERCENT/100 — K34).
P2 — отряд (stages/8-combat squad/start.tsg: Comm1 №280 + 5 мечников): рамка вокруг отряда → patrol → T → 30 с.
P3 — P1, через 8 с после приказа у пути — мечник племени 1 (консоль) → 20 с.
"""
import argparse, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa
import rnd as R

ROOT = WORK / 'patrol'
REC = REPO / 'stages/17-ai-tactics/out/records'
PATROL_BTN = (640 + 8 + 0x50 + 20, 30 + 0x89 + 0x172 + 14)   # patrol0.raw (этап 16 v1_frames.py PATROL)
FIELDS = R.TFIELDS | {'patrol', 'pidx', 'pts', 'frc', 'mst', 'speed', 'routePos'}
CASES = {
    # старт, рамка выделения (x0, y0, x1, y1), точка приказа T, секунд после приказа, враг (команда, точка, через с)
    'P1': (WORK / 'surrender/starts/S1/start.tsg', (215, 420, 290, 500), (470, 400), 30, None, True),
    'P2': (MAIN / 'work/8-combat/squad/start.tsg', (230, 400, 380, 510), (520, 380), 30, None, False),
    'P3': (WORK / 'surrender/starts/S1/start.tsg', (215, 420, 290, 500), (470, 400), 20, ('man swordsman 1 1', (420, 330), 8), False),
}


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.5')


def run(pid):
    src, sel, T, secs, foe, reenter = CASES[pid]
    D = ROOT / pid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    s = Session(f's17-patrol-{pid}', scen=('menu',), saves=R.shim_saves(D, src), env=RNDSHIM_ENV)
    meta = dict(id=pid, start=str(src.relative_to(MAIN / 'work')), select=sel, target=list(T), secs=secs)
    tr = None
    try:
        m = s.mem
        s.load(0)
        tr = R.ProvTracer(m, FIELDS)
        s.to_province()
        if pid != 'P2':                          # боковая панель (этап 16: keys('space')); в squad/start.tsg она уже открыта
            s.live('key space', 'sleep 1')
        box(s, *sel)
        s.shot('selected', park=(700, 590))
        s.live(f'move {PATROL_BTN[0]} {PATROL_BTN[1]}', 'sleep 0.3', f'click {PATROL_BTN[0]} {PATROL_BTN[1]}', 'sleep 0.6')
        s.live(f'move {T[0]} {T[1]}', 'sleep 0.3')
        s.mark()
        meta['frameBeforeOrder'] = m.frame()
        s.live(f'rclick {T[0]} {T[1]}', 'sleep 0.3')
        meta['frameAfterOrder'] = m.frame()
        s.live('sleep 1')
        meta['orderLog'] = [l for l in s.since().splitlines() if 'patrol' in l.lower() or 'Actual position' in l]
        if foe:
            cmd, at, after = foe
            s.live(f'sleep {after}')
            f0 = m.frame()
            txt = s.console(cmd, 'created', at=at)
            meta['spawn'] = dict(cmd=cmd, screen=list(at), frameBefore=f0, frameAfter=m.frame(), console=txt)
            s.live(f'sleep {secs}')
        else:
            s.live(f'sleep {secs}')
        s.shot('patrol', park=(700, 590))
        if reenter:
            meta['frameBeforeRealm'] = m.frame()
            s.to_realm()
            put(s.save(1), D / 'patrolled.tsg')
            s.mark()
            s.to_province()
            meta['reenterLog'] = [l for l in s.since().splitlines() if 'patrol' in l.lower()]
            s.live('sleep 6')
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        log('ОШИБКА', pid, e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        s.quit()
    R.collect(s, D, meta)
    R.analyse(D)
    log(pid, {k: meta.get(k) for k in ('ok', 'frameBeforeOrder', 'frameAfterOrder', 'orderLog', 'error')})


def summary():
    """Срез: по кадрам — люди племени 0 (и враги в P3): [клетка x, y, mode, status, doing, ST, maxST, patrol, idx, frc, dir],
    точки патруля, кадры ГСЧ патруля (Man_PlaceOnMap) с значениями."""
    out = {}
    for pid in CASES:
        D = ROOT / pid
        if not (D / 'meta.json').exists():
            continue
        m = json.loads((D / 'meta.json').read_text())
        if not m.get('ok'):
            continue
        rows, prev_enter = [], None
        seg = 0
        for l in open(D / 'trace.jsonl'):
            r = json.loads(l)
            if prev_enter is not None and r['f'] < prev_enter:
                seg += 1          # повторный вход (P1): счётчик кадров заново
            prev_enter = r['f']
            men = {i: [v['tribe'], v['caste'], v['x'], v['y'], v['mode'], v['status'], v['doing'], v['st'], v['mst'], v['patrol'],
                       v['pidx'], v['frc'], v['dir'], v['hp'], v['leader'], v['frame'], v['endFrame']] + v['pts']
                   for i, v in r['men'].items() if v['tribe'] in (0, 1) and v['caste'] != 5 and v['hp'] > 0 and v['doing'] not in (2, 10)}
            rows.append(dict(seg=seg, f=r['f'], rng=r['rng'], men=men))
        place = []
        if (D / 'rnd.jsonl').exists():
            for l in open(D / 'rnd.jsonl'):
                x = json.loads(l)
                if x['obj'] == 'S' and any(a and a.startswith('Man_PlaceOnMap') for a in x['at'][:1]):
                    place.append([x['count'], x['x'], x['pf'], x['at'][:3]])
        out[pid] = dict(meta={k: m.get(k) for k in ('start', 'select', 'target', 'frameBeforeOrder', 'frameAfterOrder', 'orderLog',
                                                     'reenterLog', 'spawn', 'frameBeforeRealm')},
                        cols=['tribe', 'caste', 'x', 'y', 'mode', 'status', 'doing', 'st', 'mst', 'patrol', 'pidx', 'frc', 'dir', 'hp',
                              'leader', 'frame', 'endFrame', 'ax', 'ay', 'bx', 'by'], rows=rows, placeRnd=place)
    REC.mkdir(parents=True, exist_ok=True)
    (REC / 'patrol.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
    log('patrol.json', (REC / 'patrol.json').stat().st_size)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'summary'])
    ap.add_argument('ids', nargs='*')
    a = ap.parse_args()
    if a.task == 'run':
        for p in a.ids or list(CASES):
            stop_check(); run(p)
    else:
        summary()


if __name__ == '__main__':
    main()
