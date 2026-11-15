#!/usr/bin/env python3
"""Запись идущего человека с оригинала (этап 18, замечание 1): по кадрам провинции — настенное время, поля cMan из памяти
и снимок области экрана вокруг маршрута.

  python3 -I stages/18-feedback/src/rec.py prep              # start.tsg + setup.json этапа 8 → work/18-feedback (сверка sha256)
  python3 -I stages/18-feedback/src/rec.py run H D T [--rep 1] [--speed 0.4]
  python3 -I stages/18-feedback/src/rec.py rate [--secs 20]  # только темп кадров провинции (стоящая провинция)

Вход: сохранение `8-combat/routes/start.tsg` (манифест `stages/8-combat/out/manifest-scenarios.sha256`): 8 человек разных
каст в провинции 25 (Halls of Freedom), клетки — `setup.json` там же.
Прогон маршрута — отдельный сеанс эталона (блокировка этапа 0 на сеанс): Load → провинция (ближний вид) → калибровка
(правый клик без выбранных → «Actual position … PP» — мировые пиксели под точкой экрана) → рамка вокруг человека →
правый клик в цель (выбор проверяется по destX/destY в памяти) → запись (поток: счётчик кадров 0x84ca135, GetImage
области, поля cMan, снова счётчик; на кадр f хранится последний снимок, снятый, пока счётчик = f — игра уже посчитала
и нарисовала кадр f и спит до f+1: `Sleep` в cProvince::Do стоит перед `incl`).
Записи: work/18-feedback/rec/<маршрут>[-s<speed>]/rep<k>/{frames.jsonl, frames.bin, ticks.json, meta.json, game.log}.
"""
import argparse, hashlib, json, re, threading, time
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib18 import *  # noqa

ROOT = WORK / 'rec'
SRC8 = MAIN / 'work/8-combat/routes'
MAN8 = REPO / 'stages/8-combat/out/manifest-scenarios.sha256'
CAL = (400, 300)
PARK = (700, 590)

# маршрут: метка человека (setup.json этапа 8), цель — клетка относительно старта, описание
ROUTES = {
    'H': ('spy', (-6, 0), 'по горизонтали влево 6 клеток (dir 6), разведчик, скорость 130'),
    'D': ('archer', (-4, -8), 'по диагонали вверх-влево 8 клеток (dir 7), лучник, скорость 100'),
    'T': ('spear', (6, -4), 'с поворотом: диагональ вверх-вправо, затем вправо, копейщик, скорость 80'),
    'V': ('sw1', (0, -8), 'по вертикали вверх 4 шага (dir 0), мечник, скорость 100'),
}


def prep():
    ROOT.mkdir(parents=True, exist_ok=True)
    want = {l.split()[1]: l.split()[0] for l in MAN8.read_text().splitlines() if l.strip()}
    for n in ('start.tsg', 'setup.json'):
        h = hashlib.sha256((SRC8 / n).read_bytes()).hexdigest()
        assert want.get(f'8-combat/routes/{n}') == h, f'{n}: sha256 не сходится с манифестом этапа 8'
        put(SRC8 / n, ROOT / n)
    log('prep ok')


def world_center(x, y):
    """Центр клетки людей в мировых пикселях ближнего вида (клетка 32×20, нечётная строка сдвинута на 16)."""
    return 32 * x - (16 if y & 1 else 0) + 16, 10 * y


class Rec:
    def __init__(self, mem, idx, rect):
        self.mem, self.idx, self.rect = mem, idx, rect
        self.x = X()
        self.stop_ev = threading.Event()
        self.ticks = []          # (t, f) — первый раз, когда увидели счётчик = f
        self.frames = {}         # f -> (t, man, sprite, img, n_caps)
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        lastf = None
        caps = 0
        while not self.stop_ev.is_set():
            t0 = time.time()
            f1 = self.mem.frame()
            if f1 != lastf:
                self.ticks.append((t0, f1))
                lastf, caps = f1, 0
            img = self.x.grab(*self.rect)
            v = self.mem.man(self.idx)
            f2 = self.mem.frame()
            t = time.time()
            if f2 != lastf:
                self.ticks.append((t, f2))
                lastf, caps = f2, 0
            if f1 == f2 and v:
                caps += 1
                self.frames[f1] = (t0, t, v, self.mem.sprite_frame(v), img, caps)
            time.sleep(0.0005)

    def stop(self, D):
        self.stop_ev.set()
        self.th.join(5)
        D.mkdir(parents=True, exist_ok=True)
        with open(D / 'frames.jsonl', 'w') as fj, open(D / 'frames.bin', 'wb') as fb:
            off = 0
            for f in sorted(self.frames):
                t0, t, v, sp, img, caps = self.frames[f]
                fj.write(json.dumps(dict(f=f, t0=round(t0, 5), t=round(t, 5), caps=caps, sprite=sp, off=off, man=v),
                                    separators=(',', ':')) + '\n')
                fb.write(img)
                off += len(img)
        (D / 'ticks.json').write_text(json.dumps([[round(t, 5), f] for t, f in self.ticks]))


def box_select(s, x, y):
    s.live(f'move {x - 22} {y - 48}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {x} {y - 20}', 'sleep 0.2',
           f'move {x + 22} {y + 10}', 'sleep 0.3', 'up', 'sleep 0.5')


def calib(s):
    s.mark()
    s.live(f'move {CAL[0]} {CAL[1]}', 'sleep 0.2', f'rclick {CAL[0]} {CAL[1]}', 'sleep 0.5')
    m = re.findall(r'Actual position: TD\((-?\d+),(-?\d+)\) MM\((-?\d+),(-?\d+)\) PP\((-?\d+),(-?\d+)\)', s.since())
    if not m:
        raise RuntimeError('нет калибровки')
    c = list(map(int, m[-1]))
    return dict(click=list(CAL), mm=c[2:4], pp=c[4:6], offset=[c[4] - CAL[0], c[5] - CAL[1]])


def run_route(rid, rep, speed=None):
    lab, (dx, dy), desc = ROUTES[rid]
    man = json.loads((ROOT / 'setup.json').read_text())['men'][lab]
    idx = man['index']
    D = ROOT / (f'{rid}-s{speed}' if speed else rid) / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    (D / 'in').mkdir(parents=True)
    put(ROOT / 'start.tsg', D / 'in/save00.tsg')
    s = Session(f's18-{rid}-r{rep}' + (f'-s{speed}' if speed else ''), saves=D / 'in', speed=speed)
    meta = dict(route=rid, rep=rep, desc=desc, man=man, target=[dx, dy], speed=speed or 1)
    rec = None
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        cal = calib(s)
        meta['calib'] = cal
        ox, oy = cal['offset']
        a = m.man(idx)
        wa = world_center(a['x'], a['y'])
        wb = world_center(a['x'] + dx, a['y'] + dy)
        sa, sb = (wa[0] - ox, wa[1] - oy), (wb[0] - ox, wb[1] - oy)
        x0 = max(0, min(sa[0], sb[0]) - 70)
        x1 = min(800, max(sa[0], sb[0]) + 70)
        y0 = max(0, min(sa[1], sb[1]) - 90)
        y1 = min(600, max(sa[1], sb[1]) + 40)
        rect = (x0, y0, x1 - x0, y1 - y0)
        meta.update(rect=list(rect), start=[a['x'], a['y']], screenA=list(sa), screenB=list(sb))
        log(rid, 'старт', a['x'], a['y'], 'экран', sa, '→', sb, 'область', rect)
        ok = False
        for ddx, ddy in ((0, 0), (0, -8), (8, 0), (-8, 0), (0, 8)):
            box_select(s, sa[0] + ddx, sa[1] + ddy)
            s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.5')
            if rec is None:
                rec = Rec(m, idx, rect)
                time.sleep(1.5)        # стоящие кадры — фон и положение стоя
            s.live(f'move {sb[0]} {sb[1]}', 'sleep 0.2', f'rclick {sb[0]} {sb[1]}', f'move {PARK[0]} {PARK[1]}')
            meta['frameClick'] = m.frame()
            time.sleep(0.6)
            v = m.man(idx)
            if (v['destX'], v['destY']) != (-1, -1) or v['doing'] == 1 or (v['x'], v['y']) != (a['x'], a['y']):
                ok = True
                break
            log('не выбран, ещё раз', v)
        if not ok:
            raise RuntimeError('человек не выбран')
        t0 = time.time()
        moved, still, last = False, 0, m.frame()
        while time.time() - t0 < 90:
            v = m.man(idx)
            f = m.frame()
            if v['doing'] == 1 or (v['x'], v['y']) != (a['x'], a['y']):
                moved = True
            if moved and v['doing'] != 1:
                still += f - last
                if still >= 24:
                    break
            else:
                still = 0
            last = f
            time.sleep(0.02)
        rec.stop(D)
        rec = None
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = str(e)
        log('ОШИБКА', rid, rep, e)
        if rec:
            rec.stop(D)
    finally:
        s.quit()
    if (s.dir / 'game.log').exists():
        put(s.dir / 'game.log', D / 'game.log')
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(rid, rep, 'ok' if meta['ok'] else meta.get('error'))
    return meta


def rate(secs, speed=None):
    """Темп кадров провинции: опрос счётчика 0x84ca135 каждые ~0.2 мс, провинция открыта, ничего не делаем."""
    D = ROOT / (f'rate-s{speed}' if speed else 'rate')
    D.mkdir(parents=True, exist_ok=True)
    s = Session('s18-rate', scen=('menu', 'prophecy', 'province'), speed=speed)
    try:
        m = s.mem
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 1')
        ticks, last, t0 = [], None, time.time()
        while time.time() - t0 < secs:
            f = m.frame()
            if f != last:
                ticks.append((time.time(), f))
                last = f
            time.sleep(0.0002)
        (D / 'ticks.json').write_text(json.dumps([[round(t, 6), f] for t, f in ticks]))
    finally:
        s.quit()
    log('rate', len(ticks))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['prep', 'run', 'rate'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--rep', type=int, default=1)
    ap.add_argument('--secs', type=float, default=20)
    ap.add_argument('--speed', help='THEO_SPEED эталона: 0.4 — такт 82 мс (≈12 кадр/с, как задумано и как под Windows)')
    a = ap.parse_args()
    if a.task == 'prep':
        prep()
    elif a.task == 'run':
        for rid in a.ids or list(ROUTES):
            stop_check()
            run_route(rid, a.rep, a.speed)
    else:
        rate(a.secs, a.speed)


if __name__ == '__main__':
    main()
