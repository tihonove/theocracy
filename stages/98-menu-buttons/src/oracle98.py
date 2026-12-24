#!/usr/bin/env python3
"""Этап 98 (нижние кнопки меню: Intro, Help, Credits): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/98-menu-buttons/src/oracle98.py run
  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/98-menu-buttons/src/oracle98.py movies
  python3 -I stages/98-menu-buttons/src/oracle98.py manifest     # → stages/98-menu-buttons/out/manifest-oracle.sha256

run (сеанс e98-a, без роликов — эталон их прячет, путь «файла нет»; --soundlog): меню; наведение и нажатие Help, Credits,
Intro; Help щелчком → справка → Hotkeys → Escape → меню; Shift+H → справка → Exit → меню; h без Shift; Credits → 9 картинок
(Space, левый щелчок; ожидание без ввода) → меню; Credits → Escape; Credits → правый щелчок; Intro → меню.
movies (сеанс e98-m, --movies — проигрыватель эталона нестабилен, может зависнуть): стартовые ролики Escape → меню → Intro →
кадр ролика → Escape → меню (музыка). Кадры, журналы — work/98-menu-buttons/oracle (не в git). Образец — stages/96-help-screen/src/oracle96.py.
Время кадра от входа на экран — в shots.tsv (столбец t, с) и events.log (mark).
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/98-menu-buttons/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/98-menu-buttons/out/manifest-oracle.sha256'

PARK = (600, 590)  # в стороне от пунктов меню (пункты x 20…108)
# середины пунктов меню — раскладка порта (menu.cfg + menu.mft: port/src/view/menu.ts menuLayout)
HELP, CREDITS, INTRO = (43, 430), (50, 460), (43, 490)
EXIT = (577, 500)  # кнопка Exit справки (stages/96-help-screen/out/research.md)
GAMEPLAY, HOTKEYS = (197, 95), (135, 295)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '98-menu-buttons' in txt:
            sys.exit('STOP: стоп-файл, выходим')


class Session:
    def __init__(self, rid, scen, extra=(), notes='shots.tsv'):
        stop_check()
        self.rid, self.dir = rid, RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        (WORK / '_sessions').mkdir(parents=True, exist_ok=True)
        self.outf = WORK / '_sessions' / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), *scen, '--session', '--id', rid, '--idle', '900', '--timeout', '3000', *extra]
        env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '10800'))
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT, env=env)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 11000:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        log(f'сеанс {rid}')
        self.notes = (WORK / notes).open('w')
        self.notes.write('кадр\tуказатель\tt_от_входа_с\tчто\n')
        self.t0 = time.time()

    def enter(self):
        """Отметка «вошли на экран» — от неё t в shots.tsv."""
        self.t0 = time.time()

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name, at=PARK, wait=0.6, note=''):
        cmds = ([f'move {at[0]} {at[1]}'] if at else []) + [f'sleep {wait}', f'mark shot {name}', f'shot {name}']
        self.live(*cmds)
        t = time.time() - self.t0
        p = self.dir / f'{name}.png'
        ok = p.exists()
        if ok:
            shutil.copy(p, WORK / f'{name}.png')
        self.notes.write(f'{name}\t{at}\t{t:.1f}\t{note}\n'); self.notes.flush()
        log(f'  кадр {name}: {"есть" if ok else "НЕТ"} t={t:.1f} {note}')

    def click(self, at, what='', button=1):
        return self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', f'mark click {what or at}', f'click {at[0]} {at[1]} {button}', 'sleep 0.6')

    def key(self, k, n=1):
        for _ in range(n):
            self.live(f'mark key {k}', f'key {k}', 'sleep 0.3')

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def keep_logs(self, prefix=''):
        for f in ('game.log', 'game.tlog', 'sound.log', 'events.log'):
            if (RUNS / self.rid / f).exists():
                shutil.copy(RUNS / self.rid / f, WORK / f'{prefix}{f}')


def run():
    s = Session('e98-a', ['menu'], ['--soundlog'])
    try:
        s.shot('M00-menu', note='меню, указатель в стороне')
        for nm, at in (('help', HELP), ('credits', CREDITS), ('intro', INTRO)):
            s.live(f'move {at[0]} {at[1]}', 'sleep 0.8'); s.shot(f'M01-hover-{nm}', at=None, note=f'наведение на {nm}')
            s.live(f'mark down-{nm}', 'down', 'sleep 0.6'); s.shot(f'M02-down-{nm}', at=None, wait=0.1, note=f'{nm} нажата')
            s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.6'); s.shot(f'M03-down-off-{nm}', at=None, wait=0.1, note=f'{nm} нажата, указатель ушёл')
            s.live(f'mark up-off-{nm}', 'up', 'sleep 0.8'); s.shot(f'M04-up-off-{nm}', note=f'{nm}: отпущена вне кнопки — ничего')
        stop_check()
        # Help щелчком
        s.live(f'move {HELP[0]} {HELP[1]}', 'sleep 0.3', 'mark down-help', 'down', 'sleep 0.3', 'mark up-help', 'up', 'wait_log "^Help" 5', 'sleep 1.2')
        s.enter(); s.shot('H00-help-click', at=None, wait=0.1, note='Help щелчком: оглавление, указатель на месте щелчка')
        s.shot('H01-help-park', note='то же, указатель в стороне')
        s.live('sleep 3'); s.shot('H02-help-4s')
        s.click(GAMEPLAY, 'gameplay'); s.click(HOTKEYS, 'hotkeys'); s.shot('H03-hotkeys', note='GAMEPLAY → Hotkeys')
        s.live('mark key-escape', 'key Escape', 'sleep 1.2'); s.shot('M05-after-help-esc', note='Escape → меню')
        # Shift+H
        s.live('mark key-h', 'key h', 'sleep 1'); s.shot('M06-key-h', note='h без Shift — ничего')
        s.live('mark shift-h', 'keydown Shift_L', 'sleep 0.1', 'key h', 'sleep 0.1', 'keyup Shift_L', 'sleep 1.2')
        s.enter(); s.shot('H04-shift-h', note='Shift+H: оглавление')
        s.click(EXIT, 'exit'); s.shot('M07-after-help-exit', note='Exit → меню')
        stop_check()
        # Credits: 9 картинок
        s.live(f'move {CREDITS[0]} {CREDITS[1]}', 'sleep 0.3', 'mark click-credits', f'click {CREDITS[0]} {CREDITS[1]}', 'wait_log "^Credits" 5', 'sleep 1.0')
        s.enter(); s.shot('C00-credits-1', at=None, wait=0.1, note='картинка 1, указатель на месте щелчка')
        s.shot('C01-credits-1-park', note='то же, указатель в стороне')
        s.live('sleep 10'); s.shot('C02-credits-1-12s', note='12 с без ввода — та же картинка?')
        for i in range(2, 10):
            if i % 2:
                s.click((400, 300), f'left-{i}')
            else:
                s.key('space')
            s.shot(f'C{i + 1:02d}-credits-{i}', note=f'картинка {i} ({"щелчок" if i % 2 else "Space"})')
        s.key('Return'); s.key('Right'); s.shot('C11-credits-9-keys', note='Return, → — ничего')
        s.key('space'); s.live('sleep 1'); s.shot('M08-after-credits', note='Space на 9-й → меню')
        # Credits → Escape
        s.click(CREDITS, 'credits-2'); s.key('space'); s.shot('C12-credits-2b', note='вход заново, Space → 2 (с начала?)')
        s.key('Escape'); s.live('sleep 1'); s.shot('M09-after-credits-esc', note='Escape → меню')
        # Credits → правый щелчок
        s.click(CREDITS, 'credits-3'); s.shot('C13-credits-1c')
        s.click((400, 300), 'right', button=3); s.live('sleep 1'); s.shot('M10-after-credits-rclick', note='правый щелчок → меню?')
        stop_check()
        # Intro без ролика
        s.click(INTRO, 'intro'); s.live('wait_log "^Intro" 5', 'sleep 3'); s.shot('M11-after-intro', note='Intro без файла ролика')
        s.live('sleep 2'); s.shot('M12-after-intro-5s')
    finally:
        s.quit()
    s.keep_logs()


def movies(clean=False):
    if clean:
        return movies_clean()
    s = Session('e98-m', ['-c', 'wait_log "TheocracyMovie\\[ubi_logo" 90'], ['--movies', '--soundlog'], notes='shots-movies.tsv')
    try:
        for nm in ('ubi_logo', 'logo', 'intro'):
            s.live(f'wait_log "TheocracyMovie\\[{nm}" 60', 'sleep 1', f'mark escape-{nm}', 'key Escape')
        ok = s.live('wait_log "^Inint menu buttons done" 60', 'wait_log "CD play tracks 3" 20', 'sleep 1')
        log('  меню:', ok)
        s.shot('V00-menu')
        s.live(f'move {INTRO[0]} {INTRO[1]}', 'sleep 0.3', 'mark click-intro', f'click {INTRO[0]} {INTRO[1]}', 'wait_log "TheocracyMovie\\[intro" 20')
        s.enter(); s.shot('V01-intro-1s', at=None, wait=1, note='ролик intro из меню')
        s.click((300, 200), 'left-in-movie'); s.key('space'); s.shot('V02-intro-after-click', at=None, wait=1, note='щелчок и Space — ролик идёт?')
        s.live('mark escape-intro-menu', 'key Escape', 'wait_log "Inint menu buttons done" 20', 'sleep 2')
        s.shot('V03-after-intro', note='Escape → меню')
        s.live('sleep 2')
    finally:
        s.quit()
    s.keep_logs('movies-')


def movies_clean():
    """Сеанс e98-n: Intro → только Escape (без щелчков во время ролика) → меню; затем Intro ещё раз → Escape."""
    s = Session('e98-n', ['-c', 'wait_log "TheocracyMovie\\[ubi_logo" 90'], ['--movies', '--soundlog'], notes='shots-movies2.tsv')
    try:
        for nm in ('ubi_logo', 'logo', 'intro'):
            s.live(f'wait_log "TheocracyMovie\\[{nm}" 90', 'sleep 1', f'mark escape-{nm}', 'key Escape')
        log('  меню:', s.live('wait_log "^Inint menu buttons done" 90', 'wait_log "CD play tracks 3" 20', 'sleep 1'))
        for k in (1, 2):
            s.live(f'move {INTRO[0]} {INTRO[1]}', 'sleep 0.3', f'mark click-intro-{k}', f'click {INTRO[0]} {INTRO[1]}', 'wait_log "TheocracyMovie\\[intro" 20')
            s.enter(); s.shot(f'W{k}0-intro-3s', at=None, wait=3, note=f'ролик intro из меню, заход {k}')
            s.live(f'mark escape-intro-{k}', 'key Escape', 'wait_log "Inint menu buttons done" 20', 'sleep 1.5')
            s.shot(f'W{k}1-after-intro', note='Escape → меню')
    finally:
        s.quit()
    s.keep_logs('movies2-')


def manifest():
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/98-menu-buttons/{p.relative_to(WORK.parent)}'
             for p in sorted(WORK.rglob('*')) if p.is_file() and '_sessions' not in p.parts]
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'movies': movies, 'movies2': movies_clean, 'manifest': manifest}[sys.argv[1]]()
