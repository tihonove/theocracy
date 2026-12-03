#!/usr/bin/env python3
"""Этап 51, кусок К (критерий 10): кадры эталона во время обрушения стены М11 — cWallDestruct (walldestruct.sp0, кадр по
счётчику +0x10, vslot3 0x8215700).

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/k_wall.py k-wall
  python3 -I stages/51-verify-tails-2/src/k_wall.py slice     # → stages/51-verify-tails-2/out/records-k/k-wall.json
  python3 -I stages/51-verify-tails-2/src/k_wall.py lab       # → port/states/battles/k51-k-wall.json
  python3 -I stages/51-verify-tails-2/src/k_wall.py manifest  # → stages/51-verify-tails-2/out/manifest-part-k.sha256

Механика сцены — съёмщик куска Д этапа 41 (stages/41-verify-tails/src/d_oracle.py, вызывается модулем, не правится; он —
поверх b_oracle.py и late_oracle.py этапа 28): Load before.tsg сцены d-wall (носитель Symbol of Power №47 отведён в (105, 303))
→ вход в 2 → окна М11 → приказ №47 мышью идти в центр тайла ключа (117, 297) (рамка + правый щелчок, как d-wall) → камера
стрелками на стену → ждать объект cWallDestruct в ufoList (prov+0x40b80, vptr 0x83a8be0) → серия «стоп-кадров» до его
исчезновения и ещё 3 кадра: игра останавливается SIGSTOP, только когда спит между кадрами (/proc/<pid>/syscall — как
stages/25-animations/src/anim_oracle.py), читаются счётчик кадров провинции 0x84ca135, объект (счётчик +0x10, точка
+0x14/+0x18), камера, тайл (0x28, 0x60), люди у стены; снимок экрана (Xvfb отдаёт последний показанный кадр); SIGCONT, ждать
следующий кадр. Затем выход и сохранение after.tsg. Память игры только читается.
"""
import json, os, signal, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO / 'stages/41-verify-tails/src'))
import d_oracle as D  # noqa: E402

B, L, llib = D.B, D.L, D.llib
MAIN = llib.MAIN
llib.WORK = MAIN / 'work/51-verify-tails-2/k'
WK = llib.WORK
L.SC = WK / 'scenes'
OUT = REPO / 'stages/51-verify-tails-2/out'
RECS = OUT / 'records-k'
MANIFEST = OUT / 'manifest-part-k.sha256'
LAB = REPO / 'port/states/battles'
log = llib.log

UFO_LIST = 0x40b80                      # cProvince: ufoList (cNode {next, prev, vptr}, хвост — узел с next = 0)
VT_WALL = 0x83a8be0                     # vtable cWallDestruct
WALL_CELL = D.WALL_CELL                 # (121, 288) — центр тайла (0x28, 0x60)
SLEEP_SYSCALLS = {162, 142, 82, 168, 7}  # i386: nanosleep, _newselect, select, poll, waitpid (anim_oracle.py)
D11W = MAIN / 'work/41-verify-tails/d/scenes/d-wall/before.tsg'


def nodes(m, head):
    out, node = [], m.u32(head)
    for _ in range(4096):
        if not node or m.u32(node) == 0:
            break
        out.append(node)
        node = m.u32(node)
    return out


def ufos(m, P):
    """ufoList: [vptr, +0x10, +0x14, +0x18] каждого узла."""
    r = []
    for nd in nodes(m, P + UFO_LIST):
        b = m.read(nd, 0x1c)
        r.append(list(struct.unpack_from('<I', b, 8)) + list(struct.unpack_from('<iii', b, 0x10)))
    return r


def wall_of(m, P):
    for u in ufos(m, P):
        if u[0] == VT_WALL:
            return dict(counter=u[1], x=u[2], y=u[3])
    return None


def stat(pid):
    return open(f'/proc/{pid}/stat').read().split(') ', 1)[1][0]


def freeze(pid, tries=80):
    for _ in range(tries):
        os.kill(pid, signal.SIGSTOP)
        for _ in range(200):
            if stat(pid) in 'tT':
                break
            time.sleep(0.001)
        try:
            sc = int(open(f'/proc/{pid}/syscall').read().split()[0])
        except (OSError, ValueError):
            sc = None
        if sc in SLEEP_SYSCALLS:
            return sc
        os.kill(pid, signal.SIGCONT)
        time.sleep(0.003)
    raise RuntimeError('не удалось остановить игру во сне')


def thaw(pid):
    os.kill(pid, signal.SIGCONT)


def tile(m, P, x, y):
    cells, W = m.u32(P + 0x40044), struct.unpack('<i', m.read(P + 0x40048, 4))[0]
    b = m.read(cells + (W * y + x + (y >> 1)) * 15, 15)
    return [b[0], struct.unpack_from('<H', b, 2)[0] & 0xfff]


def near_men(s, P):
    men = s.mem.men(fields={'x', 'y', 'prov', 'hp', 'doing', 'tribe'})
    return sorted([i, x['x'], x['y'], x['tribe']] for i, x in men.items()
                  if x['prov'] == P and abs(x['x'] - WALL_CELL[0]) < 12 and abs(x['y'] - WALL_CELL[1]) < 24)


def order(s, man, cell):
    """Приказ «идти» мышью — как d_oracle.walk (рамка вокруг человека, правый щелчок по клетке), без ожидания прихода."""
    mm = s.mem.men({man}, fields={'x', 'y'})[man]
    v = D.look(s, [(mm['x'], mm['y']), cell])
    a, b = D.scr_cell((mm['x'], mm['y']), v), D.scr_cell(cell, v)
    s.live(f'move {a[0] - 30} {a[1] - 45}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {a[0]} {a[1] - 15}', 'sleep 0.2',
           f'move {a[0] + 30} {a[1] + 15}', 'sleep 0.3', 'up', 'sleep 0.5')
    s.live(f'move {b[0]} {b[1]}', 'sleep 0.2')
    f0 = s.mem.frame()
    s.live(f'rclick {b[0]} {b[1]}', 'sleep 0.2')
    f1 = s.mem.frame()
    me = s.mem.men({man}, fields={'destX', 'destY', 'target', 'mode', 'status'})[man]
    s.ev('order', f0=f0, f1=f1, men=[man], man=man, cell=list(cell), view=list(v), click=list(b), dest=me, path=[])


def anim(s, man, timeout=60):
    """Камера на стену; ждать cWallDestruct; стоп-кадры до исчезновения объекта + 3 кадра. Трасса №47 по кадрам — path."""
    P = B.cur_prov(s.mem)
    pid = s.mem.pid
    v = D.look(s, [WALL_CELL, (WALL_CELL[0] + 3, WALL_CELL[1] - 6)], box=((260, 200), (420, 380)))
    s.live(f'move {D.PARK[0]} {D.PARK[1]}', 'sleep 0.2')
    path, last = [], None
    t0 = time.time()
    while time.time() - t0 < timeout:
        x = s.mem.men({man}, fields={'x', 'y'})[man]
        if (x['x'], x['y']) != last:
            last = (x['x'], x['y'])
            path.append([s.mem.frame(), x['x'], x['y']])
        if wall_of(s.mem, P):
            break
        time.sleep(0.002)
    else:
        raise RuntimeError('cWallDestruct не появился')
    shots, gone, k = [], 0, 0
    seen = set()
    while gone < 4 and k < 120:
        k += 1
        freeze(pid)
        try:
            pf = s.mem.frame()
            if pf in seen:
                raise _Seen()
            seen.add(pf)
            w = wall_of(s.mem, P)
            pv = B.view(s)
            t = tile(s.mem, P, 0x28, 0x60)
            name = f'anim-{pf}'
            png = s.shot(name)
            pf2 = s.mem.frame()
            men = near_men(s, P)
            row = dict(pf=pf, pf2=pf2, wall=w, view=list(pv), tile=t, near=men, file=f'run-{name}.png',
                       ufos=[u[0] for u in ufos(s.mem, P)])
            shots.append(row)
            log(f'  pf {pf} {w} view {pv} tile {t}')
            if not w:
                gone += 1
        except _Seen:
            pass
        finally:
            thaw(pid)
        p0 = s.mem.frame()
        t1 = time.time()
        while s.mem.frame() == p0 and time.time() - t1 < 2:
            time.sleep(0.002)
    s.ev('anim', path=path, view=list(v), shots=shots)


class _Seen(Exception):
    pass


_visits = {}


def k_inside(s, where, wait=2.0):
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
        if a[0] == 'order':
            order(s, a[1], a[2])
        elif a[0] == 'anim':
            anim(s, a[1])
        elif a[0] == 'dmap':
            D.snap_map(s, a[1])
        L.dismiss_scrolls(s, key)
    s.live(f'sleep {wait}')
    L.dismiss_scrolls(s, key)
    snap1 = L.prov_snapshot(s)
    snap1['bx'] = B.bx(s.mem, P)
    (Dd / f'province-{key}-1.json').write_text(json.dumps(snap1, separators=(',', ':')))
    s.ev('inside1', where=key, by=snap1['by'], mh=s.mh(), bx=snap1['bx'])
    out = L.exit_province(s)
    s.ev('exited', where=key, log=out[-40:], mh=s.mh(), owners=llib.owners(s.mem), bx=B.bx(s.mem))


SCENES = {
    'k-wall': dict(desc='Обрушение стены М11 кадрами: before.tsg сцены d-wall этапа 41 (носитель Symbol of Power №47 в (105,303)) '
                        '→ вход в 2 → приказ №47 идти в (117,297) (центр тайла ключа) → камера на стену → стоп-кадры cWallDestruct '
                        '(walldestruct.sp0) от создания до исчезновения → выход',
                   base=D11W, js='', prep=None, run=[('enter', 2, 2.0)],
                   inside={'enter2': [('dmap', 'before'), ('order', 47, (117, 297)), ('anim', 47), ('dmap', 'after')]}),
}
L.SCENES.update(SCENES)
B.SCENES.update(SCENES)


def run_scene(sid):
    sc = SCENES[sid]
    _visits.clear()
    L.inside = k_inside
    Dd = L.fresh(sid)
    js = f'r.msPerDay = {L.MS_PER_DAY};' + (sc.get('js') or '')
    L.edit_tsg(sc['base'], Dd / 'base.tsg', js)
    (Dd / 'scene.json').write_text(json.dumps(dict(id=sid, desc=sc['desc'], base=str(Path(sc['base']).relative_to(MAIN)),
                                                   edited=js, prep=sc['prep'], run=sc['run'], inside=sc.get('inside')),
                                              ensure_ascii=False, indent=1) + '\n')
    orig = L.load_session

    def ls(rid, src, idle=900):
        s = orig(rid.replace('s28-', 's51k-'), src, idle)
        s.sid = sid
        return s
    L.load_session = ls
    try:
        L.put(Dd / 'base.tsg', Dd / 'before.tsg')
        L.session(sid, Dd, 'run', Dd / 'before.tsg', sc['run'], True)
    finally:
        L.load_session = orig


SLICE_KEYS = D.SLICE_KEYS + ('shots',)


def slice_scene(sid):
    Dd = L.SC / sid
    L.OUT = OUT / '_tmp-k'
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
    d = dict(name=f'k51/{sid}', description=f'Этап 51 (кусок К): {sc["desc"]}. X — сохранение перед прогоном эталона (before.tsg), '
                                             f'after — после прогона эталона.',
             origin='oracle', recreate=f'python3 -I stages/51-verify-tails-2/src/k_wall.py {sid} && '
                                       f'python3 -I stages/51-verify-tails-2/src/k_wall.py lab {sid}',
             files={k: dict(file=str(p.relative_to(MAIN / 'work')), sha256=L.sha(p)) for k, p in files.items() if p.exists()})
    (LAB / f'k51-{sid}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    log(f'k51/{sid}: {list(d["files"])}')


def manifest():
    rows = [f'{L.sha(p)}  {p.relative_to(MAIN)}' for p in sorted(L.SC.rglob('*')) if p.is_file() and '_in' not in p.parts]
    gh = WK / 'ghost'
    if gh.is_dir():
        rows += [f'{L.sha(p)}  {p.relative_to(MAIN)}' for p in sorted(gh.iterdir()) if p.is_file()]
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
