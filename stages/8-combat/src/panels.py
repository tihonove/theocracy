#!/usr/bin/env python3
"""Кадры панелей человека и отряда для вида порта (кусок В2, п. 4) → work/8-combat/panels/<кадр>.png + meta.json.

  python3 -I stages/8-combat/src/panels.py shots
  python3 -I stages/8-combat/src/panels.py summaries      # без эталона: окна итогов из записей боёв → panels/ (копии + числа)

shots — один сеанс, слоты сохранений (старты записей этапа): 0 battles/B1 (мечник), 1 battles/B5 (мечник с Axe of Nature),
2 routes/start (8 человек разных каст), 3 battles/B2 (5 мечников). Для каждого: Load → провинция → рамка → кадр; если боковой
панели нет — пробел и ещё кадр. В meta.json — что выделено и поля этих людей из памяти в тот же момент.
"""
import argparse, json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

ROOT = WORK / 'panels'
CAL = (400, 300)
FIELDS = {'x', 'y', 'tribe', 'caste', 'hp', 'mhp', 'st', 'mst', 'att', 'matt', 'def', 'mdef', 'xp', 'bonus', 'lead', 'nitems',
          'mode', 'status', 'doing', 'leader'}
SLOTS = [('battles/B1/start.tsg', 'B1'), ('battles/B5/start.tsg', 'B5'), ('routes/start.tsg', 'routes'), ('battles/B2/start.tsg', 'B2')]


class Shots:
    def __init__(self, s):
        self.s, self.meta = s, {}

    def shot(self, name, idx, what, park=(600, 590)):
        m = self.s.mem
        self.s.live(f'move {park[0]} {park[1]}', 'sleep 0.8')
        f = m.frame()
        men = m.men(set(idx), fields=FIELDS) if idx else {}
        self.s.shot(name)
        put(self.s.dir / f'{name}.png', ROOT / f'{name}.png')
        self.meta[name] = dict(what=what, frame=f, selected=sorted(idx), men=men)
        log(name, what)


def calib(s):
    c = s.rclick_cell(*CAL)
    return c[4] - CAL[0], c[5] - CAL[1]


def box_cells(s, cells, off, pad=(30, 50, 30, 15)):
    ox, oy = off
    xs = [32 * x - ox for x, y in cells]
    ys = [10 * y - oy for x, y in cells]
    x0, y0, x1, y1 = min(xs) - pad[0], min(ys) - pad[1], max(xs) + pad[2], max(ys) + pad[3]
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.8')


def shots():
    ROOT.mkdir(parents=True, exist_ok=True)
    def new(k, tag=''):
        d = ROOT / 'in' / f'{k}{tag}'
        put(WORK / SLOTS[k][0], d / 'save00.tsg')
        ss = Session(f's8-panels-{k}{tag}', scen=('menu',), saves=d)
        ss.load(0)
        ss.to_province()
        return ss

    s = new(0)
    sh = Shots(s)
    sh.meta['_slots'] = SLOTS
    sh.meta['_console'] = []
    try:
        m = s.mem
        # 1. один мечник (B1 №280)
        off = calib(s)
        v = m.men({280})[280]
        box_cells(s, [(v['x'], v['y'])], off)
        sh.shot('man-one', [280], 'выделен один мечник №280 (B1 start), полные HP/ST')
        s.live('key space', 'sleep 0.8')
        sh.shot('man-one-space', [280], 'то же после пробела (переключение боковой панели)')
        s.quit(); s = new(1); sh.s = s; m = s.mem
        # 2. мечник с предметом (B5 №280, Axe of Nature)
        off = calib(s)
        v = m.men({280})[280]
        box_cells(s, [(v['x'], v['y'])], off)
        sh.shot('man-item', [280], 'мечник №280 с Axe of Nature (B5 start): bonus HP+50, ATT+20')
        s.live('key space', 'sleep 0.8')
        sh.shot('man-item-space', [280], 'то же после пробела')
        s.quit(); s = new(2); sh.s = s; m = s.mem
        # 3. группа разных каст (routes start)
        off = calib(s)
        sj = json.loads((WORK / 'routes/setup.json').read_text())['men']
        grp = [sj[k]['index'] for k in ('sw1', 'sw2', 'spy', 'archer', 'spear', 'slave1')]
        mm = m.men(set(grp))
        box_cells(s, [(v['x'], v['y']) for v in mm.values()], off)
        sh.shot('group', grp, 'группа: 2 мечника, разведчик, лучник, копейщик, раб (routes start)')
        s.live('key space', 'sleep 0.8')
        sh.shot('group-space', grp, 'то же после пробела')
        s.quit(); s = new(3); sh.s = s; m = s.mem
        # 4. пять мечников (B2)
        off = calib(s)
        own = json.loads((WORK / 'battles/B2/setup.json').read_text())['own']
        mm = m.men(set(own))
        box_cells(s, [(v['x'], v['y']) for v in mm.values()], off)
        sh.shot('group-sword5', own, 'пять мечников (B2 start), одна каста')
        s.live('key space', 'sleep 0.8')
        sh.shot('group-sword5-space', own, 'то же после пробела')
        # 5. мечник B1 во время боя (враг консолью, подмостки)
        s.quit(); s = new(0, 'b'); sh.s = s; m = s.mem; off = calib(s)
        known = set(m.men())
        s.console('man swordsman 1 1', 'created', at=(500, 470))
        sh.meta['_console'].append('B1: man swordsman 1 1 @ (500,470)')
        foe = sorted(set(m.men()) - known)
        box_cells(s, [(m.men({280})[280]['x'], m.men({280})[280]['y'])], off)
        t0 = time.time()
        while time.time() - t0 < 30 and m.men({280})[280]['hp'] >= 120 and all(x['hp'] >= 120 for x in m.men(set(foe)).values()):
            time.sleep(0.05)
        time.sleep(0.3)
        sh.shot('man-battle', [280] + foe, 'мечник №280 выделен во время боя 1 на 1 (после первого удара)')
        sh.meta['_ok'] = True
    except Exception as e:  # noqa
        sh.meta['_ok'] = False
        sh.meta['_error'] = repr(e)
        log('ОШИБКА', e)
    finally:
        s.quit()
    sh.meta['_run'] = 'work/0-oracle/runs/s8-panels-*'
    old = json.loads((ROOT / 'meta.json').read_text()) if (ROOT / 'meta.json').exists() else {}
    old.update(sh.meta)
    (ROOT / 'meta.json').write_text(json.dumps(old, indent=1, ensure_ascii=False))


def summaries():
    """Окна итогов с разными числами — копии кадров из записей (снимок `summary.png` сделан в момент окна)."""
    ROOT.mkdir(parents=True, exist_ok=True)
    pick = [('battles/B4/rep1/summary.png', 'B4 р1: 10 на 10 смешанный, Victory'),
            ('squad/fight/rep1/summary.png', 'отряд: командир + 5 мечников против 5, Victory'),
            ('capture/surrender/rep1/summary.png', 'сдача игрока и захват: Your Before Slave 1 / After Warrior 2, Victory'),
            ('battles/B2/rep1/summary.png', 'B2 р1: 5 на 5, Defeat')]
    meta = json.loads((ROOT / 'meta.json').read_text()) if (ROOT / 'meta.json').exists() else {}
    for p, what in pick:
        src = WORK / p
        if src.exists():
            name = 'summary-' + p.split('/')[0] + '-' + p.split('/')[1]
            put(src, ROOT / f'{name}.png')
            meta[name] = dict(what=what, source=f'8-combat/{p}', records='см. records/battles.json, squad.json, capture.json')
    (ROOT / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['shots', 'summaries'])
    a = ap.parse_args()
    if a.task == 'shots':
        stop_check()
        shots()
    else:
        summaries()


if __name__ == '__main__':
    main()
