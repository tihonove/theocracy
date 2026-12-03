#!/usr/bin/env python3
"""Этап 51, кусок К (критерий 14): кадры эталона — неквадратная постройка «в руке» (Store1 3×2, Farm1 4×3) под курсором.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/k_ghost.py shoot
  python3 -I stages/51-verify-tails-2/src/k_ghost.py manifest   # → stages/51-verify-tails-2/out/manifest-part-k-ghost.sha256

Копия stages/24-ui-tails/src/tent_frames.py (палатка «в руке», этап 24, кусок Г) со своими шагами: новая партия Prophecy
(menu prophecy province: провинция 25, ближний вид) → b (панель построек; боковая панель открывается сама) → кнопка Store1 →
курсор над картой в годном и негодном месте → кнопка Farm1 → негодное место → стрелкой вниз камера на поле → годное место.
После каждого шага — кадр и метки памяти игры (только чтение, /proc/pid/mem): curProvince 0x865aa80 → placingBuilding
+0x40998 (её клетка +0x98/+0x9c, vptr — тип), mouseState +0x40dd4, вид +0x40b30, камера +0x40dc0/+0x40dc4, число построек.
Итог — ~/workspace/theocracy/work/51-verify-tails-2/k/ghost/*.png и index.json; тот же ввод повторяет тест порта
port/tests/verify-51k-ghost.test.ts (шаг прокрутки — камерой из метки: разгон стрелки зависит от настоящего времени).
"""
import json, hashlib, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/51-verify-tails-2/k'
OUT = WORK / 'ghost'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
MANIFEST = REPO / 'stages/51-verify-tails-2/out/manifest-part-k-ghost.sha256'

FRAME_ADDR = 0x84ca135     # счётчик кадров провинции (cProvince::Do)
CUR_PROV = 0x865aa80       # curProvince
PLACING = 0x40998          # cProvince.placingBuilding
MOUSE_STATE = 0x40dd4      # cProvince.mouseState
VIEW = 0x40b30             # cProvince.view
VIEW_XY = 0x40dc0          # viewX, viewY
BLD_LIST = 0x40b34         # список построек (cList: +0 первый)

STORE1 = (671, 148)        # кнопка Store1 панели построек (рамка 3, (0x280+6+0, 0x1e+6+0x2d·2) + (4, 4), середина) — порт panelRegions
FARM1 = (721, 58)          # кнопка Farm1 (рамка 1)
TARGET_DY = 760            # прокрутка вниз: камера y ≥ начальной + 760 (поле, где Farm1 годна — по порту)

# Шаги: (имя кадра, команды ввода); ('scroll', dy) — держать стрелку вниз, пока камера не сдвинется на dy.
STEPS = [
    ('start', ['move 700 590', 'sleep 1']),
    ('store-ok', ['key b', 'sleep 0.8', f'move {STORE1[0]} {STORE1[1]}', 'sleep 0.3', f'click {STORE1[0]} {STORE1[1]}', 'sleep 0.5',
                  'move 240 460', 'sleep 0.6']),
    ('store-ok2', ['move 230 60', 'sleep 0.6']),
    ('store-bad', ['move 400 300', 'sleep 0.6']),
    ('store-bad2', ['move 415 316', 'sleep 0.6']),
    ('farm-bad', [f'move {FARM1[0]} {FARM1[1]}', 'sleep 0.3', f'click {FARM1[0]} {FARM1[1]}', 'sleep 0.5', 'move 400 300', 'sleep 0.6']),
    ('scroll', TARGET_DY),
    ('farm-ok', ['move 580 80', 'sleep 0.6']),
    ('farm-ok2', ['move 540 110', 'sleep 0.6']),
    ('farm-bad2', ['move 100 500', 'sleep 0.6']),
]


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '51-verify-tails-2' in txt:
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

    def state(self):
        d = {'pf': self.i32(FRAME_ADDR)}
        p = self.u32(CUR_PROV)
        if not p:
            return d
        b = self.u32(p + PLACING)
        n, node = 0, self.u32(p + BLD_LIST)
        while node and self.u32(node) and n < 2000:
            n += 1
            node = self.u32(node)
        d.update({'placing': b != 0, 'mouse': self.i32(p + MOUSE_STATE), 'view': self.i32(p + VIEW),
                  'cam': [self.i32(p + VIEW_XY), self.i32(p + VIEW_XY + 4)], 'buildings': n})
        if b:
            d['cell'] = [self.i32(b + 0x98), self.i32(b + 0x9c)]
            d['vptr'] = self.u32(b + 8)
        return d


def live(*cmds):
    r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
    return r.returncode == 0


def shot(name):
    r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
    s = r.stdout.split()
    return s[-1] if s else ''


def scroll(mem, dy):
    y0 = mem.state()['cam'][1]
    for _ in range(60):
        if mem.state()['cam'][1] >= y0 + dy:
            break
        live('keydown Down', 'sleep 0.15', 'keyup Down', 'sleep 0.1')
    live('sleep 0.6')
    return mem.state()


def shoot():
    stop_check()
    rid = '51-k-ghost'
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
    if OUT.is_dir():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    index = []
    try:
        for k, (name, cmds) in enumerate(STEPS):
            stop_check()
            if name == 'scroll':
                st = scroll(mem, cmds)
                index.append({'png': None, 'name': name, 'input': [], 'before': st, 'after': st})
                log('   scroll', json.dumps(st))
                continue
            live(*cmds)
            a = mem.state()
            p = shot(f'ghost-{k:02d}')
            b = mem.state()
            if not p:
                log('  нет снимка', name)
                continue
            png = f'{k:02d}-{name}.png'
            shutil.copyfile(p, OUT / png)
            index.append({'png': png, 'name': name, 'input': cmds, 'before': a, 'after': b})
            log('  ', png, json.dumps(b))
    finally:
        (OUT / 'index.json').write_text(json.dumps(index, indent=1))
        live('quit')
        try:
            proc.wait(180)
        except subprocess.TimeoutExpired:
            proc.kill()
    log('кадров:', len(index))


def manifest():
    lines = []
    for p in sorted(OUT.iterdir()):
        lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# кадры эталона: Store1/Farm1 «в руке» (этап 51, кусок К): src/k_ghost.py shoot; пути от work/\n' + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'shoot':
        shoot()
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
