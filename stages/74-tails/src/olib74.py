"""Этап 74 (копия stages/71-feedback-15/src/olib39.py — чужой src не импортируем; поменяны пути, стоп-файл, добавлены поля
+0xe8 «в лесу», +0x210, isHighPriest/сфера). Этап 71, замечание 39: помощники съёмки эталона — копия stages/66-feedback-14/src/olib34.py
(чужой src не импортируем — скопировано; поменяны только пути и стоп-файл, добавлено поле +0xf8 — флаги выделения).
Память игры: /proc/<pid>/mem; игра — потомок нашего процесса (out/run → unshare →
chroot → theocracy.real), поэтому читать (и писать) её может только процесс, открывший сеанс.
Адреса — stages/4-balance/out/structs.md, stages/1-code-map/out/game/time.md, stages/0-oracle/out/README.md.
"""
import json, os, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/74-tails/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
GAME_SAVE = CHROOT / 'usr/games/theocracy_base/save'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PROV_RCLICK = (421, 352)        # Halls of Freedom (провинция 25) на карте Realm

FRAME_ADDR = 0x84ca135          # счётчик кадров провинции (cProvince::Do)
MANS_ADDR = 0x85c1120           # cMan* manByIndex[u16]
BLDS_ADDR = 0x864a120           # cBuilding* buildingByIndex[u16]
CURPROV_ADDR = 0x865aa80        # cProvince* curProvince
REALM_PTR = 0x85c0b74           # realm; +0x83c дата: u32 год, месяц−1, день−1
RNG_ADDR = 0x8598718            # RandomServer {count, x}
VT_LAMAL = 0x08465b60           # vtable cBld_Lamal (readable cBld_Lamal.c)
MAN_SIZE = 0x220

MAN_FIELDS = {
    'leader': (0xc, '<I'), 'firstInf': (0x10, '<I'),
    'hp': (0x60, '<i'), 'food': (0x84, '<h'),
    'realMode': (0x94, '<B'), 'index': (0x96, '<H'),
    'shape': (0xb1, '<B'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'), 'cargo': (0xb4, '<7h'),
    'prov': (0xc4, '<I'), 'building': (0xe9, '<H'), 'x': (0xeb, '<h'), 'y': (0xed, '<h'),
    'f8': (0xf8, '<B'), 'reason': (0xfc, '<i'), 'u100': (0x100, '<H'),
    'mode': (0x104, '<i'), 'status': (0x108, '<i'), 'doing': (0x11c, '<i'), 'userCmd': (0x1ac, '<i'),
    'work': (0x20c, '<H'), 'e8': (0xe8, '<B'), 'u210': (0x210, '<I'), 'dir': (0xf7, '<B'), 'sphere': (0x1b8, '<i'),
}


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '74-tails' in txt:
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


# ---------------------------------------------------------------- selap.txt (приём этапов 7/24/32: подмена на время старта,
# только под блокировкой эталона; после — жёсткая ссылка на install/data/selap.txt)
INSTALL_SELAP = MAIN / 'work/0-oracle/install/data/selap.txt'
CHROOT_SELAP = CHROOT / 'usr/games/theocracy_base/data/selap.txt'
_K1, _K2 = b'theocracy sux', b'mutant technology'


def selap_xor(b):
    return bytes(c ^ _K1[i % 13] ^ _K2[i % 17] for i, c in enumerate(b))


def selap_patch(changes):
    raw = INSTALL_SELAP.read_bytes()
    assert raw[:7] == b'RSA4096'
    txt = selap_xor(raw[7:]).decode('latin1')
    for k, v in changes.items():
        txt, n = re.subn(rf'(?m)^{k}=[^\r\n]*', f'{k}={v}', txt)
        assert n == 1, k
    return b'RSA4096' + selap_xor(txt.encode('latin1'))


def selap_install(changes):
    data = selap_patch(changes)
    os.unlink(CHROOT_SELAP)
    CHROOT_SELAP.write_bytes(data)
    log(f'selap.txt в chroot подменён: {changes}')


def selap_restore():
    try:
        if os.stat(CHROOT_SELAP).st_ino == os.stat(INSTALL_SELAP).st_ino:
            return
    except FileNotFoundError:
        pass
    if os.path.lexists(CHROOT_SELAP):
        os.unlink(CHROOT_SELAP)
    os.link(INSTALL_SELAP, CHROOT_SELAP)
    log('selap.txt в chroot восстановлен (жёсткая ссылка на install/data/selap.txt)')


class Mem:
    def __init__(self, pid):
        self.pid = pid
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def read(self, addr, n):
        return os.pread(self.f, n, addr)

    def u32(self, a):
        return struct.unpack('<I', self.read(a, 4))[0]

    def i32(self, a):
        return struct.unpack('<i', self.read(a, 4))[0]

    def u16(self, a):
        return struct.unpack('<H', self.read(a, 2))[0]

    def poke_i32(self, a, v):
        """Запись в память игры (только подмостки сценария, каждая запись — в meta.json)."""
        fd = os.open(f'/proc/{self.pid}/mem', os.O_RDWR)
        try:
            os.pwrite(fd, struct.pack('<i', v), a)
        finally:
            os.close(fd)

    def frame(self):
        return self.i32(FRAME_ADDR)

    def day(self):
        r = self.u32(REALM_PTR)
        if not r:
            return None
        y, mo, d = struct.unpack('<III', self.read(r + 0x83c, 12))
        return y * 365 + mo * 20 + d

    def man_ptrs(self, n=16384):   # этап 74: 16384 (у этапа 71 было 2048 — предметы с номером ≥ 2048 не читались); массив ≈ 65530 (manRefs 0x8601108)
        return struct.unpack(f'<{n}I', self.read(MANS_ADDR, 4 * n))

    def man(self, ptr):
        b = self.read(ptr, MAN_SIZE)
        d = {}
        for k, (off, fmt) in MAN_FIELDS.items():
            v = struct.unpack_from(fmt, b, off)
            d[k] = list(v) if len(v) > 1 else v[0]
        return d

    def bld_ptr(self, i):
        return self.u32(BLDS_ADDR + 4 * i)

    def lairs(self, tribe=0):
        """Логова лам племени: {номер: указатель} (по vtable cBld_Lamal)."""
        raw = struct.unpack('<8192I', self.read(BLDS_ADDR, 4 * 8192))
        out = {}
        for i, p in enumerate(raw):
            if not p:
                continue
            try:
                if self.u32(p + 8) == VT_LAMAL and self.u16(p + 0x3c) == tribe:
                    out[i] = p
            except OSError:
                pass
        return out

    def lair(self, p):
        """Поля логова (structs.md «cBuilding», cSchoolBuilding, cAnimalBuilding)."""
        b = self.read(p, 0x238)
        n, arr = struct.unpack_from('<II', b, 0x90)
        ptrs = struct.unpack(f'<{n}I', self.read(arr, 4 * n)) if n and arr else ()
        slots = [self.u16(q + 0x96) if q else 0 for q in ptrs]
        am = struct.unpack_from('<42H', b, 0xbe)
        return {
            'index': struct.unpack_from('<H', b, 0x17)[0], 'prov': struct.unpack_from('<I', b, 0x38)[0],
            'x': struct.unpack_from('<i', b, 0x98)[0], 'y': struct.unpack_from('<i', b, 0x9c)[0],
            'room': struct.unpack_from('<H', b, 0xaa)[0], 'inside': struct.unpack_from('<H', b, 0xac)[0],
            'uc': b[0xb8], 'slots': slots,
            'as': {c: am[c] for c in range(42) if am[c]},
            'learnTimer': struct.unpack_from('<i', b, 0x220)[0], 'edu': struct.unpack_from('<i', b, 0x224)[0],
            'eduCount': struct.unpack_from('<i', b, 0x228)[0],
            'birthTimer': struct.unpack_from('<i', b, 0x230)[0], 'birthPeriod': struct.unpack_from('<i', b, 0x234)[0],
        }

    def prov_res(self, P):
        return list(struct.unpack('<7i', self.read(P + 0x4099c, 28)))

    def snap(self, lair_ptr, all_men=False):
        """Снимок: логово, запасы провинции, люди этой провинции (prov == провинция логова): ламы (28), погонщики (30) и
        все, у кого место работы или здание — логово (all_men — все люди провинции)."""
        L = self.lair(lair_ptr)
        P, li = L['prov'], L['index']
        men = {}
        for i, p in enumerate(self.man_ptrs()):
            if not p:
                continue
            try:
                b = self.read(p, 0xf0)
                if struct.unpack_from('<I', b, 0xc4)[0] != P:
                    continue
                if not all_men and b[0xb3] not in (28, 30) and struct.unpack_from('<H', b, 0xe9)[0] != li:
                    m = self.man(p)
                    if m['work'] != li:
                        continue
                    men[i] = m
                    continue
                men[i] = self.man(p)
            except OSError:
                pass
        ptr2idx = {self.u32(MANS_ADDR + 4 * i): i for i in men}
        for m in men.values():
            m['leader'] = ptr2idx.get(m['leader'], m['leader'] and -1)
            m.pop('firstInf', None)
            m.pop('prov', None)
        out = {'lair': L, 'res': self.prov_res(P), 'men': men}
        if all_men:   # запись «с кадра 0» (b10e): ГСЧ RandomServer {count, x} и живой порядок мест выхода типа логова
            out['rng'] = list(struct.unpack('<II', self.read(RNG_ADDR, 8)))
            out['leave'] = self.leave_list(lair_ptr)
        return out

    def leave_list(self, bp):
        """Места выхода постройки (FUN_081b4360: список **(bld + 0x64), узел {next, prev, ?, a +0xc, b +0x10, dir +0x14})."""
        head = self.u32(bp + 0x64)
        node = self.u32(head) if head else 0
        res = []
        while node and self.u32(node) and len(res) < 256:
            a, b2, d = struct.unpack('<iiI', self.read(node + 0xc, 12))
            res.append([a, b2, d & 0xff])
            node = self.u32(node)
        return res

    def close(self):
        os.close(self.f)


class Session:
    def __init__(self, rid, scen=('menu',), saves=None, idle=900, speed=None):
        stop_check()
        self.rid = rid
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        out = WORK / '_sessions'
        out.mkdir(parents=True, exist_ok=True)
        self.outf = out / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), *scen, '--session', '--id', rid, '--mute', '--idle', str(idle), '--timeout', '5000']
        if saves:
            cmd += ['--saves', str(saves)]
        if speed:
            cmd += ['--speed', str(speed)]
        env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '10800'))
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT, env=env)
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
        for _ in range(40):
            pid = find_game_pid()
            if pid:
                self.mem = Mem(pid)
                break
            time.sleep(0.5)
        log(f'сеанс {rid}: игра pid {self.mem and self.mem.pid}')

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
                self.live('sleep 2')
                return
        raise RuntimeError('не вошёл в провинцию')

    def view2(self):
        self.mark()
        self.live('click 186 13')
        if not self.live('wait_log "^Set View 2" 5'):
            raise RuntimeError('не включился вид 2')
        self.live('sleep 1')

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

    def running(self, wait=0.6):
        a = self.mem.day()
        time.sleep(wait)
        return self.mem.day() != a

    def pause(self):
        """Остановить время Realm (кнопка Pause, 277 13)."""
        for _ in range(6):
            if not self.running():
                return self.mem.day()
            self.live('click 277 13', 'sleep 0.4', f'move {REALM_PARK[0]} {REALM_PARK[1]}')
        raise RuntimeError('время не остановилось')

    def unpause(self):
        for _ in range(6):
            if self.running():
                return
            self.live('click 277 13', 'sleep 0.4', f'move {REALM_PARK[0]} {REALM_PARK[1]}')
        raise RuntimeError('время не пошло')


def serve(s, fifo, outp, ns):
    """Командный сервер для разведки: строки python из fifo выполняются с s (сеанс), m (память) и ns; печать — в outp."""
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
            fo.write(f'>>> {code.strip()[:200]}\n{buf.getvalue()}\n')


# ---------------------------------------------------------------- этап 48: постройки, отряды Realm, подмостки
BLD_FIELDS = {
    'index': (0x17, '<H'), 'stock': (0x1a, '<7i'), 'prov': (0x38, '<I'), 'tribe': (0x3c, '<H'), 'vt': (0x8, '<I'),
    'bx': (0x98, '<i'), 'by': (0x9c, '<i'), 'bw': (0xa0, '<i'), 'bh': (0xa4, '<i'), 'stage': (0xa8, '<H'),
    'room': (0xaa, '<H'), 'inside': (0xac, '<H'), 'cap': (0xae, '<i'), 'namePtr': (0xb4, '<I'), 'uc': (0xb8, '<B'),
    'dem': (0xb9, '<B'), 'as': (0xbe, '<42H'), 'ticks': (0x138, '<i'), 'cres': (0x13c, '<i'), 'need': (0x140, '<7i'),
    'cost': (0x15c, '<7i'),
}
PROV_VIEW = (0x40dc0, 0x40dc4)       # viewX, viewY текущей провинции (rlib этапа 10)
SEL_BLD = 0x40e74                    # выбранная постройка (cVOBldPanel: curProvince + 0x40e74, oracle21)
UNITS_OFF, PROVS_OFF, TOWNS_OFF = 0x1f398, 0x1468, 0x1490   # коллекции Realm (rlib этапа 10)
CAMP_AT = (250, 450)                 # лагерь в начальном виде провинции 25 (этап 10)
CAMP_CLICK = (240, 440)
CMD_BTN = {'wait': (232, 165), 'enter': (285, 165), 'trade': (338, 165), 'attack': (393, 165)}
LIST_ROW = lambda k: (380, 243 + 27 * k)
TOWNS = {19: (400, 304), 22: (370, 317), 25: (421, 332), 31: (389, 356), 32: (450, 356), 33: (514, 360)}
POS = dict(store1=(195, 312), hut=(58, 218), newhut=(100, 300), newstore=(250, 470))   # вид 2 провинции 25 (этап 7)
ICON = dict(hut=(672, 58), store=(672, 150))
CONSTR_PLUS_SLAVE = (755, 273)       # «+» раба панели стройки (этап 7: ARROW constr s/up)


def town_xy(t):
    x, y = TOWNS[t]
    return x, y + 23


def coll(m, addr):
    arr, n = struct.unpack('<II', m.read(addr + 4, 8))
    return list(struct.unpack(f'<{n}I', m.read(arr, 4 * n))) if n else []


def _bld(m, p):
    b = m.read(p, 0x180)
    d = {}
    for k, (off, fmt) in BLD_FIELDS.items():
        v = struct.unpack_from(fmt, b, off)
        d[k] = list(v) if len(v) > 1 else v[0]
    try:
        d['name'] = m.read(d.pop('namePtr'), 40).split(b'\0')[0].decode('latin1')
    except OSError:
        d['name'] = None
    d['as'] = {c: v for c, v in enumerate(d['as']) if v}
    return d


def blds(m, prov_ptr=None):
    raw = struct.unpack('<8192I', m.read(BLDS_ADDR, 4 * 8192))
    out = {}
    for i, p in enumerate(raw):
        if not p:
            continue
        try:
            d = _bld(m, p)
        except OSError:
            continue
        if prov_ptr is None or d['prov'] == prov_ptr:
            d['ptr'] = p
            out[i] = d
    return out


def provs(m):
    return coll(m, m.u32(REALM_PTR) + PROVS_OFF)


def units(m):
    """Отряды Realm: k, указатель, город, провинция, племя, вместимость +0x4e, предел +0xc4, склад +0xa4 (7 × u32)."""
    R = m.u32(REALM_PTR)
    pv = {p: i for i, p in enumerate(coll(m, R + PROVS_OFF))}
    tw = {t: i for i, t in enumerate(coll(m, R + TOWNS_OFF))}
    out = []
    for k, u in enumerate(coll(m, R + UNITS_OFF)):
        b = m.read(u, 0xd0)
        g = lambda o, f='<I': struct.unpack_from(f, b, o)[0]
        out.append({'k': k, 'ptr': u, 'town': tw.get(g(0x10)), 'men': g(0x14), 'tribe': g(0x20, '<B'), 'prov': pv.get(g(0x24)),
                    'cap': g(0x4e), 'lim': g(0xc4), 'store': list(struct.unpack_from('<7I', b, 0xa4))})
    return out


def rng(m):
    return list(struct.unpack('<II', m.read(RNG_ADDR, 8)))


def poke(m, addr, fmt, v):
    """Запись в память игры — только подмостки сценария (каждая — в meta.json)."""
    fd = os.open(f'/proc/{m.pid}/mem', os.O_RDWR)
    try:
        os.pwrite(fd, struct.pack(fmt, *(v if isinstance(v, (list, tuple)) else [v])), addr)
    finally:
        os.close(fd)


def men_of(m, prov_ptr, castes=None):
    """Люди провинции (все племена): {номер: поля}, лидер — номером."""
    out = {}
    ptrs = m.man_ptrs()
    for i, p in enumerate(ptrs):
        if not p:
            continue
        try:
            b = m.read(p, 0xf0)
            if struct.unpack_from('<I', b, 0xc4)[0] != prov_ptr:
                continue
            if castes and b[0xb3] not in castes:
                continue
            out[i] = m.man(p)
        except OSError:
            pass
    p2i = {ptrs[i]: i for i in out}
    for d in out.values():
        d['leader'] = p2i.get(d['leader'], d['leader'] and -1)
        d.pop('firstInf', None)
        d.pop('prov', None)
    return out


def realm_unit_cmd(s, src, row, dest, button):
    """Левый клик по городу src (при нескольких отрядах — строка row окна выбора), правый по dest → Caravan Command Panel →
    кнопка (этап 10, realm_oracle.unit_cmd). Проверка — «Unit CMD req» в журнале."""
    sx, sy = town_xy(src)
    dx, dy = town_xy(dest)
    s.mark()
    s.live(f'move {sx} {sy + 3}', 'sleep 0.3', f'click {sx} {sy + 3}', 'sleep 0.8')
    if row is not None:
        x, y = LIST_ROW(row)
        s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.8')
    s.live(f'move {dx} {dy}', 'sleep 0.5', f'rclick {dx} {dy}', 'sleep 1.2')
    if 'Unit CMD req' not in s.since():
        raise RuntimeError('нет окна Caravan Command Panel')
    bx, by = CMD_BTN[button]
    s.shot(f'cmd-{src}-{dest}-{button}', park=(bx, by))
    s.live(f'move {bx} {by}', 'sleep 0.4', f'click {bx} {by}', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')


def view_xy(m):
    P = m.u32(CURPROV_ADDR)
    return struct.unpack('<ii', m.read(P + PROV_VIEW[0], 8))


def cell_xy(m, x, y):
    vx, vy = view_xy(m)
    return 32 * x - vx, 10 * y - vy + 20
