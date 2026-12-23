#!/usr/bin/env python3
"""Этап 92 (замечание 59): кадр эталона — провинция 41 (Lizard Harbour), камера на клетках типа 0xb с тайлом 0.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/92-black-buildings/src/oracle92.py

Старт — сохранение этапа 88 (work/88-enemy-tactics/oracle/p41/start.tsg: save01 человека + 170 своих у входа 1 провинции 41,
«под атакой»). Load → правый щелчок по городу 41 → вход; затем камера (запись viewX/viewY, как cam() этапа 88 — на симуляцию не
влияет) на клетку и кадр. Кадры и meta.json — в work/92-black-buildings/oracle/. Библиотека сеанса — olib88 этапа 88 (решено без
человека: одноразовая съёмка, копировать 465 строк не стали).
"""
import json, shutil, sys, time
from pathlib import Path
REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / 'stages/88-enemy-tactics/src'))
import olib88 as L  # noqa

OUT = L.MAIN / 'work/92-black-buildings/oracle'
START = L.MAIN / 'work/88-enemy-tactics/oracle/p41/start.tsg'
TOWN = (292, 433)
# клетка карты (x, y) → вид: клетка в точке (320, 300) экрана, как кадры порта tile0-P41-*.png (x = cx·96 + (cy&1)·48 − 320, y = cy·30 − 270)
CELLS = [(88, 64), (80, 16)]
view_of = lambda cx, cy: (cx * 96 + (cy & 1) * 48 - 320, cy * 30 - 270)


def main():
    L.stop_check()
    OUT.mkdir(parents=True, exist_ok=True)
    inp = OUT / 'in'
    shutil.rmtree(inp, ignore_errors=True)
    inp.mkdir()
    L.put(START, inp / 'save00.tsg')
    s = L.Session('s92-p41', scen=('menu',), saves=inp, idle=600)
    meta = dict(start=str(START), town=TOWN, shots=[])
    try:
        s.load(0)
        s.mark()
        s.live(f'move {TOWN[0]} {TOWN[1]}', 'sleep 0.3', f'rclick {TOWN[0]} {TOWN[1]}')
        ok = s.live('wait_log "Shell Changed to Province Shell" 25')
        if not ok:
            s.live('move 464 537', 'sleep 0.3', 'click 464 537')
            ok = s.live('wait_log "Shell Changed to Province Shell" 25')
        if not ok:
            s.shot('noenter')
            raise RuntimeError('не вошли в провинцию')
        s.live('move 700 590', 'sleep 2')
        P = s.mem.u32(L.CURPROV_ADDR)
        meta['entryView'] = list(L.view_xy(s.mem))
        meta['shots'].append(dict(name='p41-entry', frame=s.mem.frame(), view=meta['entryView'], png=s.shot('p41-entry', park=(700, 590))))
        for rep in range(2):
            for cx, cy in CELLS:
                v = view_of(cx, cy)
                L.poke(s.mem, P + L.PROV_VIEW[0], '<i', v[0])
                L.poke(s.mem, P + L.PROV_VIEW[1], '<i', v[1])
                s.live('sleep 0.6')
                name = f'p41-{cx}-{cy}-{rep}'
                meta['shots'].append(dict(name=name, frame=s.mem.frame(), poke=list(v), view=list(L.view_xy(s.mem)), png=s.shot(name, park=(700, 590))))
            s.live('sleep 3')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        L.log('ОШИБКА', repr(e))
    finally:
        s.quit()
    for sh in meta['shots']:
        if sh.get('png') and Path(sh['png']).exists():
            shutil.copy(sh['png'], OUT / f"{sh['name']}.png")
    shutil.rmtree(inp, ignore_errors=True)
    (OUT / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False, default=str))
    L.log(json.dumps(meta, ensure_ascii=False, default=str))


if __name__ == '__main__':
    main()
