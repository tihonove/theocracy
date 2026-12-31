"""Этап 109: копия stages/87-commanders-battle/src/olib87.py (чужой src не импортируем); WORK — work/109-squad-stop/oracle.
Там: этап 87: копия stages/26-battle-exact/src/olib17.py (чужой src не импортируем); WORK — work/109-squad-stop/oracle.
Добавлено в конце: набор выделения, экран ↔ клетка, камера (подмостки), человек под курсором (+0x40e44), командный сервер
разведки — из stages/77-commanders-stuck/src/olib77.py и oracle77.py.
Исходный заголовок olib17: копия stages/17-ai-tactics/src/olib.py; WORK — work/26-battle-exact.
Общие помощники съёмки этапа 17 (копия stages/8-combat/src/olib.py с добавками: счётчик капитуляции, ГСЧ): живой сеанс эталона (этап 0, `out/run --session`) и чтение памяти игры.

Чтение памяти: игра — потомок нашего процесса (out/run → unshare → chroot → theocracy.real), поэтому
/proc/<pid>/mem читается без ptrace-прав сверх обычных (Yama ptrace_scope 1 пускает предка). Бинарник не PIE —
адреса .data/.bss постоянные (📖 `stages/4-balance/out/structs.md`, `1-code-map/out/game/time.md`):
  0x84ca135  int   счётчик кадров провинции (cProvince::Do FUN_081da420: `incl 0x84ca135` в начале каждого кадра)
  0x85c1120  cMan* manByIndex[u16]
  0x865aa80  cProvince* curProvince
Поля cMan — structs.md (упакованы). Мы ТОЛЬКО читаем память; в игру ничего не пишем.

Помощники сеанса — по образцу stages/7-economy/src/economy_oracle.py (чужой src не импортируем, скопировано).
"""
import json, os, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/109-squad-stop/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
GAME_SAVE = CHROOT / 'usr/games/theocracy_base/save'
RNDSHIM = MAIN / 'work/17-ai-tactics/rnd/rndshim.so'
# rndshim (src/rndshim): кладётся в каталог сохранений прогона (--saves → save/ игры) и подгружается вторым в LD_PRELOAD
RNDSHIM_ENV = ('LD_PRELOAD=/usr/local/lib/dspshim.so:/usr/games/theocracy_base/save/rndshim.so',)
RND_BIN = GAME_SAVE / 'rnd.bin'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PROV_RCLICK = (421, 352)     # Halls of Freedom (провинция 25) на карте Realm

FRAME_ADDR = 0x84ca135
SURR_ADDR = 0x84ca13d       # u8 счётчик капитуляции DAT_084ca13d (cProvince::Do 0x81da8e5 decb)
SURR_ON_ADDR = 0x84c9fe5    # u8 «Surrender mode» DAT_084c9fe5 (1 в .data)
RNG_ADDR = 0x8598718        # RandomServer {u32 count, u32 x}
MANS_ADDR = 0x85c1120
CURPROV_ADDR = 0x865aa80
MAN_SIZE = 0x20c

# поле: (смещение, формат struct)
MAN_FIELDS = {
    'leader': (0xc, '<I'),
    'bonus': (0x40, '<4i'), 'lead': (0x50, '<4i'),
    'hp': (0x60, '<i'), 'st': (0x64, '<i'), 'att': (0x68, '<i'), 'def': (0x6c, '<i'),
    'mhp': (0x70, '<i'), 'mst': (0x74, '<i'), 'matt': (0x78, '<i'), 'mdef': (0x7c, '<i'),
    'xp': (0x80, '<i'), 'food': (0x84, '<h'),
    'realMode': (0x94, '<B'), 'appeared': (0x95, '<B'), 'index': (0x96, '<H'),
    'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'),
    'prov': (0xc4, '<I'), 'stun': (0xc8, '<h'), 'nitems': (0xd8, '<H'), 'poisoned': (0xde, '<B'),
    'building': (0xe9, '<H'), 'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'dir': (0xf7, '<B'),
    'mode': (0x104, '<i'), 'status': (0x108, '<i'), 'target': (0x10d, '<H'), 'atkTarget': (0x10f, '<H'),
    'doing': (0x11c, '<i'), 'frame': (0x120, '<B'), 'endFrame': (0x121, '<B'),
    'routePos': (0x15c, '<i'), 'routeLen': (0x160, '<i'),
    'speed': (0x166, '<H'), 'tire': (0x16a, '<B'), 'run': (0x16b, '<B'),
    'destX': (0x16c, '<i'), 'destY': (0x170, '<i'), 'cooldown': (0x1a8, '<h'),
    'patrol': (0x189, '<B'), 'pidx': (0x18a, '<B'), 'pts': (0x18b, '<4i'), 'frc': (0x1a4, '<h'), 'destBld': (0x174, '<H'),   # патруль; findRouteCounter (movw $0x1e,0x1a4)
}

# здания (structs.md «cBuilding»): buildingByIndex 0x864a120 (u16 → cBuilding*)
BLDS_ADDR = 0x864a120
BLD_FIELDS = {
    'index': (0x17, '<H'), 'stock': (0x1a, '<7i'), 'prov': (0x38, '<I'), 'tribe': (0x3c, '<H'),
    'bx': (0x98, '<i'), 'by': (0x9c, '<i'), 'bw': (0xa0, '<i'), 'bh': (0xa4, '<i'), 'stage': (0xa8, '<H'),
    'menInside': (0xac, '<H'), 'namePtr': (0xb4, '<I'), 'underConstruction': (0xb8, '<B'),
}
# поля cProvince (structs.md, mechanics.md §6.8) — живые флаги боя
PROV_FIELDS = {
    'owner': (0x40aae, '<B'), 'underAttack': (0x40a31, '<B'), 'battleSituation': (0x40a4c, '<B'),
    'battleEnding': (0x40a9c, '<B'), 'battleStatFrames': (0x40aa0, '<i'), 'hostilesPresent': (0x40e7c, '<B'),
    'viewX': (0x40dc0, '<i'), 'viewY': (0x40dc4, '<i'),
}


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '109-squad-stop' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def put(src, dst):
    dst = Path(dst)
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


# ---------------------------------------------------------------- память
def find_game_pid():
    for d in os.listdir('/proc'):
        if not d.isdigit():
            continue
        try:
            if open(f'/proc/{d}/comm').read().strip() != 'theocracy.real':
                continue
            if os.readlink(f'/proc/{d}/root') == str(CHROOT):
                return int(d)
        except OSError:
            pass
    return None


class Mem:
    def __init__(self, pid):
        self.pid = pid
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def read(self, addr, n):
        return os.pread(self.f, n, addr)

    def u32(self, addr):
        return struct.unpack('<I', self.read(addr, 4))[0]

    def frame(self):
        return struct.unpack('<i', self.read(FRAME_ADDR, 4))[0]

    def man_ptrs(self, n=2048):
        raw = self.read(MANS_ADDR, 4 * n)
        return struct.unpack(f'<{n}I', raw)

    def man(self, ptr, fields=None):
        b = self.read(ptr, MAN_SIZE)
        d = {}
        for k, (off, fmt) in MAN_FIELDS.items():
            if fields and k not in fields:
                continue
            v = struct.unpack_from(fmt, b, off)
            d[k] = list(v) if len(v) > 1 else v[0]
        return d

    def men(self, idx=None, n=2048, fields=None):
        """{index: поля} — все живые указатели (или только idx)."""
        ptrs = self.man_ptrs(n)
        out = {}
        for i, p in enumerate(ptrs):
            if not p or (idx is not None and i not in idx):
                continue
            try:
                out[i] = self.man(p, fields)
            except OSError:
                pass
        return out

    def blds(self, n=0x2000):
        """{index: поля здания} — buildingByIndex (0x864a120, structs.md «cBuilding»)."""
        raw = self.read(BLDS_ADDR, 4 * n)
        out = {}
        for i, p in enumerate(struct.unpack(f'<{n}I', raw)):
            if not p:
                continue
            try:
                b = self.read(p, 0xc0)
            except OSError:
                continue
            d = {k: (lambda v: list(v) if len(v) > 1 else v[0])(struct.unpack_from(fmt, b, off))
                 for k, (off, fmt) in BLD_FIELDS.items()}
            try:
                d['name'] = self.read(d.pop('namePtr'), 40).split(b'\0')[0].decode('latin1')
            except OSError:
                d['name'] = None
            d['prov'] = d['prov']
            out[i] = d
        return out

    def prov(self, fields=None):
        p = self.u32(CURPROV_ADDR)
        if not p:
            return None
        d = {'ptr': p}
        for k, (off, fmt) in PROV_FIELDS.items():
            d[k] = struct.unpack(fmt, self.read(p + off, struct.calcsize(fmt)))[0]
        return d

    def glob(self):
        """Глобальные поля кадра: счётчик капитуляции, режим сдачи, ГСЧ RandomServer, флаги боя провинции."""
        surr, on = self.read(SURR_ADDR, 1)[0], self.read(SURR_ON_ADDR, 1)[0]
        cnt, x = struct.unpack('<II', self.read(RNG_ADDR, 8))
        d = {'surr': surr, 'surrOn': on, 'rng': [cnt, x]}
        p = self.prov()
        if p:
            d['prov'] = {k: p[k] for k in ('owner', 'battleSituation', 'hostilesPresent', 'battleStatFrames')}
        return d

    def close(self):
        os.close(self.f)


class Tracer:
    """Фоновая запись по кадрам: для каждого кадра провинции — последний снимок, снятый, пока счётчик кадров стоял
    (кадр уже посчитан, игра спит до следующего). Снимок только полей `fields` у людей `idx` (None — все)."""

    def __init__(self, mem, path, idx=None, fields=None, period=0.002, known=None):
        """known — номера, существовавшие до начала записи: если задано, в запись идут idx и все НОВЫЕ люди."""
        import threading
        self.mem, self.path, self.idx, self.fields, self.period = mem, Path(path), idx, fields, period
        self.known = known
        self.stop_ev = threading.Event()
        self.frames = {}
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        last = None
        while not self.stop_ev.is_set():
            try:
                f1 = self.mem.frame()
                idx = self.idx
                if self.known is not None:
                    ptrs = self.mem.man_ptrs()
                    idx = set(self.idx or ()) | {i for i, p in enumerate(ptrs) if p and i not in self.known}
                snap = self.mem.men(idx, fields=self.fields)
                g = self.mem.glob()
                f2 = self.mem.frame()
            except OSError:
                break
            if f1 == f2:
                self.frames[f1] = (time.time(), snap, g)
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, 'w') as fo:
            for f in sorted(self.frames):
                t, snap, g = self.frames[f]
                fo.write(json.dumps({'f': f, 't': round(t, 4), **g, 'men': snap}, separators=(',', ':')) + '\n')
        return self.frames


# ---------------------------------------------------------------- сеанс
class Session:
    def __init__(self, rid, scen=('menu',), saves=None, idle=300, speed=None, env=()):
        stop_check()
        self.rid = rid
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        out = WORK / '_sessions'
        out.mkdir(parents=True, exist_ok=True)
        self.outf = out / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), *scen, '--session', '--id', rid, '--mute', '--idle', str(idle), '--timeout', '3000']
        if saves:
            cmd += ['--saves', str(saves)]
        if speed:
            cmd += ['--speed', str(speed)]
        for e in env:
            cmd += ['--env', e]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while True:
            s = self.outf.read_text()
            if 'SESSION ' in s:
                break
            if self.proc.poll() is not None or time.time() - t0 > 11000:
                raise RuntimeError(f'сеанс не открылся: {s[-2000:]}')
            time.sleep(1)
        self.pos = 0
        self.n = 0
        self.mem = None
        pid = None
        for _ in range(20):
            pid = find_game_pid()
            if pid:
                break
            time.sleep(0.5)
        if pid:
            self.mem = Mem(pid)
        log(f'сеанс {rid}: игра pid {pid}')

    def log(self):
        p = self.dir / 'game.tlog'
        return p.read_text(errors='replace') if p.exists() else ''

    def mark(self):
        self.pos = len(self.log())

    def since(self):
        return self.log()[self.pos:]

    def live(self, *cmds):
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        return r.returncode == 0

    def alive(self):
        return self.live('alive')

    def shot(self, name=None, park=None):
        self.n += 1
        name = name or f'v{self.n:03d}'
        if park:
            self.live(f'move {park[0]} {park[1]}', 'sleep 0.7')
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        return r.stdout.split()[-1] if r.stdout.split() else ''

    def quit(self):
        if self.mem:
            self.mem.close()
            self.mem = None
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def console(self, cmd, expect=None, at=(300, 450)):
        for _ in range(3):
            self.mark()
            self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console')
            if self.live('wait_log "Show console for editing" 4'):
                break
        else:
            raise RuntimeError('консоль не открылась')
        self.live('sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return')
        if expect:
            self.live(f'wait_log "{expect}" 5')
        else:
            self.live('sleep 1')
        out = self.since()
        for _ in range(4):
            self.live('sleep 0.3', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L')
            if self.live('wait_log "Hide console" 3'):
                break
        else:
            raise RuntimeError('консоль не закрылась (Alt+C)')
        self.live('sleep 0.5')
        return [l.split('console| ', 1)[1] for l in out.splitlines() if 'console| ' in l]

    def to_realm(self):
        for _ in range(3):
            self.mark()
            self.live('key Escape')
            if self.live('wait_log "Shell Restored to Realm Shell" 10'):
                self.live('sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                return
        raise RuntimeError('не вышел в Realm')

    def to_province(self):
        for _ in range(3):
            self.mark()
            self.live(f'move {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 0.3', f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}')
            if self.live('wait_log "Shell Changed to Province Shell" 30'):
                self.live('sleep 1')
                return
        raise RuntimeError('не вошёл в провинцию')

    def save(self, slot):
        for _ in range(2):
            self.mark()
            self.live('click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1',
                      'click 364 330')
            if self.live(f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30'):
                self.live('sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                return GAME_SAVE / f'save{slot:02d}.tsg'
        raise RuntimeError(f'не сохранилось в слот {slot}')

    def load(self, slot=0):
        self.mark()
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
                       f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def rclick_cell(self, x, y):
        """Правый клик в точку экрана; вернуть клетку MM(x,y) из строки журнала «Actual position»."""
        self.mark()
        self.live(f'move {x} {y}', 'sleep 0.2', f'rclick {x} {y}', 'sleep 0.5')
        m = re.findall(r'Actual position: TD\((-?\d+),(-?\d+)\) MM\((-?\d+),(-?\d+)\) PP\((-?\d+),(-?\d+)\)', self.since())
        return tuple(map(int, m[-1])) if m else None

    def wait_frames(self, n, timeout=120):
        f0 = self.mem.frame()
        t0 = time.time()
        while self.mem.frame() < f0 + n:
            if time.time() - t0 > timeout:
                return False
            time.sleep(0.01)
        return True


# ---------------------------------------------------------------- этап 87 (из olib77 / oracle77 этапа 77)
PROV_VIEW = (0x40dc0, 0x40dc4)       # viewX, viewY текущей провинции
SEL_OFF = 0x40de4                    # набор выделения: cProvince + 0x40de4 (+4 + 4·племя → tPtrSet)
HOVER_OFF = 0x40e44                  # u16 человек под курсором (FUN_081e76e0 → FUN_081dd510, каждый кадр вида карты)


def u16(m, a):
    return struct.unpack('<H', m.read(a, 2))[0]


def view_xy(m):
    P = m.u32(CURPROV_ADDR)
    return struct.unpack('<ii', m.read(P + PROV_VIEW[0], 8))


def screen_of(m, x, y):
    """Клетка людей → точка экрана (центр клетки 32×20, нечётная строка на 16 левее, окно карты с y = 30; oracle77)."""
    vx, vy = view_xy(m)
    return x * 32 - (16 if y & 1 else 0) + 16 - vx, y * 10 + 30 - vy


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
            out.append(u16(m, p + 0x96))
    return out


def hover(m, P):
    """Человек под курсором (+0x40e44) — его берёт правый щелчок (FUN_081e0510, событие 2)."""
    return u16(m, P + HOVER_OFF)


def hide(m, i):
    """hideTime +0xe0, revealTime +0xe4, «в лесу» +0xe8 (Man_IsVisibleToPlayer 0x8099a30)."""
    p = m.u32(MANS_ADDR + 4 * i)
    return list(struct.unpack('<iiB', m.read(p + 0xe0, 9))) if p else None


def poke(m, addr, fmt, v):
    """Запись в память игры — только подмостки сценария (каждая — в meta.json)."""
    fd = os.open(f'/proc/{m.pid}/mem', os.O_RDWR)
    try:
        os.pwrite(fd, struct.pack(fmt, *(v if isinstance(v, (list, tuple)) else [v])), addr)
    finally:
        os.close(fd)


def serve(s, fifo, outp, ns):
    """Командный сервер разведки: строки python из fifo выполняются с s (сеанс), m (память) и ns; печать — в outp."""
    import contextlib, io, traceback
    if not os.path.exists(fifo):
        os.mkfifo(fifo)
    ns.update(s=s, m=s.mem)
    while True:
        with open(fifo) as f:
            code = f.read()
        if code.strip() == 'EXIT':
            break
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            try:
                exec(code, ns)
            except Exception:
                traceback.print_exc(file=buf)
        with open(outp, 'a') as fo:
            fo.write(f'>>> {code.strip()[:300]}\n{buf.getvalue()}\n')
