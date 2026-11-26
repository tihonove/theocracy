#!/usr/bin/env python3
"""Сеанс эталона для скриптов этапа 32 — копия stages/31-ui-tails-2/src/oracle_session.py (этап самодостаточен: в чужие src/ не ходить).

Скопировано (с правками путей и имён), откуда:
  - stages/24-ui-tails/src/help_frames.py — find_game_pid, Mem (полоса DAT_084c9134 из /proc/<pid>/mem), live, shot;
  - stages/24-ui-tails/src/help_panels.py — HelpSession (живой сеанс out/run --session, кадр с метками памяти), a5_new;
  - stages/14-panels/src/frames_province.py — con, rect, click, settle, a5_lines, a5_items, A5_NEW (люди из консоли);
  - stages/24-ui-tails/src/food_oracle.py — selap.txt (шифр, подмена на время старта), LiveSession (load, province, realm,
    pause, provinfo, save), oracle_run (сценарий out/run без сеанса, повтор при сбое управления);
  - stages/24-ui-tails/src/warn_frames.py — load_lines, con (с ожиданием отклика консоли).
Импортировать отсюда можно только stages/0-oracle/out/ (это out/ этапа 0): run, input, shot, lock.
"""
import json, os, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
INSTALL_SELAP = MAIN / 'work/0-oracle/install/data/selap.txt'
CHROOT_SELAP = CHROOT / 'usr/games/theocracy_base/data/selap.txt'
GAME_SAVE = CHROOT / 'usr/games/theocracy_base/save'
WORK = MAIN / 'work/32-teamhandler'
STAGE = '32-teamhandler'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'Hide console', 'Show console', 'timeout')

PROV_PTR = 0x865aa80       # cProvince открытой провинции
FRAME_ADDR = 0x84ca135     # счётчик кадров провинции (cProvince::Do)
BAR_ADDR = 0x84c9134       # полоса сообщений провинции
CLOCK_ADDR = 0x8646880     # часы сообщений (+10 за Process 0x40; msgbar_frames.py этапа 24)
GOV_ADDR = 0x84ca124       # FUN_081d86d0: +0 кадр VM последнего предупреждения, +4 итог обхода, +8 кадр VM последнего обхода

PROV_RCLICK = (421, 352)   # своя провинция на карте Realm (Halls of Freedom)
NEAR, FAR = (160, 13), (183, 13)
OK = (464, 537)            # Ok заставки (cVOMissionInfo)
SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
INFO_PARK = (20, 300)      # курсор при кадре Info (маска CURSOR7 этапа 7)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or STAGE in txt:
            sys.exit('STOP: стоп-файл, выходим')


# ---------------------------------------------------------------- память и ввод живого сеанса (help_frames.py этапа 24)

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

    def read(self, a, n):
        return os.pread(self.f, n, a)

    def u32(self, a):
        return struct.unpack('<I', self.read(a, 4))[0]

    def i32(self, a):
        return struct.unpack('<i', self.read(a, 4))[0]

    def cstr(self, a):
        if not a:
            return None
        b = self.read(a, 512)
        return b.split(b'\0', 1)[0].decode('latin1')

    def state(self):
        bar = self.u32(BAR_ADDR)
        d = {'pf': self.i32(FRAME_ADDR), 'clock': self.u32(CLOCK_ADDR),
             'gov': [self.u32(GOV_ADDR), self.read(GOV_ADDR + 4, 1)[0], self.u32(GOV_ADDR + 8)]}
        if not bar:
            return d
        n, data = self.i32(bar + 0x90), self.u32(bar + 0x8c)
        msgs = []
        for i in range(max(0, min(n, 32))):
            m = self.u32(data + 4 * i)
            msgs.append({'expire': self.u32(m + 4), 'text': self.cstr(self.u32(m + 0x10))})
        d.update({'cur': self.i32(bar + 0xb0), 'same': self.i32(bar + 0x84), 'last': self.u32(bar + 0x80),
                  'help': self.cstr(self.u32(bar + 0x78)), 'helpT': self.i32(bar + 0x7c), 'msgs': msgs})
        p = self.u32(PROV_PTR)
        if p:
            d.update({'view': [self.i32(p + 0x40dc0), self.i32(p + 0x40dc4)],
                      'hoverMan': struct.unpack('<H', self.read(p + 0x40e44, 2))[0]})
        return d


def live(*cmds):
    r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
    return r.returncode == 0


def shot(name):
    r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
    s = r.stdout.split()
    return s[-1] if s else ''


# ---------------------------------------------------------------- строки сценария (frames_province.py этапа 14, warn_frames.py этапа 24)
PARK = (700, 590)          # курсор на нижней полосе (settle)
ALTC = ['sleep 0.2', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 5', 'sleep 0.8']
GROUP_BTN = (720, 446)     # GROUP/UNGROUP группы: cVOTextedButton (0xd, 0x109) в (0, 0x89) панели людей (640, 30)


def load_lines(prov_click=PROV_RCLICK):
    """Главное меню → Load → слот 0 → Realm → правый щелчок по своей провинции."""
    return ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
            'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {prov_click[0]} {prov_click[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5']


def con(*cmds, at=None):
    """Консоль разработчика (обход этапа 0): man <каста> <племя> <число> — люди у курсора."""
    out = [f'move {at[0]} {at[1]}', 'sleep 0.3'] if at else []
    out += ['console', 'wait_log "Console: Show console for editing" 5', 'sleep 0.3']
    for c in cmds:
        out += [f'type {c}', 'sleep 0.2', 'key Return', 'wait_log "m[ae]n created|No man created|console\\|" 5', 'sleep 0.3']
    return out + ALTC


def rect(x0, y0, x1, y1):
    return [f'move {x0} {y0}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
            f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.3']


def click(x, y, sec=0.5):
    return [f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', f'sleep {sec}']


def settle(name, sec=1.0, park=PARK):
    return [f'move {park[0]} {park[1]}', f'sleep {sec}', f'shot {name}']


def a5_lines(sp, priest):
    """Сцены куска А5 этапа 14 в точках sp (пустые места ближнего вида новой партии): группа, ведущий, пять каст, жрец,
    погонщик + ламы, одиночный Comm1 с двумя предметами на земле (frames_province.py этапа 14, без изменений)."""
    g, f5, pr, dr, cm = sp['group'], sp['five'], sp['priest'], sp['driver'], sp['comm']
    return [f'move {g[0]} {g[1]}', 'sleep 0.3', *con('man commander 0 1', 'man archer 0 2', 'man swordsman 0 2'),
            *rect(g[0] - 70, g[1] - 75, g[0] + 60, g[1] + 30), *settle('grp3'),
            *click(*GROUP_BTN, 1.0), *settle('lead-sq'),
            f'move {g[0]} {g[1] + 40}', 'sleep 0.3', *con('man spearman 0 1', 'man farmer 0 1'),
            *rect(g[0] - 90, g[1] - 80, g[0] + 70, g[1] + 90), *settle('grp-sq'),
            f'move {f5[0]} {f5[1]}', 'sleep 0.3', *con(*(f'man {m} 0 1' for m in ('archer', 'spearman', 'farmer', 'slave', 'builder'))),
            *rect(f5[0] - 55, f5[1] - 55, f5[0] + 45, f5[1] + 25), *settle('grp5'),
            f'move {pr[0]} {pr[1]}', 'sleep 0.3', *con(f'man {priest} 0 1'), *rect(pr[0] - 40, pr[1] - 50, pr[0] + 50, pr[1] + 30), *settle('priest'),
            f'move {dr[0]} {dr[1]}', 'sleep 0.3', *con('man lamadriver 0 1', 'man lama 0 2'), *rect(dr[0] - 50, dr[1] - 50, dr[0] + 50, dr[1] + 50),
            *settle('drv-grp'), *click(*GROUP_BTN, 1.0), *settle('driver'),
            f'move {cm[0]} {cm[1]}', 'sleep 0.3', *con('man commander 0 1'), *rect(cm[0] - 40, cm[1] - 45, cm[0] + 40, cm[1] + 35),
            f'move {cm[0] + 30} {cm[1] + 30}', 'sleep 0.3', *con('mitem 1'), f'move {cm[0] - 30} {cm[1] + 30}', 'sleep 0.3', *con('mitem 14'),
            *settle('items-ground', 0.5)]


def a5_items(cm):
    """Подобрать два предмета правым щелчком (сдвиги — по кадру items-ground этапа 14)."""
    it = ((cm[0] + 30 - 38, cm[1] + 30 - 39), (cm[0] - 30 - 10, cm[1] + 30 - 19))
    return [f'move {it[0][0]} {it[0][1]}', 'sleep 0.3', f'rclick {it[0][0]} {it[0][1]}', 'sleep 4',
            f'move {it[1][0]} {it[1][1]}', 'sleep 0.3', f'rclick {it[1][0]} {it[1][1]}', 'sleep 4', *settle('items')]


A5_NEW = dict(group=(470, 420), five=(580, 470), priest=(340, 490), driver=(560, 110), comm=(330, 130), gov=(220, 470))


# ---------------------------------------------------------------- selap.txt (food_oracle.py этапа 24 ← этап 7)
K1, K2 = b'theocracy sux', b'mutant technology'


def selap_xor(b):
    return bytes(c ^ K1[i % 13] ^ K2[i % 17] for i, c in enumerate(b))


def selap_patch(changes):
    raw = INSTALL_SELAP.read_bytes()
    assert raw[:7] == b'RSA4096'
    txt = selap_xor(raw[7:]).decode('latin1')
    for k, v in changes.items():
        txt, n = re.subn(rf'(?m)^{k}=[^\r\n]*', f'{k}={v}', txt)
        assert n == 1, k
    return b'RSA4096' + selap_xor(txt.encode('latin1'))


def selap_restore():
    try:
        if os.stat(CHROOT_SELAP).st_ino == os.stat(INSTALL_SELAP).st_ino:
            return
    except FileNotFoundError:
        pass
    if os.path.lexists(CHROOT_SELAP):
        os.unlink(CHROOT_SELAP)
    os.link(INSTALL_SELAP, CHROOT_SELAP)
    log('      (selap.txt в chroot восстановлен: жёсткая ссылка на install/data/selap.txt)')


def selap_install(changes):
    data = selap_patch(changes)
    os.unlink(CHROOT_SELAP)
    CHROOT_SELAP.write_bytes(data)


def under_lock(script, args):
    """Запустить `script args --inner` под блокировкой эталона (selap подменяется только под ней)."""
    stop_check()
    env = dict(os.environ)
    env.setdefault('ORACLE_LOCK_TIMEOUT', '10800')
    return subprocess.run([str(ORACLE / 'lock'), sys.executable, '-I', str(script), *args, '--inner'], env=env).returncode


# ---------------------------------------------------------------- живой сеанс (food_oracle.py + help_panels.py этапа 24)

class LiveSession:
    """`out/run <сценарии> --session`: ввод `out/input --live`, кадры `out/shot --live`, журнал игры, память (по желанию).
    selap — подмена selap.txt на время старта (только под блокировкой: вызывающий держит её — under_lock)."""

    def __init__(self, rid, scenarios=('menu',), saves=None, selap=None, idle=600, timeout=3000, mem=False, outdir=None):
        stop_check()
        self.rid = rid
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        out = (outdir or WORK) / '_sessions'
        out.mkdir(parents=True, exist_ok=True)
        self.outf = out / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), *scenarios, '--session', '--id', rid, '--mute', '--idle', str(idle), '--timeout', str(timeout)]
        if saves:
            cmd += ['--saves', str(saves)]
        if selap:
            selap_install(selap)
        try:
            self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
            t0 = time.time()
            while 'SESSION ' not in self.outf.read_text():
                if self.proc.poll() is not None or time.time() - t0 > 3600:
                    raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
                time.sleep(1)
        finally:
            if selap:
                selap_restore()   # игра прочла selap.txt при старте
        self.pos = 0
        self.n = 0
        self.mem = None
        if mem:
            pid = None
            for _ in range(40):
                pid = find_game_pid()
                if pid:
                    break
                time.sleep(0.5)
            self.mem = Mem(pid)

    # журнал игры
    def log(self):
        p = self.dir / 'game.tlog'
        return p.read_text(errors='replace') if p.exists() else ''

    def mark(self):
        self.pos = len(self.log())

    def since(self):
        return self.log()[self.pos:]

    def live(self, *cmds):
        return live(*cmds)

    def do(self, *lines):
        if not live(*lines):
            log('  сбой ввода:', lines[:3])
            return False
        return True

    def shot(self, name=None, park=None):
        self.n += 1
        name = name or f'v{self.n:03d}'
        if park:
            live(f'move {park[0]} {park[1]}', 'sleep 0.7')
        return shot(name)

    def quit(self):
        live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    close = quit

    def console(self, cmd, expect=None, at=(300, 450)):
        for _ in range(3):
            self.mark()
            live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console')
            if live('wait_log "Show console for editing" 4'):
                break
        else:
            raise RuntimeError('консоль не открылась')
        live('sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return')
        if expect:
            live(f'wait_log "{expect}" 5')
        else:
            live('sleep 1')
        out = self.since()
        for _ in range(4):
            live('sleep 0.3', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L')
            if live('wait_log "Hide console" 3'):
                break
        else:
            raise RuntimeError('консоль не закрылась (Alt+C)')
        live('sleep 0.5')
        return [l.split('console| ', 1)[1] for l in out.splitlines() if 'console| ' in l]

    def load(self, slot=0):
        self.mark()
        ok = live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                  f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                  'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
                  f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def save(self, slot):
        for _ in range(2):
            self.mark()
            live('click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1', 'click 364 330')
            if live(f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30'):
                live('sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                return GAME_SAVE / f'save{slot:02d}.tsg'
        raise RuntimeError(f'не сохранилось в слот {slot}')

    def to_province(self, at=PROV_RCLICK):
        for _ in range(3):
            self.mark()
            live(f'move {at[0]} {at[1]}', 'sleep 0.3', f'rclick {at[0]} {at[1]}')
            if live('wait_log "Shell Changed to Province Shell" 30'):
                live('sleep 2')
                return
        raise RuntimeError('не вошёл в провинцию')

    def to_realm(self):
        for _ in range(3):
            self.mark()
            live('key Escape')
            if live('wait_log "Shell Restored to Realm Shell" 10'):
                live('sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                return
        raise RuntimeError('не вышел в Realm')

    def date_running(self, wait=0.7):
        """Идёт ли время Realm: два кадра верхней полосы (дата) через wait с — разные."""
        a = self.shot(park=None)
        live(f'sleep {wait}')
        b = self.shot(park=None)
        from hashlib import sha256
        crop = lambda p: sha256(_png_rows(p, 0, 30, 380, 500)).hexdigest()   # noqa: E731
        return crop(a) != crop(b)

    def pause(self):
        for _ in range(6):
            if not self.date_running():
                return
            live('click 277 13', 'sleep 0.4')
        raise RuntimeError('время не остановилось')

    def provinfo(self, name):
        """Province Info из Realm (кнопка 185,13 → провинция 420,355), кадр, закрыть (700,14) — как этап 7."""
        live('click 185 13', 'sleep 0.6', 'click 420 355', 'sleep 1.5')
        p = self.shot(name, park=INFO_PARK)
        live('click 700 14', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        return p

    def frame(self, out_dir, name, x, y, index):
        """Кадр полосы с подсказкой под курсором (x, y): метки памяти до и после снимка (help_panels.py этапа 24)."""
        self.do(f'move {x - 2} {y}', 'sleep 0.3', f'move {x} {y}', 'sleep 0.12')
        a = self.mem.state()
        p = shot(f'hp-{name}-{x}-{y}')
        b = self.mem.state()
        out_dir.mkdir(parents=True, exist_ok=True)
        if p:
            png = f'{name}-{x}-{y}.png'
            shutil.copyfile(p, out_dir / png)
            index.append({'png': png, 'scene': name, 'at': [x, y], 'before': a, 'after': b})
            log('   кадр', png, repr(a.get('help')), 'same', a.get('same'), '→', b.get('same'))


def _png_rows(path, y0, y1, x0, x1):
    """Сырые байты прямоугольника PNG (RGB/RGBA 8 бит, без чересстрочности) — для сравнения двух кадров."""
    import zlib
    data = Path(path).read_bytes()
    pos, idat, w = 8, b'', 0
    while pos < len(data):
        n = struct.unpack('>I', data[pos:pos + 4])[0]
        t = data[pos + 4:pos + 8]
        if t == b'IHDR':
            w, _h, _bd, ct = struct.unpack('>IIBB', data[pos + 8:pos + 18])
            bpp = 4 if ct == 6 else 3
        elif t == b'IDAT':
            idat += data[pos + 8:pos + 8 + n]
        pos += 12 + n
    raw = zlib.decompress(idat)
    stride = w * bpp
    rows, prev = [], bytearray(stride)
    i = 0
    for _y in range(y1):
        f = raw[i]
        line = bytearray(raw[i + 1:i + 1 + stride])
        i += 1 + stride
        for k in range(stride):
            a = line[k - bpp] if k >= bpp else 0
            b = prev[k]
            c = prev[k - bpp] if k >= bpp else 0
            if f == 1:
                line[k] = (line[k] + a) & 255
            elif f == 2:
                line[k] = (line[k] + b) & 255
            elif f == 3:
                line[k] = (line[k] + ((a + b) >> 1)) & 255
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[k] = (line[k] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(bytes(line))
        prev = line
    return b''.join(r[x0 * bpp:x1 * bpp] for r in rows[y0:y1])


def oracle_run(rid, lines, saves, out_dir, tries=3, timeout=900, scenarios=('menu',)):
    """Сценарий out/run без сеанса (блокировку out/run берёт сам; под under_lock — вложенно); повтор при сбое управления."""
    for t in range(tries):
        stop_check()
        rid_t = rid if t == 0 else f'{rid}-r{t}'
        sc = out_dir / 'scen' / f'{rid_t}.txt'
        sc.parent.mkdir(parents=True, exist_ok=True)
        sc.write_text('\n'.join(lines) + '\n')
        cmd = [str(ORACLE / 'run'), *scenarios, str(sc), '--id', rid_t, '--mute', '--timeout', str(timeout)]
        if saves:
            cmd += ['--saves', str(saves)]
        log('ПРОГОН', ' '.join(cmd))
        p = subprocess.run(cmd, capture_output=True, text=True)
        d = RUNS / rid_t
        res = json.loads((d / 'result.json').read_text()) if (d / 'result.json').exists() else {}
        if p.returncode == 0 and res.get('ok'):
            return d
        err = str(res.get('error', p.stderr[-500:]))
        log('  СБОЙ', err)
        if res and not any(c in err for c in CONTROL):
            raise SystemExit(f'прогон {rid_t}: содержательная ошибка: {err}')
    raise SystemExit(f'прогон {rid}: {tries} сбоя подряд')


# ---------------------------------------------------------------- сеанс a5-new и кадры подсказок (help_panels.py этапа 24)

def a5_new_frames(rid, out_dir, frame_at, index):
    """Новая партия Prophecy, люди из консоли (a5_lines с лунным жрецом, a5_items); после каждой сцены `shot X` — кадры
    полосы в точках frame_at['a5-new-X'] (метки памяти до/после). Кадры — out_dir/frames, записи — в index."""
    s = LiveSession(rid, ('menu', 'prophecy'), idle=900, timeout=7200, mem=True, outdir=out_dir)
    try:
        s.do(f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5', 'key space', 'sleep 0.3')
        lines = a5_lines(A5_NEW, 'moonpriest') + a5_items(A5_NEW['comm'])
        chunk = []
        for l in lines:
            if l.startswith('shot '):
                s.do(*chunk)
                chunk = []
                name = f'a5-new-{l.split()[1]}'
                for (x, y) in frame_at.get(name, []):
                    stop_check()
                    s.frame(out_dir / 'frames', name, x, y, index)
            else:
                chunk.append(l)
        if chunk:
            s.do(*chunk)
    finally:
        s.close()
