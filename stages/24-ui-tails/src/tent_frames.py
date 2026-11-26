#!/usr/bin/env python3
"""Кадры эталона: палатка лагеря «в руке» под курсором (этап 24, кусок Г).

  python3 -I stages/24-ui-tails/src/tent_frames.py shoot      # эталон (out/run берёт блокировку этапа 0 сам)
  python3 -I stages/24-ui-tails/src/tent_frames.py manifest   # work/24-ui-tails/tent → out/manifest-tent-frames.sha256

Новая партия Prophecy (menu prophecy province: провинция 25, ближний вид). Шаги (STEPS ниже) — клавиша l (cVOProvince::Notify
0xc5: лагерь в руке), движение курсора по карте (FUN_081dcb50: клетка призрака), щелчок по негодному месту (FUN_081e0510 case 5:
отказ — палатка остаётся в руке), дальний вид (F2), щелчок по годному месту (поставлена). После каждого шага — кадр и метки
памяти игры (только чтение, /proc/pid/mem): curProvince 0x865aa80 → placingBuilding +0x40998 (есть ли постройка в руке, её
клетка +0x98/+0x9c, тип vtable+0x14 не читаем — только указатель), mouseState +0x40dd4 (5 — в руке), вид +0x40b30, камера
+0x40dc0/+0x40dc4, число построек. Итог — work/24-ui-tails/tent/*.png и index.json (шаги и метки); тот же ввод повторяет тест
порта tests/tent-frames.test.ts. Код — копия помощников msgbar_frames.py этого этапа.
"""
import json, hashlib, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/24-ui-tails'
OUT = WORK / 'tent'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
MANIFEST = REPO / 'stages/24-ui-tails/out/manifest-tent-frames.sha256'

FRAME_ADDR = 0x84ca135     # счётчик кадров провинции (cProvince::Do)
CUR_PROV = 0x865aa80       # curProvince
PLACING = 0x40998          # cProvince.placingBuilding
MOUSE_STATE = 0x40dd4      # cProvince.mouseState (curProvince[0x10375])
VIEW = 0x40b30             # cProvince.view
VIEW_XY = 0x40dc0          # viewX, viewY
BLD_LIST = 0x40b34         # список построек (cList: +0 первый)

# Шаги: (имя кадра или None, команды ввода). Точки — экран 800×600; годность места — по порту (economy/place.ts) и эталону.
STEPS = [
    ('start', ['move 700 590', 'sleep 1']),                  # курсор на нижней полосе — призрака нет
    ('near-ok', ['key l', 'sleep 0.4', 'move 350 480', 'sleep 0.6']),   # годное место (код 0): палитра 2·племя
    ('near-bad', ['move 200 480', 'sleep 0.6']),             # «Cannot close down areas» (код 3): палитра 0x10
    ('near-refused', ['click 200 480', 'sleep 0.6']),        # отказ — палатка в руке, предупреждение в полосе
    ('near-moved', ['move 60 470', 'sleep 0.6']),            # после отказа — за курсором (код 1)
    ('far-ok', ['key F2', 'sleep 1', 'move 300 480', 'sleep 0.6']),  # дальний вид: годное место
    ('far-bad', ['move 300 120', 'sleep 0.6']),              # дальний вид: негодное (код 1)
    ('far-placed', ['move 300 480', 'sleep 0.4', 'click 300 480', 'sleep 0.6', 'move 700 590', 'sleep 0.6']),  # поставлена
]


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
        d = {'pf': self.i32(FRAME_ADDR)}
        p = self.u32(CUR_PROV)
        if not p:
            return d
        b = self.u32(p + PLACING)
        n, node = 0, self.u32(p + BLD_LIST)
        while node and self.u32(node) and n < 2000:  # cList: узел +0 — следующий (последний — с нулём)
            n += 1
            node = self.u32(node)
        d.update({'placing': b != 0, 'mouse': self.i32(p + MOUSE_STATE), 'view': self.i32(p + VIEW),
                  'cam': [self.i32(p + VIEW_XY), self.i32(p + VIEW_XY + 4)], 'buildings': n})
        if b:
            d['cell'] = [self.i32(b + 0x98), self.i32(b + 0x9c)]
        return d


def live(*cmds):
    r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
    return r.returncode == 0


def shot(name):
    r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
    s = r.stdout.split()
    return s[-1] if s else ''


def shoot():
    stop_check()
    rid = '24-tent'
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
            live(*cmds)
            a = mem.state()
            p = shot(f'tent-{k:02d}')
            b = mem.state()
            if not p:
                log('  нет снимка', name)
                continue
            png = f'{k:02d}-{name}.png'
            shutil.copyfile(p, OUT / png)
            index.append({'png': png, 'name': name, 'input': cmds, 'before': a, 'after': b})
            log('  ', png, json.dumps(a))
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
    MANIFEST.write_text('# кадры эталона палатки «в руке» (этап 24, кусок Г): src/tent_frames.py shoot; пути от work/\n' + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'shoot':
        shoot()
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
