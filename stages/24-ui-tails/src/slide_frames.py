#!/usr/bin/env python3
"""Кадры эталона: выезд боковой панели провинции (этап 24, кусок Д).

  python3 -I stages/24-ui-tails/src/slide_frames.py shoot      # эталон (out/run берёт блокировку этапа 0 сам)
  python3 -I stages/24-ui-tails/src/slide_frames.py manifest   # work/24-ui-tails/slide → out/manifest-slide-frames.sha256

Новая партия Prophecy (menu prophecy province), курсор на нижней полосе; пробел (кнопка sp, FUN_080bf160) несколько раз —
панель уезжает/приезжает; во время выезда — кадры подряд. Каждый кадр помечен по памяти игры (только чтение, /proc/pid/mem):
ширина окна карты cVOProvinceMap +0x30 (cProvince +0x40dc8 — окно, как ev=cam журнала звуков) и сдвиг панели cVOSidePanel
+0x11d32 (cVOProvince = окно − 0x12210, панель — +0x4d8), флаг «едет» +0x11d2c, счётчик кадров провинции 0x84ca135 — до и после
снимка (кадры в покое — только если до и после то же место). Во время выезда кадры идут пакетом (пробел + N снимков одной
посылкой в сокет сеанса — без запуска процессов; выезд ~1 с): у них метки нет (до/после пакета), сдвиг определяет тест
перебором допустимых по коду сдвигов (tests/side-slide-frames.test.ts). Итог — work/24-ui-tails/slide/*.png и index.json.
Код — копия помощников этапа 16 (чужой src не импортируем).
"""
import json, hashlib, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/24-ui-tails'
OUT = WORK / 'slide'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
MANIFEST = REPO / 'stages/24-ui-tails/out/manifest-slide-frames.sha256'

PARK = (700, 590)          # курсор на нижней полосе (как этап 14)
FRAME_ADDR = 0x84ca135     # счётчик кадров провинции (cProvince::Do)
CURPROV_ADDR = 0x865aa80   # текущая cProvince
WIN_OFF = 0x40dc8          # cProvince → окно карты (cVOProvinceMap)
MAP_IN_VOPROV = 0x12210    # cVOProvinceMap в cVOProvince
SIDE_IN_VOPROV = 0x4d8     # cVOSidePanel в cVOProvince
TOGGLES = 6                # сколько раз нажать пробел
SHOTS = 6                  # кадров подряд после нажатия (одним пакетом)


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

    def state(self):
        p = self.u32(CURPROV_ADDR)
        if not p:
            return None
        win = self.u32(p + WIN_OFF)
        vop = win - MAP_IN_VOPROV
        side = vop + SIDE_IN_VOPROV
        return {'pf': self.i32(FRAME_ADDR), 'w': self.i32(win + 0x30), 'mapExtra': self.i32(win + 0x7e),
                'off': self.i32(side + 0x11d32), 'anim': self.read(side + 0x11d2c, 1)[0], 'dir': self.read(side + 0x11d2d, 1)[0],
                'shown': self.read(p + 0x400f9, 1)[0], 'view': self.i32(p + 0x40b30)}


def live(*cmds):
    r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
    return r.returncode == 0


def shot(name):
    r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
    s = r.stdout.split()
    return s[-1] if s else ''


def shoot():
    stop_check()
    rid = '24-slide'
    if (RUNS / rid).is_dir():
        shutil.rmtree(RUNS / rid)
    WORK.mkdir(parents=True, exist_ok=True)
    outf = WORK / f'{rid}.session.out'
    proc = subprocess.Popen([str(ORACLE / 'run'), 'menu', 'prophecy', 'province', '--session', '--id', rid, '--mute', '--idle', '300',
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
        live(f'move {PARK[0]} {PARK[1]}', 'sleep 1')
        log('старт:', mem.state())
        n = 0

        def take(tag):
            nonlocal n
            a = mem.state()
            p = shot(f'slide-{n:03d}')
            b = mem.state()
            n += 1
            key = lambda d: (d['w'], d['off'], d['mapExtra'], d['anim'])  # кадр экрана сменился → другое место панели
            if not p or key(a) != key(b):
                log('  пропуск (кадр сменился во время снимка)', a, b)
                return
            name = f'{tag}-{n:03d}-off{a["off"]:03d}.png'
            shutil.copyfile(p, OUT / name)
            index.append({'png': name, **a})
            log('  ', name, a)

        take('rest')
        for t in range(TOGGLES):
            stop_check()
            # одним пакетом в сокет сеанса: нажатие и кадры подряд без запуска процессов между ними (выезд ~1 с)
            names = [f'burst-{t}-{k:02d}' for k in range(SHOTS)]
            a = mem.state()
            r = subprocess.run([str(ORACLE / 'input'), '--live', 'key space', *[f'shot {x}' for x in names]], capture_output=True, text=True)
            b = mem.state()
            paths = [l.split()[-1] for l in r.stdout.splitlines()[1:] if l.startswith('ok ')]
            for k, pth in enumerate(paths):
                name = f'{names[k]}.png'
                shutil.copyfile(pth, OUT / name)
                index.append({'png': name, 'burst': t, 'k': k, 'before': a, 'after': b})
            log(f'  пакет {t}: {len(paths)} кадров; до {a}, после {b}')
            live('sleep 1.5')
            take(f't{t}-rest')
        (OUT / 'index.json').write_text(json.dumps(index, indent=1))
    finally:
        live('quit')
        try:
            proc.wait(180)
        except subprocess.TimeoutExpired:
            proc.kill()
    offs = sorted({e['off'] for e in index if 'off' in e})
    log('сдвиги в кадрах:', offs)


def manifest():
    lines = []
    for p in sorted(OUT.iterdir()):
        lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# кадры эталона выезда боковой панели (этап 24, кусок Д): src/slide_frames.py shoot; пути от work/\n' + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'shoot':
        shoot()
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
