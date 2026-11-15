"""Помощники съёмки этапа 18: живой сеанс эталона (этап 0, `out/run --session`), чтение памяти игры, быстрый снимок
области экрана по X11 (GetImage) — свой клиент, без чужих src (идея — `stages/8-combat/src/olib.py` и клиент X11 этапа 0).

Память: игра — потомок нашего процесса, /proc/<pid>/mem читается (Yama ptrace_scope 1 пускает предка). Бинарник не PIE.
  0x84ca135  int   счётчик кадров провинции (cProvince::Do 0x81da420: Sleep остатка до 83 333 мкс, затем `incl`)
  0x85c1120  cMan* manByIndex[u16]
Поля cMan — `stages/4-balance/out/names/fields.tsv`. Только читаем; в игру ничего не пишем.
"""
import json, os, shutil, socket, struct, subprocess, sys, time, zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/18-feedback'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
XSOCK = CHROOT / 'tmp/.X11-unix/X37'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PROV_RCLICK = (421, 352)     # Halls of Freedom (провинция 25) на карте Realm

FRAME_ADDR = 0x84ca135
MANS_ADDR = 0x85c1120
ANIM_TAB = 0x84c9ee0         # PTR_DAT_084c9ee0[caste] — анимации касты (FUN_08099990)
MAN_SIZE = 0x20c
MAN_FIELDS = {
    'shape': (0xb1, '<B'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'),
    'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'dir': (0xf7, '<B'), 'posFlags': (0xf8, '<H'),
    'mode': (0x104, '<i'), 'status': (0x108, '<i'),
    'doing': (0x11c, '<i'), 'frame': (0x120, '<B'), 'endFrame': (0x121, '<B'),
    'speed': (0x166, '<H'), 'stepAcc': (0x168, '<H'),
    'destX': (0x16c, '<i'), 'destY': (0x170, '<i'),
}


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '18-feedback' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def put(src, dst):
    dst = Path(dst)
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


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
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def read(self, addr, n):
        return os.pread(self.f, n, addr)

    def u32(self, a):
        return struct.unpack('<I', self.read(a, 4))[0]

    def frame(self):
        return struct.unpack('<i', self.read(FRAME_ADDR, 4))[0]

    def man_ptr(self, idx):
        return self.u32(MANS_ADDR + 4 * idx)

    def man(self, idx):
        p = self.man_ptr(idx)
        if not p:
            return None
        b = self.read(p, MAN_SIZE)
        return {k: struct.unpack_from(f, b, o)[0] for k, (o, f) in MAN_FIELDS.items()}

    def sprite_frame(self, v):
        """FUN_08099990: номер кадра спрайта = табл[frame]·8 + dir (табл — ходьба при doing 1, иначе doing·0x10)."""
        try:
            a = self.u32(self.u32(ANIM_TAB + 4 * v['caste']) + 4)
            off = 0x18 + v['shape'] * 0xb4 if v['doing'] == 1 else v['shape'] * 0xb4 + 8 + v['doing'] * 0x10
            t = self.u32(a + off)
            return struct.unpack('<h', self.read(t + 4 + v['frame'] * 4, 2))[0] * 8 + v['dir']
        except (OSError, struct.error):
            return None

    def close(self):
        os.close(self.f)


class X:
    """Минимальный клиент X11: подключение без авторизации (Xvfb эталона) и GetImage области (ZPixmap, 16 бит)."""

    def __init__(self, path=XSOCK):
        self.s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.s.connect(str(path))
        self.s.sendall(struct.pack('<BxHHHHxx', 0x6c, 11, 0, 0, 0))
        head = self._recv(8)
        extra = self._recv(struct.unpack_from('<H', head, 6)[0] * 4)
        if head[0] != 1:
            raise RuntimeError('X отказал')
        vlen, nformats = struct.unpack_from('<H', extra, 16)[0], extra[21]
        self.byte_order = extra[22]
        off = 32 + (vlen + 3) // 4 * 4 + 8 * nformats
        self.root = struct.unpack_from('<I', extra, off)[0]
        self.depth = extra[off + 38]

    def _recv(self, n):
        b = bytearray()
        while len(b) < n:
            c = self.s.recv(n - len(b))
            if not c:
                raise RuntimeError('X закрыл соединение')
            b += c
        return bytes(b)

    def grab(self, x, y, w, h):
        """RGB565 (как пишет игра) области: bytes w·h·2, строки подряд (little-endian)."""
        self.s.sendall(struct.pack('<BBHIhhHHI', 73, 2, 5, self.root, x, y, w, h, 0xffffffff))
        while True:
            hd = self._recv(32)
            if hd[0] == 0:
                raise RuntimeError(f'ошибка X {hd[1]}')
            if hd[0] == 1:
                body = self._recv(struct.unpack_from('<I', hd, 4)[0] * 4)
                break
        bpl = len(body) // h
        if bpl == w * 2:
            return body
        return b''.join(body[r * bpl:r * bpl + w * 2] for r in range(h))


def rgb565(px):
    return (((px >> 11) & 31) * 255 // 31, ((px >> 5) & 63) * 255 // 63, (px & 31) * 255 // 31)


def write_png565(path, w, h, raw):
    a = struct.unpack(f'<{w * h}H', raw)
    rows = []
    for y in range(h):
        rows.append(b'\0' + bytes(c for p in a[y * w:(y + 1) * w] for c in rgb565(p)))

    def chunk(t, c):
        return struct.pack('>I', len(c)) + t + c + struct.pack('>I', zlib.crc32(t + c))
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(b''.join(rows), 6)) + chunk(b'IEND', b''))


class Session:
    def __init__(self, rid, scen=('menu',), saves=None, idle=300, speed=None):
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
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 3600:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        self.pos = 0
        pid = None
        for _ in range(20):
            pid = find_game_pid()
            if pid:
                break
            time.sleep(0.5)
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
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name):
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        return r.stdout.split()[-1] if r.stdout.split() else ''

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def load(self, slot=0):
        self.mark()
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
                       f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def to_province(self):
        for _ in range(3):
            self.mark()
            self.live(f'move {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 0.3', f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}')
            if self.live('wait_log "Shell Changed to Province Shell" 30'):
                self.live('sleep 1')
                return
        raise RuntimeError('не вошёл в провинцию')
