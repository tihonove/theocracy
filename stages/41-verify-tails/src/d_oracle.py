#!/usr/bin/env python3
"""Этап 41, кусок Д (остаток критерия 11): стена М11 на карте — FUN_08215c30 (тайлы, клетки людей, таблица маршрутов),
проход человека сквозь пролом, стена после повторного входа и после Load.

  python3 -I stages/41-verify-tails/src/d_oracle.py <сцена…>      # сеансы эталона (под блокировкой этапа 0)
  python3 -I stages/41-verify-tails/src/d_oracle.py list
  python3 -I stages/41-verify-tails/src/d_oracle.py slice [сцена…]  # срезы → stages/41-verify-tails/out/records-d/<сцена>.json
  python3 -I stages/41-verify-tails/src/d_oracle.py lab [сцена…]    # → port/states/battles/d41-<сцена>.json
  python3 -I stages/41-verify-tails/src/d_oracle.py manifest        # → stages/41-verify-tails/out/manifest-part-d.sha256

Механика сцены — съёмщик этапа 28 через съёмщик куска Б (b_oracle.py, вызывается модулем): база → [правка .tsg] → before.tsg →
сеанс run (Load, трасса по суткам, события). Своё: снимок карты `dmap` (клетки карты 15 байт, клетки людей cManMatrix — тип и
человек, таблица соседей prov+0x400bc, таблица маршрутов DAT_08641160), приказ «идти» мышью (рамка + правый щелчок по клетке)
с трассой пути по кадрам, кадры экрана с камерой. Память игры только читается.
"""
import json, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import b_oracle as B  # noqa: E402

L, llib = B.L, B.llib
MAIN = llib.MAIN
llib.WORK = MAIN / 'work/41-verify-tails/d'
WD = llib.WORK
L.SC = WD / 'scenes'
OUT = B.OUT
RECS = OUT / 'records-d'
MANIFEST = OUT / 'manifest-part-d.sha256'
LAB = B.LAB
log = llib.log

# клетки карты вокруг стены (тайлы ключа (0x26…0x27, 99…101) и FUN_08215c30 (0x28, 0x5f…0x60), (0x29, 0x61))
TILE_BOX = [(x, y) for y in range(93, 103) for x in range(36, 45)]
# клетки людей вокруг пролома (центр тайла (0x28, 0x60) — (121, 288))
MEN_BOX = [(x, y) for y in range(280, 298) for x in range(114, 130)]
ROUTE_W, ROUTE_P = 0x864118c, 0x8641160   # FUN_08215c30: (DAT_0864118c·y + x + (y >> 1))·0xb + _DAT_08641160 — u16 := 0x7fff
PARK = (700, 590)
WALL_CELL = (121, 288)


def i32(m, a):
    return struct.unpack('<i', m.read(a, 4))[0]


def dmap(m, P):
    """Карта провинции вокруг стены: клетки карты (15 байт hex), клетки людей (тип, номер человека), соседи prov+0x400bc,
    записи таблицы маршрутов (11 байт hex)."""
    cells, W, H = m.u32(P + 0x40044), i32(m, P + 0x40048), i32(m, P + 0x4004c)
    tiles = [[x, y, m.read(cells + (W * y + x + (y >> 1)) * 15, 15).hex()] for x, y in TILE_BOX]
    mw, mc = i32(m, P + 0x4009c), m.u32(P + 0x400a4)
    nb = list(struct.unpack('<8i', m.read(P + 0x400bc, 32)))
    men = []
    for x, y in MEN_BOX:
        c = m.read(mc + (mw * y + x + (y >> 1)) * 3, 3)
        men.append([x, y, c[0], struct.unpack_from('<H', c, 1)[0]])
    rw, rp = i32(m, ROUTE_W), m.u32(ROUTE_P)
    route = [[x, y, m.read(rp + (rw * y + x + (y >> 1)) * 11, 11).hex()] for x, y in TILE_BOX] if rp else None
    return dict(W=W, H=H, mw=mw, mh=i32(m, P + 0x400a0), nb=nb, rw=rw, tiles=tiles, men=men, route=route)


def scr_cell(c, v):
    return (32 * c[0] - (16 if c[1] & 1 else 0) + 16 - v[0], 10 * c[1] - v[1] + 30)


def look(s, cells, box=((100, 120), (540, 460)), tries=80):
    """Прокрутка стрелками, пока все клетки людей `cells` не в прямоугольнике экрана `box` (окно карты — 640: справа
    боковая панель выделенного)."""
    for _ in range(tries):
        v = B.view(s)
        pts = [scr_cell(c, v) for c in cells]
        keys = []
        if min(p[0] for p in pts) < box[0][0]: keys.append('Left')
        elif max(p[0] for p in pts) > box[1][0]: keys.append('Right')
        if min(p[1] for p in pts) < box[0][1]: keys.append('Up')
        elif max(p[1] for p in pts) > box[1][1]: keys.append('Down')
        if not keys:
            break
        for k in keys:
            s.live(f'key {k}', 'sleep 0.15')
    s.live('sleep 0.3')
    return B.view(s)


def walk(s, man, cell, timeout=40):
    """Приказ «идти» мышью: рамка вокруг человека `man`, правый щелчок по клетке людей `cell`. Трасса человека по кадрам
    (llib.Tracer) — до прихода или 3 с без шага. Событие order: кадры до/после щелчка, выделенные, цель (destX/destY)."""
    P = B.cur_prov(s.mem)
    mm = s.mem.men({man}, fields={'x', 'y'})[man]
    v = look(s, [(mm['x'], mm['y']), cell])
    a, b = scr_cell((mm['x'], mm['y']), v), scr_cell(cell, v)
    s.live(f'move {a[0] - 30} {a[1] - 45}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {a[0]} {a[1] - 15}', 'sleep 0.2',
           f'move {a[0] + 30} {a[1] + 15}', 'sleep 0.3', 'up', 'sleep 0.5')
    s.live(f'move {b[0]} {b[1]}', 'sleep 0.2')
    tr = llib.Tracer(s.mem, s.dir_scene / f'walk-{man}-{cell[0]}-{cell[1]}.jsonl', idx={man},
                     fields={'x', 'y', 'mode', 'status', 'destX', 'destY', 'doing', 'routePos', 'routeLen'}, period=0.002)
    f0 = s.mem.frame()
    s.live(f'rclick {b[0]} {b[1]}', 'sleep 0.2')
    f1 = s.mem.frame()
    sel = sorted(i for i, x in s.mem.men(fields={'prov', 'mode', 'tribe'}).items() if x['prov'] == P and x['mode'] == 1 and x['tribe'] == 0)
    me = s.mem.men({man}, fields={'destX', 'destY', 'target', 'mode', 'status'})[man]
    t0, last, tl = time.time(), None, time.time()
    while time.time() - t0 < timeout:
        x = s.mem.men({man}, fields={'x', 'y'})[man]
        xy = (x['x'], x['y'])
        if xy != last:
            last, tl = xy, time.time()
        elif time.time() - tl > 3:
            break
        if xy == tuple(cell):
            time.sleep(0.5)
            break
        time.sleep(0.05)
    frames = tr.stop()
    path = []
    for f in sorted(frames):
        q = frames[f][1].get(man)
        if q and (not path or path[-1][1:3] != [q['x'], q['y']]):
            path.append([f, q['x'], q['y']])
    s.ev('order', f0=f0, f1=f1, men=sel, man=man, cell=list(cell), view=list(v), click=list(b), dest=me, path=path,
         at=[last[0], last[1]] if last else None)


def snap_map(s, tag):
    P = B.cur_prov(s.mem)
    d = dmap(s.mem, P)
    s.ev('dmap', tag=tag, dmap=d, m12=B.bx(s.mem)['m12'], m11=B.bx(s.mem)['m11'])


def shot(s, tag):
    v = look(s, [WALL_CELL], box=((200, 200), (440, 380)))
    s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.8')
    f0 = s.mem.frame()
    s.shot(f'wall-{tag}')
    P = B.cur_prov(s.mem)
    men = {i: x for i, x in s.mem.men(fields={'x', 'y', 'prov', 'hp', 'doing'}).items() if x['prov'] == P}
    near = sorted([i, x['x'], x['y']] for i, x in men.items() if abs(x['x'] - WALL_CELL[0]) < 14 and abs(x['y'] - WALL_CELL[1]) < 30)
    s.ev('shot', tag=tag, view=list(v), f0=f0, f1=s.mem.frame(), near=near, file=f'run-wall-{tag}.png')


_visits = {}


def d_inside(s, where, wait=3.0):
    """Внутри провинции: действия сцены по ключу входа (второй вход в ту же провинцию — `<where>-2`)."""
    k = _visits.get(where, 0) + 1
    _visits[where] = k
    key = where if k == 1 else f'{where}-{k}'
    Dd = s.dir_scene
    acts = SCENES[s.sid].get('inside', {}).get(key, [])
    P = B.cur_prov(s.mem)
    snap0 = L.prov_snapshot(s)
    snap0['bx'] = B.bx(s.mem, P)
    (Dd / f'province-{key}-0.json').write_text(json.dumps(snap0, separators=(',', ':')))
    s.ev('inside0', where=key, by=snap0['by'], pframe=snap0['frame'], mh=s.mh(), bx=snap0['bx'])
    L.dismiss_scrolls(s, key)
    for a in acts:
        if a[0] == 'dmap':
            snap_map(s, a[1])
        elif a[0] == 'walk':
            walk(s, a[1], a[2])
        elif a[0] == 'wall':
            B.wait_wall(s, a[1])
        elif a[0] == 'shot':
            shot(s, a[1])
        elif a[0] == 'console':
            B.con_inside(s, a[1])
        elif a[0] == 'sleep':
            s.live(f'sleep {a[1]}')
        L.dismiss_scrolls(s, key)
    s.live(f'sleep {wait}')
    L.dismiss_scrolls(s, key)
    snap1 = L.prov_snapshot(s)
    snap1['bx'] = B.bx(s.mem, P)
    (Dd / f'province-{key}-1.json').write_text(json.dumps(snap1, separators=(',', ':')))
    s.ev('inside1', where=key, by=snap1['by'], mh=s.mh(), bx=snap1['bx'])
    out = L.exit_province(s)
    s.ev('exited', where=key, log=out[-40:], mh=s.mh(), owners=llib.owners(s.mem), bx=B.bx(s.mem))


L.inside = d_inside

# Носитель Symbol of Power №47 (сцена b-m11w: в центре клетки людей тайла ключа (117, 297)) — отведён в (105, 303) (тайл
# (35, 101), та же сторона стены, вне тайлов ключа): «до» снимается до стены, стену рушит приход носителя по приказу мышью.
D_JS = ('const p = r.provinces.items[2]; const k = p.men[0].singles.find(m => m.index === 47); k.x = 105; k.y = 303;')
B11W = MAIN / 'work/41-verify-tails/b/scenes/b-m11w/before.tsg'

SCENES = {
    'd-wall': dict(desc='Стена М11 на карте: before.tsg сцены b-m11w + носитель Symbol of Power №47 отведён в (105,303) → вход в 2 → '
                        'снимок карты «до» → приказ №47 идти в (117,297) (центр тайла ключа) → стена (FUN_08215c30) → снимок «после» → '
                        'приказ №47 идти в (123,279) за стену (путь через пролом) → кадр → `killtribe 5` → выход → сутки (повторный '
                        'вход в том же сеансе эталон не переживает: падение в cVOConsole::Setup после консоли — см. d-load)',
                   base=B11W, js=D_JS, prep=None, run=[('enter', 2, 2.0), ('days', 1)],
                   inside={'enter2': [('dmap', 'before'), ('shot', 'before'), ('walk', 47, (117, 297)), ('wall', 25),
                                      ('dmap', 'after'), ('walk', 47, (123, 279)), ('dmap', 'walked'), ('shot', 'after'),
                                      ('console', 'killtribe 5')]}),
    'd-load': dict(desc='Стена М11 после Load: after.tsg сцены d-wall → вход в 2 (снимок карты) → приказ №47 идти назад в (117,297) '
                        'сквозь пролом → кадр → выход → сутки',
                   base=WD / 'scenes/d-wall/after.tsg', js='', prep=None, run=[('enter', 2, 2.0), ('days', 1)],
                   inside={'enter2': [('dmap', 'load'), ('walk', 47, (117, 297)), ('shot', 'load')]}),
}
L.SCENES.update(SCENES)
B.SCENES.update(SCENES)


def run_scene(sid):
    sc = SCENES[sid]
    _visits.clear()
    Dd = L.fresh(sid)
    js = f'r.msPerDay = {L.MS_PER_DAY};' + (sc.get('js') or '')
    L.edit_tsg(sc['base'], Dd / 'base.tsg', js)
    (Dd / 'scene.json').write_text(json.dumps(dict(id=sid, desc=sc['desc'], base=str(Path(sc['base']).relative_to(MAIN)),
                                                   edited=js, prep=sc['prep'], run=sc['run'], inside=sc.get('inside')),
                                              ensure_ascii=False, indent=1) + '\n')
    orig = L.load_session

    def ls(rid, src, idle=900):
        s = orig(rid.replace('s28-', 's41d-'), src, idle)
        s.sid = sid
        return s
    L.load_session = ls
    try:
        L.put(Dd / 'base.tsg', Dd / 'before.tsg')
        L.session(sid, Dd, 'run', Dd / 'before.tsg', sc['run'], True)
    finally:
        L.load_session = orig


# ---------------------------------------------------------------- срезы, лаборатория, манифест
SLICE_KEYS = ('bx', 'f0', 'f1', 'cmd', 'flagFrame', 'tileFrame', 'men', 'man', 'cell', 'view', 'click', 'dest', 'path', 'at',
              'tag', 'dmap', 'm11', 'm12', 'near', 'file')


def slice_scene(sid):
    Dd = L.SC / sid
    L.OUT = OUT / '_tmp-d'
    L.slice_scene(sid)
    p = L.OUT / 'records' / f'{sid}.json'
    rec = json.loads(p.read_text())
    import shutil
    shutil.rmtree(L.OUT)
    run = json.loads((Dd / 'run.json').read_text())
    sc = json.loads((Dd / 'scene.json').read_text())
    for e, r in zip(rec['events'], run['events']):
        for k in SLICE_KEYS:
            if k in r:
                e[k] = r[k]
    rec['inside'] = sc.get('inside')
    RECS.mkdir(parents=True, exist_ok=True)
    q = RECS / f'{sid}.json'
    q.write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    log(f'{q}: {len(rec["daily"])} суток, {len(rec["events"])} событий, {q.stat().st_size} байт')


def lab_desc(sid):
    Dd = L.SC / sid
    sc = json.loads((Dd / 'scene.json').read_text())
    files = {'X': Dd / 'before.tsg', 'after': Dd / 'after.tsg'}
    d = dict(name=f'd41/{sid}', description=f'Этап 41 (кусок Д): {sc["desc"]}. X — сохранение перед прогоном эталона (before.tsg), '
                                             f'after — после прогона эталона.',
             origin='oracle', recreate=f'python3 -I stages/41-verify-tails/src/d_oracle.py {sid} && '
                                       f'python3 -I stages/41-verify-tails/src/d_oracle.py lab {sid}',
             files={k: dict(file=str(p.relative_to(MAIN / 'work')), sha256=L.sha(p)) for k, p in files.items() if p.exists()})
    (LAB / f'd41-{sid}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    log(f'd41/{sid}: {list(d["files"])}')


def manifest():
    rows = [f'{L.sha(p)}  {p.relative_to(MAIN)}' for p in sorted(L.SC.rglob('*')) if p.is_file() and '_in' not in p.parts]
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


if __name__ == '__main__':
    args = sys.argv[1:]
    done = lambda: [p.name for p in sorted(L.SC.iterdir()) if (p / 'run.json').exists()]
    if not args or args == ['list']:
        print('\n'.join(f'{k}: {v["desc"]}' for k, v in SCENES.items()))
    elif args[0] == 'manifest':
        manifest()
    elif args[0] == 'lab':
        for a in args[1:] or done():
            lab_desc(a)
    elif args[0] == 'slice':
        for a in args[1:] or done():
            slice_scene(a)
    else:
        for a in args:
            llib.stop_check()
            log(f'=== {a}')
            run_scene(a)
