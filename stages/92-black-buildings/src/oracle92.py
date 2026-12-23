#!/usr/bin/env python3
"""Этап 92 (замечание 59): кадры эталона в провинции 41 (Lizard Harbour), камера на заданных клетках.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/92-black-buildings/src/oracle92.py [tile0|ruins]

tile0 — клетки карты с тайлом 0 (88,64) и (80,16), ближний вид; старт — сохранение этапа 88
  (work/88-enemy-tactics/oracle/p41/start.tsg: save01 + 170 своих у входа 1 провинции 41, «под атакой») → work/92-black-buildings/oracle/.
bbar3 — как ruins, только Barrackb3 (Scroll/3 роняет оригинал — сцена ruins падает на втором кадре).
ruins — тот же старт, но у двух развалин 41 сменён тип (src/mk-ruins.ts этапа: Barrack1 (51,49) → Barrackb3, Hosp1 (41,36) → Scroll,
  стадия 3, стройка) — как оригинал рисует Barrackb3/3 (1bbar-d.spn, фон индексом 238) и Scroll/3 (картинки нет); ближний и
  дальний (F2) вид → work/92-black-buildings/oracle-b/.
Load → правый щелчок по городу 41 → вход; затем камера записью viewX/viewY (на симуляцию не влияет) и кадр. Библиотека сеанса —
olib92.py (копия части olib88 этапа 88).
"""
import json, shutil, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import olib92 as L  # noqa

TOWN = (292, 433)
NEAR = (96, 30)   # клетка ближнего вида: CELL_W, CELL_H/2 (port/src/view/province/geometry.ts)
FAR = (18, 6)     # дальнего: 0x12, 0xc/2
SCENES = {
    'tile0': dict(start=L.MAIN / 'work/88-enemy-tactics/oracle/p41/start.tsg', out=L.WORK / 'oracle',
                  shots=[('p41-88-64', 88, 64, False), ('p41-80-16', 80, 16, False)], reps=2),
    'ruins': dict(start=L.WORK / 'oracle-b/start.tsg', out=L.WORK / 'oracle-b',
                  shots=[('bbar3-near', 53, 51, False), ('scroll3-near', 42, 38, False), ('bbar3-far', 53, 51, True), ('scroll3-far', 42, 38, True)], reps=1),
    # Scroll/3 роняет оригинал (сцена ruins, oracle-b/scroll3-crash-game.log) — Barrackb3 отдельно: старт `mk-ruins.ts bbar3`
    'bbar3': dict(start=L.WORK / 'oracle-b/start-bbar3.tsg', out=L.WORK / 'oracle-b',
                  shots=[('bbar3-near', 53, 51, False), ('bbar3-far', 53, 51, True)], reps=1),
}


def view_of(cx, cy, far):
    """Клетка (cx, cy) — в точке (320, 300) экрана (как кадры порта этапа 92)."""
    cw, ch = FAR if far else NEAR
    return (cx * cw + (cy & 1) * (cw // 2) - 320, cy * ch - 270)


def main(name):
    sc = SCENES[name]
    L.stop_check()
    out = sc['out']
    out.mkdir(parents=True, exist_ok=True)
    inp = out / 'in'
    shutil.rmtree(inp, ignore_errors=True)
    inp.mkdir()
    L.put(sc['start'], inp / 'save00.tsg')
    s = L.Session(f's92-{name}', scen=('menu',), saves=inp, idle=600)
    meta = dict(scene=name, start=str(sc['start']), town=TOWN, shots=[])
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
        meta['shots'].append(dict(name=f'{name}-entry', frame=s.mem.frame(), view=meta['entryView'], png=s.shot(f'{name}-entry', park=(700, 590))))
        far_now = False
        for rep in range(sc['reps']):
            for nm, cx, cy, far in sc['shots']:
                if far and not far_now:
                    s.live('move 700 590', 'key F2', 'sleep 1')
                    far_now = True
                v = view_of(cx, cy, far)
                L.poke(s.mem, P + L.PROV_VIEW[0], '<i', v[0])
                L.poke(s.mem, P + L.PROV_VIEW[1], '<i', v[1])
                s.live('sleep 0.6')
                n = f'{nm}-{rep}'
                meta['shots'].append(dict(name=n, frame=s.mem.frame(), poke=list(v), view=list(L.view_xy(s.mem)), far=far, png=s.shot(n, park=(700, 590))))
            s.live('sleep 3')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        L.log('ОШИБКА', repr(e))
    finally:
        s.quit()
    for sh in meta['shots']:
        if sh.get('png') and Path(sh['png']).exists():
            shutil.copy(sh['png'], out / f"{sh['name']}.png")
    shutil.rmtree(inp, ignore_errors=True)
    (out / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False, default=str))
    L.log(json.dumps(meta, ensure_ascii=False, default=str))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'tile0')
