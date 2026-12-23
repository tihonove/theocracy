"""Этап 92: живой сеанс эталона (этап 0, `out/run --session`), чтение и запись камеры провинции.

Копия нужной части stages/88-enemy-tactics/src/olib88.py (чужой src не импортируем; у olib88 — своя цепочка копий от
stages/8-combat/src/olib.py): log, stop_check, put, find_game_pid, Mem (чтение /proc/<pid>/mem), Session (сеанс, live, shot,
load, quit), view_xy, poke. Адреса — 📖 stages/4-balance/out/structs.md; poke — только подмостки (камера), запись в meta.json.
"""
import os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/92-black-buildings'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
SLOT_Y = [156 + 31 * i for i in range(10)]   # слоты окна Load
REALM_PARK = (760, 300)
FRAME_ADDR = 0x84ca135      # int счётчик кадров провинции
CURPROV_ADDR = 0x865aa80    # cProvince* curProvince
PROV_VIEW = (0x40dc0, 0x40dc4)   # viewX, viewY текущей провинции


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '92-black-buildings' in txt:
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
        self.pid = pid
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def read(self, addr, n):
        return os.pread(self.f, n, addr)

    def u32(self, addr):
        return struct.unpack('<I', self.read(addr, 4))[0]

    def frame(self):
        return struct.unpack('<i', self.read(FRAME_ADDR, 4))[0]

    def close(self):
        os.close(self.f)


def view_xy(m):
    P = m.u32(CURPROV_ADDR)
    return struct.unpack('<ii', m.read(P + PROV_VIEW[0], 8))


def poke(m, addr, fmt, v):
    """Запись в память игры — только подмостки сценария (каждая — в meta.json)."""
    fd = os.open(f'/proc/{m.pid}/mem', os.O_RDWR)
    try:
        os.pwrite(fd, struct.pack(fmt, *(v if isinstance(v, (list, tuple)) else [v])), addr)
    finally:
        os.close(fd)


class Session:
    def __init__(self, rid, scen=('menu',), saves=None, idle=300, env=()):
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
        for e in env:
            cmd += ['--env', e]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while True:
            s = self.outf.read_text()
            if 'SESSION ' in s:
                break
            if self.proc.poll() is not None or time.time() - t0 > 14400:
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

    def live(self, *cmds):
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        return r.returncode == 0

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

    def load(self, slot=0):
        self.mark()
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
                       f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')
