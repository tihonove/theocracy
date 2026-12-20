#!/usr/bin/env python3
"""Этап 82, замечание 51 (шкала времени Realm: щелчок по дорожке, точка взятия бегунка): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/82-feedback-19/src/oracle51.py run
  python3 -I stages/82-feedback-19/src/oracle51.py manifest     # → stages/82-feedback-19/out/manifest-51.sha256

Шкала времени — cVOTime (FUN_081ae4d0) в (0x100, 0): cVOSlider slider.raw 104×30 в (0x12a = 298, 0), бегунок cVODragBox
sliderhez.raw 21×30, ход 104 − 21 = 83 пикс., значения 1…100.

Сеанс 1 — новая Prophecy (menu prophecy province realm): клавиша b (FUN_081f9390: шкала 1, время пошло) → Pause (время стоит),
бегунок у левого края (x 298). Серии с кадром после каждого шага (указатель на время кадра уводится вниз, x тот же — бегунок не
меняется, курсор не закрывает шкалу):
  A — взять за левый край (298, 15), вести на +1, +2, +5, +10, +38, +60, +83, +200 (за правый край), −100 (за левый),
      +38; отпустить (на шкале); сохранить в слот 1 (save00: мс/сутки = 1000/значение — проверка значения).
  B — взять за правый край бегунка (место по значению A), вести на +1, +2, +5, −60 (упор слева), +200 (упор справа), к 340;
      отпустить; сохранить в слот 2 (save01).
  C — щелчок по дорожке справа и слева от бегунка; нажать на дорожке и вести — ничего?
  D — взять за середину, вести на ±1, ±3; вести указатель далеко вниз (y 300) — тянется ли; отпустить.
  K — клавиши n (50), m (100), b (1) — бегунок по значению; сохранить после n (save02).
Сеанс 2 — загрузка save00 (мс/сутки 1000/46 = 21): бегунок по ⌊1000/21⌋ = 47, не по 46?
Память игры не читается — только ввод, кадры и сохранения (мс/сутки читает порт из .tsg).
Сеанс — копия Session из stages/80-feedback-17/src/oracle50.py (чужой src не импортируем).
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/82-feedback-19/oracle51'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/82-feedback-19/out/manifest-51.sha256'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PAUSE = (277, 13)
SAVE_BTN = (120, 13)
SAVE_OK = (364, 330)
TRACK_X, TRACK_W, KNOB_W, Y = 298, 104, 21, 15
TRAVEL = TRACK_W - KNOB_W   # 83
AWAY_Y = 120                # указатель на время кадра (x тот же)
PARK = (790, 590)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '82-feedback-19' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def value_of(pos):
    """cVODragBox::GetXX + cVOSlider::Notify (мин 1, макс 100, страница 1)."""
    pos = min(TRAVEL, max(0, pos))
    xx = (pos * 0xffff // TRAVEL) & 0xffff
    return 1 + xx * 99 // 0xffff


def knob_of(v):
    """Место бегунка по значению (cVOSlider::Notify, +0x90 = 1)."""
    return (((v - 1) * 0xffff // 99) & 0xffff) * TRAVEL // 0xffff


class Session:
    def __init__(self, rid, scen, saves=None):
        stop_check()
        self.rid, self.dir = rid, RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        (WORK / '_sessions').mkdir(parents=True, exist_ok=True)
        self.outf = WORK / '_sessions' / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), *scen, '--session', '--id', rid, '--mute', '--idle', '900', '--timeout', '5000']
        if saves:
            cmd += ['--saves', str(saves)]
        env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '10800'))
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT, env=env)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 11000:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        log(f'сеанс {rid}')

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name, park=PARK):
        if park:
            self.live(f'move {park[0]} {park[1]}', 'sleep 0.7')
        else:
            self.live('sleep 0.7')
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
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 30',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def save(self, slot):
        ok = self.live(f'move {SAVE_BTN[0]} {SAVE_BTN[1]}', 'sleep 0.3', f'click {SAVE_BTN[0]} {SAVE_BTN[1]}', 'wait_log "^Saving Game" 5',
                       'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1', f'click {SAVE_OK[0]} {SAVE_OK[1]}',
                       f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1')
        log(f'  сохранено в слот {slot + 1}: {ok}')

    # перетаскивание: указатель в (x, Y), затем вниз (x, AWAY_Y) — тот же x, бегунок стоит; кадр
    def drag_to(self, x, name):
        x = max(0, min(799, x))
        self.live(f'move {x} {Y}', 'sleep 0.4', f'move {x} {AWAY_Y}', 'sleep 0.3')
        self.shot(name, park=None)

    def grab(self, x):
        self.live(f'move {x} {Y}', 'sleep 0.4', 'down', 'sleep 0.4')

    def release(self, x, name):
        self.live(f'move {x} {Y}', 'sleep 0.4', 'up', 'sleep 0.4')
        self.shot(name)


def session1():
    s = Session('e82-slider', ['menu', 'prophecy', 'province', 'realm'])
    expect = []
    try:
        s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        s.shot('s1-realm')
        s.live('key b', 'sleep 1')
        s.shot('s1-key-b')
        s.live(f'move {PAUSE[0]} {PAUSE[1]}', 'sleep 0.3', f'click {PAUSE[0]} {PAUSE[1]}', 'sleep 1')
        s.shot('s1-paused')
        stop_check()
        # A — за левый край (бегунок в 298: значение 1)
        k = TRACK_X + knob_of(1)
        s.grab(k)
        s.shot('A-grab', park=None)
        for dx in (1, 2, 5, 10, 38, 60, 83, 200, -100, 38):
            nm = f'A-{"p" if dx >= 0 else "m"}{abs(dx)}'
            s.drag_to(k + dx, nm)
            expect.append((nm, value_of(dx), TRACK_X + knob_of(value_of(dx))))
        s.release(k + 38, 'A-up')
        vA = value_of(38)
        expect.append(('A-up', vA, TRACK_X + knob_of(vA)))
        s.save(0)
        s.shot('A-saved')
        stop_check()
        # B — за правый край
        k = TRACK_X + knob_of(vA)
        r = k + KNOB_W - 1
        s.grab(r)
        for dx in (1, 2, 5, -60, 200):
            nm = f'B-{"p" if dx >= 0 else "m"}{abs(dx)}'
            s.drag_to(r + dx, nm)
            expect.append((nm, value_of(knob_of(vA) + dx), TRACK_X + knob_of(value_of(knob_of(vA) + dx))))
        s.drag_to(340 + KNOB_W - 1, 'B-to340')
        s.release(340 + KNOB_W - 1, 'B-up')
        vB = value_of(340 - TRACK_X)
        expect.append(('B-up', vB, TRACK_X + knob_of(vB)))
        s.save(1)
        stop_check()
        # C — дорожка
        k = TRACK_X + knob_of(vB)
        s.live(f'move {TRACK_X + TRACK_W - 4} {Y}', 'sleep 0.3', f'click {TRACK_X + TRACK_W - 4} {Y}', 'sleep 0.8')
        s.shot('C-track-right')
        s.live(f'move {TRACK_X + 2} {Y}', 'sleep 0.3', f'click {TRACK_X + 2} {Y}', 'sleep 0.8')
        s.shot('C-track-left')
        s.grab(TRACK_X + TRACK_W - 4)
        s.drag_to(TRACK_X + 40, 'C-track-drag')
        s.release(TRACK_X + 40, 'C-track-up')
        expect.append(('C-*', vB, k))
        stop_check()
        # D — за середину, малые шаги, далеко вниз
        m = k + 10
        s.grab(m)
        for dx in (1, -1, 3, -3):
            nm = f'D-{"p" if dx >= 0 else "m"}{abs(dx)}'
            s.drag_to(m + dx, nm)
            expect.append((nm, value_of(knob_of(vB) + dx), TRACK_X + knob_of(value_of(knob_of(vB) + dx))))
        s.live(f'move {m + 30} {Y}', 'sleep 0.3', f'move {m + 30} 300', 'sleep 0.3', f'move {m + 20} 300', 'sleep 0.4')
        s.shot('D-far', park=None)
        expect.append(('D-far', value_of(knob_of(vB) + 20), TRACK_X + knob_of(value_of(knob_of(vB) + 20))))
        s.release(m + 20, 'D-up')
        stop_check()
        # K — клавиши
        s.live('key n', 'sleep 1')
        s.shot('K-n')
        s.live(f'move {PAUSE[0]} {PAUSE[1]}', 'sleep 0.3', f'click {PAUSE[0]} {PAUSE[1]}', 'sleep 1')
        s.save(2)
        s.live('key m', 'sleep 1')
        s.shot('K-m')
        s.live('key b', 'sleep 1')
        s.shot('K-b')
        expect += [('K-n', 50, TRACK_X + knob_of(50)), ('K-m', 100, TRACK_X + knob_of(100)), ('K-b', 1, TRACK_X + knob_of(1))]
    finally:
        s.quit()
    for f in ('game.log',):
        shutil.copy(RUNS / 'e82-slider' / f, WORK / 'game-s1.log')
    saves = WORK / 'saves'
    saves.mkdir(exist_ok=True)
    for i in range(3):
        p = RUNS / 'e82-slider' / 'save' / f'save{i:02d}.tsg'
        if p.exists():
            shutil.copy(p, saves / f'save{i:02d}.tsg')
    (WORK / 'expect-by-code.txt').write_text(''.join(f'{n}\tзначение {v}\tбегунок x {x}\n' for n, v, x in expect))


def session2():
    saves = WORK / 'saves'
    if not (saves / 'save00.tsg').exists():
        log('нет save00 — сеанс 2 пропущен')
        return
    s = Session('e82-slider-load', ['menu'], saves)
    try:
        s.load(0)
        s.shot('L-save00')
    finally:
        s.quit()
    shutil.copy(RUNS / 'e82-slider-load' / 'game.log', WORK / 'game-s2.log')


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    session1()
    stop_check()
    session2()
    log('готово')


def manifest():
    lines = []
    for f in sorted(WORK.glob('*.png')) + sorted(WORK.glob('game-*.log')) + sorted((WORK / 'saves').glob('*.tsg')):
        lines.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest, 'session2': session2}[sys.argv[1]]()
