#!/usr/bin/env python3
"""Этап 94: запись эталона — обзор провинций на Realm (+0x40a30, FUN_081f9ff0): когда открываются и закрываются.

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/94-ally-vision/src/oracle94.py shoot [набор…]
  python3 -I stages/94-ally-vision/src/oracle94.py manifest      # → stages/94-ally-vision/out/manifest-oracle94.sha256

Наборы — work/94-ally-vision/frames/<набор>/: in.tsg, кадры *.png, save/*.tsg, run.json (строки сценария, как у этапа 90), sound.log,
game.log. Обзор виден только в сохранении (карта эталона рисует все провинции: DAT_084c9d8e = 1).
  allied       — союз 0↔2: до; письмо Yaxuna о войне; сразу после; через несколько суток; вход в провинцию 25 и выход
  allied-load  — загрузка allied/save/after.tsg: сохранить сразу; ещё сутки
  break        — союз 0↔1, игрок рвёт его сам (Diplomacy, Break Alliance): до, сразу, через сутки
  loss         — у игрока пустая 31: на 10-е сутки уходит нейтралам («You have lost …»)
  far, far-load — отряд игрока 21 → 11 (вход): 21 уходит нейтралам, 11 открыта отрядом; отряд вошёл и исчез; затем загрузка
  capture      — консоль Realm `owner 0` / `owner 7` над 19 (Province_ChangeOwner): захват и потеря на паузе
Память игры не читается и не пишется. Сеанс — по образцу stages/90-power-letter/src/oracle90.py.
"""
import hashlib, json, os, shutil, signal, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/94-ally-vision'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'
CHROOT = MAIN / 'work/0-oracle/chroot'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/94-ally-vision/out/manifest-oracle94.sha256'
FAR = MAIN / 'work/12-missions/scenarios/enter-11-fail/before.tsg'
T00 = MAIN / 'work/11-ai/scenarios/declare-war/t00.tsg'

SLOT_Y = [156 + 31 * i for i in range(10)]
P = (760, 300)                       # курсор вне окон
PAUSE = (279, 13)
TOWN = {11: (226, 253), 19: (400, 327), 21: (209, 338), 25: (421, 355)}   # crosses + (0, 23)
DIP = (0xa4, 0x77)                   # окно Diplomacy и его кнопки — stages/10-realm/src/realm_oracle.py
DIP_ROW0, DIP_CLOSE, BTN1 = (DIP[0] + 131, DIP[1] + 68), (398, 462), (342, 398)
SURE_YES, ANSWER_OK = (DIP[0] + 204, DIP[1] + 210), (DIP[0] + 240, DIP[1] + 287)
CMD_ATTACK = (393, 165)              # Caravan Command Panel: Go There And Attack (чужая провинция — остальные серые)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '94-ally-vision' in txt:
            sys.exit('STOP: стоп-файл, выходим')


class Session:
    def __init__(self, name, src, js):
        stop_check()
        self.name, self.lines, self.frames = name, [], []
        self.D = FRAMES / name
        shutil.rmtree(self.D, ignore_errors=True)
        self.D.mkdir(parents=True)
        if js:
            subprocess.run(['node', '--import', './register.mjs', 'edit-tsg.ts', str(src), str(self.D / 'in.tsg'), js], cwd=HERE, check=True)
        else:
            shutil.copyfile(src, self.D / 'in.tsg')
        self.js, self.src = js, src
        saves = WORK / '_in' / name
        shutil.rmtree(saves, ignore_errors=True)
        saves.mkdir(parents=True)
        shutil.copyfile(self.D / 'in.tsg', saves / 'save00.tsg')
        rid = f'e94-{name}'
        self.dir = RUNS / rid
        shutil.rmtree(self.dir, ignore_errors=True)
        self.outf = WORK / f'session-{name}.out'
        env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '10800'))
        self.proc = subprocess.Popen([str(ORACLE / 'run'), 'menu', '--session', '--id', rid, '--soundlog', '--idle', '300', '--timeout', '1800',
                                      '--saves', str(saves)], stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT, env=env)
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        log(f'сеанс {rid}')

    def live(self, *cmds):
        self.lines.extend(cmds)
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError(f'{cmds}: {r.stdout} {r.stderr}')

    def shot(self, name, park=True):
        if park:
            self.live(f'move {P[0]} {P[1]}', 'sleep 0.8')
        self.lines.append(f'shot {name}')
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        shutil.copyfile(r.stdout.split()[-1], self.D / f'{name}.png')
        self.frames.append(name)
        log(f'  кадр {name}')

    def click(self, xy, right=False, pause=1.0):
        self.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', f'{"rclick" if right else "click"} {xy[0]} {xy[1]}', f'sleep {pause}')

    def key(self, name, shot):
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
        for f in ('game.log', 'sound.log'):
            if (self.dir / f).exists():
                shutil.copyfile(self.dir / f, self.D / f)
        (self.D / 'run.json').write_text(json.dumps({'run': f'work/0-oracle/runs/{self.dir.name}', 'src': str(self.src.relative_to(MAIN)), 'edited': self.js,
                                                     'lines': self.lines, 'frames': self.frames, 'err': err,
                                                     'saves': sorted(p.name for p in self.D.glob('save/*.tsg'))}, ensure_ascii=False, indent=1) + '\n')


def run(s, sec, *wait):
    """Пустить время кнопкой Pause, подождать, остановить."""
    s.live(f'move {PAUSE[0]} {PAUSE[1]}', 'sleep 0.3', f'click {PAUSE[0]} {PAUSE[1]}', *wait, f'sleep {sec}', f'click {PAUSE[0]} {PAUSE[1]}', 'sleep 1')


def console(s, cmd, xy):
    s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 5', 'sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return',
           'sleep 1', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 5', 'sleep 0.5')


def allied(s):
    s.save(1, 'before.tsg')
    s.click(PAUSE, pause=3)              # первые же сутки — письмо
    s.shot('letter')
    s.key('Return', 'after')
    s.save(2, 'after.tsg')
    run(s, 2.5)
    s.shot('days')
    s.save(3, 'days.tsg')
    s.live(f'rclick {TOWN[25][0]} {TOWN[25][1] - 3}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 4')
    s.shot('province')
    s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2')
    s.shot('visit')
    s.save(4, 'visit.tsg')


def loaded(s):
    s.save(1, 'loaded.tsg')
    run(s, 2.5)
    s.shot('days')
    s.save(2, 'days.tsg')


def brk(s):
    s.save(1, 'before.tsg')
    s.live('key d', 'sleep 1')
    s.click(DIP_ROW0)
    s.shot('dip')
    s.click(BTN1)
    s.shot('box')
    s.click(SURE_YES)
    s.shot('answer')
    s.click(ANSWER_OK)
    s.click(DIP_CLOSE)
    s.shot('after')
    s.save(2, 'after.tsg')
    run(s, 2.5)
    s.shot('days')
    s.save(3, 'days.tsg')


def loss(s):
    s.save(1, 'before.tsg')
    run(s, 0.5, 'wait_log "You have lost" 60')
    s.shot('after')
    s.save(2, 'after.tsg')


def far(s):
    x, y = TOWN[21]
    s.save(1, 'before.tsg')
    s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.8', f'move {TOWN[11][0]} {TOWN[11][1]}', 'sleep 0.5', f'rclick {TOWN[11][0]} {TOWN[11][1]}',
           'wait_log "Unit CMD req" 5', 'sleep 1')
    s.click(CMD_ATTACK)
    s.shot('order')
    run(s, 0.5, 'wait_log "You have lost" 60')
    s.shot('lost')
    s.save(2, 'lost.tsg')
    s.live(f'move {PAUSE[0]} {PAUSE[1]}', 'sleep 0.3', f'click {PAUSE[0]} {PAUSE[1]}', 'wait_log "You have attacked" 60', 'sleep 2')
    s.shot('arrived')
    s.save(3, 'arrived.tsg')


def capture(s):
    s.save(1, 'before.tsg')
    console(s, 'owner 0', TOWN[19])
    s.shot('own')
    s.save(2, 'own.tsg')
    console(s, 'owner 7', TOWN[19])
    s.shot('lost')
    s.save(3, 'lost.tsg')


REL = 'g.tribes[0].relation[{0}] = g.tribes[{0}].relation[0] = {1};'
WAR2 = REL.format(2, 1)                  # Yaxuna уже воюет — письма нет
SETS = {
    'allied': (T00, REL.format(2, 5), allied),
    'allied-load': (FRAMES / 'allied/save/after.tsg', '', loaded),
    'break': (T00, WAR2 + REL.format(1, 5), brk),
    'loss': (T00, WAR2 + 'r.provinces.items[31].owner = 0; r.msPerDay = 200;', loss),
    'far': (FAR, '', far),
    'far-load': (FRAMES / 'far/save/arrived.tsg', '', loaded),
    'capture': (T00, WAR2, capture),
}


def shoot(name):
    src, js, fn = SETS[name]
    s = Session(name, src, js)
    err = None
    try:
        s.load()
        fn(s)
    except Exception as e:  # noqa: BLE001
        err = str(e)
        log('  ОШИБКА', e)
        try:
            s.shot('error')
        except Exception:  # noqa: BLE001
            pass
    finally:
        s.quit(err)
    return err


def manifest():
    rows = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN)}' for p in sorted(FRAMES.rglob('*')) if p.is_file()]
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


if __name__ == '__main__':
    if sys.argv[1] == 'manifest':
        manifest()
    else:
        bad = [n for n in sys.argv[2:] or list(SETS) if shoot(n)]
        sys.exit(f'с ошибкой: {bad}' if bad else 0)
