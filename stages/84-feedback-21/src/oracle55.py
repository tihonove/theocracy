#!/usr/bin/env python3
"""Этап 84, замечание 55 (наведение курсора на юнита: рамка и блок сведений в правой панели): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/84-feedback-21/src/oracle55.py run
  python3 -I stages/84-feedback-21/src/oracle55.py manifest     # → stages/84-feedback-21/out/manifest-55.sha256

По коду (research.md): человек под курсором — cProvince +0x40e44 (FUN_081dd510 ближний / FUN_081dd990 дальний вид, движение
мыши FUN_081e76e0); cProvince::Paint 0x81d93b0 рисует его рамку 1 пикс. цветом 0xff3030 (в кадре RGB 49,48,255 — синий), если
он не в постройке и рамку выделения не тянут; cVOManPanel::vslot2 0x80c18a0 ставит cVOManInfo (+0x70, (0, 0, 0xa0×0x89)) —
блок наведённого над блоком выделенного (0, 0x89).

Сеанс A — новая Prophecy (menu prophecy province), время в провинции стоит, люди стоят на местах старта:
  A0 парк; A1 скаут (114, 185) — панель закрыта; пробел — панель; A2/A2b скаут (два положения курсора); A3 командир 1612 без
  выделенных; A4 раб справа; A5 храм (постройка); A6 статуя; A7 курсор увели; щелчок по командиру — A8 выделен (парк), A9 скаут,
  A10 сам командир, A11 копейщик; дальний вид (186, 13) — сетка точек над войском (рамка 4×4); Escape → Realm → сохранение
  в слот 1 (save00 — состояние кадров).
Сеанс B — новая Prophecy, враги (племя 1) из консоли у правого нижнего края; в одном вызове (враги первые ~1 с стоят):
  сетка точек над ними без выделенных (B-n*), щелчок по командиру, сетка с выделенным (B-s*: курсор-меч). Дальше бой — кадры не
  для пикселей, только рамка/курсор.
После записи: `python3 -I stages/84-feedback-21/src/analyze55.py` (analysis.txt); пустые кадры сеток F-*, B-* (без рамки)
удалены вручную (212 шт.), затем manifest.
Память игры не читается — только ввод, кадры и сохранения. Сеанс — по образцу stages/82-feedback-19/src/oracle51.py (копия).
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/84-feedback-21/oracle55'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/84-feedback-21/out/manifest-55.sha256'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
SAVE_BTN = (120, 13)
SAVE_OK = (364, 330)
PARK = (400, 590)          # нижняя полоса: вне окна карты — под курсором никого
SCOUT = [(114, 185), (112, 184), (117, 189)]
COMMANDER = (291, 290)
SLAVE = (577, 368)
TEMPLE = (520, 150)
STATUE = (288, 352)
SPEAR = (243, 262)
UNDER_PANEL = [(690, 275), (705, 300), (720, 330), (740, 290), (760, 350), (700, 380)]
FOE_AT = (560, 470)
FOE_GRID = [(x, y) for y in (410, 425, 440, 455) for x in (505, 520, 535, 550, 565, 580, 595)]
FAR_GRID = [(x, y) for y in range(260, 321, 6) for x in range(310, 421, 6)]  # дальний вид: войско у середины окна (≈ ×1/5 от ближнего) ❓


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '84-feedback-21' in txt:
            sys.exit('STOP: стоп-файл, выходим')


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

    def grab(self, name):
        p = self.dir / f'{name}.png'
        if p.exists():
            shutil.copy(p, WORK / f'{name}.png')
            return True
        log(f'  кадр {name}: нет')
        return False

    def shot(self, name, at=PARK, wait=0.8):
        self.live(f'move {at[0]} {at[1]}', f'sleep {wait}', f'shot {name}')
        self.grab(name)
        (WORK / 'cursor.txt').open('a').write(f'{self.rid}\t{name}\t{at[0]}\t{at[1]}\n')
        log(f'  кадр {name} курсор {at}')

    def burst(self, prefix, pts, wait=0.05):
        """Серия «курсор в точку — кадр» одним вызовом (быстро: люди ещё стоят)."""
        cmds = []
        for k, (x, y) in enumerate(pts):
            cmds += [f'move {x} {y}', f'sleep {wait}', f'shot {prefix}{k:02d}']
        self.live(*cmds)
        with (WORK / 'cursor.txt').open('a') as f:
            for k, (x, y) in enumerate(pts):
                if self.grab(f'{prefix}{k:02d}'):
                    f.write(f'{self.rid}\t{prefix}{k:02d}\t{x}\t{y}\n')

    def console_cmds(self, cmd, at):
        return [f'move {at[0]} {at[1]}', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 4', 'sleep 0.3',
                f'type "{cmd}"', 'sleep 0.2', 'key Return', 'wait_log "created" 5', 'sleep 0.1',
                'keydown Alt_L', 'sleep 0.1', 'key c', 'sleep 0.1', 'keyup Alt_L']

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def save(self, slot):
        ok = self.live(f'move {SAVE_BTN[0]} {SAVE_BTN[1]}', 'sleep 0.3', f'click {SAVE_BTN[0]} {SAVE_BTN[1]}', 'wait_log "^Saving Game" 5',
                       'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1', f'click {SAVE_OK[0]} {SAVE_OK[1]}',
                       f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1')
        log(f'  сохранено в слот {slot + 1}: {ok}')


def session_a():
    s = Session('e84-hover-a', ['menu', 'prophecy', 'province'])
    try:
        s.shot('A0-parked')
        s.shot('A1-scout-nopanel', SCOUT[0])
        s.burst('U-closed-', UNDER_PANEL, 0.3)   # рабы справа (x > 640) — панель закрыта
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 2')
        s.shot('A1p-panel-parked')
        s.burst('U-open-', UNDER_PANEL, 0.3)     # те же точки — курсор над панелью: берётся ли человек под ней?
        s.shot('A2-scout', SCOUT[1])
        s.shot('A2b-scout', SCOUT[2])
        s.shot('A3-commander', COMMANDER)
        s.shot('A4-slave', SLAVE)
        s.shot('A5-temple', TEMPLE)
        s.shot('A6-statue', STATUE)
        s.shot('A7-away')
        stop_check()
        s.live(f'move {COMMANDER[0]} {COMMANDER[1]}', 'sleep 0.3', f'click {COMMANDER[0]} {COMMANDER[1]}', 'sleep 1')
        s.shot('A8-selected')
        s.shot('A9-sel-scout', SCOUT[1])
        s.shot('A9b-sel-scout', SCOUT[2])
        s.shot('A10-sel-self', COMMANDER)
        s.shot('A11-sel-spear', SPEAR)
        s.shot('A12-sel-away')
        stop_check()
        s.live('click 186 13', 'wait_log "^Set View 2" 5', 'sleep 1')
        s.shot('F0-far-parked')
        s.burst('F-', FAR_GRID, 0.02)
        s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        s.save(0)
    finally:
        s.quit()
    shutil.copy(RUNS / s.rid / 'game.log', WORK / 'game-a.log')
    p = RUNS / s.rid / 'save' / 'save00.tsg'
    if p.exists():
        (WORK / 'saves').mkdir(exist_ok=True)
        shutil.copy(p, WORK / 'saves' / 'a-save00.tsg')


def session_b():
    s = Session('e84-hover-b', ['menu', 'prophecy', 'province'])
    try:
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 2')
        s.shot('B0-parked')
        cmds = s.console_cmds('man swordsman 1 30', FOE_AT)
        k = 0
        for (x, y) in FOE_GRID[:10]:
            cmds += [f'move {x} {y}', 'sleep 0.03', f'shot B-n{k:02d}']; k += 1
        cmds += [f'move {COMMANDER[0]} {COMMANDER[1]}', 'sleep 0.05', f'click {COMMANDER[0]} {COMMANDER[1]}', 'sleep 0.05']
        for (x, y) in FOE_GRID:
            cmds += [f'move {x} {y}', 'sleep 0.03', f'shot B-s{k:02d}']; k += 1
        s.live(*cmds)
        with (WORK / 'cursor.txt').open('a') as f:
            for j, (x, y) in enumerate(FOE_GRID[:10] + FOE_GRID):
                nm = f'B-{"n" if j < 10 else "s"}{j:02d}'
                if s.grab(nm):
                    f.write(f'{s.rid}\t{nm}\t{x}\t{y}\n')
        s.shot('B9-after')
    finally:
        s.quit()
    shutil.copy(RUNS / s.rid / 'game.log', WORK / 'game-b.log')


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / 'cursor.txt').write_text('сеанс\tкадр\tx\ty\n')
    session_a()
    stop_check()
    session_b()
    log('готово')


def manifest():
    lines = []
    for f in sorted(WORK.glob('*.png')) + sorted(WORK.glob('game-*.log')) + sorted(WORK.glob('cursor.txt')) + sorted((WORK / 'saves').glob('*.tsg')):
        lines.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest, 'a': session_a, 'b': session_b}[sys.argv[1]]()
