"""Чтение памяти живого эталона (только чтение /proc/<pid>/mem) и ввод в живой сеанс — этап 40, кусок В.
Сеанс открывает out/run … --session (блокировка этапа 0); здесь — только --live команды и чтение памяти."""
import os, re, struct, subprocess, time

ROOT = os.path.expanduser('~/workspace/theocracy')
ORACLE = os.path.join(ROOT, 'stages/0-oracle')
CHROOT = os.path.join(ROOT, 'work/0-oracle/chroot')


def live(*cmds):
    r = subprocess.run([os.path.join(ORACLE, 'out/input'), '--live', *cmds], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stdout + r.stderr)
    return r.stdout


def shot(name):
    r = subprocess.run([os.path.join(ORACLE, 'out/shot'), '--live', name], capture_output=True, text=True)
    return r.stdout.strip().split()[-1]


def game_pid():
    pids = []
    for p in os.listdir('/proc'):
        if not p.isdigit():
            continue
        try:
            if open(f'/proc/{p}/comm').read().strip() == 'theocracy.real' and os.readlink(f'/proc/{p}/root') == CHROOT:
                pids.append(int(p))
        except OSError:
            pass
    if not pids:
        raise RuntimeError('нет процесса эталона')
    return min(pids)


class Mem:
    def __init__(self, pid=None):
        self.pid = pid or game_pid()
        self.f = open(f'/proc/{self.pid}/mem', 'rb', buffering=0)
        self.maps = []
        for line in open(f'/proc/{self.pid}/maps'):
            m = re.match(r'([0-9a-f]+)-([0-9a-f]+) (\S+) (\S+) \S+ \S+\s*(.*)', line)
            self.maps.append((int(m[1], 16), int(m[2], 16), m[3], int(m[4], 16), m[5]))

    def base(self, name):
        return min(a for a, b, p, off, n in self.maps if n.endswith(name) and off == 0)

    def read(self, addr, n):
        self.f.seek(addr)
        return self.f.read(n)

    def u32(self, a): return struct.unpack('<I', self.read(a, 4))[0]
    def i32(self, a): return struct.unpack('<i', self.read(a, 4))[0]
    def i16(self, a): return struct.unpack('<h', self.read(a, 2))[0]
    def u8(self, a): return self.read(a, 1)[0]

    def writable(self):
        for a, b, p, off, n in self.maps:
            if 'w' in p and (n == '' or n.startswith('[heap') or n.startswith('[stack')):
                yield a, b

    def scan(self, value):
        """Адреса слов, равных value, в куче и безымянных записываемых областях (выровнено на 4)."""
        pat = struct.pack('<I', value)
        out = []
        for a, b in self.writable():
            try:
                data = self.read(a, b - a)
            except OSError:
                continue
            i = data.find(pat)
            while i >= 0:
                if i % 4 == 0:
                    out.append(a + i)
                i = data.find(pat, i + 1)
        return out

    def objects(self, vtable):
        """Объекты с vptr (+8) = vtable: адрес начала объекта."""
        return [a - 8 for a in self.scan(vtable)]


PROV_FRAME = 0x84ca135  # счётчик кадров провинции (cProvince::Do ++), см. stages/0-oracle/out/README.md (журнал звуков, pf)
FRAME_COUNTER = 0xaefd0  # Frame_Counter libmvos (от базы), растёт в SwapBuffers — research-20 этапа 38


def hold(m, x, y, ms, probe, period=0.0005):
    """Зажать левую в (x, y) на ms мс; probe() опрашивается всё время (до, во время, после). Возвращает
    (до, записи [(t, probe())…], после)."""
    import threading
    live(f'move {x} {y}', 'sleep 0.4')
    rec, stop = [], threading.Event()

    def run():
        while not stop.is_set():
            rec.append((time.monotonic(), probe()))
            time.sleep(period)
    before = probe()
    th = threading.Thread(target=run)
    th.start()
    time.sleep(0.15)
    t0 = time.monotonic()
    live('down')
    t1 = time.monotonic()
    time.sleep(max(0, ms / 1000 - (t1 - t0)))
    live('up')
    time.sleep(0.4)
    stop.set()
    th.join()
    return before, rec, probe()
