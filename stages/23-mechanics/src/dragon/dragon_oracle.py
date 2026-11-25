#!/usr/bin/env python3
"""Съёмка дракона М6 с эталона (этап 23): cDragon / cDragonBall / cDragonSplash покадрово из памяти игры.

  python3 -I stages/23-mechanics/src/dragon/dragon_oracle.py <задача…>   # каждая — свой живой сеанс эталона (под блокировкой этапа 0)
  python3 -I stages/23-mechanics/src/dragon/dragon_oracle.py list
  python3 -I stages/23-mechanics/src/dragon/dragon_oracle.py records       # срезы → stages/23-mechanics/out/records/dragon-*.json
  python3 -I stages/23-mechanics/src/dragon/dragon_oracle.py manifest      # → stages/23-mechanics/out/manifest-dragon.sha256

Записи — ~/workspace/theocracy/work/23-mechanics/dragon/scenarios/<id>/: before.tsg, trace.jsonl (на каждый кадр провинции —
устойчивый снимок после кадра: счётчик кадров, ГСЧ RandomServer, все cUFO семьи дракона из ufoList провинции +0x40b80 с полями,
люди провинции: номер, племя, клетка, HP, doing, здание, командир), game.log (печать дракона: «Found %d man … TD(x,y)»,
«TargetPos in pixel», «Dragon SHOW/FLY/ATTACK/HIDE/NONE/DIE», «Attacking», «End of Splash»), meta.json, кадры *.png.
Память игры только читается. Подмостки: консоль провинции `dragon` (дракон в клетке под курсором — разбор команд консоли cProvinceShell,
FUN_08176b70), правка .tsg кодеком порта (М6 идёт, 43 — игроку, люди без места).
"""
import json, re, struct, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import mo  # noqa: E402
from mo import MS, SC, T01, clean, edit_tsg, enter_province, fresh, finish, load_session, put, tag, towns  # noqa: E402,F401
from mlib import CURPROV_ADDR, MAIN, MH_OFF, REALM_PTR, REPO, log, rng, stop_check  # noqa: E402

UFO_LIST = 0x40b80                      # cProvince +0x40b80 ufoList (structs.md)
VT = {0x08360080: 'dragon', 0x08360040: 'ball', 0x08360060: 'splash'}   # vtable cDragon/cDragonBall/cDragonSplash (cDragon.c, …)
D_INT = {'state': 0x10, 'prev': 0x14, 'dir': 0x18, 'dieDir': 0x1c, 'x': 0x24, 'y': 0x28, 'dieX': 0x2c, 'dieY': 0x30,
         'showX': 0x34, 'showY': 0x38, 'flyX': 0x3c, 'flyY': 0x40, 'atkX': 0x44, 'atkY': 0x48, 'tgtX': 0x4c, 'tgtY': 0x50,
         'awayX': 0x54, 'awayY': 0x58, 'hideX': 0x5c, 'hideY': 0x60, 'f64': 0x64, 'f68': 0x68, 'vx': 0x6c, 'vy': 0x70,
         'frame': 0x7c, 'delay': 0x80, 'wait': 0x84, 'goalX': 0x88, 'goalY': 0x8c, 'steps': 0x90}
D_BYTE = {'found': 0x20, 'live': 0x21, 'dieReq': 0x22, 'dying': 0x23}
B_INT = {'frame': 0x10, 'sx': 0x14, 'sy': 0x18, 'tx': 0x1c, 'ty': 0x20, 'x': 0x24, 'y': 0x28, 'wait': 0x2c, 'steps': 0x30}
S_INT = {'frame': 0x10, 'x': 0x14, 'y': 0x18, 'wait': 0x1c}
MEN_FIELDS = {'index', 'tribe', 'x', 'y', 'hp', 'doing', 'building', 'leader', 'prov', 'caste'}
RECORDS = REPO / 'stages/23-mechanics/out/records'
DRAGON_LOG = re.compile(r'^(Found \d+ man on Province|TargetPos in pixel|Dragon|Attacking|End of Splash|FramesToTarget|'
                        r'Waiting to end|Ezt a mission|Nincs elo|cMission|.*[Dd]ragon)')


def ufos(mem):
    """ufoList открытой провинции: [{kind, …поля}] по порядку списка; чужие узлы — {kind: 'other', vt}."""
    P = mem.u32(CURPROV_ADDR)
    if not P:
        return None
    n = mem.u32(P + UFO_LIST)
    out = []
    for _ in range(4000):
        if not n:
            break
        nxt = mem.u32(n)
        if nxt == 0:          # страж списка
            break
        vt = mem.u32(n + 8)
        kind = VT.get(vt)
        if kind == 'dragon':
            b = mem.read(n, 0x94)
            d = {'kind': kind, **{k: struct.unpack_from('<i', b, o)[0] for k, o in D_INT.items()},
                 **{k: b[o] for k, o in D_BYTE.items()}}
            out.append(d)
        elif kind == 'ball':
            b = mem.read(n, 0x34)
            out.append({'kind': kind, **{k: struct.unpack_from('<i', b, o)[0] for k, o in B_INT.items()}})
        elif kind == 'splash':
            b = mem.read(n, 0x20)
            out.append({'kind': kind, **{k: struct.unpack_from('<i', b, o)[0] for k, o in S_INT.items()}})
        else:
            out.append({'kind': 'other', 'vt': vt})
        n = nxt
    return out


def m6_fields(mem):
    """cMission_Dragon (миссия 6 обработчика realm+0x1f394): complete +0x2c, active +0x2d, endDelay +0x34, finished +0x38,
    дракон +0x3c, пещера +0x40, «кольцо не внесено» +0x44; флаг кольца пещеры cBld_Monsta +0x178."""
    H = mem.u32(mem.u32(REALM_PTR) + MH_OFF)
    mp = mem.u32(mem.u32(H) + 4 * 6)
    b = mem.read(mp, 0x48)
    cave = struct.unpack_from('<I', b, 0x40)[0]
    return {'complete': b[0x2c], 'active': b[0x2d], 'endDelay': struct.unpack_from('<i', b, 0x34)[0], 'finished': b[0x38],
            'dragon': struct.unpack_from('<I', b, 0x3c)[0] != 0, 'ringOut': b[0x44], 'ring': mem.read(cave + 0x178, 1)[0] if cave else None}


class DragonTracer:
    """Каждый кадр провинции — последний снимок, снятый, пока счётчик кадров стоял: ГСЧ, ufoList, люди провинции."""

    def __init__(self, s, path, period=0.003, m6=False):
        self.s, self.path, self.period, self.m6 = s, Path(path), period, m6
        self.rows = {}
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        m = self.s.mem
        while not self.stop_ev.is_set():
            try:
                f1 = m.frame()
                P = m.u32(CURPROV_ADDR)
                r = rng(m)
                u = ufos(m)
                m6 = m6_fields(m) if self.m6 else None
                men = {i: v for i, v in m.men(fields=MEN_FIELDS).items() if P and v['prov'] == P}
                for v in men.values():
                    v.pop('prov')
                f2 = m.frame()
            except OSError:
                break
            if f1 == f2 and P:
                self.rows[f1] = {'f': f1, 'rng': [r['count'], r['x']], 'ufos': u, 'men': men, **({'m6': m6} if m6 else {})}
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        with open(self.path, 'w') as fo:
            for f in sorted(self.rows):
                fo.write(json.dumps(self.rows[f], separators=(',', ':')) + '\n')
        fs = sorted(self.rows)
        return {'frames': len(fs), 'first': fs[0] if fs else None, 'last': fs[-1] if fs else None,
                'missed': [f for f in range(fs[0], fs[-1]) if f not in self.rows] if fs else []}


def wait_frames(s, n, timeout, until=None):
    """Ждать n кадров провинции; окно (итог миссии, итог боя) останавливает кадры — через 4 с без кадров: Ok окна итога
    (BRIEF_OK), затем Continue окна итога боя (400, 424) — так игра выходит на Realm (М6: провал — «Dragon Mission not stopped»)."""
    f0 = s.mem.frame()
    t0 = time.time()
    last, tl = f0, time.time()
    while s.mem.frame() < f0 + n and time.time() - t0 < timeout:
        if until and until():
            break
        f = s.mem.frame()
        if f != last:
            last, tl = f, time.time()
        elif time.time() - tl > 4:
            s.shot(f'stall-{f}', park=(400, 560))
            s.live(f'move {mo.BRIEF_OK[0]} {mo.BRIEF_OK[1]}', 'sleep 0.3', f'click {mo.BRIEF_OK[0]} {mo.BRIEF_OK[1]}', 'sleep 2',
                   'move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 2')
            s.ev('stall', frame=f)
            tl = time.time()
        time.sleep(0.2)
    return s.mem.frame() - f0


def dragon_log(s, p0):
    return [l for l in clean(s.log()[p0:]) if DRAGON_LOG.match(l)]


# ---------------------------------------------------------------- задачи

def console_25(frames=1300, at=(250, 230)):
    """Д1. Новая партия → провинция 25 → консоль `dragon` (курсор в `at`) → кадры провинции: заходы, шары, взрывы."""
    sid = 'console-25'
    D = fresh(sid)
    s = MS(f's23-{sid}-{tag()}', scen=('menu', 'prophecy', 'province'), idle=900)
    s.events, s.outcomes = [], []
    meta = dict(id=sid, how='menu prophecy province → console dragon', at=at, err=None)
    tr = None
    try:
        s.live('sleep 2')
        s.shot('before', park=(400, 560))
        p0 = len(s.log())
        tr = DragonTracer(s, D / 'trace.jsonl')
        meta['frameBefore'] = s.mem.frame()
        meta['console'] = s.con_raw('dragon', at=at, wait=0.5)
        meta['frameSpawn'] = s.mem.frame()
        for k in range(4):
            wait_frames(s, frames // 4, 400)
            s.shot(f'q{k}', park=(400, 560))
        meta['trace'] = tr.stop()
        tr = None
        meta['dragonLog'] = dragon_log(s, p0)
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        if tr:
            meta['trace'] = tr.stop()
        finish(s, D, meta)


M6_JS = ('const m6 = g.missions.missions[5]; m6.flags[1] = 1; m6.flags[2] = 1; m6.flags[3] = 1; '
         'r.missions2 = JSON.parse(JSON.stringify(g.missions)); '
         'const p = r.provinces.items[43]; p.owner = 0; '
         'let k = 0; for (const q of r.provinces.items) for (const l of q.men) { for (const gr of l.groups) { k = Math.max(k, gr.leader.index); '
         'for (const m of gr.members) k = Math.max(k, m.index); } for (const m of l.singles) k = Math.max(k, m.index); } '
         'const l25 = r.provinces.items[25].men[0]; '
         'const proto = [...l25.singles, ...l25.groups.flatMap(x => [x.leader, ...x.members])].find(m => m.caste === 26); '
         'const mk = () => { const m = structuredClone(proto); m.index = ++k; m.x = 0xffff; m.y = 0xffff; m.building = 0; '
         'm.voidPosReason = 0; m.items = []; m.doing = 0; return m; }; '
         'for (let i = 0; i < 10; i++) p.men[0].singles.push(mk()); ')
RING_JS = ('const cave = p.buildings.filter(b => b.unkC & 2).at(-1); const b = mk(); b.items = [{ type: 0x15, flag: 0, handle: 0 }]; '
           'b.building = cave.index; cave.workers.push(b.index); cave.menInside++; p.men[0].singles.push(b); ')


def m6(sid, js, frames):
    """Д2/Д3. t01 этапа 12 + правка .tsg (М6 идёт, 43 — игроку, 10 мечников без места [+ мечник с Dragon Ring в пещере]) →
    Load → правый клик по городу 43 (окно миссии — Ok) → кадры провинции."""
    D = fresh(sid)
    before = D / 'before.tsg'
    edit_tsg(T01, before, js)
    s = load_session(f's23-{sid}-{tag()}', before)
    meta = dict(id=sid, src='12-missions/scenarios/start/t01.tsg + правка', js=js, err=None)
    tr = None
    try:
        tr = DragonTracer(s, D / 'trace.jsonl')
        p0 = len(s.log())
        meta['frameBeforeEnter'] = s.mem.frame()
        meta['enterLog'] = clean(enter_province(s, 43))[-60:]
        s.live('sleep 1')
        s.shot('inside', park=(400, 560))
        left = lambda: s.mem.u32(CURPROV_ADDR) == 0
        for k in range(4):
            wait_frames(s, frames // 4, 400, until=left)
            if left():
                break
            s.shot(f'q{k}', park=(400, 560))
        meta['leftProvince'] = left()
        meta['trace'] = tr.stop()
        tr = None
        meta['dragonLog'] = dragon_log(s, p0)
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        if tr:
            meta['trace'] = tr.stop()
        finish(s, D, meta)


KILL_JS = ('for (const b of p.buildings) b.tribe = 0; const cave = p.buildings.filter(b => b.unkC & 2).at(-1); '
           'const b = mk(); b.items = [{ type: 0x15, flag: 0, handle: 0 }]; b.x = 166; b.y = 198; b.voidPosReason = 3; '
           'p.men[0].singles.push(b); p.viewX = 32 * 165 - 320; p.viewY = 10 * 195 - 280; ')


def scr(mem, x, y):
    """Клетка людей → точка экрана ближнего вида (этап 13 play_oracle.scr)."""
    P = mem.prov()
    return 32 * x - P['viewX'] + (16 if y % 2 else 0) + 16, 10 * y - P['viewY'] + 10


def m6_kill(sid='m6-kill', frames=500):
    """Д4. Как m6-enter + постройки 43 игроку + мечник с Dragon Ring на карте у пещеры (166,198), камера на пещере → вход →
    щелчок по мечнику (выделить) и правый щелчок по пещере («войти») → вход ставит флаг кольца → Check → дракон умирает →
    М6 засчитана (окна итога — Ok)."""
    D = fresh(sid)
    before = D / 'before.tsg'
    edit_tsg(T01, before, M6_JS + KILL_JS)
    s = load_session(f's23-{sid}-{tag()}', before)
    meta = dict(id=sid, src='12-missions/scenarios/start/t01.tsg + правка', js=M6_JS + KILL_JS, err=None, clicks=[])
    tr = None
    try:
        tr = DragonTracer(s, D / 'trace.jsonl', m6=True)
        p0 = len(s.log())
        meta['enterLog'] = clean(enter_province(s, 43))[-60:]
        s.live('sleep 0.5')
        s.shot('inside', park=(400, 560))
        P = s.mem.prov()
        meta['view'] = [P['viewX'], P['viewY']]
        men = {i: v for i, v in s.mem.men(fields={'index', 'x', 'y', 'prov', 'caste', 'nitems', 'mode', 'building'}).items() if v['prov'] == P['ptr']}
        bearer = next(i for i, v in men.items() if v['nitems'] and v['caste'] == 26)
        done = False
        for k in range(6):
            v = s.mem.men({bearer}, fields={'x', 'y', 'mode', 'building'})[bearer]
            if v['building']:
                done = True
                break
            x, y = scr(s.mem, v['x'], v['y'])
            dx, dy = [(0, -6), (0, -14), (-4, 0)][k % 3]   # кадр inside.png: фигура — в точке scr(), выше на полфигуры
            s.live(f'move {x + dx} {y + dy}', 'sleep 0.3', f'click {x + dx} {y + dy}', 'sleep 0.5')
            for cx, cy in ((160, 196), (158, 194), (162, 194), (160, 192)):   # клетки людей у входа пещеры (кадр inside.png: вход ≈ (200, 300))
                tx, ty = scr(s.mem, cx, cy)
                s.live(f'move {tx} {ty}', 'sleep 0.3', f'rclick {tx} {ty}', 'sleep 0.6')
                m = s.mem.men({bearer}, fields={'mode', 'building', 'destX'})[bearer]
                meta['clicks'].append(dict(k=k, man=[x + dx, y + dy], cave=[tx, ty], mode=m['mode'], building=m['building']))
                if m['mode'] == 1 or m['building']:
                    break
            if any(c['mode'] == 1 or c['building'] for c in meta['clicks'][-4:]):
                done = True
                break
        meta['ordered'] = done
        meta['bearer'] = bearer
        left = lambda: s.mem.u32(CURPROV_ADDR) == 0
        for k in range(4):
            wait_frames(s, frames // 4, 400, until=left)
            if left():
                break
            s.shot(f'q{k}', park=(400, 560))
        meta['leftProvince'] = left()
        meta['trace'] = tr.stop()
        tr = None
        meta['dragonLog'] = dragon_log(s, p0)
        meta['mh'] = s.mh()['missions'][5]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        if tr:
            meta['trace'] = tr.stop()
        finish(s, D, meta)


TASKS = {
    'm6-kill': lambda: m6_kill(),
    'console-25': lambda: console_25(),
    'm6-enter': lambda: m6('m6-enter', M6_JS, 900),
    'm6-ring': lambda: m6('m6-ring', M6_JS + RING_JS, 300),
}


# ---------------------------------------------------------------- срезы для тестов порта (в git)

def records():
    """trace.jsonl → out/records/dragon-<id>.json: кадры с драконом (ГСЧ, семья дракона), люди — только в кадрах решений
    (дракон 5 → 0: выбор цели) и взрывов (кадр 10 и предыдущий), плюс печать дракона из game.log."""
    RECORDS.mkdir(parents=True, exist_ok=True)
    for d in sorted(SC.iterdir()):
        t = d / 'trace.jsonl'
        if not t.exists():
            continue
        rows = [json.loads(l) for l in t.read_text().splitlines() if l.strip()]
        rows = [r for r in rows if r['ufos'] is not None]
        fam = lambda r: [u for u in r['ufos'] if u['kind'] != 'other']
        keep_men = set()
        prev = None
        for r in rows:
            dr = next((u for u in fam(r) if u['kind'] == 'dragon'), None)
            pd = next((u for u in fam(prev) if u['kind'] == 'dragon'), None) if prev else None
            if dr and (pd is None or (pd['state'] == 5 and dr['state'] == 0)):
                keep_men |= {r['f'], r['f'] - 1}
            if any(u['kind'] == 'splash' and u['frame'] in (10, 11) for u in fam(r)):
                keep_men |= {r['f'], r['f'] - 1}
            if any(u['kind'] == 'dragon' and u['state'] == 4 for u in fam(r)):
                keep_men |= {r['f']}
            prev = r
        first = next((i for i, r in enumerate(rows) if fam(r)), None)
        last = max((i for i, r in enumerate(rows) if fam(r)), default=None)
        if first is None:
            continue
        out = []
        for r in rows[max(0, first - 2):]:
            o = {'f': r['f'], 'rng': r['rng'], 'ufos': fam(r), 'others': sum(1 for u in r['ufos'] if u['kind'] == 'other')}
            if 'm6' in r:
                o['m6'] = r['m6']
            if r['f'] in keep_men:
                o['men'] = [[v['index'], v['tribe'], v['x'], v['y'], v['hp'], v['doing'], v['building'], v['leader'], v['caste']]
                            for v in r['men'].values()]
            out.append(o)
        meta = json.loads((d / 'meta.json').read_text())
        rec = {'id': d.name, 'how': meta.get('how') or meta.get('src'), 'err': meta.get('err'), 'missed': meta.get('trace', {}).get('missed'),
               'menFields': ['index', 'tribe', 'x', 'y', 'hp', 'doing', 'building', 'leader', 'caste'],
               'log': meta.get('dragonLog', []), 'frames': out}
        (RECORDS / f'dragon-{d.name}.json').write_text(json.dumps(rec, separators=(',', ':')) + '\n')
        log(f'{d.name}: {len(out)} кадров, люди в {len(keep_men)}')


def manifest():
    lines = []
    for d in sorted(SC.iterdir()):
        if not d.is_dir() or d.name.startswith('_'):
            continue
        for p in sorted(d.iterdir()):
            if p.is_file():
                lines.append(f'{mo.sha(p)}  {p.relative_to(MAIN)}')
    Path(mo.MANIFEST).write_text('\n'.join(lines) + '\n')
    log(f'{mo.MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a == ['list']:
        print('\n'.join(TASKS))
    elif a == ['records']:
        records()
    elif a == ['manifest']:
        manifest()
    else:
        for t in a:
            stop_check()
            log(f'== {t}')
            TASKS[t]()
