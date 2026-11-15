#!/usr/bin/env python3
"""Приток маны и жертва — съёмка с эталона (кусок В этапа 9). Числа — из памяти игры (только чтение): дата Realm
(realm+0x83c), мана племени игрока (cTribe+0x34), у пирамид manaClock/sacrificePeriod (+0x389/+0x38d), очередь жертв
victimsLeft/manaPerVictim по кастам (+0x231/+0x2d9).

  python3 -I stages/9-magic/src/mana.py setup        # новая партия → killtribe 0 → вид 2 → `building pyramidc1` (малая Солнца),
                                                     # `building pyramidd2` (High Луны) → `man slave 0 3` → Realm → start.tsg
  python3 -I stages/9-magic/src/mana.py inflow       # Load → Realm → время 45 с → inflow/rep1/{days.json,meta.json}
  python3 -I stages/9-magic/src/mana.py sacrifice    # Load → пирамида Солнца, 10 рабов внутрь, «Sacrifice» → Realm → 8 суток
"""
import argparse, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mlib import *  # noqa

ROOT = WORK / 'mana'
V2_CLICKS = [(500, 480), (460, 510), (140, 480), (180, 510), (220, 540), (140, 450), (260, 480), (540, 480), (340, 510)]
PAUSE = (277, 13)


def my_blds(m):
    P = m.prov()['ptr']
    return {i: v for i, v in m.blds().items() if v['prov'] == P}


def place(s, name, avoid):
    """`building <name>` → здание «в руке» (cProvince+0x40998 placingBuilding) → щелчки по точкам вида 2, пока рука не
    опустеет (поставлено). Вернуть (номер здания, точка щелчка, ответ консоли)."""
    m = s.mem
    out = s.console(f'building {name}', at=(300, 300))
    hand = in_hand(m)
    if not hand:
        raise RuntimeError(f'building {name}: в руке пусто ({out})')
    for x, y in V2_CLICKS:
        if (x, y) in avoid:
            continue
        s.live(f'move {x} {y}', 'sleep 0.5', f'click {x} {y}', 'sleep 0.8')
        if not in_hand(m):
            i = next(i for i in range(0x2000) if m.u32(BLDS_ADDR + 4 * i) == hand)
            return i, (x, y), out
    raise RuntimeError(f'не поставил {name}')


def in_hand(m):
    P = m.prov()['ptr']
    return m.u32(P + 0x40998)            # cProvince+0x40998 placingBuilding (0 — пусто)


def pyr_state(m, i):
    p = m.u32(BLDS_ADDR + 4 * i)
    v = struct.unpack('<42i', m.read(p + 0x231, 168))
    mp = struct.unpack('<42i', m.read(p + 0x2d9, 168))
    clock, period = struct.unpack('<ii', m.read(p + 0x389, 8))
    return dict(victims={k: [v[k], mp[k]] for k in range(42) if v[k] or mp[k]}, manaClock=clock, sacrificePeriod=period)


def setup():
    D = ROOT
    D.mkdir(parents=True, exist_ok=True)
    s = Session('s9-mana-setup', scen=('menu', 'prophecy', 'province'))
    try:
        m = s.mem
        s.console('killtribe 0', at=(400, 300))
        s.live('sleep 3', 'key F2', 'sleep 1')
        sun, at_sun, o1 = place(s, 'pyramidc1', ())
        moon, at_moon, o2 = place(s, 'pyramidd2', {at_sun})
        s.console('man slave 0 3', 'created', at=(330, 380))
        P = m.prov()
        b = my_blds(m)
        info = {i: dict(name=b[i]['name'], cell=[b[i]['bx'], b[i]['by']], size=[b[i]['bw'], b[i]['bh']], stage=b[i]['stage'],
                        underConstruction=b[i]['underConstruction'], **pyr_state(m, i)) for i in (sun, moon)}
        view2 = [P['viewX'], P['viewY']]
        s.shot('setup', park=(700, 590))
        put(s.dir / 'setup.png', D / 'setup.png')
        s.to_realm()
        put(s.save(0), D / 'start.tsg')
        meta = dict(sun=sun, moon=moon, clickSun=at_sun, clickMoon=at_moon, view2=view2, pyramids=info, date=m.date(),
                    mana=m.mana(), cmds=['killtribe 0', 'F2', 'building pyramidc1 + щелчок', 'building pyramidd2 + щелчок',
                                         'man slave 0 3'], run=str(s.dir.relative_to(MAIN)))
        (D / 'setup.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
        log(meta)
    finally:
        s.quit()


def record_days(s, ids, seconds):
    m = s.mem
    rows, last = [], None
    s.live(f'click {PAUSE[0]} {PAUSE[1]}')
    t0 = time.time()
    while time.time() - t0 < seconds:
        try:
            r = dict(date=m.date(), mana=m.mana(), pyr={str(i): pyr_state(m, i) for i in ids})
        except OSError:
            break
        k = json.dumps(r, sort_keys=True)
        if k != last:
            r['t'] = round(time.time() - t0, 3)
            rows.append(r)
            last = k
        time.sleep(0.005)
    s.live(f'click {PAUSE[0]} {PAUSE[1]}')
    return rows


def days_table(rows):
    """Последний снимок каждой даты (сутки Realm)."""
    by = {}
    for r in rows:
        by[tuple(r['date'])] = r
    return [by[k] for k in sorted(by)]


def inflow(rep=1, seconds=45):
    sj = json.loads((ROOT / 'setup.json').read_text())
    D = ROOT / 'inflow' / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    put(ROOT / 'start.tsg', D / 'in' / 'save00.tsg')
    s = Session(f's9-inflow-r{rep}', scen=('menu',), saves=D / 'in')
    try:
        s.load(0)
        rows = record_days(s, (sj['sun'], sj['moon']), seconds)
    finally:
        s.quit()
    days = days_table(rows)
    (D / 'days.json').write_text(json.dumps(dict(rows=rows, days=days), separators=(',', ':')))
    d0 = days[0]
    summ = [[*d['date'], *d['mana']] for d in days]
    meta = dict(setup=sj, start='mana/start.tsg', seconds=seconds, days=len(days), first=d0['date'], last=days[-1]['date'],
                sunGain=days[-1]['mana'][0] - d0['mana'][0], moonGain=days[-1]['mana'][1] - d0['mana'][1], table=summ,
                run=str(s.dir.relative_to(MAIN)))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log('inflow', meta['first'], '→', meta['last'], 'sun +', meta['sunGain'], 'moon +', meta['moonGain'])


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.5')


def sacrifice(rep=1, n=10, seconds=9):
    sj = json.loads((ROOT / 'setup.json').read_text())
    D = ROOT / 'sacrifice' / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    put(ROOT / 'start.tsg', D / 'in' / 'save00.tsg')
    s = Session(f's9-sacrifice-r{rep}', scen=('menu',), saves=D / 'in')
    meta = dict(setup=sj, start='mana/start.tsg', n=n, steps=[])
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        s.live('key F2', 'sleep 1')
        x, y = sj['clickSun']
        s.live(f'move {x} {y - 10}', 'sleep 0.3', 'key F1', 'sleep 1')
        before = set(m.men())
        s.console(f'man slave 0 {n}', 'created', at=(150, 520))
        sl = sorted(set(m.men()) - before)
        box(s, 95, 465, 225, 555)
        s.live('move 340 330', 'sleep 0.3', 'rclick 340 330')
        t0 = time.time()
        while time.time() - t0 < 30:
            v = m.men(set(sl), fields={'building'})
            if all(x['building'] == sj['sun'] for x in v.values()):
                break
            time.sleep(0.2)
        s.live('sleep 3')
        inside = m.men(set(sl), fields={'building', 'hp', 'doing', 'x', 'y', 'xp'})
        meta['slaves'] = sl
        meta['beforeSacrifice'] = dict(frame=m.frame(), date=m.date(), mana=m.mana(), men=inside, pyr=pyr_state(m, sj['sun']),
                                       menInside=my_blds(m)[sj['sun']]['menInside'])
        s.live('click 340 330', 'sleep 1')
        s.shot('panel', park=(600, 580))
        f0 = m.frame()
        s.live('click 708 503', 'sleep 1')
        meta['afterSacrifice'] = dict(frameClick=f0, frame=m.frame(), date=m.date(), mana=m.mana(),
                                      men=m.men(set(sl), fields={'building', 'hp', 'doing'}), pyr=pyr_state(m, sj['sun']),
                                      menInside=my_blds(m)[sj['sun']]['menInside'])
        s.shot('after', park=(600, 580))
        s.to_realm()
        rows = record_days(s, (sj['sun'], sj['moon']), seconds)
        meta['ok'] = True
    except Exception as e:  # noqa
        import traceback
        meta['ok'] = False
        meta['error'] = traceback.format_exc()
        rows = []
        log('ОШИБКА', e)
    finally:
        s.quit()
    for f in ('panel.png', 'after.png'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    days = days_table(rows)
    (D / 'days.json').write_text(json.dumps(dict(rows=rows, days=days), separators=(',', ':')))
    meta['table'] = [[*d['date'], *d['mana'], d['pyr'][str(sj['sun'])]['victims']] for d in days]
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    for r in meta['table']:
        log(r)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['setup', 'inflow', 'sacrifice'])
    ap.add_argument('--rep', type=int, default=1)
    a = ap.parse_args()
    stop_check()
    {'setup': setup, 'inflow': lambda: inflow(a.rep), 'sacrifice': lambda: sacrifice(a.rep)}[a.task]()
