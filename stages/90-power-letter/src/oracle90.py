#!/usr/bin/env python3
"""Этап 90: запись эталона — письмо державы (FUN_08162390, cDipTextBox) на Realm.

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/90-power-letter/src/oracle90.py shoot [набор…]
  python3 -I stages/90-power-letter/src/oracle90.py manifest      # → stages/90-power-letter/out/manifest-oracle90.sha256

Наборы — work/90-power-letter/frames/<набор>/: in.tsg, кадры *.png, run.json (строки сценария в формате out/run этапа 0, как у
этапа 89: port/tests/lib/trade-replay.ts), save/after.tsg, sound.log, game.log. Исходник всех — t00.tsg съёмки declare-war
этапа 11 (1419/07/07, сутки 518061; Yaxuna — сосед игрока, у всех держав шаг дипломатии): первые же сутки — письмо.
Правки сохранений (кодек порта, edit-tsg.ts) — в таблице SETS.
  war      — без правок (нейтралитет): окно; под ним 4 с; клавиши и щелчки мимо; Return; стоит ли время после; пауза → идёт
  ok       — закрытие кнопкой OK (нажата / отпущена вне / щелчок)
  allied, friendly, hostile — отношение 0↔2 = 5, 4, 2: другой текст (4 и 2 в Prophecy недостижимы — только ради текста)
  queue    — нейтральные провинции отданы игроку, 4 и 5 знакомы: окно миссии, письма Yaxuna, Iztahuacan, Teotitlan в одни сутки
  fast     — игра остановлена (SIGSTOP) на 12 с: кадр в 10 суток, письмо — в первые; сколько суток пройдёт после закрытия
  province — время пущено, вход в свою провинцию до конца суток, 12 с в ней, выход, пауза → письмо
Память игры не читается и не пишется. Сеанс — по образцу stages/89-escape-exit/src/oracle89.py.
"""
import hashlib, json, os, shutil, signal, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/90-power-letter'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'
CHROOT = MAIN / 'work/0-oracle/chroot'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/90-power-letter/out/manifest-oracle90.sha256'
T00 = MAIN / 'work/11-ai/scenarios/declare-war/t00.tsg'

SLOT_Y = [156 + 31 * i for i in range(10)]
P = (760, 300)                       # курсор вне окон
PAUSE = (279, 13)
TOWN25 = (421, 352)                  # своя провинция 25
OK = (200 + 181 + 27, 150 + 225 + 12)  # окно (200, 150), кнопка (181, 225) 55×25
OUTSIDE = (150, 450)                 # карта мимо окна
KEYS = ('Escape', 'space', 'BackSpace', 'Tab', 'd', 'l', 'i', 'p', 'o', 'F1')


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '90-power-letter' in txt:
            sys.exit('STOP: стоп-файл, выходим')


class Session:
    def __init__(self, name, js):
        stop_check()
        self.name, self.lines, self.frames = name, [], []
        self.D = FRAMES / name
        shutil.rmtree(self.D, ignore_errors=True)
        self.D.mkdir(parents=True)
        if js:
            subprocess.run(['node', '--import', './register.mjs', 'edit-tsg.ts', str(T00), str(self.D / 'in.tsg'), js], cwd=HERE, check=True)
        else:
            shutil.copyfile(T00, self.D / 'in.tsg')
        self.js = js
        saves = WORK / '_in' / name
        shutil.rmtree(saves, ignore_errors=True)
        saves.mkdir(parents=True)
        shutil.copyfile(self.D / 'in.tsg', saves / 'save00.tsg')
        rid = f'e90-{name}'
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

    def letter(self, shot='letter', pause=3.0):
        """Пустить время (кнопка Pause) — в первые же сутки письмо."""
        self.click(PAUSE, pause=pause)
        self.shot(shot)

    def save(self, slot=1, name='after.tsg'):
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
        (self.D / 'run.json').write_text(json.dumps({'run': f'work/0-oracle/runs/{self.dir.name}', 'src': str(T00.relative_to(MAIN)), 'edited': self.js,
                                                     'lines': self.lines, 'frames': self.frames, 'err': err,
                                                     'saves': sorted(p.name for p in self.D.glob('save/*.tsg'))}, ensure_ascii=False, indent=1) + '\n')


def war(s):
    s.letter()
    s.live('sleep 4')
    s.shot('letter-4s')
    for k in KEYS:
        s.key(k, f'key-{k}')
    s.click(OUTSIDE)
    s.shot('click-map')
    s.click(TOWN25, right=True)
    s.shot('rclick-window')              # город 25 под окном: правый щелчок по окну
    s.click(OUTSIDE, right=True)
    s.shot('rclick-map')
    s.click(PAUSE)
    s.shot('click-pause')
    s.key('Return', 'after')
    s.live('sleep 4')
    s.shot('after-4s')
    s.save()
    s.shot('saved')
    s.click(PAUSE, pause=2.5)
    s.shot('resumed')


def ok(s):
    s.letter()
    s.live(f'move {OK[0]} {OK[1]}', 'sleep 1')
    s.shot('ok-hover', park=False)
    s.live('down', 'sleep 0.8')
    s.shot('ok-down', park=False)
    s.live(f'move {P[0]} {P[1]}', 'sleep 0.5', 'up', 'sleep 0.8')
    s.shot('ok-cancel')
    s.click(OK)
    s.shot('after')


def short(s):
    s.letter()
    s.key('Return', 'after')
    s.save()


def queue(s):
    s.letter('mission')                  # новая провинция игрока — сперва окно миссии (шаг миссий идёт до ИИ)
    s.key('Return', 'letter1')
    s.key('Return', 'letter2')
    s.key('Return', 'letter3')
    s.key('Return', 'after')
    s.save()


def game_pid():
    for d in Path('/proc').iterdir():
        try:
            if d.name.isdigit() and (d / 'comm').read_text().strip() == 'theocracy.real' and os.readlink(d / 'root') == str(CHROOT):
                return int(d.name)
        except OSError:
            pass
    raise RuntimeError('процесс игры не найден')


def fast(s):
    pid = game_pid()                     # процесс своего сеанса (блокировка наша)
    s.live(f'click {PAUSE[0]} {PAUSE[1]}')
    os.kill(pid, signal.SIGSTOP)
    time.sleep(12)
    os.kill(pid, signal.SIGCONT)
    s.lines.append('mark SIGSTOP 12 с: следующий кадр — 10 суток')
    s.live('sleep 2')
    s.shot('letter')
    s.key('Return', 'after')
    s.live('sleep 2')
    s.shot('after-2s')
    s.save()


def province(s):
    s.live(f'click {PAUSE[0]} {PAUSE[1]}', 'sleep 0.2', f'rclick {TOWN25[0]} {TOWN25[1]}')   # до конца первых суток (1 с)
    s.live('wait_log "Shell Changed to Province Shell" 30', 'sleep 12')
    s.shot('province')
    s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2')
    s.shot('back')
    s.live('sleep 6')
    s.shot('back-6s')
    s.letter()
    s.key('Return', 'after')


REL = 'g.tribes[0].relation[2] = g.tribes[2].relation[0] = {};'
SETS = {
    'war': ('', war), 'ok': ('', ok),
    'allied': (REL.format(5), short), 'friendly': (REL.format(4), short), 'hostile': (REL.format(2), short),
    'queue': ('for (const p of r.provinces.items) if (p.owner === 7) p.owner = 0; for (const t of [4, 5]) g.tribes[0].relation[t] = g.tribes[t].relation[0] = 3;', queue),
    'fast': ('', fast), 'province': ('', province),   # 1 с/сутки — предел: msPerDay > 1000 роняет игру при загрузке (деление на 1000/msPerDay = 0)
}


def shoot(name):
    js, fn = SETS[name]
    s = Session(name, js)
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
