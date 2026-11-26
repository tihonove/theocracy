#!/usr/bin/env python3
"""Кадры эталона: сообщения cWarningMsg в полосе сообщений провинции cVOProvMsgBar (этап 24, кусок Б).

  python3 -I stages/24-ui-tails/src/msgbar_frames.py shoot      # эталон (out/run берёт блокировку этапа 0 сам)
  python3 -I stages/24-ui-tails/src/msgbar_frames.py manifest   # work/24-ui-tails/msgbar → out/manifest-msgbar-frames.sha256

Новая партия Prophecy (menu prophecy province: провинция 25), курсор на карте (не на полосе — у полосы своя подсказка).
1) Подсказки обучения provmsg_1…4 (FUN_081c7540 из cProvince::Do 0x81da420: счётчик кадров провинции 25 DAT_0865a664 —
   300, 900, 1500, 2100) — по нескольку кадров на каждую, в разное время показа (прокрутка длинной строки).
2) Предупреждение отказа места (warning_bldplace_*, FUN_081e0510): клавиша l (лагерь в руке), щелчок по точкам-кандидатам,
   пока в полосе не появится отказ.
Каждый кадр помечен по памяти игры (только чтение, /proc/pid/mem) до и после снимка: полоса DAT_084c9134 (cVOMsgBar:
+0xb0 текущее, +0x84 «столько кадров та же строка», +0x80 строка, +0x78/+0x7c подсказка, +0x88 коллекция cMsg: +0x8c данные,
+0x90 число; cMsg: +4 срок, +0x10 текст, +0x18 шрифт), часы сообщений DAT_08646880, счётчик обучения DAT_0865a664 и флаги
DAT_0865a668…6d, счётчик кадров провинции 0x84ca135. Итог — work/24-ui-tails/msgbar/*.png и index.json.
Код — копия помощников slide_frames.py этого этапа.
"""
import json, hashlib, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/24-ui-tails'
OUT = WORK / 'msgbar'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
MANIFEST = REPO / 'stages/24-ui-tails/out/manifest-msgbar-frames.sha256'

PARK = (320, 330)          # курсор на карте (середина окна карты — прокрутки нет)
FRAME_ADDR = 0x84ca135     # счётчик кадров провинции (cProvince::Do)
BAR_ADDR = 0x84c9134       # полоса сообщений провинции
CLOCK_ADDR = 0x8646880     # часы сообщений (+10 за Process 0x40)
TUTOR_ADDR = 0x865a664     # счётчик обучения
FLAGS_ADDR = 0x865a668     # 6 флагов обучения
FONT_RED = 0x85bfbc0       # small_red.mft (cWarningMsg)
TUTOR_END = 2400           # до какого счётчика снимать подсказки (provmsg_4 — 2100)
PLACES = [(100, 120), (560, 120), (90, 470), (560, 470), (320, 120), (320, 480), (200, 300), (450, 300), (40, 300), (600, 300)]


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
        d = {'pf': self.i32(FRAME_ADDR), 'clock': self.u32(CLOCK_ADDR), 'tutor': self.i32(TUTOR_ADDR),
             'flags': list(self.read(FLAGS_ADDR, 6))}
        if not bar:
            return d
        n, data = self.i32(bar + 0x90), self.u32(bar + 0x8c)
        msgs = []
        for i in range(max(0, min(n, 32))):
            m = self.u32(data + 4 * i)
            msgs.append({'expire': self.u32(m + 4), 'text': self.cstr(self.u32(m + 0x10)), 'red': self.u32(m + 0x18) == FONT_RED})
        d.update({'cur': self.i32(bar + 0xb0), 'same': self.i32(bar + 0x84), 'last': self.u32(bar + 0x80),
                  'help': self.cstr(self.u32(bar + 0x78)), 'helpT': self.i32(bar + 0x7c), 'msgs': msgs})
        return d


def live(*cmds):
    r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
    return r.returncode == 0


def shot(name):
    r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
    s = r.stdout.split()
    return s[-1] if s else ''


def cur_text(d):
    c, ms = d.get('cur', -1), d.get('msgs', [])
    return ms[c]['text'] if 0 <= c < len(ms) else None


def shoot():
    stop_check()
    rid = '24-msgbar'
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
    n = 0

    def take(tag):
        nonlocal n
        a = mem.state()
        p = shot(f'msgbar-{n:03d}')
        b = mem.state()
        n += 1
        if not p:
            log('  нет снимка', tag)
            return
        name = f'{tag}-{n:03d}.png'
        shutil.copyfile(p, OUT / name)
        index.append({'png': name, 'tag': tag, 'before': a, 'after': b})
        log('  ', name, 'pf', a['pf'], '→', b['pf'], 'same', a.get('same'), '→', b.get('same'), 'cur', repr(cur_text(a))[:50], 'help', a.get('help'))

    try:
        live(f'move {PARK[0]} {PARK[1]}', 'sleep 1')
        take('start')
        # 1) подсказки обучения: на каждую строку — кадры в начале показа, на прокрутке и позже
        seen = {}
        while True:
            stop_check()
            d = mem.state()
            if d['tutor'] < 0 or d['tutor'] > TUTOR_END:
                break
            t = cur_text(d)
            if t:
                k = seen.setdefault(t, {'n': 0, 'at': d['same']})
                # кадры: сразу, на 25-м, 60-м, 120-м кадре показа (прокрутка начинается после 0x14)
                marks = [0, 25, 60, 120]
                if k['n'] < len(marks) and d['same'] >= marks[k['n']]:
                    take(f'tutor{len(seen)}')
                    k['n'] += 1
            time.sleep(0.4)
        log('обучение:', mem.state()['tutor'])
        # 2) отказ места лагеря: l — лагерь в руке, щелчок; в полосе появился warning_bldplace_* — два кадра
        got = 0
        for (x, y) in PLACES:
            stop_check()
            before = mem.state()
            live('key l', 'sleep 0.4', f'move {x} {y}', 'sleep 0.4', f'click {x} {y}', 'sleep 0.3', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3')
            d = mem.state()
            t = cur_text(d)
            new = len(d.get('msgs', [])) > len(before.get('msgs', [])) or (t != cur_text(before))
            log('место', x, y, '→', repr(t), 'новое' if new else '')
            if new and t and t not in seen:
                take('place')
                live('sleep 2.5')
                take('place')
                got += 1
                seen[t] = {'n': 2}
                if got >= 2:
                    break
            live('rclick 320 330', 'sleep 0.3')  # бросить лагерь, если ещё в руке (правая — отмена, этап 20)
        (OUT / 'index.json').write_text(json.dumps(index, indent=1))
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
    MANIFEST.write_text('# кадры эталона полосы сообщений (этап 24, кусок Б): src/msgbar_frames.py shoot; пути от work/\n' + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'shoot':
        shoot()
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
