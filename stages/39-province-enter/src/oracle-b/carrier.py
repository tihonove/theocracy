#!/usr/bin/env python3
"""Этап 39, Б, пункты 13а и 13г — живой сеанс эталона, память только читается.

  python3 -I stages/39-province-enter/src/oracle-b/carrier.py            # сеанс b39-carrier (блокировка эталона — на сеанс)

Новая партия → 25 (камера старта): порядок одиночек племени 0 в памяти; Building Panel → Small School → (240, 470) — стройка
(как school.txt этапа 37); щелчок по стройке; «+» раба (755, 273) ×8 по 0.3 с — кого назначило (здание работы +0x20c) после
каждого щелчка; затем носильщик стройки (раб вне построек с командой +0x210 ≠ 0, лучше с грузом) в окне карты: рамка вокруг него, клавиша s
(Stop: FUN_081c3360 — Man_CmdStop(1) + prov vslot 0xfc); другой — рамка и правый щелчок на 40 px ниже (Move: FUN_081c0fb0 — prov
vslot 0xfc + FUN_080a85d0); у снятых с работы — поля до, через 0.3 с и через 4 с (команда раба, картинка груза, место);
Escape → сохранение в слот 1. Итог — work/39-province-enter/b/b39-carrier.json; кадры и save — work/0-oracle/runs/b39-carrier.
"""
import sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blib import *  # noqa: E402,F401

SITE = (291, 422)
PLUS = (755, 273)


def main():
    s = Session('b39-carrier', scen=('menu', 'prophecy', 'province'), extra=('--mute',))
    out = {}
    try:
        m = s.mem
        s.live('sleep 1')
        out['order0'] = [x['index'] for x in m.list(0)]
        out['leaders0'] = [x['index'] for x in m.list(0, LEADERS)]
        s.live('click 371 13', 'sleep 1.5', 'click 672 239', 'sleep 1', 'click 673 207', 'sleep 1', 'move 240 470', 'sleep 1',
               'click 240 470', 'sleep 1.5', f'click {SITE[0]} {SITE[1]}', 'sleep 1.5', 'move 400 560', 'sleep 0.5')
        s.shot('site')
        site = None
        picks = []
        for k in range(8):
            s.live(f'click {PLUS[0]} {PLUS[1]}', 'sleep 0.3')
            men = m.list(0)
            if site is None:
                ws = {x['work'] for x in men if x['caste'] == SLAVE and x['work']}
                site = max(ws) if ws else None
            picks.append([x['index'] for x in men if x['caste'] == SLAVE and site and x['work'] == site])
        out['site'] = site
        out['picks'] = picks
        out['orderAfterPlus'] = [x['index'] for x in m.list(0)]
        s.live('move 400 560', 'sleep 2')
        win = (30, 80, 590, 560)   # окно карты (0, 0x1e, 0x280, 0x222) без краёв
        out['acts'] = []
        for act in ('move', 'stop'):
            c = None
            t0 = time.time()
            while time.time() - t0 < 120 and c is None:   # ждём носильщика в окне; лучше — с грузом (картинка ≠ 0)
                men = m.list(0)
                car = [x for x in men if x['caste'] == SLAVE and x['work'] == site and not x['building'] and x['target']]
                vis = [x for x in car if win[0] < screen_of(m, x)[0] < win[2] and win[1] < screen_of(m, x)[1] < win[3]]
                loaded_ = [x for x in vis if x['shape']]
                if loaded_ or (vis and time.time() - t0 > 60):
                    c = (loaded_ or vis)[0]
                else:
                    time.sleep(0.15)
            if c is None:
                out['acts'].append({'act': act, 'error': 'носильщика в окне нет'})
                continue
            for half in (16, 24, 32):   # рамка вокруг носильщика; не выделился — шире
                c = {x['index']: x for x in m.list(0)}[c['index']]
                cx, cy = screen_of(m, c)
                s.live(f'move {cx - half} {cy - 34}', 'sleep 0.2', 'down', 'sleep 0.15', f'move {cx} {cy - 10}', 'sleep 0.15',
                       f'move {cx + half} {cy + 12}', 'sleep 0.2', 'up', 'sleep 0.3')
                picked = m.selected()
                if picked:
                    break
            sel = {x['index']: x for x in m.list(0) if x['caste'] == SLAVE and x['work'] == site}
            if act == 'stop':
                s.live('key s', 'sleep 0.3')
            else:
                s.live(f'move {cx} {cy + 40}', f'rclick {cx} {cy + 40}', 'sleep 0.3')
            after = {x['index']: x for x in m.list(0)}
            changed = [i for i in sel if after[i]['work'] != site]
            s.live('sleep 4')
            later = {x['index']: x for x in m.list(0)}
            s.shot(f'{act}-4s')
            out['acts'].append({'act': act, 'selected': picked, 'man': c['index'], 'screen': [cx, cy], 'chosen': c,
                                'before': [sel[i] for i in changed], 'after': [after[i] for i in changed],
                                'after4s': [later[i] for i in changed]})
            s.live('click 400 560', 'sleep 0.3')   # снять выделение — щелчок по пустому месту ❓
        s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2')
        s.save(0)
    finally:
        dump(WORK / 'b39-carrier.json', out)
        s.quit()
    log('OK', json.dumps({k: out.get(k) for k in ('site', 'picks')}))
    for a in out.get('acts', []):
        log(json.dumps(a))


if __name__ == '__main__':
    main()
