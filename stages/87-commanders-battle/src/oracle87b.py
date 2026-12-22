#!/usr/bin/env python3
"""Этап 87 (Б): признак «в лесу» cMan +0xe8 (cProvince::Appear vslot32 0x81d1a80) у эталона — запись по кадрам.

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/87-commanders-battle/src/oracle87b.py run hut   # выход из постройки
  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/87-commanders-battle/src/oracle87b.py run win   # смена племени (TransferTribe)
  python3 -I stages/87-commanders-battle/src/oracle87b.py manifest  # → stages/87-commanders-battle/out/manifest-oracle-b.sha256

Записи — work/87-commanders-battle/oracle-b/<сцена>/: frames.jsonl (первая строка — ключи, затем {f, men: {номер: [поля]}} —
только люди, у которых что-то поменялось с прошлой снятой строки; первая строка кадров — все), meta.json, game.log, кадры.
Память игры только читается. Поле `cell` — байт [0] клетки карты под человеком, посчитан так же, как Appear/Step
(cProvince.c 23945…23972: таблицы DAT_0865a420/24, карта curProvince + 4 + 0x40040, W +0x40048, H +0x4004c, запись 0xf байт).

  hut  — как c/hut-wait этапа 39 (stages/39-province-enter/src/exit_oracle.py hut, 45 с): новая партия → рамка march (41 воин) →
         стрелкой вправо до хижины 462 (Hut — «рядом с лесом») → правый щелчок по ней → 45 с: солдаты входят и выходят
         (FUN_081b4140 → «выйти» → cProvince::LeaveBuilding vslot36 → Appear). Видно +0xe8 и hideTime в кадре выхода.
  win  — как enter-19-win этапа 12 (С12): arrived.tsg → правый щелчок по городу 19 → свиток миссии Ok → провинция 19 →
         консоль `win` (Province_TransferTribe(19, t, игрок, 1): vslot45 Disappear/Appear, Man_CloneAsCaste) → 60 кадров.
"""
import json, shutil, struct, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib87b import *  # noqa
import olib87b as L

MANIFEST = REPO / 'stages/87-commanders-battle/out/manifest-oracle-b.sha256'
ARRIVED19 = MAIN / 'work/12-missions/scenarios/enter-19-win/arrived.tsg'
NMAN = 0x10000
MARCH = ((25, 185), (310, 375))
HUT = 462
BRIEF_OK = (463, 537)
PARK = (790, 590)

# поле: (смещение, формат) — structs.md cMan, port/src/combat/live.ts, fighter.ts
FIELDS = {
    'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'bld': (0xe9, '<H'), 'e8': (0xe8, '<B'), 'hide': (0xe0, '<i'), 'reveal': (0xe4, '<i'),
    'on': (0x95, '<B'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'), 'hp': (0x60, '<i'), 'do': (0x11c, '<i'),
    'mode': (0x104, '<i'), 'st': (0x108, '<i'),
}
KEYS = list(FIELDS) + ['cell']


class MapReader:
    def __init__(self, m, P):
        self.W, self.H, ptr = m.i32(P + 0x40048), m.i32(P + 0x4004c), m.u32(P + 0x40044)
        self.map = m.read(ptr, (self.W * self.H + self.H) * 0xf + 0xf)
        tb = m.read(0x865a420, 24 * 8)
        self.tab = [struct.unpack_from('<ii', tb, 8 * k) for k in range(24)]

    def cell(self, x, y):
        if x < 0 or y < 0:
            return -1
        dx, dy = self.tab[x % 3 + (y % 6) * 4]
        X, Y = x // 3 + dx, (y // 6) * 2 + dy
        if X < 0 or X >= self.W or Y < 0 or Y >= self.H:
            return -2
        return self.map[((Y >> 1) + self.W * Y + X) * 0xf]


class Tracer:
    RESCAN = 25

    def __init__(self, m, P):
        self.m, self.P, self.rows, self.n, self.idx, self.force = m, P, {}, 0, [], True
        self.mp = MapReader(m, P)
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
                if struct.unpack('<I', self.m.read(p + 0xc4, 4))[0] == self.P:
                    idx.append((i, p))
            except OSError:
                pass
        self.idx = idx

    def snap(self):
        if self.force or self.n % self.RESCAN == 0:
            self.force = False
            self.rescan()
        self.n += 1
        men = {}
        for i, p in self.idx:
            b = self.m.read(p, 0x120)
            if struct.unpack_from('<I', b, 0xc4)[0] != self.P:
                continue
            v = [struct.unpack_from(f, b, o)[0] for o, f in FIELDS.values()]
            v.append(self.mp.cell(v[0], v[1]) if not v[2] else -1)
            men[i] = v
        return men

    def _run(self):
        while not self.ev.is_set():
            try:
                a, ra = self.m.frame(), L.rng(self.m)
                v = self.snap()
                b, rb = self.m.frame(), L.rng(self.m)
                if ra != rb:
                    continue
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if a == b and a not in self.rows:
                self.rows[a] = v
            time.sleep(0.002)

    def stop(self, path):
        self.ev.set()
        self.th.join(5)
        last = {}
        with open(path, 'w') as fo:
            fo.write(json.dumps({'keys': KEYS, 'W': self.mp.W, 'H': self.mp.H}) + '\n')
            for f in sorted(self.rows):
                d = {i: v for i, v in self.rows[f].items() if last.get(i) != v}
                last.update(self.rows[f])
                fo.write(json.dumps({'f': f, 'men': d}, separators=(',', ':')) + '\n')
        return len(self.rows)


def ev(meta, s, tag, **kw):
    meta['events'].append({'tag': tag, 'frame': s.mem.frame(), 't': round(time.time() - meta['_t0'], 2), **kw})
    log(f'   {tag} @ {meta["events"][-1]["frame"]} {kw if kw else ""}')


def scr_bld(b, v):
    """Клетка (bx, by + 1) следа постройки → экран ближнего вида (как exit_oracle.py этапа 39)."""
    cx, cy = b['bx'], b['by'] + 1
    return (cx * 96 - (48 if cy & 1 else 0) + 48 - v[0], cy * 30 - v[1] + 30)


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.5')


def con_fast(s, cmds):
    """Консоль провинции: команды и сразу Alt+C (как con_fast этапа 12: до окна итога миссии)."""
    s.mark()
    for _ in range(3):
        s.live('move 400 560', 'sleep 0.3', 'console')
        if s.live('wait_log "Show console for editing" 4'):
            break
    for c in cmds:
        s.live('sleep 0.2', f'type {c}', 'sleep 0.2', 'key Return')
    for _ in range(8):
        s.live('sleep 0.2', 'keydown Alt_L', 'sleep 0.3', 'key c', 'sleep 0.3', 'keyup Alt_L')
        if s.live('wait_log "Hide console" 1.5'):
            break


def wait_frames(s, f_end, limit=180):
    t0 = time.time()
    while s.mem.frame() < f_end and time.time() - t0 < limit:
        time.sleep(0.2)


def scene_hut(s, meta, out):
    m = s.mem
    s.live('sleep 1')
    P = m.u32(CURPROV_ADDR)
    tr = Tracer(m, P)
    meta['prov'], meta['map'] = P, [tr.mp.W, tr.mp.H]
    ev(meta, s, 'entered')
    box(s, *MARCH[0], *MARCH[1])
    b = blds(m, P)[HUT]
    s.live('keydown Right')
    t0 = time.time()
    while scr_bld(b, view_xy(m))[0] > 470 and time.time() - t0 < 60:
        time.sleep(0.02)
    s.live('keyup Right', 'sleep 0.5')
    p = scr_bld(b, view_xy(m))
    meta['view'], meta['scrHut'] = list(view_xy(m)), p
    s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'rclick {p[0]} {p[1]}')
    f0 = m.frame()
    ev(meta, s, 'order', at=list(p))
    for df in (300, 700, 1100, 1380):
        wait_frames(s, f0 + df)
        s.shot(f'after{df:04d}', park=PARK)
    return tr


def scene_win(s, meta, out):
    m = s.mem
    s.load(0)
    x, y = town_xy(19)
    s.mark()
    s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
    t0 = time.time()
    while time.time() - t0 < 30 and 'Shell Changed to Province Shell' not in s.since() and 'LINES =' not in s.since():
        time.sleep(0.2)
    if 'Shell Changed to Province Shell' not in s.since():
        s.live('sleep 1.5')
        s.shot('brief')
        s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 19')
    P = m.u32(CURPROV_ADDR)
    tr = Tracer(m, P)
    meta['prov'], meta['map'] = P, [tr.mp.W, tr.mp.H]
    ev(meta, s, 'entered')
    s.live('sleep 2')
    s.shot('inside', park=PARK)
    fb = m.frame()
    ev(meta, s, 'console')
    con_fast(s, ['win'])
    ev(meta, s, 'win-sent')
    meta['winLog'] = [l for l in s.since().splitlines() if 'console|' in l or 'ransfer' in l][-20:]
    wait_frames(s, m.frame() + 60, 60)
    meta['frameBeforeConsole'] = fb
    s.shot('after', park=PARK)
    return tr


def run(kind):
    out = WORK / kind
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    meta = {'id': kind, 'events': [], '_t0': time.time()}
    if kind == 'hut':
        s = Session(f'x87b-{kind}', scen=('menu', 'prophecy', 'province'), idle=900)
        meta['src'] = 'новая партия (menu prophecy province)'
    elif kind == 'win':
        tmp = WORK / '_in' / kind / 'save'
        shutil.rmtree(tmp.parent, ignore_errors=True)
        tmp.mkdir(parents=True)
        shutil.copyfile(ARRIVED19, tmp / 'save00.tsg')
        s = Session(f'x87b-{kind}', saves=tmp, idle=900)
        meta['src'] = 'work/12-missions/scenarios/enter-19-win/arrived.tsg'
    else:
        raise SystemExit(f'нет сцены {kind}')
    tr = None
    try:
        tr = (scene_hut if kind == 'hut' else scene_win)(s, meta, out)
        ev(meta, s, 'end')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        if tr:
            meta['rows'] = tr.stop(out / 'frames.jsonl')
        for p in s.dir.glob('*.png'):
            shutil.copyfile(p, out / p.name)
        if (s.dir / 'game.log').exists():
            shutil.copyfile(s.dir / 'game.log', out / 'game.log')
        meta.pop('_t0', None)
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
        s.quit()


def manifest():
    import hashlib
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and not any(x.startswith('_') for x in p.relative_to(WORK).parts):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/87-commanders-battle/oracle-b/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    if sys.argv[1] == 'manifest':
        manifest()
    else:
        for k in sys.argv[2:]:
            run(k)
