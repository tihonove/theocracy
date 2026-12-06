"""Этап 49: копия p2lib.py этапа 30 (записи — work/49-playthrough-3; поле sub +0xf8). Помощники съёмки сквозной партии со звуком (этап 30): копия plib.py этапа 13 (чужой src не импортируем; сеанс — со звуком,
--soundlog и --cdlog). Этап 13: копия mlib.py этапа 12 (чужой src не импортируем). Этап 12: копия alib.py этапа 11 + обработчик миссий.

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
WORK = MAIN / 'work/49-playthrough-3'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
GAME_SAVE = CHROOT / 'usr/games/theocracy_base/save'

SOUND = os.environ.get('PLAY_MUTE') != '1'   # PLAY_MUTE=1 — как этап 13 (без звука и журналов)

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PROV_RCLICK = (421, 352)     # Halls of Freedom (провинция 25) на карте Realm

FRAME_ADDR = 0x84ca135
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
    'cargo': (0xb4, '<7h'), 'sphere': (0x1b8, '<B'),
    'sub': (0xf8, '<B'),   # этап 49: +0xf8 (младшие 4 бита — подклетка, как at() тестов этапа 39)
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
        if not txt or '49-playthrough' in txt:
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
                f2 = self.mem.frame()
            except OSError:
                break
            if f1 == f2:
                self.frames[f1] = (time.time(), snap)
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, 'w') as fo:
            for f in sorted(self.frames):
                t, snap = self.frames[f]
                fo.write(json.dumps({'f': f, 't': round(t, 4), 'men': snap}, separators=(',', ':')) + '\n')
        return self.frames


# ---------------------------------------------------------------- сеанс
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
        # этап 30: со звуком (без --mute: с нулевой громкостью фона окружение не запускается — README этапа 0) и журналами
        # звуков (этап 21) и CD (этап 22; THEO_CD_TIMEEND=1 — конец дорожки по времени, oracle-cdlog.md); ключи независимы
        # (run.py: THEO_SOUNDLOG и THEO_CDLOG — две переменные игры)
        cmd = [str(ORACLE / 'run'), *scen, '--session', '--id', rid, '--idle', str(idle), '--timeout', '3000']
        if SOUND:
            cmd += ['--soundlog', '--cdlog', '--env', 'THEO_CD_TIMEEND=1']
        else:
            cmd += ['--mute']
        if saves:
            cmd += ['--saves', str(saves)]
        if speed:
            cmd += ['--speed', str(speed)]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while True:
            s = self.outf.read_text()
            if 'SESSION ' in s:
                break
            if self.proc.poll() is not None or time.time() - t0 > 3600:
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


# ---------------------------------------------------------------- Realm в памяти (этап 10; только чтение)
REALM_PTR = 0x85c0b74          # cRealm* realm (4-balance/out/names/globals.tsv)
RNG_ADDR = 0x8598718           # RandomServer {u32 count, u32 x} (8-combat mechanics.md §1.2; порядок полей — по памяти ✅)
GAMEINFO_PTR = 0x84c9610       # cGameInfo*


def coll(m, addr):
    """cCollection: +4 массив указателей, +8 число."""
    arr, n = struct.unpack('<II', m.read(addr + 4, 8))
    return list(struct.unpack(f'<{n}I', m.read(arr, 4 * n))) if n else []


def rng(m):
    c, x = struct.unpack('<II', m.read(RNG_ADDR, 8))
    return {'count': c, 'x': x}


def realm_state(m):
    """Отряды Realm и их места на дорогах: {units: [...], roadUnits: [...]}. Поля cRealmUnit — по сохранению (0x812b090)."""
    R = m.u32(REALM_PTR)
    provs = coll(m, R + 0x1468)
    roads = coll(m, R + 0x147c)
    towns = coll(m, R + 0x1490)
    units = coll(m, R + 0x1f398)
    pi = {p: i for i, p in enumerate(provs)}
    ti = {t: i for i, t in enumerate(towns)}
    out = []
    for k, u in enumerate(units):
        b = m.read(u, 0x60)
        g = lambda o, f='<I': struct.unpack_from(f, b, o)[0]
        out.append({'k': k, 'ptr': u, 'armies': g(4), 'town': ti.get(g(0x10)), 'men': g(0x14), 'tribe': g(0x20, '<B'),
                    'prov': pi.get(g(0x24)), 'speed': g(0x3f, '<H'), 'exit': g(0x44), 'f48': g(0x48, '<B'), 'f49': g(0x49),
                    'f4e': g(0x4e), 'x': g(0x52, '<i'), 'y': g(0x56, '<i'), 'src': pi.get(g(0x34)), 'dst': pi.get(g(0x38)),
                    'flags': list(b[0x3c:0x3f])})
    ui = {u: k for k, u in enumerate(units)}
    on = []
    for ri, r in enumerate(roads):
        for it in coll(m, r + 0x18):
            up, pos, d = struct.unpack('<Iii', m.read(it + 4, 12))
            on.append({'road': ri, 'unit': ui.get(up), 'pos': pos, 'dir': d})
    return {'units': out, 'roadUnits': on}


def realm_day(m):
    """Дата Realm: realm+0x83c — u32 год, месяц−1, день−1 (найдено поиском по памяти ✅); номер = год·365 + месяц·20 + день."""
    y, mo, d = struct.unpack('<III', m.read(m.u32(REALM_PTR) + 0x83c, 12))
    return y * 365 + mo * 20 + d


def fmt_day(n):
    y, r = divmod(n, 365)
    return f'{y:04d}/{r // 20 + 1:02d}/{r % 20 + 1:02d}'


class RealmTracer:
    """Фоновая запись Realm: при каждой смене (дата, отряды, дороги) — строка JSON с настенным временем."""

    def __init__(self, mem, path, period=0.02, extra=None):
        import threading
        self.mem, self.path, self.period, self.extra = mem, Path(path), period, extra
        self.rows, self.stop_ev = [], threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        last = None
        while not self.stop_ev.is_set():
            try:
                s = realm_state(self.mem)
                s['day'] = realm_day(self.mem)
                if self.extra:
                    s.update(self.extra(self.mem))
            except (OSError, struct.error):
                time.sleep(self.period)
                continue
            key = json.dumps({k: v for k, v in s.items()}, sort_keys=True)
            if key != last:
                self.rows.append({'t': round(time.time(), 3), **s})
                last = key
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, 'w') as fo:
            for r in self.rows:
                fo.write(json.dumps(r, separators=(',', ':')) + '\n')
        return self.rows


# ---------------------------------------------------------------- ИИ державы в памяти (этап 11; только чтение)
# gameInfo (0x84c9610) → +0 cTribe*[11] (objdump 0x81f9567: mov (%edx,%eax,4) — tribes с +0) ✅ по сверке с .tsg.
# cTribe (structs.md): +0x1 jewel, +0x8 relation[11] (int), +0x48 cEmpireAI*, +0x56 modification[11].
# cEmpireAI: +0 state u8, +1 tribe u8, +0x22 lastGrowthTime u32, +0x30 список cAIProvince (cNode: первый = *(+0x30),
# узел действителен, пока *узел != 0 — ProvList_NextAll 0x8053620). cAIProvince (конструктор 0x80537b0, сохранение
# 0x8053900): +0xc army, +0x10 armyRemainder, +0x2c days u16, +0x2e capitalArmy u16, +0x30 fadeDays u16,
# +0x34 cRealmUnit*, +0x38 transferTimer, +0x3c cProvince*.
AI_ON_ADDR = 0x84c9da6          # флаг «ИИ включён» (Realm_DailyTick)


def tribes_ptrs(m):
    g = m.u32(GAMEINFO_PTR)
    return list(struct.unpack('<11I', m.read(g, 44)))


def ai_state(m):
    """{tribes: [{id, jewel, relation, modification, ai: {state, lastGrowthTime, provs: [[army, rem, days, cap, fade, unit_k, timer, prov]]}}],
    owners: [владелец провинции i], aiOn}. unit_k — номер отряда в коллекции Realm (как в .tsg), −1 нет."""
    R = m.u32(REALM_PTR)
    provs = coll(m, R + 0x1468)
    pi = {p: i for i, p in enumerate(provs)}
    units = coll(m, R + 0x1f398)
    ui = {u: k for k, u in enumerate(units)}
    owners = [m.read(p + 0x40aae, 1)[0] for p in provs]
    out = []
    for t, tp in enumerate(tribes_ptrs(m)[:8]):
        b = m.read(tp, 0x84)
        d = {'id': b[0], 'jewel': struct.unpack_from('<i', b, 1)[0], 'relation': list(struct.unpack_from('<11i', b, 8)),
             'modification': list(struct.unpack_from('<11i', b, 0x56))}
        e = struct.unpack_from('<I', b, 0x48)[0]
        if e:
            eb = m.read(e, 0x50)
            pl = []
            p = struct.unpack_from('<I', eb, 0x30)[0]
            while p:
                nb = m.read(p, 0x40)
                nxt = struct.unpack_from('<I', nb, 0)[0]
                if not nxt:
                    break
                army, rem = struct.unpack_from('<ii', nb, 0xc)
                days, cap, fade = struct.unpack_from('<HHH', nb, 0x2c)
                unit, timer, pp = struct.unpack_from('<IiI', nb, 0x34)
                pl.append([army, rem, days, cap, fade, ui.get(unit, -1) if unit else -1, timer, pi.get(pp, -1)])
                p = nxt
            d['ai'] = {'state': eb[0], 'tribe': eb[1], 'lastGrowthTime': struct.unpack_from('<I', eb, 0x22)[0], 'provs': pl}
        out.append(d)
    return {'tribes': out, 'owners': owners, 'aiOn': m.read(AI_ON_ADDR, 1)[0]}


def ai_brief(st):
    """Кратко: по племени — шаг, Σармия своих провинций, Σпотолок."""
    o = st['owners']
    r = {}
    for t in st['tribes']:
        a = t.get('ai')
        if not a:
            continue
        own = [p for p in a['provs'] if 0 <= p[7] < len(o) and o[p[7]] == t['id']]
        r[t['id']] = (a['state'], sum(p[0] for p in own), len(own))
    return r


def list_men(m, lst):
    """cManList-список (tHNode): первый = *(lst), узел действителен, пока *узел != 0. → [cMan*]."""
    out, p, n = [], m.u32(lst), 0
    while p and m.u32(p) and n < 5000:
        out.append(p)
        p = m.u32(p)
        n += 1
    return out


def prov_lists(m, P):
    """Люди провинции P (cProvince*) по племенам в порядке списков: +0x40b98 + 0x30·t — отряды (лидер, затем члены
    из лидера +0x10), +0x18 — одиночки. → {t: {'groups': [[лидер, члены…] индексы], 'singles': [индексы]}}."""
    out = {}
    for t in range(11):
        base = P + 0x40b98 + 0x30 * t
        groups = []
        for L in list_men(m, base):
            idx = struct.unpack('<H', m.read(L + 0x96, 2))[0]
            mem = [struct.unpack('<H', m.read(x + 0x96, 2))[0] for x in list_men(m, L + 0x10)]
            groups.append([idx] + mem)
        singles = [struct.unpack('<H', m.read(x + 0x96, 2))[0] for x in list_men(m, base + 0x18)]
        if groups or singles:
            out[t] = {'groups': groups, 'singles': singles}
    return out


class AITracer:
    """Фоновая запись ИИ по суткам: на каждую новую дату Realm — первый устойчивый снимок (два чтения подряд равны):
    ai_state + отряды Realm + ГСЧ. Состояние с датой D = после суточного шага ИИ дня D−1 (Realm_AdvanceTime: тик, затем
    дата +1). Пишется в path (JSONL) сразу."""

    def __init__(self, mem, path, period=0.003):
        import threading
        self.mem, self.path, self.period = mem, Path(path), period
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.fo = open(self.path, 'a')
        self.last_day, self.n, self.missed = None, 0, []
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def snap(self):
        m = self.mem
        d1 = realm_day(m)
        r1 = rng(m)
        a = ai_state(m)
        u = realm_state(m)
        d2 = realm_day(m)
        return d1, d2, r1, a, u

    def _run(self):
        while not self.stop_ev.is_set():
            try:
                d1, d2, r1, a, u = self.snap()
                if d1 == d2 and d1 != self.last_day:
                    e1, e2, _, b, v = self.snap()
                    if e1 == e2 == d1 and a == b and u == v:
                        if self.last_day is not None and d1 != self.last_day + 1:
                            self.missed.append([self.last_day, d1])
                        self.last_day = d1
                        self.fo.write(json.dumps({'day': d1, 't': round(time.time(), 3), 'rng': r1, **a, **u},
                                                 separators=(',', ':')) + '\n')
                        self.fo.flush()
                        self.n += 1
            except (OSError, struct.error, TypeError):
                pass
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.fo.close()
        return self.n


# ---------------------------------------------------------------- обработчик миссий в памяти (этап 12; только чтение)
# realm+0x1f394 → cMissionHandler (vptr на +0x28 — вызовы vslot у cProvince); ctor 0x8215f00: +0 cMission*[13] (0 — пусто),
# +4 cMissionTimer*[4] (Dragon0, Dragon1, Spain0, Spain1), +8 cTomyTime текущая (SetDays в DailyTick), +0x20 13, +0x24 4.
# cTomyTime: u32 год, месяц−1, день−1 (как realm+0x83c). cMission (names/fields.realm.tsv): +0xc время, +0x28 имя (cLocaleEntry,
# +0x10 char*), +0x2c complete, +0x2d active, +0x2e initialized, +0x2f timeIsActive, +0x34 endDelay, +0x38 finished, +0x39 firstTime.
# cMissionTimer: +0 время, +0x18 missionNo, +0x19 fired, +0x1a armed; Spain +0x1c landingsLeft. realm+0x838 — счётчик высадок.
MH_OFF = 0x1f394
MISSION_NAMES = [None, 'MountainVillage', 'VillageOfJaguar', 'Scroll', 'Scroll_lost', 'Vampire', 'Dragon', 'HeavyArmory',
                 'TwoRings', 'Josda_Pre', 'Josda', 'TheWall', 'WallChecker']
TIMER_NAMES = ['Dragon0', 'Dragon1', 'Spain0', 'Spain1']


def tomy(b, off=0):
    y, mo, d = struct.unpack_from('<III', b, off)
    return y * 365 + mo * 20 + d


def mh_state(m):
    """{cur, missions: [[day, complete, active, initialized, timeIsActive, endDelay, finished, firstTime]] (1..12),
    timers: [[day, missionNo, fired, armed, landingsLeft|None]], spainEntered: realm+0x838}."""
    R = m.u32(REALM_PTR)
    H = m.u32(R + MH_OFF)
    hb = m.read(H, 0x2c)
    mp = struct.unpack('<13I', m.read(struct.unpack_from('<I', hb, 0)[0], 52))
    tp = struct.unpack('<4I', m.read(struct.unpack_from('<I', hb, 4)[0], 16))
    ms = []
    for i in range(1, 13):
        b = m.read(mp[i], 0x3c)
        ms.append([tomy(b, 0xc), b[0x2c], b[0x2d], b[0x2e], b[0x2f], struct.unpack_from('<i', b, 0x34)[0], b[0x38], b[0x39]])
    ts = []
    for k in range(4):
        b = m.read(tp[k], 0x20)
        ts.append([tomy(b, 0), b[0x18], b[0x19], b[0x1a], struct.unpack_from('<i', b, 0x1c)[0] if k >= 2 else None])
    return {'cur': tomy(hb, 8), 'missions': ms, 'timers': ts, 'spainEntered': m.u32(R + 0x838)}


def owners(m):
    R = m.u32(REALM_PTR)
    return [m.read(p + 0x40aae, 1)[0] for p in coll(m, R + 0x1468)]


class MissionTracer:
    """Фоновая запись по суткам: на каждую новую дату Realm — первый устойчивый снимок: обработчик миссий, ГСЧ, владельцы,
    отряды Realm не игрока-0… (все), счётчик высадок. Снимок с датой D = после суточного шага дня D−1."""

    def __init__(self, mem, path, period=0.003):
        import threading
        self.mem, self.path, self.period = mem, Path(path), period
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.fo = open(self.path, 'a')
        self.last_day, self.n, self.missed = None, 0, []
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def snap(self):
        m = self.mem
        d1 = realm_day(m)
        r1 = rng(m)
        h = mh_state(m)
        o = owners(m)
        u = realm_state(m)['units']
        d2 = realm_day(m)
        return d1, d2, r1, h, o, u

    def _run(self):
        while not self.stop_ev.is_set():
            try:
                d1, d2, r1, h, o, u = self.snap()
                if d1 == d2 and d1 != self.last_day:
                    e1, e2, r2, h2, o2, u2 = self.snap()
                    if e1 == e2 == d1 and h == h2 and o == o2 and r1 == r2:
                        if self.last_day is not None and d1 != self.last_day + 1:
                            self.missed.append([self.last_day, d1])
                        self.last_day = d1
                        self.fo.write(json.dumps({'day': d1, 't': round(time.time(), 3), 'rng': r1, 'mh': h, 'owners': o,
                                                  'units': [{k: x[k] for k in ('k', 'armies', 'men', 'tribe', 'prov', 'town', 'src', 'dst')}
                                                            for x in u]}, separators=(',', ':')) + '\n')
                        self.fo.flush()
                        self.n += 1
            except (OSError, struct.error, TypeError, IndexError):
                pass
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.fo.close()
        return self.n
