#!/usr/bin/env python3
"""Этап 78, замечание 49 («в просмотре зданий и юнитов Province Info не работает прокрутка»): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/78-feedback-16/src/oracle49.py run
  python3 -I stages/78-feedback-16/src/oracle49.py manifest     # → stages/78-feedback-16/out/manifest-49.sha256

Сохранение человека save02 (work/human-saves, в git нет) → слот 0 → Load → Realm → правый щелчок по провинции → клавиша i
(Province Info, FUN_0807b7e0). Списки построек и людей — cVOScrollWindow (FUN_0808c640): бегунок cVODragBox ползунка cVOSlider
тащится мышью (down в бегунке, move, up). Кадры: до, после сдвига бегунка на 10 пикс., внизу (перетащен за край), назад на
середину; щелчок по дорожке ниже бегунка; клавиши (стрелки, PageDown). Провинции 25 (15 построек — 5 рядов, 11 каст — 4 ряда)
и 22 (22 постройки — 8 рядов). Память игры не читается и не пишется — только ввод и кадры.
Сеанс — копия Session из stages/71-feedback-15/src/olib39.py (чужой src не импортируем), без чтения памяти.
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/78-feedback-16/oracle49'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
HUMAN = MAIN / 'work/human-saves'
MANIFEST = REPO / 'stages/78-feedback-16/out/manifest-49.sha256'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PROV_AT = {25: (421, 352), 22: (370, 340)}   # 25 — PROV_RCLICK этапов 48/71; 22 — город (370, 317) + 23 (olib39 town_xy)
# ползунки списков (FUN_0808c640(…, 0x29, 100) и (…, 0x1a1, 100); cVOSlider (+2, +2), бегунок cVODragBox (+2, +2), ширина 13)
KNOB = {'bld': (0x29 + 2 + 2 + 6, 100 + 2 + 2), 'men': (0x1a1 + 2 + 2 + 6, 100 + 2 + 2)}
PARK = (790, 590)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '78-feedback-16' in txt:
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

    def to_province(self, p):
        x, y = PROV_AT[p]
        for _ in range(3):
            self.mark()
            self.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
            if self.live('wait_log "Shell Changed to Province Shell" 30'):
                self.live('sleep 3')
                return
        raise RuntimeError(f'не вошёл в провинцию {p}')

    def to_realm(self):
        for _ in range(3):
            self.mark()
            self.live('key Escape')
            if self.live('wait_log "Shell Restored to Realm Shell" 10'):
                self.live('sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                return
        raise RuntimeError('не вышел в Realm')


def drag_series(s, tag, which):
    """Бегунок списка: взять в (x, y0 + 6), тащить по шагам; кадры после каждого шага (кнопка ещё нажата — бегунок взят)."""
    x, y0 = KNOB[which]
    g = y0 + 6
    s.live(f'move {x} {g}', 'sleep 0.4', 'down', 'sleep 0.3')
    for dy in (10, 20, 300, 15):   # 300 — за нижний край (Bound); 15 — назад
        s.live(f'move {x} {g + dy}', 'sleep 0.6')
        s.shot(f'{tag}-{which}-d{dy}', park=None)
    s.live('up', 'sleep 0.4')
    s.shot(f'{tag}-{which}-up')


def province(s, p):
    s.to_province(p)
    s.mark()
    s.live('move 400 300', 'sleep 0.3', 'key i', 'sleep 2.5')
    s.shot(f'p{p}-open')
    # щелчок по дорожке ниже бегунка — у оригинала ничего (cVOSlider::vslot2 — только звук; ввод — у cVODragBox)
    x, y0 = KNOB['bld']
    s.live(f'move {x} {y0 + 130}', 'sleep 0.3', f'click {x} {y0 + 130}', 'sleep 0.8')
    s.shot(f'p{p}-track')
    # клавиши (у ползунка их нет — проверка): Down, Next (PageDown), End
    s.live('move 150 160', 'sleep 0.3', 'key Down', 'sleep 0.3', 'key Next', 'sleep 0.3', 'key End', 'sleep 0.8')
    s.shot(f'p{p}-keys')
    drag_series(s, f'p{p}', 'bld')
    drag_series(s, f'p{p}', 'men')
    s.live('key Return', 'sleep 2')
    s.shot(f'p{p}-closed')
    s.to_realm()


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    saves = WORK / 'saves'
    saves.mkdir(exist_ok=True)
    shutil.copy(HUMAN / 'save02.tsg', saves / 'save00.tsg')
    s = Session('e78-scroll', saves)
    try:
        s.load(0)
        s.shot('realm')
        for p in (25, 22):
            stop_check()
            province(s, p)
    finally:
        s.quit()
    shutil.copy(RUNS / 'e78-scroll' / 'game.log', WORK / 'game.log')
    log('готово')


def manifest():
    lines = []
    for f in sorted(WORK.glob('*.png')) + [WORK / 'game.log', WORK / 'saves/save00.tsg']:
        if f.exists():
            lines.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest}[sys.argv[1]]()
