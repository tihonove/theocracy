#!/usr/bin/env python3
"""Кадры эталона: подсказка под курсором в полосе сообщений провинции (этап 24, кусок В).

  python3 -I stages/24-ui-tails/src/help_frames.py shoot      # эталон (out/run берёт блокировку этапа 0 сам)
  python3 -I stages/24-ui-tails/src/help_frames.py manifest   # work/24-ui-tails/help → out/manifest-help-frames.sha256

Новая партия Prophecy (menu prophecy province: провинция 25). До первой подсказки обучения (кадр провинции 300) сообщений
в полосе нет — цикл FUN_080bb590 ставит подсказку объекта под курсором каждый кадр (+0x78 = GetHelpText, +0x7c = 10).
Курсор — на кнопках и полях верхней полосы, на нижней полосе (строка «NULL»), на Circle of Birth (тайл 0x2aa, место — по камере
из памяти: cProvince DAT_0865aa80 +0x40dc0/+0x40dc4) — несколько кадров подряд (длинная строка, «маятник»), на человеке.
Каждый кадр помечен по памяти игры до и после снимка (как msgbar_frames.py): полоса DAT_084c9134 (+0x78 строка, +0x7c,
+0x80, +0x84, сообщения), счётчик кадров провинции, камера, человек под курсором (+0x40e44). Итог — work/24-ui-tails/help.
"""
import json, hashlib, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/24-ui-tails'
OUT = WORK / 'help'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
MANIFEST = REPO / 'stages/24-ui-tails/out/manifest-help-frames.sha256'

PROV_PTR = 0x865aa80       # cProvince открытой провинции
FRAME_ADDR = 0x84ca135     # счётчик кадров провинции (cProvince::Do)
BAR_ADDR = 0x84c9134       # полоса сообщений провинции
TUTOR_FIRST = 300          # первая подсказка обучения (FUN_081c7540) — до неё сообщений нет
CELL_W, CELL_H, WIN_Y = 0x60, 0x3c, 0x1e   # клетка ближнего вида; окно карты (0, 0x1e)
BIRTH = (37, 70)           # клетка карты провинции 25 с тайлом 0x2aa (по карте порта)
INIT_VIEW = (3549, 1978)   # камера init.dat провинции 25 (для точек людей, найденных портом)
STATIC = [                 # (метка, x, y): неподвижные объекты — строка проверяется против provinceHelp порта; по сеансам
    [('info', 250, 10), ('sound', 116, 10), ('far', 183, 10), ('sp', 639, 14), ('jug0', 678, 14), ('jug4', 774, 14)],
    [('date', 433, 15), ('jewel', 545, 15), ('bar', 400, 590), ('menubar', 20, 15)],
]
MEN = [(252, 310), (282, 280), (204, 190)]   # люди по порту при камере init.dat (сдвиг — по камере из памяти)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '24-ui-tails' in txt:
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
        d = {'pf': self.i32(FRAME_ADDR)}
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


def shoot():
    if OUT.is_dir():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    index = []
    # до кадра 300 успевает ~10 снимков — два сеанса: Circle of Birth и кнопки; поля, полосы и люди
    session(0, index, birth=True, men=False)
    session(1, index, birth=False, men=True)
    (OUT / 'index.json').write_text(json.dumps(index, indent=1))
    log('кадров:', len(index))


def session(part, index, birth, men):
    stop_check()
    rid = f'24-help{part}'
    if (RUNS / rid).is_dir():
        shutil.rmtree(RUNS / rid)
    WORK.mkdir(parents=True, exist_ok=True)
    outf = WORK / f'{rid}.session.out'
    proc = subprocess.Popen([str(ORACLE / 'run'), 'menu', 'prophecy', 'province', '--session', '--id', rid, '--mute', '--idle', '600',
                             '--timeout', '3000'], stdout=open(outf, 'w'), stderr=subprocess.STDOUT)
    t0 = time.time()
    while 'SESSION ' not in outf.read_text():
        if proc.poll() is not None or time.time() - t0 > 3600:
            raise RuntimeError(f'сеанс не открылся: {outf.read_text()[-2000:]}')
        time.sleep(1)
    pid = None
    for _ in range(20):
        pid = find_game_pid()
        if pid:
            break
        time.sleep(0.5)
    mem = Mem(pid)
    n = len(index)

    def take(tag, at, static):
        nonlocal n
        a = mem.state()
        if a['pf'] >= TUTOR_FIRST - 5 or a.get('msgs'):
            log('  поздно (кадр', a['pf'], ') — пропуск', tag)
            return False
        p = shot(f'help{part}-{n:03d}')
        b = mem.state()
        n += 1
        if not p:
            log('  нет снимка', tag)
            return True
        name = f'{tag}-{n:03d}.png'
        shutil.copyfile(p, OUT / name)
        index.append({'png': name, 'tag': tag, 'at': list(at), 'static': static, 'before': a, 'after': b})
        log('  ', name, 'pf', a['pf'], '→', b['pf'], 'same', a.get('same'), '→', b.get('same'), 'help', repr(a.get('help')), 'T', a.get('helpT'), 'man', a.get('hoverMan'))
        return True

    try:
        live('move 20 15', 'sleep 0.3')
        d = mem.state()
        vx, vy = d.get('view', INIT_VIEW)
        log('кадр', d['pf'], 'камера', vx, vy)
        # Circle of Birth: центр клетки (37, 70) — x = 37·0x60 + 0x30 (строка чётная), y = 70·0x3c/2; три кадра подряд
        cx, cy = BIRTH[0] * CELL_W + (CELL_W >> 1) - (CELL_W >> 1 if BIRTH[1] & 1 else 0), BIRTH[1] * (CELL_H >> 1)
        bx, by = cx - vx, cy - vy + WIN_Y
        if not birth:
            pass
        elif 0 <= bx < 800 and WIN_Y <= by < 0x240:
            live(f'move {bx} {by}', 'sleep 0.2')
            take('birth', (bx, by), False)
            live('sleep 1.2')
            take('birth', (bx, by), False)
            live('sleep 1.5')
            take('birth', (bx, by), False)
        else:
            log('Circle of Birth вне экрана', bx, by)
        for (tag, x, y) in STATIC[part]:
            stop_check()
            live(f'move {x} {y}', 'sleep 0.25')
            if not take(tag, (x, y), True):
                break
        for (x, y) in (MEN if men else []):
            mx, my = x + INIT_VIEW[0] - vx, y + INIT_VIEW[1] - vy
            live(f'move {mx} {my}', 'sleep 0.25')
            if not take('man', (mx, my), False):
                break
    finally:
        live('quit')
        try:
            proc.wait(180)
        except subprocess.TimeoutExpired:
            proc.kill()


def manifest():
    lines = []
    for p in sorted(OUT.iterdir()):
        lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# кадры эталона подсказки под курсором (этап 24, кусок В): src/help_frames.py shoot; пути от work/\n' + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'shoot':
        shoot()
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
