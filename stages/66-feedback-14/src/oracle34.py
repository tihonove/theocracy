#!/usr/bin/env python3
"""Этап 66, замечание 34 (ламы без своего погонщика слушаются приказа «идти»): запись эталона.

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/66-feedback-14/src/oracle34.py run
  python3 -I stages/66-feedback-14/src/oracle34.py manifest     # → stages/66-feedback-14/out/manifest-oracle34.sha256

Новая партия → своя 25 (ближний вид, кадры провинции идут) → по кадрам (фон): ламы (28) и погонщики (30) провинции —
клетка, mode, status, doing, userCmd, здание, командир (номером).
  A. Консолью `man lama 0 1` ×5 (как этап 10 — по одной у точки): ламы без погонщика. Рамка вокруг них → правый щелчок по
     земле (CAMP_AT — свободная земля начального вида, этап 10) → WAIT с.
  B. Консолью `man lamadriver 0 1` у точки, рамка вокруг лам и погонщика, клавиша G — группа (у лам leader = погонщик,
     этап 10 ✅). Левый щелчок по одной ламе → правый по земле → WAIT с.
  C. Рамка вокруг лам и погонщика → правый щелчок по земле → WAIT с.
Память игры только читается.
"""
import json, shutil, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib34 import *  # noqa
import olib34 as L

MANIFEST = REPO / 'stages/66-feedback-14/out/manifest-oracle34.sha256'
LAMA, DRIVER = 28, 30
LAMA_AT = [(430 + 45 * k, 440) for k in range(5)]   # точки консоли (этап 10, setup_routes)
DRIVER_AT = (520, 485)
GROUND_A = (250, 470)                               # свободная земля начального вида 25 (CAMP_AT этапа 10 — там лагерь)
GROUND_B = (300, 520)
GROUND_C = (330, 400)
WAIT = 10


def snap(m, P):
    men = L.men_of(m, P, (LAMA, DRIVER))
    keep = ('caste', 'x', 'y', 'mode', 'status', 'doing', 'userCmd', 'building', 'leader', 'hp')
    return {'rng': L.rng(m), 'men': {i: {k: v[k] for k in keep} for i, v in men.items()}}


class Tracer:
    def __init__(self, s, P):
        self.s, self.P, self.rows = s, P, {}
        self.ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        m = self.s.mem
        while not self.ev.is_set():
            try:
                a = m.frame()
                v = snap(m, self.P)
                b = m.frame()
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if a == b:
                self.rows[a] = v
            time.sleep(0.002)

    def stop(self, path):
        self.ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for f in sorted(self.rows):
                fo.write(json.dumps({'f': f, **self.rows[f]}, separators=(',', ':')) + '\n')
        return len(self.rows)


def cell_xy(m, x, y):
    return L.cell_xy(m, x, y)


def rect_men(s, P, idx, margin=14):
    men = L.men_of(s.mem, P)
    pts = {i: cell_xy(s.mem, v['x'], v['y']) for i, v in men.items() if not v['building']}
    xs = [pts[i][0] for i in idx]
    ys = [pts[i][1] for i in idx]
    x0, y0, x1, y1 = min(xs) - margin, min(ys) - margin - 10, max(xs) + margin, max(ys) + margin
    extra = [i for i, (x, y) in pts.items() if i not in idx and x0 <= x <= x1 and y0 <= y <= y1]
    if extra:
        raise RuntimeError(f'в рамку попадают чужие {extra}')
    s.live(f'move {x0} {y0}', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.2', 'up', 'sleep 0.8')
    return [x0, y0, x1, y1]


def spawn(s, P, cmd, at, caste):
    before = set(L.men_of(s.mem, P))
    out = s.console(cmd, expect='created', at=at)
    new = [i for i, v in L.men_of(s.mem, P, (caste,)).items() if i not in before and v['tribe'] == 0]
    log(f'   console {cmd!r} @ {at} → {out} → {new}')
    return new


def order(s, meta, tag, xy):
    x, y = xy
    f0 = s.mem.frame()
    s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}', 'sleep 0.3')
    meta['orders'].append({'tag': tag, 'at': [x, y], 'frameBefore': f0, 'frameAfter': s.mem.frame()})


def run(name='lamas'):
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    s = Session(f'x34-{name}', scen=('menu', 'prophecy', 'province'))
    meta = {'id': name, 'orders': [], 'notes': []}
    tr = None
    try:
        s.live('sleep 1')
        P = s.mem.u32(CURPROV_ADDR)
        meta['view'] = list(view_xy(s.mem))
        tr = Tracer(s, P)
        lamas = []
        for at in LAMA_AT:
            lamas += spawn(s, P, 'man lama 0 1', at, LAMA)
        meta['lamas'] = lamas
        if len(lamas) != len(LAMA_AT):
            raise RuntimeError(f'ламы: {lamas}')
        s.live('sleep 1')
        s.shot('a0-lamas', park=(790, 590))
        # A: ламы без погонщика — рамка и правый щелчок по земле
        meta['rectA'] = rect_men(s, P, lamas)
        s.shot('a1-selected')
        order(s, meta, 'A-lamas-alone', GROUND_A)
        time.sleep(WAIT)
        s.shot('a2-after', park=(790, 590))
        stop_check()
        # B: погонщик, группа (G), одна лама — правый щелчок по земле
        drv = spawn(s, P, 'man lamadriver 0 1', DRIVER_AT, DRIVER)
        if len(drv) != 1:
            raise RuntimeError(f'погонщик: {drv}')
        meta['driver'] = drv[0]
        rect_men(s, P, lamas + drv)
        s.live('key g', 'sleep 1')
        men = L.men_of(s.mem, P, (LAMA, DRIVER))   # командир — номером среди прочитанных (погонщик должен быть в наборе)
        meta['grouped'] = sorted(i for i, v in men.items() if v['leader'] == drv[0])
        if sorted(meta['grouped']) != sorted(lamas):
            raise RuntimeError(f'группа {meta["grouped"]} != ламы {lamas}')
        s.shot('b0-group', park=(790, 590))
        time.sleep(8)   # после G ламы сходятся к погонщику (status 0xf) — ждать, пока встанут
        # одна лама: левый щелчок по её клетке (из памяти), правый по земле; щелчок мимо — правый щелчок некому, пробуем
        # следующую точку; приказ лёг — у какой-то ламы mode 0 (идти)
        for one in lamas[2:] + lamas[:2]:
            v = L.men_of(s.mem, P)[one]
            sx, sy = cell_xy(s.mem, v['x'], v['y'])
            for dx, dy in ((0, -6), (0, -12), (0, 0), (-4, -8), (4, -8)):
                s.live(f'click {sx + dx} {sy + dy}', 'sleep 0.8')
                s.shot('b1-selected')
                order(s, meta, 'B-one-lama-with-driver', GROUND_B)
                time.sleep(1)
                walk = [i for i, w in L.men_of(s.mem, P, (LAMA, DRIVER)).items() if w['mode'] == 0]
                meta['notes'].append({'clickB': [one, sx + dx, sy + dy], 'mode0': walk})
                if walk:
                    meta['clickB'] = {'man': one, 'at': [sx + dx, sy + dy], 'walking': walk}
                    break
                meta['orders'].pop()
            if 'clickB' in meta:
                break
        else:
            raise RuntimeError('одна лама не выделилась')
        time.sleep(WAIT)
        s.shot('b2-after', park=(790, 590))
        stop_check()
        # C: ламы и погонщик рамкой — правый щелчок по земле
        meta['rectC'] = rect_men(s, P, lamas + drv)
        s.shot('c1-selected')
        order(s, meta, 'C-group', GROUND_C)
        time.sleep(WAIT)
        s.shot('c2-after', park=(790, 590))
        meta['lastFrame'] = s.mem.frame()
    finally:
        if tr:
            meta['rows'] = tr.stop(out / 'frames.jsonl')
        for p in s.dir.glob('*.png'):
            shutil.copyfile(p, out / p.name)
        if (s.dir / 'game.log').exists():
            shutil.copyfile(s.dir / 'game.log', out / 'game.log')
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
        s.quit()


def manifest():
    import hashlib
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and not any(x.startswith('_') for x in p.relative_to(WORK).parts):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/66-feedback-14/oracle34/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest}[sys.argv[1]]()
