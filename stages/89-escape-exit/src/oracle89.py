#!/usr/bin/env python3
"""Этап 89, замечание 58 («Escape не закрывает окна с Exit: сведения о караване, переход каравана»): запись эталона.

  ORACLE_LOCK_TIMEOUT=7200 python3 -I stages/89-escape-exit/src/oracle89.py shoot [esc] [exit] [human]
  python3 -I stages/89-escape-exit/src/oracle89.py manifest      # → stages/89-escape-exit/out/manifest-oracle89.sha256

Наборы — work/89-escape-exit/frames/<набор>/: in.tsg, кадры *.png, run.json (строки сценария в формате out/run этапа 0 —
порт прогоняет их на AppSession: port/tests/lib/trade-replay.ts), save/route.tsg.
  human — путь человека: состояние built/fb80-caravan-scroll (один отряд у города 25; .tsg — work/80-feedback-17/): щелчок,
          щелчок → Transportation Panel → Return → Escape; правый щелчок по провинции → Caravan Command Panel → Return → Escape.
  esc   — C0 этапа 10 (4 отряда у города 25): панель из списка отрядов, Return, Escape, Escape; приказ T → 31, Return, Escape;
          exchange goods (Tharm2), флаги, Storage Limit → Escape, Province Info → Escape, панель → Escape; сохранение; Escape —
          окно выхода (контроль), Escape.
  exit  — то же, но панель Tharm2 закрыта кнопкой Exit: сохранения esc и exit сравниваются.
Между нажатиями — паузы; память игры не читается и не пишется. Сеанс — по образцу stages/80-feedback-17/src/oracle50.py.
"""
import hashlib, json, os, shutil, subprocess, sys, time
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/89-escape-exit'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/89-escape-exit/out/manifest-oracle89.sha256'
C0 = MAIN / 'work/10-realm/scenarios/_setup/trade/C0.tsg'
FB80 = MAIN / 'work/80-feedback-17/fb80-caravan-scroll.tsg'

# точки экрана — stages/16-panels-rest/src/trade_frames.py, stages/80-feedback-17/src/oracle50.py
SLOT_Y = [156 + 31 * i for i in range(10)]
P = (760, 300)                       # курсор вне окон
TOWN25, TOWN31 = (421, 358), (389, 379)
UNIT_FB80 = (423, 355)
ROW3 = (380, 243 + 27 * 3)           # строка 3 списка cUnitReq — отряд T (торговец)
CMD3 = (340, 167)                    # exchange goods
HERE2, THERE0, EAT1 = (312 + 0x82 + 6, 93 + 0x4e + 29 * 2 + 7), (312 + 0xb2 + 6, 93 + 0x4e + 7), (312 + 0x11b + 8, 93 + 0x10d + 10)
PRICE1, PINFO = (448, 144), (406, 109)
EXIT = (402, 531)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '89-escape-exit' in txt:
            sys.exit('STOP: стоп-файл, выходим')


class Session:
    def __init__(self, name, src):
        stop_check()
        self.name, self.lines, self.frames = name, [], []
        self.D = FRAMES / name
        shutil.rmtree(self.D, ignore_errors=True)
        self.D.mkdir(parents=True)
        shutil.copyfile(src, self.D / 'in.tsg')
        saves = WORK / '_in' / name
        shutil.rmtree(saves, ignore_errors=True)
        saves.mkdir(parents=True)
        shutil.copyfile(src, saves / 'save00.tsg')
        rid = f'e89-{name}'
        self.dir = RUNS / rid
        shutil.rmtree(self.dir, ignore_errors=True)
        self.outf = WORK / f'session-{name}.out'
        env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '7200'))
        self.proc = subprocess.Popen([str(ORACLE / 'run'), 'menu', '--session', '--id', rid, '--mute', '--idle', '300', '--timeout', '1800',
                                      '--saves', str(saves)], stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT, env=env)
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        log(f'сеанс {rid}')

    def live(self, *cmds, need=True):
        self.lines.extend(cmds)
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        if need and r.returncode:
            raise RuntimeError(f'{cmds}: {r.stdout} {r.stderr}')
        return r.returncode == 0

    def shot(self, name):
        self.live(f'move {P[0]} {P[1]}', 'sleep 0.8')
        self.lines.append(f'shot {name}')
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        shutil.copyfile(r.stdout.split()[-1], self.D / f'{name}.png')
        self.frames.append(name)
        log(f'  кадр {name}')

    def click(self, xy, right=False, pause=1.0):
        self.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', f'{"rclick" if right else "click"} {xy[0]} {xy[1]}', f'sleep {pause}')

    def key(self, name, shot):
        """Клавиша при курсоре вне окон, затем кадр."""
        self.live(f'move {P[0]} {P[1]}', 'sleep 0.3', f'key {name}', 'sleep 1')
        self.shot(shot)

    def load(self):
        self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[0]}',
                  'wait_log "^load: save/save00.tsg" 10', 'wait_log "^Loading OK" 30', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2')
        self.shot('realm')

    def save(self, slot, name):
        self.live('click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1', 'click 364 330',
                  f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1')
        (self.D / 'save').mkdir(exist_ok=True)
        shutil.copyfile(GAME_SAVE / f'save{slot:02d}.tsg', self.D / 'save' / name)

    def quit(self, err):
        subprocess.run([str(ORACLE / 'input'), '--live', 'quit'], capture_output=True)
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        if (self.dir / 'game.log').exists():
            shutil.copyfile(self.dir / 'game.log', self.D / 'game.log')
        (self.D / 'run.json').write_text(json.dumps({'run': f'work/0-oracle/runs/{self.dir.name}', 'lines': self.lines, 'frames': self.frames, 'err': err,
                                                     'saves': sorted(p.name for p in self.D.glob('save/*.tsg'))}, ensure_ascii=False, indent=1) + '\n')


def human(s):
    s.click(UNIT_FB80)
    s.click(UNIT_FB80, pause=1.5)
    s.shot('trade')
    s.key('Return', 'trade-return')
    s.key('Escape', 'trade-escape')
    s.click(TOWN31, right=True)
    s.shot('cmd')
    s.key('Return', 'cmd-return')
    s.key('Escape', 'cmd-escape')


def route(close):
    def run(s):
        s.click(TOWN25)
        s.shot('list')
        s.click(ROW3, right=True, pause=1.5)
        s.shot('t1')
        s.key('Return', 't1-return')
        s.key('Escape', 't1-escape')       # панель закрыта, список под ней остался
        s.key('Escape', 'list-escape')
        s.click(TOWN25)
        s.click(ROW3)
        s.click(TOWN31, right=True)
        s.shot('cmd')
        s.key('Return', 'cmd-return')
        s.key('Escape', 'cmd-escape')
        s.click(TOWN25)
        s.click(ROW3)
        s.click(TOWN31, right=True)
        s.click(CMD3, pause=1.5)
        s.click(HERE2)
        s.click(THERE0)
        s.click(EAT1)
        s.shot('t2-flags')
        s.click(PRICE1, pause=1.2)
        s.shot('t2-price')
        s.key('Escape', 't2-price-escape')
        s.click(PINFO, pause=1.5)
        s.shot('t2-pinfo')
        s.key('Escape', 't2-pinfo-escape')
        if close == 'exit':
            s.click(EXIT)
            s.shot('t2-closed')
        else:
            s.key('Escape', 't2-closed')
        s.save(1, 'route.tsg')
        s.key('Escape', 'exit-window')     # контроль: Escape без окон — окно выхода
        s.key('Escape', 'exit-window-escape')
    return run


SETS = {'human': (FB80, human), 'esc': (C0, route('escape')), 'exit': (C0, route('exit'))}


def shoot(name):
    src, fn = SETS[name]
    s = Session(name, src)
    err = None
    try:
        s.load()
        fn(s)
    except Exception as e:  # noqa: BLE001
        err = str(e)
        log('  ОШИБКА', e)
    finally:
        s.quit(err)
    if err:
        sys.exit(1)


def manifest():
    rows = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN)}' for p in sorted(FRAMES.rglob('*')) if p.is_file()]
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


if __name__ == '__main__':
    if sys.argv[1] == 'manifest':
        manifest()
    else:
        for n in sys.argv[2:] or list(SETS):
            shoot(n)
