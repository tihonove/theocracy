"""Этап 39, реализатор Б: живой сеанс эталона (этап 0, `out/run --session`) и чтение памяти игры — по образцу rlib.py
этапа 10 (чужой src не импортируем, приём скопирован). Память игры ТОЛЬКО читается.

Адреса (📖 stages/4-balance/out/structs.md, разбор feedback-b.md):
  0x865aa80  cProvince* curProvince; списки людей племени t: лидеры curProvince[(0x102e6 + 12t)], одиночки [(0x102ec + 12t)]
             (int-индексы: смещение ×4); элемент списка — сам cMan, +0 — следующий; конец — элемент с +0 = 0 (страж)
  0x85c1120  cMan* manByIndex[u16]
  cMan: +0x96 index, +0xb1 картинка груза, +0xb3 каста, +0xe9 здание (u16), +0xeb/+0xed x/y, +0x104 mode, +0x108 status,
        +0x11c doing, +0x20c здание работы (u16, cWorker); cMan_Slave: +0x210 цель (u16 хэндл), +0x214/+0x218 res1/res2,
        +0x21c этап — команда раба (cMan_Slave::vslot60/61)
"""
import json, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/39-province-enter/b'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
GAME_SAVE = CHROOT / 'usr/games/theocracy_base/save'

SLOT_Y = [156 + 31 * i for i in range(10)]
FRAME_ADDR = 0x84ca135
MANS_ADDR = 0x85c1120
CURPROV_ADDR = 0x865aa80
LEADERS, SINGLES = 0x102e6, 0x102ec
VIEW = (0x40dc0, 0x40dc4)

MAN_FIELDS = {
    'hp': (0x60, '<i'), 'index': (0x96, '<H'), 'shape': (0xb1, '<B'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'),
    'building': (0xe9, '<H'), 'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'mode': (0x104, '<i'), 'status': (0x108, '<i'),
    'doing': (0x11c, '<i'), 'work': (0x20c, '<H'),
}
SLAVE_FIELDS = {'target': (0x210, '<H'), 'res1': (0x214, '<i'), 'res2': (0x218, '<i'), 'stage': (0x21c, '<B')}
SLAVE = 25


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '39-province-enter' in txt:
            sys.exit('STOP: стоп-файл, выходим')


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

    def u32(self, addr):
        return struct.unpack('<I', self.read(addr, 4))[0]

    def i32(self, addr):
        return struct.unpack('<i', self.read(addr, 4))[0]

    def frame(self):
        return self.i32(FRAME_ADDR)

    def prov(self):
        return self.u32(CURPROV_ADDR)

    def man(self, ptr):
        b = self.read(ptr, 0x220)
        d = {k: struct.unpack_from(f, b, o)[0] for k, (o, f) in MAN_FIELDS.items()}
        if d['caste'] == SLAVE:
            d.update({k: struct.unpack_from(f, b, o)[0] for k, (o, f) in SLAVE_FIELDS.items()})
        return d

    def list(self, tribe=0, which=SINGLES):
        """Список людей провинции (лидеры или одиночки) в порядке памяти: [поля]."""
        p = self.prov()
        if not p:
            return []
        e = self.u32(p + 4 * (which + 12 * tribe))
        out = []
        while e and self.u32(e) != 0 and len(out) < 4096:
            out.append(self.man(e))
            e = self.u32(e)
        return out

    def view(self):
        p = self.prov()
        return (self.i32(p + VIEW[0]), self.i32(p + VIEW[1])) if p else None

    def selected(self, tribe=0):
        """Выделенные люди племени (cProvince+0x40de4 — набор выделения, FUN_081c3360: set = [+4 + 4·tribe], [1] данные, [0] мест)."""
        p = self.prov()
        if not p:
            return []
        st = self.u32(p + 0x40de4 + 4 + 4 * tribe)
        if not st:
            return []
        cap, data = self.u32(st), self.u32(st + 4)
        ptrs = struct.unpack(f'<{cap}I', self.read(data, 4 * cap)) if cap and cap < 4096 else ()
        return [struct.unpack('<H', self.read(x + 0x96, 2))[0] for x in ptrs if x]

    def close(self):
        os.close(self.f)


class Session:
    def __init__(self, rid, scen=('menu',), saves=None, idle=300, extra=()):
        stop_check()
        self.rid = rid
        self.dir = RUNS / rid
        WORK.mkdir(parents=True, exist_ok=True)
        self.outf = WORK / f'{rid}.out'
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        cmd = [str(ORACLE / 'run'), *scen, '--session', '--id', rid, '--idle', str(idle), '--timeout', '1800', *extra]
        if saves:
            cmd += ['--saves', str(saves)]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 3600:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        pid = None
        for _ in range(20):
            pid = find_game_pid()
            if pid:
                break
            time.sleep(0.5)
        self.mem = Mem(pid) if pid else None
        log(f'сеанс {rid}: игра pid {pid}')

    def live(self, *cmds):
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        return r.returncode == 0

    def shot(self, name):
        subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)

    def save(self, slot):
        ok = self.live('click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1',
                       'click 364 330', f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1')
        if not ok:
            raise RuntimeError(f'не сохранилось в слот {slot}')
        return GAME_SAVE / f'save{slot:02d}.tsg'

    def quit(self):
        if self.mem:
            self.mem.close()
            self.mem = None
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def screen_of(mem, m):
    """Клетка людей → точка экрана (ближний вид): (32x − viewX (−16 на нечётной строке) + 16, 10y − viewY + 20) — как rlib.cell_xy
    этапа 10 и px() порта (economy/work.ts); +30 — верх окна карты (0, 0x1e) — view/province/geometry.ts порта."""
    vx, vy = mem.view()
    return 32 * m['x'] - (16 if m['y'] & 1 else 0) + 16 - vx, 10 * m['y'] - vy + 30


def dump(path, obj):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(obj, ensure_ascii=False, indent=1) + '\n')
