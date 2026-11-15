#!/usr/bin/env python3
"""Разбор записей rec.py: где на экране идущий человек по кадрам провинции.

  python3 -I stages/18-feedback/src/analyse.py <каталог rep> [--png N]   # таблица в stdout, JSON рядом (analysis.json)

Для каждого кадра провинции f (последний снимок области, снятый, пока счётчик = f):
  - предсказание по памяти: центр клетки людей (x, y) на экране + сдвиг FUN_080997e0 (📖, cMan::Paint 0x8099c00):
      k = max(0, (endFrame − frame)·100 − stepAcc)  (short), сдвиг = trunc(DIRV[dir]·k / (endFrame·100)) при doing 1, иначе 0;
      DIRV = (0,20) (−16,10) (−32,0) (−16,−10) (0,−20) (16,−10) (32,0) (16,10).
    Центр клетки на экране = мир (32x − 16·(y нечётн.) + 16, 10y) − смещение вида (калибровка: правый клик → PP).
  - замер: фон — мода пикселя по кадрам, где человек заведомо далеко (окно ±32 по x, −72…+24 по y вокруг предсказания);
    маска = отличие от фона > 24 по каналу в окне вокруг предсказания (±48, −80…+32) — bbox, центр масс.
  - сверка формулы: по каждому номеру кадра спрайта s — замер минус предсказание (с формулой и без); у одного и того же
    кадра спрайта форма одна, поэтому разность должна быть постоянной (разброс 0), если формула верна.
"""
import argparse, json, struct, sys
from collections import Counter, defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))

DIRV = [(0, 20), (-16, 10), (-32, 0), (-16, -10), (0, -20), (16, -10), (32, 0), (16, 10)]
TOL = 24


def trunc_div(a, b):
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b > 0) else -q


def walk_offset(m):
    if m['doing'] != 1:
        return 0, 0
    e, fr = m['endFrame'] & 0xff, m['frame'] & 0xff
    k = ((e - fr) * 100 - m['stepAcc'])
    k = ((k + 0x8000) & 0xffff) - 0x8000
    if k < 0:
        k = 0
    d = e * 100
    if not d:
        return 0, 0
    vx, vy = DIRV[m['dir'] & 7]
    return trunc_div(k * vx, d), trunc_div(k * vy, d)


def world_center(x, y):
    return 32 * x - (16 if y & 1 else 0) + 16, 10 * y


def rgb(p):
    return ((p >> 11) & 31) << 3, ((p >> 5) & 63) << 2, (p & 31) << 3


def load(D):
    meta = json.loads((D / 'meta.json').read_text())
    rows = [json.loads(l) for l in open(D / 'frames.jsonl')]
    raw = (D / 'frames.bin').read_bytes()
    x0, y0, w, h = meta['rect']
    n = w * h
    for r in rows:
        r['px'] = struct.unpack_from(f'<{n}H', raw, r['off'])
    return meta, rows


def analyse(D, png=0):
    meta, rows = load(D)
    x0, y0, w, h = meta['rect']
    ox, oy = meta['calib']['offset']
    for r in rows:
        m = r['man']
        cx, cy = world_center(m['x'], m['y'])
        r['cell'] = (cx - ox - x0, cy - oy - y0)          # центр клетки в координатах области
        r['woff'] = walk_offset(m)
        r['pred'] = (r['cell'][0] + r['woff'][0], r['cell'][1] + r['woff'][1])
    # фон: мода по кадрам, где пиксель вне окна человека
    votes = [Counter() for _ in range(w * h)]
    for r in rows:
        px_, py_ = r['pred']
        xa, xb, ya, yb = px_ - 32, px_ + 32, py_ - 72, py_ + 24
        p = r['px']
        for y in range(h):
            inrow = ya <= y <= yb
            base = y * w
            for x in range(w):
                if inrow and xa <= x <= xb:
                    continue
                votes[base + x][p[base + x]] += 1
    bg = [v.most_common(1)[0][0] if v else None for v in votes]
    out = []
    for r in rows:
        px_, py_ = r['pred']
        p = r['px']
        xs, ys = [], []
        for y in range(max(0, py_ - 80), min(h, py_ + 33)):
            for x in range(max(0, px_ - 48), min(w, px_ + 49)):
                b = bg[y * w + x]
                if b is None:
                    continue
                a = p[y * w + x]
                if a == b:
                    continue
                ra, rb = rgb(a), rgb(b)
                if max(abs(ra[i] - rb[i]) for i in range(3)) > TOL:
                    xs.append(x)
                    ys.append(y)
        m = r['man']
        rec = dict(f=r['f'], t=r['t'], x=m['x'], y=m['y'], dir=m['dir'], doing=m['doing'], frame=m['frame'],
                   endFrame=m['endFrame'], stepAcc=m['stepAcc'], speed=m['speed'], sprite=r['sprite'],
                   cell=list(r['cell']), woff=list(r['woff']), n=len(xs))
        if xs:
            rec['bbox'] = [min(xs), min(ys), max(xs), max(ys)]
            rec['cm'] = [round(sum(xs) / len(xs), 2), round(sum(ys) / len(ys), 2)]
        out.append(rec)
    # сверка по кадрам спрайта: bbox − (клетка + сдвиг) и bbox − клетка
    by = defaultdict(list)
    for o in out:
        if 'bbox' in o and o['n'] > 30:
            by[o['sprite']].append(o)
    check = {}
    for s, lst in sorted(by.items()):
        withf = Counter((o['bbox'][0] - o['cell'][0] - o['woff'][0], o['bbox'][3] - o['cell'][1] - o['woff'][1]) for o in lst)
        nof = Counter((o['bbox'][0] - o['cell'][0], o['bbox'][3] - o['cell'][1]) for o in lst)
        check[s] = dict(count=len(lst), withFormula=dict((f'{a},{b}', c) for (a, b), c in withf.items()),
                        noOffset=dict((f'{a},{b}', c) for (a, b), c in nof.items()))
    res = dict(meta={k: meta[k] for k in ('route', 'rep', 'desc', 'speed', 'man', 'rect', 'calib') if k in meta},
               frames=out, bySprite=check)
    (D / 'analysis.json').write_text(json.dumps(res, ensure_ascii=False, separators=(',', ':')))
    if png:
        from olib18 import write_png565
        walk = [r for r in rows if r['man']['doing'] == 1][:png]
        for r in walk:
            write_png565(D / 'png' / f"f{r['f']:05d}.png", w, h, struct.pack(f'<{w * h}H', *r['px']))
    return res


def report(res):
    fr = res['frames']
    t0 = None
    print('f   t,мс  клетка   dir doing frame/E stepAcc спрайт | сдвиг(формула) | bbox(обл.)        cm − клетка')
    for o in fr:
        if t0 is None:
            t0 = o['t']
        cm = o.get('cm')
        d = f"{cm[0] - o['cell'][0]:+6.1f},{cm[1] - o['cell'][1]:+6.1f}" if cm else '—'
        print(f"{o['f']:4d} {1000 * (o['t'] - t0):7.1f} {o['x']:3d},{o['y']:3d} {o['dir']} {o['doing']:2d} "
              f"{o['frame']:2d}/{o['endFrame']:2d} {o['stepAcc']:4d} {o['sprite']} | {o['woff'][0]:+4d},{o['woff'][1]:+4d} | "
              f"{o.get('bbox')} {d}")
    print('\nпо кадрам спрайта: bbox(левый x, низ y) − (клетка + сдвиг) | − клетка')
    for s, c in res['bySprite'].items():
        print(s, c['count'], c['withFormula'], '|', c['noOffset'])


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('dir')
    ap.add_argument('--png', type=int, default=0)
    a = ap.parse_args()
    report(analyse(Path(a.dir), a.png))
