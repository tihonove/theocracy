#!/usr/bin/env python3
"""Этап 105, замечание 70 («сведения о провинции, открытые с Realm: бегунками невозможно управлять»): запись эталона.

  python3 -I stages/105-sliders-commander/src/oracle70.py run        # живой эталон, ~8 мин; блокировку берёт сам (out/run)
  python3 -I stages/105-sliders-commander/src/oracle70.py manifest   # → stages/105-sliders-commander/out/manifest-70.sha256

Слот 0 — сохранение человека save02 (work/human-saves, в git нет). Load → Realm → кнопка Info верхней полосы → щелчок по
городу провинции → Province Info (FUN_0807b7e0) → ползунки работ наместника (cVOJobWindow, (0x1e, 0x11b), шаг 0x1d):
  p10 — нажать и отпустить бегунок без движения; щелчок по дорожке; сохранение в слот 1;
  p0  — каждый включённый ползунок (0, 1, 2, 4, 5, 6, 8): взять, вести по шагам, отпустить; слот 2;
  p6  — ползунки 3, 4, 5 заперты в сохранении (Job.flag): тащить (не едут), отпереть 3 и вести; запереть 0, тащить, отпереть; слот 3;
  p16 — то же окно из Transportation Panel (отряд 11, кнопка Province Info): вести ползунок; слот 4.
Каждый шаг ввода записан в steps.json (событие, точка, имя кадра) — порт повторяет ровно их
(port/tests/feedback-105-70-oracle.test.ts). Память игры не читается и не пишется — только ввод, кадры, сохранения.
Сеанс — копия Session из stages/80-feedback-17/src/oracle50.py, чтение PNG — из stages/7-economy/src/ocr.py (чужой src не
импортируем).
"""
import hashlib, json, os, shutil, struct, subprocess, sys, time, zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/105-sliders-commander/oracle70'
RUNS = MAIN / 'work/0-oracle/runs'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'
STOP = MAIN / 'sprints/STOP'
HUMAN = MAIN / 'work/human-saves'
MANIFEST = REPO / 'stages/105-sliders-commander/out/manifest-70.sha256'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PARK = (790, 590)
INFO = (185, 13)          # кнопка Info верхней полосы Realm
OK = (700, 14)            # OK окна
TOWN = {10: (593, 243), 0: (237, 108), 6: (642, 197)}   # город провинции (crosses) + (0, 20)
UNIT11 = (295, 298)       # отряд 11 у города 16
PINFO = (420, 109)        # кнопка Province Info Transportation Panel
JOB = (0x1e, 0x11b, 0x1d) # окно работ: x, y, шаг строки
KNOB_W = 13               # data/provinfo/gomboc.raw 13×13


def read_png(path):
    d = open(path, 'rb').read()
    p, idat, w = 8, b'', None
    while p < len(d):
        n, t = struct.unpack('>I4s', d[p:p + 8])
        if t == b'IHDR':
            w, h, bd, ct = struct.unpack('>IIBB', d[p + 8:p + 18])
            assert bd == 8 and ct in (2, 6), (bd, ct)
            bpp = 3 if ct == 2 else 4
        elif t == b'IDAT':
            idat += d[p + 8:p + 8 + n]
        p += 12 + n
    raw = zlib.decompress(idat)
    stride = w * bpp
    out = bytearray(h * stride)
    prev = bytearray(stride)
    for y in range(h):
        f = raw[y * (stride + 1)]
        line = bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        if f == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 255
        elif f == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 255
        elif f == 3:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 255
        elif f == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        out[y * stride:(y + 1) * stride] = line
        prev = line
    # кадр как список строк кортежей RGB
    img = [[tuple(out[y * stride + x * bpp:y * stride + x * bpp + 3]) for x in range(w)] for y in range(h)]
    return img


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '105-sliders-commander' in txt:
            sys.exit('STOP: стоп-файл, выходим')


class Session:
    def __init__(self, rid, saves):
        stop_check()
        self.rid, self.dir = rid, RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        (WORK / '_sessions').mkdir(parents=True, exist_ok=True)
        self.outf = WORK / '_sessions' / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), 'menu', '--session', '--id', rid, '--mute', '--idle', '900', '--timeout', '5000', '--saves', str(saves)]
        env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '10800'))
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT, env=env)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 11000:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        self.pos = 0
        log(f'сеанс {rid}')

    def log(self):
        p = self.dir / 'game.tlog'
        return p.read_text(errors='replace') if p.exists() else ''

    def mark(self):
        self.pos = len(self.log())

    def since(self):
        return self.log()[self.pos:]

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name, park=PARK):
        if park:
            self.live(f'move {park[0]} {park[1]}', 'sleep 0.7')
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        p = r.stdout.split()[-1] if r.stdout.split() else ''
        if p and Path(p).exists():
            shutil.copy(p, WORK / f'{name}.png')
            log(f'  кадр {name}')
        else:
            log(f'  кадр {name}: нет ({r.stdout} {r.stderr})')

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def load(self, slot=0):
        self.mark()
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 30',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def save(self, slot):
        """Realm: кнопка Save → слот → Yes; файл — в запись."""
        for _ in range(2):
            self.mark()
            self.live('click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1', 'click 364 330')
            if self.live(f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30'):
                self.live('sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                shutil.copy(GAME_SAVE / f'save{slot:02d}.tsg', WORK / f't{slot}.tsg')
                STEPS.append(dict(save=slot))
                log(f'  сохранение t{slot}')
                return
        raise RuntimeError(f'не сохранилось в слот {slot}')


STEPS = []


def ev(s, kind, x, y, button=1, pause=0.4):
    """Одно событие мыши: move | down | up (точка — текущая)."""
    if kind == 'move':
        s.live(f'move {x} {y}', f'sleep {pause}')
    else:
        s.live(f'{kind} {button}', f'sleep {pause}')
    STEPS.append(dict(ev=kind, x=x, y=y, button=button))


def click(s, p, button=1, pause=1.0):
    ev(s, 'move', *p); ev(s, 'down', *p, button, 0.1); ev(s, 'up', *p, button, pause)


def frame(s, name, ptr=None):
    """Кадр: указатель в PARK (событие тоже в записи) или на месте (ptr — точка, маска курсора)."""
    if ptr is None:
        ev(s, 'move', *PARK, pause=0.7)
    s.shot(name, park=None)
    STEPS.append(dict(shot=name, ptr=ptr))


def knob_x(name, job):
    """Левый край бегунка ползунка job на кадре: светлая верхняя кромка (яркость ≥ 200, 4+ подряд) — от левого края + 3."""
    img = read_png(WORK / f'{name}.png')
    y = JOB[1] + job * JOB[2]
    for yy in range(y - 2, y + 4):
        run = 0
        for x in range(JOB[0], JOB[0] + 0x55):
            r, g, b = img[yy][x]
            run = run + 1 if (r + g + b) // 3 >= 200 else 0
            if run >= 4:
                return x - 6
    raise RuntimeError(f'бегунок {job} на кадре {name} не найден')


def grab_pt(name, job):
    return (max(JOB[0], knob_x(name, job)) + 6, JOB[1] + job * JOB[2] + 6)


def drag(s, tag, last, job, xs, lift=True):
    """Взять бегунок (по последнему кадру last), вести в абсолютные x (дорожка 0x1e + …) с кадром, отпустить; имя кадра после."""
    p = grab_pt(last, job)
    ev(s, 'move', *p); ev(s, 'down', *p)
    for k, x in enumerate(xs):
        ev(s, 'move', x, p[1])
        frame(s, f'{tag}-j{job}-{k}', (x, p[1]))
    ev(s, 'up', xs[-1], p[1])
    frame(s, f'{tag}-j{job}-up')
    return f'{tag}-j{job}-up'


def open_info(s, prov, tag='open'):
    click(s, INFO, pause=0.6); click(s, TOWN[prov], pause=1.5)
    frame(s, f'p{prov}-{tag}')
    return f'p{prov}-{tag}'


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    saves = WORK / 'saves'
    saves.mkdir(exist_ok=True)
    shutil.copy(HUMAN / 'save02.tsg', saves / 'save00.tsg')
    s = Session('e105-sliders', saves)
    try:
        s.load(0)
        s.shot('realm', park=None)
        # p10: нажатие без движения, щелчок по дорожке
        last = open_info(s, 10)
        p = grab_pt(last, 0)
        click(s, p); frame(s, 'p10-press')
        click(s, (JOB[0] + 60, JOB[1] + 6)); frame(s, 'p10-track')
        click(s, OK); s.save(1)
        # p0: каждый включённый ползунок
        last = open_info(s, 0)
        for job, xs in ((0, [60, 90]), (1, [70, 45]), (2, [55]), (4, [40, 75]), (5, [200, 60]), (6, [10, 65]), (8, [80, 50])):
            last = drag(s, 'p0', last, job, xs)
        click(s, OK); s.save(2)
        # p6: запертые в сохранении 3, 4, 5; замок правой кнопкой
        last = open_info(s, 6)
        r3 = (JOB[0] + 1 + 6, JOB[1] + 3 * JOB[2] + 6)   # бегунок 3 (вес 200) заперт — полупрозрачный, кромку не ищем
        ev(s, 'move', *r3); ev(s, 'down', *r3); ev(s, 'move', 70, r3[1]); ev(s, 'up', 70, r3[1]); frame(s, 'p6-locked3-drag')
        click(s, r3, 3); frame(s, 'p6-unlock3')
        last = drag(s, 'p6', 'p6-unlock3', 3, [70])
        last = drag(s, 'p6', last, 6, [70])
        q = grab_pt(last, 0)
        click(s, q, 3); frame(s, 'p6-lock0')
        ev(s, 'move', *q); ev(s, 'down', *q); ev(s, 'move', 90, q[1]); ev(s, 'up', 90, q[1]); frame(s, 'p6-lock0-drag')
        last = drag(s, 'p6b', 'p6-lock0-drag', 8, [85])
        click(s, q, 3); frame(s, 'p6-unlock0')
        last = drag(s, 'p6c', 'p6-unlock0', 0, [60])
        click(s, OK); s.save(3)
        # p16: из Transportation Panel
        click(s, UNIT11); click(s, UNIT11, pause=2)
        s.shot('trade', park=None)
        click(s, PINFO, pause=1.5); frame(s, 'p16-open')
        last = drag(s, 'p16', 'p16-open', 1, [80])
        last = drag(s, 'p16', last, 8, [60])
        click(s, OK)
        s.shot('trade-after', park=None)
        click(s, (72 + 300 + 20, 46 + 0x1dd + 8), pause=1.5)
        s.save(4)
        open_info(s, 0, 'reopen')
        click(s, OK)
    finally:
        (WORK / 'steps.json').write_text(json.dumps(STEPS, ensure_ascii=False, indent=0))
        s.quit()
        shutil.copy(RUNS / 'e105-sliders' / 'game.log', WORK / 'game.log')
    log('готово')


def manifest():
    lines = []
    for f in sorted(WORK.glob('*.png')) + sorted(WORK.glob('*.tsg')) + [WORK / 'steps.json', WORK / 'saves/save00.tsg']:
        if f.exists():
            lines.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest}[sys.argv[1]]()
