#!/usr/bin/env python3
"""Этап 76 (замечание человека 45 — жрец не заходит в пирамиду): запись эталона по плану out/research.md §6.
Память игры читается; запись — только подмостки (сокращённый срок обучения learnTimer, С4), каждая — событием в meta.json.

  python3 -I stages/76-pyramid-priest/src/oracle76p.py run a    # новая партия: С1 (+/−), С2 (правый щелчок), С3 (5 сфер + чужой),
                                                                  # С5 (стройка), мана с жрецами внутри (Realm), сохранение
  python3 -I stages/76-pyramid-priest/src/oracle76p.py run b    # сохранение сцены a: С6 (после загрузки), С4 (выпуск жреца)
  python3 -I stages/76-pyramid-priest/src/oracle76p.py run d    # сохранение сцены a: С4 (выпуск жреца пирамидой, время — в Realm)
  python3 -I stages/76-pyramid-priest/src/oracle76p.py run c    # ceremony/start.tsg этапа 9: С7 («+» → вход → Ceremony)
  python3 -I stages/76-pyramid-priest/src/oracle76p.py manifest # → out/manifest-oracle-pyramid.sha256

Каждый сеанс берёт блокировку эталона сам (out/run, ORACLE_LOCK_TIMEOUT). Записи — ~/workspace/theocracy/work/76-pyramid-priest/
pyramid/<сцена>/ (frames.jsonl — изменения по кадрам: жрецы провинции и рабы пирамид, пирамиды; meta.json — события).
"""
import json, shutil, struct, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib76p import *  # noqa
import olib76p as L

MANIFEST = REPO / 'stages/76-pyramid-priest/out/manifest-oracle-pyramid.sha256'
CEREMONY = MAIN / 'work/9-magic/ceremony/start.tsg'      # этап 9: High Moon Pyramid 714, жрец Луны с опытом 1000
GAMEINFO_PTR = 0x84c9610                                 # cTribe* племён (mlib этапа 9)
NMAN = 0x10000
PRIESTS = {0: 'sunpriest', 21: 'moonpriest', 22: 'starpriest', 23: 'naturepriest', 24: 'soulpriest'}   # code-map, касты 0, 21–24
SPHERES = [('c', 0), ('d', 21), ('e', 22), ('b', 23), ('a', 24)]   # pyramid<x>1 — каста своего жреца (cPyramidBuilding::vslot20)
SLAVE = 25
MIB_ADD, MIB_SUB = (697, 273), (697, 283)                # cVOBldMIB, первый слот (жрец): 0xc6 «+», 0xc7 «−» (рамки порта 692,269 / 692,279)
MIB_SLAVE_ADD = (755, 273)                               # третий слот (раб): 0xca «+» (750,269)
EDU_UP = (775, 433)                                      # «учить» +1 (bld-slaves-up 770,429)
CEREMONY_BTN = (708, 473)                                # этап 9
PARK = (790, 590)
MENU_PYRAMC1 = (672, 150)                                # значок Pyramc1 на 2-й странице меню Build (build-40 порта 650,130)
SPOTS = [(36, 52), (36, 104), (45, 81), (28, 81), (32, 97), (41, 103)]   # c, d, e, b, a, стройка c: placeError порта, карта 25 (init)


def tribe_ptr(m, t=0):
    return m.u32(m.u32(GAMEINFO_PTR) + 4 * t)


def mana(m):
    return list(struct.unpack('<5i', m.read(tribe_ptr(m) + 0x34, 20)))


def jewels(m):
    return struct.unpack('<i', m.read(tribe_ptr(m) + 1, 4))[0]


MF = {'c': (0xb3, '<B'), 'tr': (0xb2, '<B'), 'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'b': (0xe9, '<H'), 'w': (0x20c, '<H'),
      'mode': (0x104, '<i'), 'do': (0x11c, '<i'), 'uc': (0x1ac, '<i'), 'hp': (0x60, '<i'), 'xp': (0x80, '<i'), 'hi': (0x210, '<B')}
MKEYS = list(MF)
BKEYS = ['as', 'inside', 'uc', 'stage', 'learn', 'edu', 'eduN']


def pyr(m, p):
    b = m.read(p, 0x230)
    am = struct.unpack_from('<42H', b, 0xbe)
    return [{str(c): am[c] for c in range(42) if am[c]}, struct.unpack_from('<H', b, 0xac)[0], b[0xb8],
            struct.unpack_from('<H', b, 0xa8)[0], *struct.unpack_from('<iii', b, 0x220)]


class Tracer:
    """По кадрам: жрецы провинции (касты 0, 21–24) и рабы, связанные с пирамидами (здание/место работы), пирамиды; мана племени.
    Строка пишется, когда что-то изменилось."""

    def __init__(self, m, P, pyrs):
        self.m, self.P, self.pyrs = m, P, dict(pyrs)
        self.rows, self.last, self.idx, self.n = [], None, [], 0
        self.force = True
        self.ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def rescan(self):
        ptrs = struct.unpack(f'<{NMAN}I', self.m.read(MANS_ADDR, 4 * NMAN))
        idx = []
        for i, p in enumerate(ptrs):
            if not p:
                continue
            try:
                b = self.m.read(p + 0xb3, 0x12)
                if b[0] in PRIESTS or b[0] == SLAVE:
                    if struct.unpack('<I', self.m.read(p + 0xc4, 4))[0] == self.P:
                        idx.append(i)
            except OSError:
                pass
        self.idx = idx

    def snap(self):
        m = self.m
        if self.force or self.n % 20 == 0:
            self.force = False
            self.rescan()
        self.n += 1
        men = {}
        pyset = set(self.pyrs)
        for i in self.idx:
            p = m.u32(MANS_ADDR + 4 * i)
            if not p:
                continue
            b = m.read(p, 0x214)
            if struct.unpack_from('<I', b, 0xc4)[0] != self.P:
                continue
            v = [struct.unpack_from(f, b, o)[0] for o, f in MF.values()]
            if v[0] == SLAVE and v[4] not in pyset and v[5] not in pyset:
                continue
            men[str(i)] = v
        return {'men': men, 'pyr': {str(i): pyr(m, q) for i, q in self.pyrs.items()}, 'mana': mana(m), 'day': m.day()}

    def _run(self):
        m = self.m
        while not self.ev.is_set():
            try:
                a = m.frame()
                v = self.snap()
                b = m.frame()
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if a == b:
                k = json.dumps(v, sort_keys=True)
                if k != self.last:
                    self.last = k
                    self.rows.append({'f': a, **v})
            time.sleep(0.003)

    def stop(self, path):
        self.ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            fo.write(json.dumps({'manKeys': MKEYS, 'pyrKeys': BKEYS}) + '\n')
            for r in self.rows:
                fo.write(json.dumps(r, separators=(',', ':')) + '\n')
        return len(self.rows)


def ev(meta, s, tag, **kw):
    meta['events'].append({'tag': tag, 'frame': s.mem.frame(), 't': round(time.time() - meta['_t0'], 2), **kw})
    log(f'   {tag} @ {meta["events"][-1]["frame"]} {kw if kw else ""}')


def console(s, tr, meta, cmd, at):
    f0 = s.mem.frame()
    out = s.console(cmd, at=at)
    if tr:
        tr.force = True
    ev(meta, s, 'console', cmd=cmd, at=list(at), out=out, frameBefore=f0)
    return out


def new_men(s, P, before, castes):
    return sorted(i for i in L.men_of(s.mem, P, castes) if i not in before)


def look(s, P, X, Y):
    """Камера: клетка (X, Y) в середине окна карты (ближний вид; как click_bld oracle73)."""
    s.mem.poke_i32(P + L.PROV_VIEW[0], X * 96 - 320)
    s.mem.poke_i32(P + L.PROV_VIEW[1], Y * 30 - 270)
    s.live('sleep 1.2')


def place(s, P, name, meta, cell, finished=True, menu=None):
    """`building <name>` в руку → камера на клетку cell → курсор подгоняется, пока клетка постройки в руке (+0x98/+0x9c, её
    двигает движение мыши, cProvince 0x81dd...) не станет cell и флаг «можно ставить» (cProvince+0x40994, FUN_081e76a0) не 1 →
    щелчок (с Shift — готовая постройка, этапы 14/16; без — стройка). Клетки — свободные по placeError порта на карте 25 новой
    партии (первая, (36, 52), совпала с поиском по флагу игры в первом прогоне)."""
    m = s.mem
    before = set(L.blds(m, P))
    tx, ty = cell
    look(s, P, tx + 3, ty + 3)
    if menu:      # стройка — меню Build (консоль ставит готовую и без Shift, ✅ первый прогон): кнопка Build, вторая страница, значок
        s.live('move 371 13', 'sleep 0.3', 'click 371 13', 'sleep 1.2', 'click 713 430', 'sleep 1', f'click {menu[0]} {menu[1]}',
               'sleep 1')
        if not m.u32(P + 0x40998):
            s.live('click 673 207', 'sleep 1')
    else:
        s.console(f'building {name}', at=(300, 300))
    hand = m.u32(P + 0x40998)
    if not hand:
        raise RuntimeError(f'building {name}: в руке пусто')
    vx, vy = view_xy(m)
    x, y = tx * 96 - (48 if ty & 1 else 0) + 48 - vx, ty * 30 - vy + 30
    tried = []
    for _ in range(12):
        x, y = max(5, min(630, x)), max(50, min(550, y))
        s.live(f'move {x} {y}', 'sleep 0.35')
        hx, hy = struct.unpack('<ii', m.read(hand + 0x98, 8))
        ok = m.read(P + 0x40994, 1)[0]
        tried.append([x, y, hx, hy, ok])
        if (hx, hy) == (tx, ty):
            break
        x += (tx - hx) * 96
        y += (ty - hy) * 30
    ev(meta, s, 'place-aim', name=name, cell=list(cell), tried=tried)
    if not m.read(P + 0x40994, 1)[0]:
        raise RuntimeError(f'{name}: клетка {cell} занята по флагу игры ({tried[-1]})')
    if finished:
        s.live('keydown Shift_L', 'keydown Shift_R', 'sleep 0.3', f'click {x} {y}', 'sleep 0.3', 'keyup Shift_R', 'keyup Shift_L',
               'sleep 0.8')
    else:
        s.live(f'click {x} {y}', 'sleep 0.8')
    if m.u32(P + 0x40998):
        raise RuntimeError(f'{name}: не поставлен')
    new = sorted(set(L.blds(m, P)) - before)
    bb = L.blds(m, P)[new[-1]]
    ev(meta, s, 'placed', name=name, building=new[-1], at=[x, y], cell=[bb['bx'], bb['by']], size=[bb['bw'], bb['bh']],
       uc=bb['uc'], stage=bb['stage'], finished=finished)
    s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3')
    return new[-1]


def selected(s, P):
    """Выбранная постройка: хэндл u16 curProvince + 0x40e74 (oracle_bld этапа 36, oracle21 этапа 47)."""
    return s.mem.u16(P + SEL_BLD)


def select_bld(s, P, bi, meta):
    """Щелчок по постройке bi: камера — подножие спрайта (клетка (x + 1, y + 1) следа, сдвиг (−80, +150): e2e этапа 76) в (320, 300)
    окна, точки сеткой вокруг, пока она не выделена (curProvince+0x40e74)."""
    b = L.blds(s.mem, P)[bi]
    X, Y = b['bx'] + 1, b['by'] + 1
    wx, wy = X * 96 + 48 - (48 if Y & 1 else 0) - 80, Y * 30 + 30 + 150
    s.mem.poke_i32(P + L.PROV_VIEW[0], wx - 320)
    s.mem.poke_i32(P + L.PROV_VIEW[1], wy - 300)
    s.live('sleep 1.2')
    pts = [(0, 0)] + [(dx, dy) for r in (16, 32, 48, 64) for dx in (-r, 0, r) for dy in (-r, 0, r) if (dx, dy) != (0, 0)]
    for dx, dy in pts:
        x, y = 320 + dx, 300 + dy
        s.live(f'move {x} {y}', 'sleep 0.15', f'click {x} {y}', 'sleep 0.6')
        if selected(s, P) == bi:
            ev(meta, s, 'select', building=bi, at=[x, y])
            return (x, y)
    ev(meta, s, 'select-miss', building=bi, sel=selected(s, P))
    raise RuntimeError(f'не выделил постройку {bi}')


def man_xy(s, i):
    v = s.mem.man(s.mem.u32(MANS_ADDR + 4 * i))
    vx, vy = view_xy(s.mem)
    return v['x'] * 32 - vx, v['y'] * 10 - vy + 20, v


def spawn(s, P, tr, meta, caste, at):
    before = set(L.men_of(s.mem, P))
    console(s, tr, meta, f'man {PRIESTS[caste] if caste in PRIESTS else "slave"} 0 1', at)
    new = new_men(s, P, before, (caste,))
    if not new:
        raise RuntimeError(f'не создан {caste}')
    ev(meta, s, 'spawn', caste=caste, man=new[0])
    return new[0]


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.5')


def order_in(s, P, meta, man, bi, tag):
    """Правый щелчок человеком по постройке bi: щелчок по ней (камера, точка следа), камера на человека — рамка вокруг фигуры,
    камера обратно — правый щелчок по той же точке следа."""
    pt = select_bld(s, P, bi, meta)
    V = view_xy(s.mem)
    v = s.mem.man(s.mem.u32(MANS_ADDR + 4 * man))
    s.mem.poke_i32(P + L.PROV_VIEW[0], v['x'] * 32 - 320)
    s.mem.poke_i32(P + L.PROV_VIEW[1], v['y'] * 10 - 280)
    s.live('sleep 1.0')
    x, y, v = man_xy(s, man)
    box(s, max(0, x - 30), max(45, y - 60), min(639, x + 30), min(555, y + 15))
    ev(meta, s, f'{tag}-box', man=man, at=[x, y], cell=[v['x'], v['y']])
    s.mem.poke_i32(P + L.PROV_VIEW[0], V[0])
    s.mem.poke_i32(P + L.PROV_VIEW[1], V[1])
    s.live('sleep 1.0')
    s.live(f'move {pt[0]} {pt[1]}', 'sleep 0.3', f'rclick {pt[0]} {pt[1]}', 'sleep 0.5')
    ev(meta, s, f'{tag}-rclick', man=man, building=bi, at=list(pt))


def wait_man(s, meta, man, pred, tag, limit=90):
    t0 = time.time()
    while time.time() - t0 < limit:
        v = s.mem.man(s.mem.u32(MANS_ADDR + 4 * man))
        if pred(v):
            ev(meta, s, tag, man=man, b=v['building'], w=v['work'])
            return True
        time.sleep(0.1)
    v = s.mem.man(s.mem.u32(MANS_ADDR + 4 * man))
    ev(meta, s, tag + '-timeout', man=man, b=v['building'], w=v['work'])
    return False


def man_state(s, man):
    v = s.mem.man(s.mem.u32(MANS_ADDR + 4 * man))
    return {'b': v['building'], 'w': v['work'], 'mode': v['mode'], 'doing': v['doing'], 'userCmd': v['userCmd'], 'x': v['x'], 'y': v['y']}


def pyr_state(s, bi):
    q = s.mem.u32(BLDS_ADDR + 4 * bi)
    return dict(zip(BKEYS, pyr(s.mem, q)))


def plus(s, meta, xy, tag, bi):
    s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', f'click {xy[0]} {xy[1]}', 'sleep 0.6', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3')
    ev(meta, s, tag, building=bi, pyr=pyr_state(s, bi))


def finish(s, tr, out, meta):
    if tr:
        meta['rows'] = tr.stop(out / 'frames.jsonl')
    for p in s.dir.glob('*.png'):
        shutil.copyfile(p, out / p.name)
    if (s.dir / 'game.log').exists():
        shutil.copyfile(s.dir / 'game.log', out / 'game.log')
    meta.pop('_t0', None)
    (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
    s.quit()


def start(name):
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    return out, {'id': name, 'events': [], '_t0': time.time()}


def run_a(name='a-newgame'):
    out, meta = start(name)
    s = Session(f'x76-{name}', scen=('menu', 'prophecy', 'province'))
    tr = None
    try:
        m = s.mem
        s.live('sleep 1')
        P = m.u32(CURPROV_ADDR)
        meta['prov'] = P
        meta['view0'] = list(view_xy(m))
        ev(meta, s, 'start', mana=mana(m), jewels=jewels(m))
        # пирамиды: 5 малых (готовые, Shift) + стройка Pyramc1 — клетки вокруг стартового вида (места ищет флаг игры)
        pyrs = {}
        for k, (sph, caste) in enumerate(SPHERES):
            stop_check()
            pyrs[sph] = place(s, P, f'pyramid{sph}1', meta, SPOTS[k], True)
        site = place(s, P, 'pyramidc1', meta, SPOTS[5], False, menu=MENU_PYRAMC1)
        meta['pyramids'] = pyrs
        meta['site'] = site
        idx = {pyrs[k]: m.u32(BLDS_ADDR + 4 * pyrs[k]) for k in pyrs}
        idx[site] = m.u32(BLDS_ADDR + 4 * site)
        tr = Tracer(m, P, idx)
        ev(meta, s, 'pyramids', state={str(i): pyr_state(s, i) for i in idx})
        sun = pyrs['c']
        # С1: жрец Солнца у пирамиды → щелчок по ней → «+» → вошёл → «−» → вышел
        stop_check()
        at = select_bld(s, P, sun, meta)
        pr = spawn(s, P, tr, meta, 0, (min(600, at[0] + 220), min(520, at[1] + 180)))
        meta['sunPriest'] = pr
        select_bld(s, P, sun, meta)
        plus(s, meta, MIB_ADD, 'c1-plus', sun)
        ev(meta, s, 'c1-man', man=pr, state=man_state(s, pr))
        wait_man(s, meta, pr, lambda v: v['building'] == sun, 'c1-inside')
        time.sleep(5)
        s.shot('c1-inside', park=PARK)
        select_bld(s, P, sun, meta)
        plus(s, meta, MIB_SUB, 'c1-minus', sun)
        wait_man(s, meta, pr, lambda v: v['building'] != sun, 'c1-out', 30)
        time.sleep(5)
        ev(meta, s, 'c1-after', man=pr, state=man_state(s, pr), pyr=pyr_state(s, sun))
        # С2: правый щелчок тем же жрецом
        stop_check()
        order_in(s, P, meta, pr, sun, 'c2')
        time.sleep(1)
        ev(meta, s, 'c2-ordered', man=pr, state=man_state(s, pr), pyr=pyr_state(s, sun))
        wait_man(s, meta, pr, lambda v: v['building'] == sun, 'c2-inside')
        time.sleep(5)
        ev(meta, s, 'c2-after', man=pr, state=man_state(s, pr), pyr=pyr_state(s, sun))
        # С3: жрецы остальных сфер, «+» своей пирамиды
        priests = {'c': pr}
        for sph, caste in SPHERES[1:]:
            stop_check()
            at = select_bld(s, P, pyrs[sph], meta)
            priests[sph] = spawn(s, P, tr, meta, caste, (min(600, at[0] + 220), min(520, at[1] + 180)))
            select_bld(s, P, pyrs[sph], meta)
            plus(s, meta, MIB_ADD, f'c3-plus-{sph}', pyrs[sph])
        meta['priests'] = priests
        for sph, _ in SPHERES[1:]:
            wait_man(s, meta, priests[sph], lambda v, b=pyrs[sph]: v['building'] == b, f'c3-inside-{sph}')
        # чужая сфера: жрец Луны у пирамиды Солнца — «+» (некого) и правый щелчок
        stop_check()
        at = select_bld(s, P, sun, meta)
        fo = spawn(s, P, tr, meta, 21, (min(600, at[0] + 220), min(520, at[1] + 180)))
        meta['foreign'] = fo
        select_bld(s, P, sun, meta)
        plus(s, meta, MIB_SUB, 'c3f-minus-sun', sun)            # жрец Солнца вышел — «+» ищет свободного жреца Солнца
        wait_man(s, meta, pr, lambda v: v['building'] != sun, 'c3f-sun-out', 30)
        time.sleep(3)
        select_bld(s, P, sun, meta)
        plus(s, meta, MIB_ADD, 'c3f-plus', sun)                 # свободен и жрец Солнца, и жрец Луны: кого назначит
        ev(meta, s, 'c3f-men', sun=man_state(s, pr), foreign=man_state(s, fo))
        wait_man(s, meta, pr, lambda v: v['building'] == sun, 'c3f-sun-inside', 60)
        order_in(s, P, meta, fo, sun, 'c3f')
        time.sleep(1)
        ev(meta, s, 'c3f-ordered', man=fo, state=man_state(s, fo), pyr=pyr_state(s, sun))
        wait_man(s, meta, fo, lambda v: v['building'] == sun, 'c3f-inside', 60)
        time.sleep(8)
        ev(meta, s, 'c3f-after', man=fo, state=man_state(s, fo), pyr=pyr_state(s, sun))
        # С5: стройка — жрец Солнца правым щелчком
        stop_check()
        at = select_bld(s, P, site, meta)
        sp = spawn(s, P, tr, meta, 0, (min(600, at[0] + 220), min(520, at[1] + 180)))
        meta['sitePriest'] = sp
        order_in(s, P, meta, sp, site, 'c5')
        time.sleep(1)
        ev(meta, s, 'c5-ordered', man=sp, state=man_state(s, sp), pyr=pyr_state(s, site))
        t0 = time.time()
        seen = set()
        while time.time() - t0 < 60:
            st = man_state(s, sp)
            k = (st['b'], st['w'], st['mode'])
            if k not in seen:
                seen.add(k)
                ev(meta, s, 'c5-state', man=sp, state=st, pyr=pyr_state(s, site))
            time.sleep(0.1)
        s.shot('c5-site', park=PARK)
        ev(meta, s, 'c5-after', man=sp, state=man_state(s, sp), pyr=pyr_state(s, site))
        ev(meta, s, 'province-end', men={str(i): man_state(s, i) for i in (*priests.values(), fo, sp)},
           pyr={str(i): pyr_state(s, i) for i in idx})
        meta['rows'] = tr.stop(out / 'frames.jsonl')
        tr = None
        # мана в Realm: жрецы внутри своих пирамид — приток как без них? (этап 9 inflow — без жрецов)
        stop_check()
        s.to_realm()
        rows, last = [], None
        t0 = time.time()
        while time.time() - t0 < 60:
            r = {'date': m.day(), 'mana': mana(m)}
            k = json.dumps(r)
            if k != last:
                last = k
                rows.append({**r, 't': round(time.time() - t0, 3)})
            time.sleep(0.005)
        s.pause()
        (out / 'mana.json').write_text(json.dumps(rows, separators=(',', ':')))
        ev(meta, s, 'mana', first=rows[0], last=rows[-1], n=len(rows))
        sv = s.save(0)
        shutil.copyfile(sv, out / 'after.tsg')
        ev(meta, s, 'saved', file='after.tsg')
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        import traceback
        meta['error'] = traceback.format_exc()
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, tr, out, meta)


def run_b(name='b-load'):
    """С6: сохранение сцены a → Load → 25 → 30 с: место работы жрецов после загрузки, AssignedMen, кто внутри. С4: раб «+»,
    «учить» +1, срок обучения сокращён (подмостки: learnTimer := 600) → выпуск жреца: кому назначен, где."""
    out, meta = start(name)
    a = json.loads((WORK / 'a-newgame/meta.json').read_text())
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(WORK / 'a-newgame/after.tsg', tmp / 'save00.tsg')
    s = Session(f'x76-{name}', saves=tmp)
    meta['save'] = 'a-newgame/after.tsg'
    tr = None
    try:
        m = s.mem
        s.load(0)
        # мана в Realm сразу после загрузки (пирамиды 5 сфер; жрецы — как их оставила загрузка): 40 с хода времени
        s.unpause()
        rows, last = [], None
        t0 = time.time()
        while time.time() - t0 < 40:
            r = {'day': m.day(), 'mana': mana(m)}
            k = json.dumps(r)
            if k != last:
                last = k
                rows.append({**r, 't': round(time.time() - t0, 3)})
            time.sleep(0.005)
        s.pause()
        (out / 'mana-realm.json').write_text(json.dumps(rows, separators=(',', ':')))
        ev(meta, s, 'mana-realm', first=rows[0], last=rows[-1], n=len(rows))
        s.to_province()
        P = m.u32(CURPROV_ADDR)
        meta['prov'] = P
        idx = {int(i): m.u32(BLDS_ADDR + 4 * int(i)) for i in [*a['pyramids'].values(), a['site']]}
        tr = Tracer(m, P, idx)
        men = [*a['priests'].values(), a['foreign'], a['sitePriest']]
        ev(meta, s, 'c6-entered', men={str(i): man_state(s, i) for i in men}, pyr={str(i): pyr_state(s, i) for i in idx})
        time.sleep(30)
        ev(meta, s, 'c6-after30', day=m.day(), mana=mana(m), men={str(i): man_state(s, i) for i in men}, pyr={str(i): pyr_state(s, i) for i in idx})
        s.shot('c6-after30', park=PARK)
        # С4: выпуск жреца малой пирамидой Солнца
        stop_check()
        sun = a['pyramids']['c']
        before = set(L.men_of(m, P, (0,)))
        select_bld(s, P, sun, meta)
        plus(s, meta, MIB_SLAVE_ADD, 'c4-slave-plus', sun)
        plus(s, meta, EDU_UP, 'c4-edu-up', sun)
        slaves = sorted(i for i, v in L.men_of(m, P, (SLAVE,)).items() if v['work'] == sun)
        ev(meta, s, 'c4-slaves', men=slaves)
        t0 = time.time()
        while time.time() - t0 < 90 and not any(m.man(m.u32(MANS_ADDR + 4 * i))['building'] == sun for i in slaves):
            time.sleep(0.2)
        ev(meta, s, 'c4-slave-inside', pyr=pyr_state(s, sun), men={str(i): man_state(s, i) for i in slaves})
        q = idx[sun]
        L.poke(m, q + 0x220, '<i', 600)
        ev(meta, s, 'c4-poke-learnTimer', building=sun, value=600, pyr=pyr_state(s, sun))
        t0 = time.time()
        new = []
        while time.time() - t0 < 120 and not new:
            new = new_men(s, P, before, (0,))
            time.sleep(0.2)
        ev(meta, s, 'c4-educated', men=new, pyr=pyr_state(s, sun), state={str(i): man_state(s, i) for i in new})
        time.sleep(10)
        ev(meta, s, 'c4-after', pyr=pyr_state(s, sun), state={str(i): man_state(s, i) for i in new},
           slaves={str(i): man_state(s, i) for i in slaves if s.mem.u32(MANS_ADDR + 4 * i)})
        s.shot('c4-after', park=PARK)
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        import traceback
        meta['error'] = traceback.format_exc()
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, tr, out, meta)


def run_d(name='d-educate'):
    """С4: сохранение сцены a → 25 → раб «+» в малую пирамиду Солнца, «учить» +1, раб вошёл → срок обучения сокращён (подмостки:
    learnTimer := 600 с) → Realm, время 3 с (обучение идёт только в Realm: Building_Emulate) → люди 25 по памяти → вход в 25."""
    out, meta = start(name)
    a = json.loads((WORK / 'a-newgame/meta.json').read_text())
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(WORK / 'a-newgame/after.tsg', tmp / 'save00.tsg')
    s = Session(f'x76-{name}', saves=tmp)
    meta['save'] = 'a-newgame/after.tsg'
    tr = None
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        P = m.u32(CURPROV_ADDR)
        meta['prov'] = P
        sun = a['pyramids']['c']
        q = m.u32(BLDS_ADDR + 4 * sun)
        tr = Tracer(m, P, {sun: q})
        before = set(L.men_of(m, P, (0,)))
        select_bld(s, P, sun, meta)
        plus(s, meta, MIB_SLAVE_ADD, 'c4-slave-plus', sun)
        plus(s, meta, EDU_UP, 'c4-edu-up', sun)
        slaves = sorted(i for i, v in L.men_of(m, P, (SLAVE,)).items() if v['work'] == sun)
        ev(meta, s, 'c4-slaves', men=slaves)
        t0 = time.time()
        while time.time() - t0 < 90 and not any(m.man(m.u32(MANS_ADDR + 4 * i))['building'] == sun for i in slaves):
            time.sleep(0.2)
        ev(meta, s, 'c4-slave-inside', pyr=pyr_state(s, sun), men={str(i): man_state(s, i) for i in slaves})
        L.poke(m, q + 0x220, '<i', 600)
        ev(meta, s, 'c4-poke-learnTimer', building=sun, value=600, pyr=pyr_state(s, sun))
        meta['rows'] = tr.stop(out / 'frames.jsonl')
        tr = None
        s.to_realm()
        d0 = m.day()
        s.unpause()
        time.sleep(3)
        s.pause()
        new = new_men(s, P, before, (0,))
        ev(meta, s, 'c4-realm', days=m.day() - d0, men=new, pyr=pyr_state(s, sun), state={str(i): man_state(s, i) for i in new},
           slaves={str(i): man_state(s, i) for i in slaves if m.u32(MANS_ADDR + 4 * i)})
        s.to_province()
        time.sleep(5)
        ev(meta, s, 'c4-entered', pyr=pyr_state(s, sun), state={str(i): man_state(s, i) for i in new},
           slaves={str(i): man_state(s, i) for i in slaves if m.u32(MANS_ADDR + 4 * i)})
        s.shot('c4-entered', park=PARK)
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        import traceback
        meta['error'] = traceback.format_exc()
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, tr, out, meta)


def run_c(name='c-ceremony'):
    """С7: High Moon Pyramid 714 и жрец Луны с опытом 1000 (этап 9, ceremony/start.tsg) → «+» → вошёл → Ceremony."""
    out, meta = start(name)
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(CEREMONY, tmp / 'save00.tsg')
    s = Session(f'x76-{name}', saves=tmp)
    meta['save'] = '9-magic/ceremony/start.tsg'
    tr = None
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        P = m.u32(CURPROV_ADDR)
        meta['prov'] = P
        bi = 714
        tr = Tracer(m, P, {bi: m.u32(BLDS_ADDR + 4 * bi)})
        pr = sorted(i for i, v in L.men_of(m, P, (21,)).items())
        meta['priests'] = pr
        ev(meta, s, 'c7-start', pyr=pyr_state(s, bi), men={str(i): man_state(s, i) for i in pr}, jewels=jewels(m))
        select_bld(s, P, bi, meta)
        plus(s, meta, MIB_ADD, 'c7-plus', bi)
        ev(meta, s, 'c7-men', men={str(i): man_state(s, i) for i in pr})
        assigned = [i for i in pr if man_state(s, i)['w'] == bi]
        if assigned:
            wait_man(s, meta, assigned[0], lambda v: v['building'] == bi, 'c7-inside', 90)
        time.sleep(2)
        select_bld(s, P, bi, meta)
        s.shot('c7-panel', park=PARK)
        hp = struct.unpack('<5B', m.read(tribe_ptr(m) + 0x51, 5))
        ev(meta, s, 'c7-before', jewels=jewels(m), hasHigh=list(hp), men={str(i): man_state(s, i) for i in pr})
        s.live(f'move {CEREMONY_BTN[0]} {CEREMONY_BTN[1]}', 'sleep 0.3', f'click {CEREMONY_BTN[0]} {CEREMONY_BTN[1]}', 'sleep 1.5')
        hp = struct.unpack('<5B', m.read(tribe_ptr(m) + 0x51, 5))
        ev(meta, s, 'c7-after', jewels=jewels(m), hasHigh=list(hp),
           isHigh={str(i): m.read(m.u32(MANS_ADDR + 4 * i) + 0x210, 1)[0] for i in pr}, men={str(i): man_state(s, i) for i in pr})
        s.shot('c7-after', park=PARK)
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        import traceback
        meta['error'] = traceback.format_exc()
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, tr, out, meta)


def manifest():
    import hashlib
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and not any(x.startswith('_') for x in p.relative_to(WORK).parts):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/76-pyramid-priest/pyramid/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    if sys.argv[1] == 'manifest':
        manifest()
    else:
        {'a': run_a, 'b': run_b, 'c': run_c, 'd': run_d}[sys.argv[2]](*sys.argv[3:])
