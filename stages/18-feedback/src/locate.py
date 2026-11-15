#!/usr/bin/env python3
"""Где на записи нарисован спрайт человека: поиск кадра спрайта (из .spn, `sprites.ts`) в снимке области точным
совпадением цветов 565 — игра выводит спрайт с ключом 0 (прозрачный) без смешивания, поэтому непрозрачные пиксели
кадра на экране совпадают до бита, если их ничто не заслоняет.

  python3 -I stages/18-feedback/src/locate.py <каталог rep>…    # → <rep>/located.json и таблица в stdout

Для кадра провинции f: файл спрайта — анимация касты по doing (1 — walk, иначе stand; другие doing не ищем), номер кадра
спрайта — из памяти (FUN_08099990: табл[frame]·8 + dir). Перебор сдвигов (dx, dy) точки привязки от центра клетки людей
(dx −48…48, dy −32…32): счёт = число непрозрачных пикселей кадра, совпавших до бита. Сначала по выборке 48 пикселей,
затем лучшие 8 кандидатов — по всем. Ответ: лучший сдвиг, доля совпавших, отрыв от второго.
Сравнение: сдвиг формулы FUN_080997e0 (analyse.walk_offset) — совпал ли замер с ней.
"""
import json, struct, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from analyse import walk_offset, world_center  # noqa
from olib18 import WORK  # noqa

SPR = json.loads((WORK / 'sprites/tribe0.json').read_text())
FILES = {31: 'spy', 6: 'archer', 1: 'spearman', 26: 'swordsman'}
DX, DY = 48, 32


def sprite_of(m, s):
    name = FILES.get(m['caste'])
    if name is None or s is None or m['doing'] not in (0, 1):
        return None
    fr = SPR[f"data/mananim/{name}_{'walk' if m['doing'] == 1 else 'stand'}.spn"]
    return fr[s] if 0 <= s < len(fr) else None


def locate(D):
    meta = json.loads((D / 'meta.json').read_text())
    x0, y0, w, h = meta['rect']
    ox, oy = meta['calib']['offset']
    raw = (D / 'frames.bin').read_bytes()
    out = []
    for line in open(D / 'frames.jsonl'):
        r = json.loads(line)
        m = r['man']
        fr = sprite_of(m, r['sprite'])
        cx, cy = world_center(m['x'], m['y'])
        c = (cx - ox - x0, cy - oy - y0)
        rec = dict(f=r['f'], t=r['t'], x=m['x'], y=m['y'], dir=m['dir'], doing=m['doing'], frame=m['frame'],
                   endFrame=m['endFrame'], stepAcc=m['stepAcc'], speed=m['speed'], sprite=r['sprite'],
                   cell=list(c), formula=list(walk_offset(m)))
        if fr is None:
            out.append(rec)
            continue
        px = struct.unpack_from(f'<{w * h}H', raw, r['off'])
        opq = [(i % fr['w'] + fr['x'], i // fr['w'] + fr['y'], v) for i, v in enumerate(fr['px']) if v >= 0]
        step = max(1, len(opq) // 48)
        sample = opq[::step]

        def score(dx, dy, pts):
            n = 0
            bx, by = c[0] + dx, c[1] + dy
            for ax, ay, v in pts:
                X, Y = bx + ax, by + ay
                if 0 <= X < w and 0 <= Y < h and px[Y * w + X] == v:
                    n += 1
            return n
        cand = sorted(((score(dx, dy, sample), dx, dy) for dx in range(-DX, DX + 1) for dy in range(-DY, DY + 1)),
                      reverse=True)[:8]
        full = sorted(((score(dx, dy, opq), dx, dy) for _, dx, dy in cand), reverse=True)
        best, second = full[0], full[1]
        rec.update(measured=[best[1], best[2]], match=round(best[0] / len(opq), 3), second=round(second[0] / len(opq), 3),
                   opaque=len(opq))
        if m['doing'] == 1 or m['doing'] == 0:
            rec['agree'] = rec['measured'] == rec['formula']
        out.append(rec)
    (D / 'located.json').write_text(json.dumps(dict(meta=meta, frames=out), ensure_ascii=False, separators=(',', ':')))
    return meta, out


def report(D, meta, out):
    print(f"== {D}  {meta['desc']}  speed {meta.get('speed')}")
    t0 = None
    ok = bad = 0
    for o in out:
        if t0 is None:
            t0 = o['t']
        if 'measured' in o:
            good = o['match'] >= 0.6 and o['match'] - o['second'] >= 0.2
            if good:
                ok += o['agree']
                bad += not o['agree']
        print(f"{o['f']:5d} {1000 * (o['t'] - t0):8.1f} {o['x']:3d},{o['y']:3d} d{o['dir']} doing{o['doing']:2d} "
              f"{o['frame']:2d}/{o['endFrame']:2d} acc{o['stepAcc']:4d} spr{o['sprite']} формула{o['formula']} "
              f"замер{o.get('measured')} {o.get('match')}/{o.get('second')}")
    print(f'надёжных замеров: совпало с формулой {ok}, не совпало {bad}')


if __name__ == '__main__':
    for d in sys.argv[1:]:
        meta, out = locate(Path(d))
        report(Path(d), meta, out)
