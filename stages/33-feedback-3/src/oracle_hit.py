#!/usr/bin/env python3
"""Замечания 11 и 12 (кусок Б этапа 33) на эталоне: человек под курсором (cProvince +0x40e44) по сетке точек вокруг врага и
приказ правой кнопкой (ближний и дальний вид).

  python3 -I stages/33-feedback-3/src/oracle_hit.py [near|far]   → work/33-feedback-3/oracle-hit-<вид>/result.json (+ game.log, снимки)
  near — шаги (1), (2); far — сразу F2, шаги (3) (в near после приказа (2) свой бьётся с врагом и бой кончается).

Старт — work/8-combat/battles/B1/start.tsg (новая партия, killtribe 0, свой мечник №280 в (118, 240)), как A1 этапа 8
(stages/8-combat/src/orders.py): Load → провинция 25 → калибровка (правый щелчок, строка «Actual position … PP») → консолью
враг-мечник племени 1 на 32 ряда выше (вне радиуса охраны, стоит). Затем:
  (1) ближний вид, никто не выделен: курсор в точки сетки (dx, dy) от центра клетки врага, кадр ожидания — u16 +0x40e44
      (selMan, его ставит FUN_081dd510 в кадре FUN_081e76e0) = номер врага или нет;
  (2) рамка вокруг своего, правый щелчок по телу врага (15 пикс. выше ног) — mode своего (4 — атака, 0 — идти), цель;
  (3) F2 — дальний вид: та же сетка (FUN_081dd990), калибровка дальнего вида; правый щелчок по точке врага — mode;
      правый щелчок по земле — mode 0 и destX/destY.
Только читаем память игры; копия помощников сеанса — по образцу stages/8-combat/src/olib.py (чужой src не импортируем).
"""
import json, os, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/33-feedback-3'
MODE = sys.argv[1] if len(sys.argv) > 1 else 'near'
OUT = WORK / f'oracle-hit-{MODE}'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
START = MAIN / 'work/8-combat/battles/B1/start.tsg'
FRAME_ADDR, MANS_ADDR, CURPROV_ADDR, MAN_SIZE = 0x84ca135, 0x85c1120, 0x865aa80, 0x20c  # 📖 olib этапа 8 / structs.md
SEL_MAN = 0x40e44  # cProvince +0x40e44 — человек под курсором (u16, structs.md)
VIEW_ID = 0x40dc8  # ❓ поле вида провинции (cProvince.view) — смещение уточняется: печатаем и viewX/viewY
OWN = 280
FIELDS = {'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'), 'hp': (0x60, '<i'),
          'mode': (0x104, '<i'), 'status': (0x108, '<i'), 'target': (0x10d, '<H'), 'atkTarget': (0x10f, '<H'),
          'doing': (0x11c, '<i'), 'destX': (0x16c, '<i'), 'destY': (0x170, '<i')}
PROV = {'viewX': (0x40dc0, '<i'), 'viewY': (0x40dc4, '<i'), 'selMan': (SEL_MAN, '<H')}


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '33-feedback-3' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def game_pid():
    for d in os.listdir('/proc'):
        if d.isdigit():
            try:
                if open(f'/proc/{d}/comm').read().strip() == 'theocracy.real' and os.readlink(f'/proc/{d}/root') == str(CHROOT):
                    return int(d)
            except OSError:
                pass
    return None


class Mem:
    def __init__(self, pid):
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def rd(self, a, n):
        return os.pread(self.f, n, a)

    def u32(self, a):
        return struct.unpack('<I', self.rd(a, 4))[0]

    def frame(self):
        return struct.unpack('<i', self.rd(FRAME_ADDR, 4))[0]

    def man(self, i):
        p = self.u32(MANS_ADDR + 4 * i)
        if not p:
            return None
        b = self.rd(p, MAN_SIZE)
        return {k: struct.unpack_from(f, b, o)[0] for k, (o, f) in FIELDS.items()}

    def men(self, n=2048):
        ptrs = struct.unpack(f'<{n}I', self.rd(MANS_ADDR, 4 * n))
        return {i for i, p in enumerate(ptrs) if p}

    def prov(self):
        p = self.u32(CURPROV_ADDR)
        return {k: struct.unpack(f, self.rd(p + o, struct.calcsize(f)))[0] for k, (o, f) in PROV.items()} if p else None

    def wait(self, n=2, timeout=10):
        f0, t0 = self.frame(), time.time()
        while self.frame() < f0 + n and time.time() - t0 < timeout:
            time.sleep(0.005)


class Session:
    def __init__(self, rid, saves):
        stop_check()
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        WORK.mkdir(parents=True, exist_ok=True)
        self.outf = WORK / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), 'menu', '--session', '--id', rid, '--mute', '--idle', '300', '--timeout', '3000', '--saves', str(saves)]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 3600:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        pid = None
        for _ in range(20):
            pid = game_pid()
            if pid:
                break
            time.sleep(0.5)
        self.mem = Mem(pid)
        self.pos = 0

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
        subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def console(self, cmd, expect, at):
        for _ in range(3):
            self.mark()
            self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console')
            if self.live('wait_log "Show console for editing" 4'):
                break
        else:
            raise RuntimeError('консоль не открылась')
        self.live('sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return', f'wait_log "{expect}" 5')
        for _ in range(4):
            self.live('sleep 0.3', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L')
            if self.live('wait_log "Hide console" 3'):
                break
        self.live('sleep 0.5')

    def rclick_pp(self, x, y):
        """Правый щелчок; точка мира PP из строки журнала «Actual position» (ближний вид — мир ближнего)."""
        self.mark()
        self.live(f'move {x} {y}', 'sleep 0.2', f'rclick {x} {y}', 'sleep 0.5')
        m = re.findall(r'Actual position: TD\((-?\d+),(-?\d+)\) MM\((-?\d+),(-?\d+)\) PP\((-?\d+),(-?\d+)\)', self.since())
        return tuple(map(int, m[-1])) if m else None


def center_near(x, y):
    return x * 32 - (16 if y & 1 else 0) + 16, y * 10  # число: центр клетки людей ближнего вида (FUN_080991d0)


def center_far(x, y):
    return x * 6 - (3 if y & 1 else 0) + 3, y * 2  # число: дальний вид (FUN_080992d0: mw = 6, mh/2 = 2)


def grid(s, foe, cen, offset, dxs, dys):
    out = []
    for dy in dys:
        row = []
        for dx in dxs:
            stop_check()
            e = s.mem.man(foe)
            cx, cy = cen(e['x'], e['y'])
            px, py = cx - offset[0] + dx, cy - offset[1] + dy
            s.live(f'move {px} {py}', 'sleep 0.12')
            s.mem.wait(2)
            sel = s.mem.prov()['selMan']
            row.append('F' if sel == foe else ('-' if sel == 0 else f'#{sel}'))
        out.append({'dy': dy, 'row': row})
        log(f'{dy:4}', ' '.join(row))
    return out


def far(s, m, res, foe):
    """(3) F2 — дальний вид: сетка (никто не выделен), рамка вокруг своего, правый по точке врага, по земле."""
        # (3) F2 — дальний вид
    s.live('move 300 300', 'sleep 0.2', 'key F2', 'sleep 1')
    s.shot('far')
    p = m.prov()
    offf = (p['viewX'], p['viewY'] - 30)  # ❓ окно карты (0, 30): мир дальнего = экран − (0, 30) + камера
    res['calibFar'] = {'prov': p, 'offset': offf}
    res['farDx'] = [-4, -3, -2, -1, 0, 1, 2, 3]
    res['farDy'] = [-5, -4, -3, -2, -1, 0, 1, 2]
    res['far'] = grid(s, foe, center_far, offf, res['farDx'], res['farDy'])
    a = m.man(OWN)
    ox_, oy_ = center_far(a['x'], a['y'])
    ox_, oy_ = ox_ - offf[0], oy_ - offf[1]
    s.live(f'move {ox_ - 6} {oy_ - 6}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {ox_} {oy_}', 'sleep 0.2', f'move {ox_ + 6} {oy_ + 6}', 'sleep 0.3', 'up', 'sleep 0.5')
    e = m.man(foe)
    fx, fy = center_far(e['x'], e['y'])
    px, py = fx - offf[0], fy - offf[1] - 1
    s.live(f'move {px} {py}', 'sleep 0.3')
    m.wait(2)
    sel = m.prov()['selMan']
    s.live(f'rclick {px} {py}', 'sleep 0.5')
    res['farFoeClick'] = {'at': [px, py], 'selMan': sel, 'own': m.man(OWN)}
    log('правый по точке врага (дальний):', res['farFoeClick'])
    a = m.man(OWN)
    gx, gy = center_far(a['x'], a['y'])
    s.live(f'move {gx - offf[0] - 30} {gy - offf[1]}', 'sleep 0.3', f'rclick {gx - offf[0] - 30} {gy - offf[1]}', 'sleep 0.8')
    res['farGroundClick'] = {'at': [gx - offf[0] - 30, gy - offf[1]], 'own': m.man(OWN)}
    log('правый по земле (дальний):', res['farGroundClick'])
    s.shot('far-after')


def cam(s, m, res, own_scr):
    """Замечание 12, второй заход: дальний вид, свой выделен рамкой в ближнем; правые щелчки при разных положениях камеры
    (стрелки, углы карты), по верхней и нижней полосе, «только нажатие» правой. Для каждого — камера, клетка MM строки
    «Actual position» (клетка под курсором у оригинала) и dest своего."""
    sx, sy = own_scr
    s.live(f'move {sx - 22} {sy - 48}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {sx} {sy - 20}', 'sleep 0.2',
           f'move {sx + 22} {sy + 10}', 'sleep 0.3', 'up', 'sleep 0.5')
    s.live('move 300 300', 'sleep 0.2', 'key F2', 'sleep 1')
    out = []

    def rc(tag, x, y, how='rclick'):
        stop_check()
        p0 = m.prov()
        s.mark()
        if how == 'rclick':
            s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}', 'sleep 0.6')
        else:  # только нажатие правой; отпускание — после чтения
            s.live(f'move {x} {y}', 'sleep 0.3', 'down 3', 'sleep 0.4')
        mm = re.findall(r'Actual position: TD\((-?\d+),(-?\d+)\) MM\((-?\d+),(-?\d+)\) PP\((-?\d+),(-?\d+)\)', s.since())
        a = m.man(OWN)
        r = {'tag': tag, 'at': [x, y], 'view': [p0['viewX'], p0['viewY']], 'mm': list(map(int, mm[-1][2:4])) if mm else None,
             'pp': list(map(int, mm[-1][4:6])) if mm else None, 'dest': [a['destX'], a['destY']], 'mode': a['mode']}
        if how != 'rclick':
            s.live('up 3', 'sleep 0.6')
            a = m.man(OWN)
            r['destAfterUp'] = [a['destX'], a['destY']]
        log(r)
        out.append(r)
        s.shot(f'cam-{tag}')

    def hold(k, sec):
        s.live(f'keydown {k}', f'sleep {sec}', f'keyup {k}', 'sleep 0.3')

    rc('cam0', 300, 300)
    hold('Right', 1.2); hold('Down', 0.8)
    rc('arrows', 400, 250)
    hold('Left', 5); hold('Up', 5)
    rc('corner-tl', 30, 60)
    hold('Right', 9); hold('Down', 9)
    rc('corner-br', 600, 560)
    rc('topbar', 400, 10)
    rc('bottom', 300, 590)
    rc('rdown', 250, 250, how='down')
    res['cam'] = out


def priest(s, m, res, foe, off):
    """magic-lab (второй заход): выделен один жрец Sun (cMan_JudasPriest: vslot18/19 — cMan, return 0 → FUN_081c20c0 = 0),
    правый щелчок по телу врага — у оригинала «идти» (0x12) или атака (0x1e)? Читаем mode / atkTarget / dest жреца."""
    a = m.man(OWN)
    px, py = center_near(a['x'] + 5, a['y'])  # число: жрец — на 5 клеток правее своего (рамкой берём только его)
    known = m.men()
    s.console('man sunpriest 0 1', 'created', at=(px - off[0], py - off[1]))
    pr = sorted(m.men() - known)[0]
    pm = m.man(pr)
    res['priest'] = {'index': pr, **pm}
    qx, qy = center_near(pm['x'], pm['y'])
    qx, qy = qx - off[0], qy - off[1]
    s.live(f'move {qx - 14} {qy - 40}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {qx} {qy - 15}', 'sleep 0.2',
           f'move {qx + 14} {qy + 8}', 'sleep 0.3', 'up', 'sleep 0.5')
    e = m.man(foe)
    fx, fy = center_near(e['x'], e['y'])
    fx, fy = fx - off[0], fy - off[1] - 15
    s.live(f'move {fx} {fy}', 'sleep 0.3')
    m.wait(2)
    sel = m.prov()['selMan']
    s.live(f'rclick {fx} {fy}', 'sleep 0.6')
    res['priestClick'] = {'at': [fx, fy], 'selMan': sel, 'priest': m.man(pr), 'own': m.man(OWN), 'foe': m.man(foe)}
    log('жрец, правый по телу врага:', res['priestClick'])
    s.shot('priest')


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / 'in').mkdir(parents=True)
    shutil.copyfile(START, OUT / 'in' / 'save00.tsg')
    s = Session(f's33-hit-{MODE}', OUT / 'in')
    res = {'start': str(START.relative_to(MAIN)), 'own': OWN}
    try:
        m = s.mem
        s.mark()
        ok = s.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', 'click 400 156',
                    'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', 'move 760 300', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')
        for _ in range(3):
            s.mark()
            s.live('move 421 352', 'sleep 0.3', 'rclick 421 352')
            if s.live('wait_log "Shell Changed to Province Shell" 30'):
                break
        s.live('sleep 1')
        c = s.rclick_pp(400, 300)
        off = (c[4] - 400, c[5] - 300)  # мир = экран + off (ближний вид)
        res['calibNear'] = {'mm': c[2:4], 'pp': c[4:6], 'offset': off, 'prov': m.prov()}
        a = m.man(OWN)
        ax, ay = center_near(a['x'], a['y'])
        tx, ty = a['x'], a['y'] - 32  # число: A1 этапа 8 — враг на 32 ряда выше
        ex, ey = center_near(tx, ty)
        known = m.men()
        if MODE != 'cam':
            s.console('man swordsman 1 1', 'created', at=(ex - off[0], ey - off[1]))
        new = sorted(m.men() - known)
        foe = new[0] if new else None
        res['foe'] = {'index': foe, **m.man(foe)} if foe else None
        log('свой', a, 'враг', res['foe'], 'калибровка', off)
        s.live('sleep 1')
        s.shot('near')
        sx, sy = ax - off[0], ay - off[1]
        if MODE == 'cam':
            cam(s, m, res, (sx, sy))
            raise StopIteration
        if MODE == 'priest':
            priest(s, m, res, foe, off)
            raise StopIteration
        if MODE == 'far':
            far(s, m, res, foe)
            raise StopIteration
        # (1) сетка ближнего вида — никто не выделен
        res['nearDx'] = [-16, -12, -10, -9, -8, -4, 0, 4, 8, 9, 10, 12, 16]
        res['nearDy'] = [-40, -34, -28, -27, -26, -25, -20, -15, -10, -4, 0, 3, 4, 5, 8]
        res['near'] = grid(s, foe, center_near, off, res['nearDx'], res['nearDy'])
        # (2) рамка вокруг своего, правый щелчок по телу врага
        s.live(f'move {sx - 22} {sy - 48}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {sx} {sy - 20}', 'sleep 0.2',
               f'move {sx + 22} {sy + 10}', 'sleep 0.3', 'up', 'sleep 0.5')
        e = m.man(foe)
        fx, fy = center_near(e['x'], e['y'])
        s.live(f'move {fx - off[0]} {fy - off[1] - 15}', 'sleep 0.3', f'rclick {fx - off[0]} {fy - off[1] - 15}', 'sleep 0.5')
        res['nearBodyClick'] = {'at': [fx - off[0], fy - off[1] - 15], 'own': m.man(OWN), 'selMan': m.prov()['selMan']}
        log('правый по телу (ближний):', res['nearBodyClick'])
        s.shot('far-after')
        res['ok'] = True
    except StopIteration:
        res['ok'] = True
    except Exception as ex:  # noqa
        res['ok'] = False
        res['error'] = repr(ex)
        log('ОШИБКА', ex)
    finally:
        s.quit()
    for f in ('game.log',):
        if (s.dir / f).exists():
            shutil.copyfile(s.dir / f, OUT / f)
    for f in s.dir.glob('*.png'):
        shutil.copyfile(f, OUT / f.name)
    (OUT / 'result.json').write_text(json.dumps(res, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
