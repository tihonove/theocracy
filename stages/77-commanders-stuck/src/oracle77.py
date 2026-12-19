#!/usr/bin/env python3
"""Этап 77 (замечание 47 — командиры стоят при атаке провинции): запись эталона. Память игры только читается (кроме камеры
провинции — подмостки, пишутся в meta.json `pokes`).

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/77-commanders-stuck/src/oracle77.py run one     # приказ одному командиру 760
  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/77-commanders-stuck/src/oracle77.py run box     # тот же приказ рамкой всему войску
  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/77-commanders-stuck/src/oracle77.py run early   # приказ 760 сразу после входа
  python3 -I stages/77-commanders-stuck/src/oracle77.py manifest   # → stages/77-commanders-stuck/out/manifest-oracle.sha256

Сеанс (out/run --session) берёт блокировку эталона сам. Сохранение человека save07.tsg (work/human-saves, в git нет) → Load →
Realm → правый щелчок по городу 35 (крест (647, 372) + 23, как у 25: stages/77…/src/port-35.ts) → провинция 35 «под атакой».
Фоновый поток пишет каждый кадр провинции (+0x84ca135) всех людей провинции (вне построек): поля FIELDS ниже.
  one: камера на середину между 760 и целью → щелчок по 760 (проверка — набор выделения = [760]) → правый щелчок по клетке
       цели (21, 203) → ≥ 200 кадров.
  early: как one, но без пауз и кадров до приказа — приказ, пока 760 ещё зажат своими (все 8 соседей заняты).
  atE[-L]: как one, но правый щелчок отправляется, когда счётчик кадров дошёл до E − L (по умолчанию L = 1) — приказ к кадру E
       (at137 — просьба менеджера спринта: порт при приказе на 137 шагает на 195).
  box: рамка вокруг войска (клетки 5..16 × 175..197) → правый щелчок по (21, 203) → ≥ 200 кадров.
"""
import json, shutil, struct, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib77 import *  # noqa
import olib77 as L

MANIFEST = REPO / 'stages/77-commanders-stuck/out/manifest-oracle.sha256'
HUMAN_SAVE = MAIN / 'work/human-saves/save07.tsg'
TOWN35 = (647, 372 + 23)
PROV = 35
COMM = 760
TARGET = (21, 203)
NMAN = 0x10000
SEL_OFF = 0x40de4
PARK = (790, 590)
AFTER = 220

# поле: (смещение, формат) — structs.md cMan, port/src/combat/live.ts
FIELDS = {
    'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'dir': (0xf7, '<B'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'),
    'hp': (0x60, '<i'), 'leader': (0xc, '<I'),
    'mode': (0x104, '<i'), 'st': (0x108, '<i'), 'do': (0x11c, '<i'), 'fr': (0x120, '<B'),
    'ucKind': (0x98, '<i'), 'cmdFlag': (0x10c, '<B'),
    'rsFromX': (0x138, '<i'), 'rsFromY': (0x13c, '<i'), 'rsToX': (0x140, '<i'), 'rsToY': (0x144, '<i'),
    'rsBld': (0x148, '<i'), 'rs': (0x14c, '<i'), 'rsDir': (0x150, '<B'), 'rsRep': (0x151, '<B'), 'rsCoarse': (0x152, '<B'),
    'rsDelay': (0x153, '<B'), 'route': (0x158, '<I'), 'rPos': (0x15c, '<i'), 'rLen': (0x160, '<i'), 'bw': (0x164, '<i'),
    'acc': (0x168, '<i'), 'destX': (0x16c, '<i'), 'destY': (0x170, '<i'), 'u17f': (0x17f, '<B'), 'frc': (0x1a4, '<h'),
    'tw': (0x1a6, '<h'), 'join': (0x1fc, '<i'), 'u122': (0x122, '<B'),
}
KEYS = list(FIELDS)


def sel(m, P, tribe=0):
    s = m.u32(P + SEL_OFF + 4 + 4 * tribe)
    if not s:
        return []
    arr, n = m.u32(s + 4), m.u32(s + 8)
    out, k = [], 0
    while len(out) < n and k < 4 * n + 64:
        p = m.u32(arr + 4 * k)
        k += 1
        if p:
            out.append(m.u16(p + 0x96))
    return out


def screen_of(m, x, y):
    """Клетка людей → точка экрана (как oracle76c: центр клетки 32×20, нечётная строка на 16 левее, окно карты с y = 30)."""
    vx, vy = view_xy(m)
    return x * 32 - (16 if y & 1 else 0) + 16 - vx, y * 10 + 30 - vy


class Tracer:
    RESCAN = 25

    def __init__(self, m, P):
        self.m, self.P, self.rows, self.n, self.idx, self.force = m, P, {}, 0, [], True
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
        self.p2i = {p: i for i, p in idx}

    def snap(self):
        if self.force or self.n % self.RESCAN == 0:
            self.force = False
            self.rescan()
        self.n += 1
        men = {}
        for i, p in self.idx:
            b = self.m.read(p, 0x220)
            if struct.unpack_from('<I', b, 0xc4)[0] != self.P or struct.unpack_from('<H', b, 0xe9)[0]:
                continue
            v = [struct.unpack_from(f, b, o)[0] for o, f in FIELDS.values()]
            v[KEYS.index('leader')] = self.p2i.get(v[KEYS.index('leader')], -1 if v[KEYS.index('leader')] else 0)
            v[KEYS.index('route')] = 1 if v[KEYS.index('route')] else 0
            men[i] = v
        rsp, lsp = struct.unpack('<ii', self.m.read(0x865aa84, 8))   # цены шага 18: DAT_0865aa84 (пути), DAT_0865aa88 (осмотр)
        # очередь сервера осмотра 0x859ae40 (rng_oracle.py этапа 26): номера людей по порядку; запрос +0x19c — тип, радиус, задержка
        req2man, looks = {}, {}
        for i, p in self.idx:
            try:
                lp = struct.unpack('<I', self.m.read(p + 0x19c, 4))[0]
            except OSError:
                continue
            if lp:
                req2man[lp] = i
                b = self.m.read(lp, 0x44)
                looks[i] = [int(bool(struct.unpack_from('<I', b, 0)[0] and struct.unpack_from('<I', b, 4)[0])), struct.unpack_from('<i', b, 0x18)[0],
                            b[0x14], struct.unpack_from('<h', b, 0x40)[0], struct.unpack_from('<i', b, 0xc)[0], struct.unpack_from('<i', b, 0x10)[0]]
        q, node, n = [], struct.unpack('<I', self.m.read(0x859ae40, 4))[0], 0
        while node and n < 4096:
            nxt = struct.unpack('<I', self.m.read(node, 4))[0]
            if not nxt:
                break
            q.append(req2man.get(node, f'0x{node:x}'))
            node, n = nxt, n + 1
        return {'men': men, 'rng': L.rng(self.m), 'rsp': rsp, 'lsp': lsp, 'lq': q, 'looks': looks}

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
        with open(path, 'w') as fo:
            fo.write(json.dumps({'keys': KEYS}) + '\n')
            for f in sorted(self.rows):
                fo.write(json.dumps({'f': f, **self.rows[f]}, separators=(',', ':')) + '\n')
        return len(self.rows)


def ev(meta, s, tag, **kw):
    meta['events'].append({'tag': tag, 'frame': s.mem.frame(), 't': round(time.time() - meta['_t0'], 2), **kw})
    log(f'   {tag} @ {meta["events"][-1]["frame"]} {kw if kw else ""}')


def cam(s, P, cx, cy, meta):
    vx, vy = cx * 32 - 320, cy * 10 - 270
    s.mem.poke_i32(P + L.PROV_VIEW[0], vx)
    s.mem.poke_i32(P + L.PROV_VIEW[1], vy)
    s.live('sleep 0.6')
    meta['pokes'].append({'frame': s.mem.frame(), 'view': [vx, vy]})


def wait_frames(s, f_end, limit=120):
    t0 = time.time()
    while s.mem.frame() < f_end and time.time() - t0 < limit:
        stop_check_soft()
        time.sleep(0.3)


def stop_check_soft():
    pass


def run(kind):
    out = WORK / kind
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / kind / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(HUMAN_SAVE, tmp / 'save00.tsg')
    s = Session(f'x77-{kind}', saves=tmp)
    meta = {'id': kind, 'events': [], 'pokes': [], 'save': 'human-saves/save07.tsg', '_t0': time.time()}
    tr = None
    try:
        m = s.mem
        s.load(0)
        s.shot('realm')
        s.mark()
        s.live(f'move {TOWN35[0]} {TOWN35[1]}', 'sleep 0.3', f'rclick {TOWN35[0]} {TOWN35[1]}')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 35')
        P = m.u32(CURPROV_ADDR)
        tr = Tracer(m, P)
        meta['prov'] = P
        ev(meta, s, 'entered', view=list(view_xy(m)))
        if kind != 'early' and not kind.startswith('at'):   # at*: без кадров до приказа — успеть к кадру E
            s.live('sleep 1')
            s.shot('entered', park=PARK)
        cx, cy = (10 + TARGET[0]) // 2, (182 + TARGET[1]) // 2
        cam(s, P, cx, cy, meta)
        tx, ty = screen_of(m, *TARGET)
        if kind in ('one', 'early') or kind.startswith('at'):
            d = m.man(m.u32(MANS_ADDR + 4 * COMM))
            ok = False
            for dy in (-10, -14, -6, -18, 0, -22):
                x, y = screen_of(m, d['x'], d['y'])
                s.live(f'move {x} {y + dy}', 'sleep 0.3', f'click {x} {y + dy}', 'sleep 0.6')
                cur = sel(m, P)
                if cur == [COMM]:
                    ev(meta, s, 'select', man=COMM, at=[x, y + dy])
                    ok = True
                    break
                ev(meta, s, 'select-try', at=[x, y + dy], sel=cur[:8])
            if not ok:
                raise RuntimeError('760 не выделился')
        else:
            x0, y0 = screen_of(m, 5, 175)
            x1, y1 = screen_of(m, 16, 197)
            x0, y0 = max(2, x0 - 10), max(32, y0 - 25)
            s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
                   f'move {x1 + 10} {y1 + 8}', 'sleep 0.3', 'up', 'sleep 0.8')
            cur = sel(m, P)
            ev(meta, s, 'select-box', n=len(cur), rect=[x0, y0, x1 + 10, y1 + 8])
            meta['selBox'] = cur
        if kind != 'early' and not kind.startswith('at'):
            s.shot('selected')
        if kind.startswith('at'):   # atE[-L]: приказ к кадру E — щелчок, когда счётчик дошёл до E − L (L — запаздывание ввода, 1)
            E, _, lead = kind[2:].partition('-')
            E, lead = int(E), int(lead or 1)
            meta['aim'] = {'exec': E, 'lead': lead}
            s.live(f'move {tx} {ty}', 'sleep 0.3')
            if m.frame() >= E - lead:
                raise RuntimeError(f'опоздали: кадр {m.frame()} ≥ {E - lead}')
            while m.frame() < E - lead:
                time.sleep(0.003)
            fc = m.frame()
            s.live(f'rclick {tx} {ty}')
            ev(meta, s, 'rclick-sent', frameAtSend=fc)
        else:
            s.live(f'move {tx} {ty}', 'sleep 0.3', f'rclick {tx} {ty}')
        f0 = m.frame()
        ev(meta, s, 'order', at=[tx, ty], cell=list(TARGET))
        meta['orderFrame'] = f0
        for k, df in enumerate((10, 40, 100, AFTER)):
            wait_frames(s, f0 + df)
            s.shot(f'after{df:03d}')
        ev(meta, s, 'end')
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
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/77-commanders-stuck/oracle/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    if sys.argv[1] == 'manifest':
        manifest()
    else:
        run(sys.argv[2])
