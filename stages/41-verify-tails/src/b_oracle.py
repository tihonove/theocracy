#!/usr/bin/env python3
"""Этап 41, кусок Б (критерий 11): успех миссий М2, М4, М7, М8, М10 с наградами, снос стены М11 предметом, бой бегства из 25.

  python3 -I stages/41-verify-tails/src/b_oracle.py <сцена…>     # сеансы эталона (под блокировкой этапа 0)
  python3 -I stages/41-verify-tails/src/b_oracle.py list
  python3 -I stages/41-verify-tails/src/b_oracle.py slice [сцена…]  # срезы → stages/41-verify-tails/out/records-b/<сцена>.json
  python3 -I stages/41-verify-tails/src/b_oracle.py lab [сцена…]    # → port/states/battles/b41-<сцена>.json
  python3 -I stages/41-verify-tails/src/b_oracle.py manifest        # → stages/41-verify-tails/out/manifest-part-b.sha256

Механика сцены — съёмщик этапа 28 (stages/28-verify-late/src/late_oracle.py, вызывается как модуль, не правится): база →
[правка .tsg] → prep (консоль Realm) → before.tsg → run (Load before.tsg, трасса по суткам day.jsonl, события run.json).
Своё здесь: каталог сцен (work/41-verify-tails/b/scenes), действия внутри провинции (консоль провинции с кадром ввода,
ожидание стены/людей), снимок наград (`bx`: предметы людей и на земле, герои, таблица построек 0x865a760, поля М11/М12,
тайлы стены) — в каждом снимке провинции и после выхода. Память игры только читается.
"""
import hashlib, json, os, shutil, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
S28 = REPO / 'stages/28-verify-late/src'
sys.path.insert(0, str(S28))
import llib  # noqa: E402
llib.WORK = llib.MAIN / 'work/41-verify-tails/b'
import late_oracle as L  # noqa: E402

MAIN = llib.MAIN
WB = llib.WORK
L.SC = WB / 'scenes'
OUT = REPO / 'stages/41-verify-tails/out'
RECS = OUT / 'records-b'
MANIFEST = OUT / 'manifest-part-b.sha256'
W28 = MAIN / 'work/28-verify-late/scenes'
W12 = MAIN / 'work/12-missions/scenarios'
LAB = REPO / 'port/states/battles'
log = llib.log

UNLOCK_ADDR = 0x865a760            # таблица «постройка открыта» (formulas.md §2.0 этапа 12)
WALL_TILES = [(0x27, 99), (0x26, 100), (0x27, 100), (0x27, 101), (0x28, 0x5f), (0x28, 0x60), (0x29, 0x61)]


# ---------------------------------------------------------------- снимок наград
def mission_ptrs(m):
    R = m.u32(llib.REALM_PTR)
    H = m.u32(R + llib.MH_OFF)
    return struct.unpack('<13I', m.read(m.u32(H), 52))


def item_type(m, ip):
    return struct.unpack('<H', m.read(ip + 8, 2))[0] if ip else 0


def bx(m, P=None):
    """Награды и стена: таблица построек, поля М11 (+0x54 здания, +0x70 отмеченные, +0x7c стена) и М12 (+0x3c), в провинции P —
    люди с предметами / герои / предметы на земле (номер, племя, каста, x, y, hp, bonus, типы предметов) и тайлы стены
    (байт [0], номер тайла, видимость +6)."""
    mp = mission_ptrs(m)
    b11 = m.read(mp[11], 0x80)
    out = dict(unlock=list(m.read(UNLOCK_ADDR, 16)), m11=[struct.unpack_from('<i', b11, 0x54)[0], struct.unpack_from('<i', b11, 0x70)[0], b11[0x7c]],
               m12=m.read(mp[12] + 0x3c, 1)[0])
    if P:
        men = []
        for p in m.man_ptrs():
            if not p:
                continue
            try:
                b = m.read(p, llib.MAN_SIZE)
            except OSError:
                continue
            if struct.unpack_from('<I', b, 0xc4)[0] != P:
                continue
            tribe, caste = b[0xb2], b[0xb3]
            if tribe == 9:
                items = [item_type(m, m.u32(p + 0x20c))]
            else:
                items = [item_type(m, x) for x in struct.unpack_from('<2I', b, 0xd0) if x]
            if items or caste in (33, 34, 35) or tribe == 9:
                men.append([struct.unpack_from('<H', b, 0x96)[0], tribe, caste, struct.unpack_from('<h', b, 0xeb)[0],
                            struct.unpack_from('<h', b, 0xed)[0], struct.unpack_from('<i', b, 0x60)[0],
                            list(struct.unpack_from('<4i', b, 0x40)), items, struct.unpack_from('<i', b, 0x11c)[0]])
        out['men'] = sorted(men)
        cells, w = m.u32(P + 0x40044), struct.unpack('<i', m.read(P + 0x40048, 4))[0]
        tl = []
        for x, y in WALL_TILES:
            c = m.read(cells + (w * y + x + (y >> 1)) * 15, 15)
            tl.append([x, y, c[0], struct.unpack_from('<H', c, 2)[0] & 0xfff, struct.unpack_from('<I', c, 6)[0]])
        out['tiles'] = tl
    return out


def cur_prov(m):
    return m.u32(llib.CURPROV_ADDR) or None


# ---------------------------------------------------------------- внутри провинции
def con_inside(s, cmd, wait=0.6):
    """Консоль провинции: ввод `cmd`, кадр до и после Return (событие pconsole), закрыть сразу (Alt+C — до окна итога)."""
    p0 = len(s.log())
    for _ in range(3):
        s.live('move 400 560', 'sleep 0.3', 'console')
        if s.wait_re('Show console for editing', p0, 4):
            break
    else:
        raise RuntimeError('консоль не открылась')
    s.live('sleep 0.3', f'type {cmd}', 'sleep 0.2')
    f0, r0 = s.mem.frame(), llib.rng(s.mem)
    s.live('key Return')
    f1 = s.mem.frame()
    s.live(f'sleep {wait}')
    for _ in range(8):
        s.live('sleep 0.2', 'keydown Alt_L', 'sleep 0.3', 'key c', 'sleep 0.3', 'keyup Alt_L')
        if s.wait_re('Hide console', p0, 1.5):
            break
    out = [l for l in L.clean(s.log()[p0:]) if 'console|' in l or 'Key[ENTER]' in l]
    s.ev('pconsole', cmd=cmd, f0=f0, f1=f1, rng0=r0, out=out[:6])


def wait_tribe(s, tribe, n, timeout=40):
    """Ждать, пока в провинции живых людей племени `tribe` в списках ≥ n (отряд нападения М4 входит с точки входа)."""
    P = cur_prov(s.mem)
    t0, k = time.time(), 0
    while time.time() - t0 < timeout:
        k = 0
        for v in s.mem.men(fields={'hp', 'tribe', 'prov', 'doing'}).values():
            if v['prov'] == P and v['tribe'] == tribe and v['hp'] > 0 and v['doing'] not in (2, 10):
                k += 1
        if k >= n:
            break
        time.sleep(0.3)
    s.ev('tribeIn', tribe=tribe, n=k)


def wait_wall(s, timeout=20):
    """Ждать стену М11: +0x7c := 1 (Check) и тайл (0x28, 0x60) = 0x19e (FUN_08215c30 на 10-м кадре cWallDestruct); кадры."""
    P = cur_prov(s.mem)
    t0, fl, ft = time.time(), None, None
    while time.time() - t0 < timeout and ft is None:
        x = bx(s.mem, P)
        if fl is None and x['m11'][2]:
            fl = s.mem.frame()
        if x['tiles'][5][3] == 0x19e:
            ft = s.mem.frame()
        time.sleep(0.005)
    s.ev('wall', flagFrame=fl, tileFrame=ft, bx=bx(s.mem, P))


def scr_man(m, v):
    """Клетка людей → экран ближнего вида (этап 39 exit_oracle.py scr_man)."""
    return (32 * m['x'] - (16 if m['y'] & 1 else 0) + 16 - v[0], 10 * m['y'] - v[1] + 30)


def scr_bld(b, v):
    """Клетка (bx, by + 1) следа постройки → экран ближнего вида (этап 39 exit_oracle.py scr_bld)."""
    cx, cy = b['bx'], b['by'] + 1
    return (cx * 96 - (48 if cy & 1 else 0) + 48 - v[0], cy * 30 - v[1] + 30)


def view(s):
    p = s.mem.prov()
    return (p['viewX'], p['viewY'])


def ring_order(s, man, bld, timeout=40):
    """М8: прокрутка (стрелки), пока носитель половин и дом колец не на экране; рамка вокруг носителя, правый щелчок по дому
    (MoveToBuilding). Событие order: кадр, кому приказ (mode 1 после щелчка); затем ждать complete М8 ≠ 0 — событие ring."""
    P = cur_prov(s.mem)
    for k in range(80):
        v = view(s)
        mm = s.mem.men({man}, fields={'x', 'y'})[man]
        a = scr_man(mm, v)
        b = scr_bld(s.mem.blds()[bld], v)
        lo, hi = (min(a[0], b[0]), min(a[1], b[1])), (max(a[0], b[0]), max(a[1], b[1]))
        keys = []
        if lo[0] < 100: keys.append('Left')
        elif hi[0] > 700: keys.append('Right')
        if lo[1] < 120: keys.append('Up')
        elif hi[1] > 460: keys.append('Down')
        if not keys:
            break
        for kk in keys:
            s.live(f'key {kk}', 'sleep 0.15')
    s.ev('ringView', view=list(v), man=a, bld=b, at=[mm['x'], mm['y']])
    s.live(f'move {a[0] - 30} {a[1] - 45}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {a[0]} {a[1] - 15}', 'sleep 0.2',
           f'move {a[0] + 30} {a[1] + 15}', 'sleep 0.3', 'up', 'sleep 0.5')
    s.live(f'move {b[0]} {b[1] - 8}', 'sleep 0.2')
    f0 = s.mem.frame()
    s.live(f'rclick {b[0]} {b[1] - 8}', 'sleep 0.2')
    f1 = s.mem.frame()
    sel = sorted(i for i, x in s.mem.men(fields={'prov', 'mode', 'tribe'}).items() if x['prov'] == P and x['mode'] == 1 and x['tribe'] == 0)
    s.ev('order', f0=f0, f1=f1, men=sel, building=bld)
    t0, fr = time.time(), None
    while time.time() - t0 < timeout:
        if s.mh()['missions'][7][1]:
            fr = s.mem.frame()
            break
        time.sleep(0.01)
    s.ev('ring', ringFrame=fr, bx=bx(s.mem, P), carrier=s.mem.men({man}, fields={'x', 'y', 'hp', 'building', 'mode', 'status'})[man])


def my_inside(s, where, wait=3.0):
    Dd = s.dir_scene
    acts = SCENES[s.sid].get('inside', {}).get(where, [])
    P = cur_prov(s.mem)
    snap0 = L.prov_snapshot(s)
    snap0['bx'] = bx(s.mem, P)
    (Dd / f'province-{where}-0.json').write_text(json.dumps(snap0, separators=(',', ':')))
    s.ev('inside0', where=where, by=snap0['by'], pframe=snap0['frame'], mh=s.mh(), bx=snap0['bx'])
    L.dismiss_scrolls(s, where)
    for a in acts:
        if a[0] == 'console':
            con_inside(s, a[1])
        elif a[0] == 'tribe':
            wait_tribe(s, a[1], a[2])
        elif a[0] == 'wall':
            wait_wall(s, a[1])
        elif a[0] == 'sleep':
            s.live(f'sleep {a[1]}')
        elif a[0] == 'ring':
            ring_order(s, a[1], a[2])
        L.dismiss_scrolls(s, where)
    s.live(f'sleep {wait}')
    L.dismiss_scrolls(s, where)
    snap1 = L.prov_snapshot(s)
    snap1['bx'] = bx(s.mem, P)
    (Dd / f'province-{where}-1.json').write_text(json.dumps(snap1, separators=(',', ':')))
    s.shot(f'inside-{where}', park=(400, 560))
    s.ev('inside1', where=where, by=snap1['by'], mh=s.mh(), bx=snap1['bx'])
    out = L.exit_province(s)
    s.ev('exited', where=where, log=out[-40:], mh=s.mh(), owners=llib.owners(s.mem), bx=bx(s.mem))


L.inside = my_inside


# ---------------------------------------------------------------- сцены
# М11, стена: от before.tsg сцены m11 этапа 28 (m11-m9/after + `owner 0` над 2 — все люди 2 у игрока): жрец №1 (отмеченный,
# (162,179)) — обратно племени 5 (чтобы М11 не кончилась на первой проверке); копейщик №47 — в центр клетки людей тайла
# (0x27, 99) = (3·0x27 + (~99 & 1), 3·99) = (117, 297) с cMI_Symbol_of_Power (0x2f).
WALL_JS = ('const p = r.provinces.items[2], L0 = p.men[0], L5 = p.men[5]; '
           'const pr = L0.singles.find(m => m.index === 1); L0.singles.splice(L0.singles.indexOf(pr), 1); pr.tribe = 5; L5.singles.push(pr); '
           'const k = L0.singles.find(m => m.index === 47); k.x = 117; k.y = 297; k.items = [{ type: 47, flag: 0, handle: 0 }];')

# М8, кольца: житель №336 (копейщик, после `owner 0` — игрока) — у дома колец №821 (след (33..34, 103..104) клеток карты ≈
# клетки людей (99..104, 309..314)) в (101, 318) с половинами кольца cMI_RingPiece1 (0x18) и cMI_RingPiece2 (0x19).
RING_JS = ('const p = r.provinces.items[11]; const m = p.men[0].singles.find(x => x.index === 336); '
           'm.x = 101; m.y = 318; m.items = [{ type: 24, flag: 0, handle: 0 }, { type: 25, flag: 0, handle: 0 }];')

SCENES = {
    'b-m2': dict(desc='М2 успех: после брифинга М2 (сцена m2 этапа 28, after.tsg) `owner 0` над 26 → вход: здания-цели уже игрока — успех, развязка (ягуары, герой Garkuna, Jaguar Killer, Jaguar Lair) → выход',
                 base=W28 / 'm2' / 'after.tsg', prep=[('owner', 26)], run=[('enter', 26, 5.0), ('days', 2)]),
    'b-m7': dict(desc='М7 успех: после брифинга М7 (сцена m7 этапа 28, after.tsg) `owner 0` над 5 → вход: успех (Armoury) → выход',
                 base=W28 / 'm7' / 'after.tsg', prep=[('owner', 5)], run=[('enter', 5, 5.0), ('days', 2)]),
    'b-m4': dict(desc='М4 успех: before.tsg сцены m4 этапа 28 → нападение 186 Teotitlan, автовход → все вошли → `killtribe all` → успех (герой-лучник с Mask of Death) → выход',
                 base=W28 / 'm4' / 'before.tsg', prep=None, run=[('until_mission', 4, 'initialized', 1), ('days', 2)],
                 inside={'auto': [('tribe', 5, 186), ('console', 'killtribe all')]}),
    'b-m10': dict(desc='М10 успех: before.tsg сцены m10 этапа 28 → нападение Iztahuacan, автовход → `killtribe all` → успех (герой Akrisi, +1000 маны Душ) → выход',
                  base=W28 / 'm10' / 'before.tsg', prep=None, run=[('until_mission', 10, 'initialized', 1), ('days', 2)],
                  inside={'auto': [('console', 'killtribe all')]}),
    'b-m11w': dict(desc='М11 стена: before.tsg сцены m11 этапа 28 + правка (жрец №1 — племени 5, копейщик №47 с Symbol of Power в (117,297) у тайла стены (0x27,99)) → вход в 2 → стена рушится → `killtribe 5` → успех → выход',
                   base=W28 / 'm11' / 'before.tsg', js=WALL_JS, prep=None, run=[('enter', 2, 4.0), ('days', 2)],
                   inside={'enter2': [('wall', 25), ('console', 'killtribe 5')]}),
    'b-m8': dict(desc='М8 успех: m11-m9/after этапа 12 → `owner 0` над 11 → правка (житель №336 — копейщик игрока с половинами кольца у дома колец №821) → вход в 11 → рамка и правый щелчок по дому → кольцо собрано → развязка (герой Kukurbuki, 2 предмета) → выход',
                 base=W12 / 'm11-m9' / 'after.tsg', prep=[('owner', 11)], post_js=RING_JS, run=[('enter', 11, 5.0), ('days', 2)],
                 inside={'enter11': [('sleep', 1.0), ('ring', 336, 821)]}),
}
L.SCENES.update(SCENES)


def run_scene(sid):
    sc = SCENES[sid]
    Dd = L.fresh(sid)
    js = f'r.msPerDay = {L.MS_PER_DAY};' + (sc.get('js') or '')
    L.edit_tsg(sc['base'], Dd / 'base.tsg', js)
    (Dd / 'scene.json').write_text(json.dumps(dict(id=sid, desc=sc['desc'], base=str(Path(sc['base']).relative_to(MAIN)),
                                                   edited=js, prep=sc['prep'], run=sc['run'], inside=sc.get('inside'),
                                                   postEdit=sc.get('post_js')),
                                              ensure_ascii=False, indent=1) + '\n')
    orig = L.load_session

    def ls(rid, src, idle=900):
        s = orig(rid.replace('s28-', 's41b-'), src, idle)
        s.sid = sid
        return s
    L.load_session = ls
    try:
        if sc['prep']:
            m = L.session(sid, Dd, 'prep', Dd / 'base.tsg', sc['prep'], False)
            if m.get('err') or not (Dd / 'before.tsg').exists():
                log(f'FAIL prep {sid}')
                return
        else:
            L.put(Dd / 'base.tsg', Dd / 'before.tsg')
        if sc.get('post_js'):           # правка поверх итога prep (подмостки после консоли Realm)
            L.put(Dd / 'before.tsg', Dd / 'before0.tsg')
            L.edit_tsg(Dd / 'before0.tsg', Dd / 'before.tsg', sc['post_js'])
        L.session(sid, Dd, 'run', Dd / 'before.tsg', sc['run'], True)
    finally:
        L.load_session = orig


# ---------------------------------------------------------------- срезы, лаборатория, манифест
def slice_scene(sid):
    Dd = L.SC / sid
    L.OUT = OUT / '_tmp-b'
    L.slice_scene(sid)
    p = L.OUT / 'records' / f'{sid}.json'
    rec = json.loads(p.read_text())
    shutil.rmtree(L.OUT)
    run = json.loads((Dd / 'run.json').read_text())
    sc = json.loads((Dd / 'scene.json').read_text())
    for e, r in zip(rec['events'], run['events']):
        for k in ('bx', 'f0', 'f1', 'rng0', 'cmd', 'flagFrame', 'tileFrame', 'tribe', 'n', 'out', 'men', 'building', 'ringFrame',
                  'carrier', 'view', 'man', 'bld', 'at'):
            if k in r:
                e[k] = r[k]
    rec['inside'] = sc.get('inside')
    rec['postEdit'] = sc.get('postEdit')
    RECS.mkdir(parents=True, exist_ok=True)
    q = RECS / f'{sid}.json'
    q.write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    log(f'{q}: {len(rec["daily"])} суток, {len(rec["events"])} событий, {q.stat().st_size} байт')


def lab_desc(sid):
    Dd = L.SC / sid
    sc = json.loads((Dd / 'scene.json').read_text())
    files = {'X': Dd / 'before.tsg', 'after': Dd / 'after.tsg'}
    d = dict(name=f'b41/{sid}', description=f'Этап 41 (кусок Б): {sc["desc"]}. X — сохранение эталона перед событием (before.tsg), '
                                             f'after — после прогона эталона.',
             origin='oracle', recreate=f'python3 -I stages/41-verify-tails/src/b_oracle.py {sid} && '
                                       f'python3 -I stages/41-verify-tails/src/b_oracle.py lab {sid}',
             files={k: dict(file=str(p.relative_to(MAIN / 'work')), sha256=L.sha(p)) for k, p in files.items() if p.exists()})
    (LAB / f'b41-{sid}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    log(f'b41/{sid}: {list(d["files"])}')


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
