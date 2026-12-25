#!/usr/bin/env python3
"""Этап 97 (туториал: экран выбора урока FUN_08067640, уроки-ролики FUN_08145710): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/97-tutorial/src/oracle97.py run
  python3 -I stages/97-tutorial/src/oracle97.py manifest     # → stages/97-tutorial/out/manifest-oracle.sha256
  python3 -I stages/97-tutorial/src/oracle97.py dec          # расшифровка текстов туториала для чтения → work/97-tutorial/dec (не в git)

Сеанс A (без роликов, как эталон по умолчанию): меню → Tutorials → экран выбора, щелчки по 7 урокам, Start без файла
ролика, клавиши, Exit. Сеанс B (--movies): стартовые ролики — Escape; Tutorials → урок 1 целиком (кадры по ходу, конец сам);
уроки 2–7 — начало, Escape. libsmpeg эталона иногда падает — сеанс B перезапускается с оставшихся уроков (до 3 раз).
Кадры, журналы — work/97-tutorial/oracle (не в git). Память игры не читается. Сеанс — по образцу stages/96-help-screen/src/oracle96.py.
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/97-tutorial/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/97-tutorial/out/manifest-oracle.sha256'

MENU_TUT = (50, 200)        # menu.cfg: tutorial 20 190, высота 20 (FUN_0812e930)
LESSON = [(169, 133 + 47 * i) for i in range(7)]   # FUN_08067640: кнопка (64, 120 + 47·i), gombki.raw 211×27
EXIT, START = (202, 564), (587, 564)               # (154, 551) и (539, 551), scntutbut.raw 96×27
PARK = (790, 590)
IN_MOVIE = (320, 240)
# урок 1: субтитры в единицах 1/24 с от начала (tutorial1.txt), кадры — внутри интервалов и между ними
L1_TIMES = [2.5, 5.2, 8.0, 15.0, 22.0, 29.5, 31.5, 37.0, 43.0, 50.0]


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '97-tutorial' in txt:
            sys.exit('STOP: стоп-файл, выходим')


class Session:
    def __init__(self, rid, scen, extra=()):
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
        self.notes = (WORK / 'shots.tsv').open('a')

    def alive(self):
        return self.proc.poll() is None and self.live('alive')

    def live(self, *cmds):
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        if r.returncode != 0:
            log(f'  ! {cmds}: {(r.stdout + r.stderr).strip()[-300:]}')
        return r.returncode == 0

    def shot(self, name, at=PARK, wait=0.6, note=''):
        cmds = ([f'move {at[0]} {at[1]}'] if at else []) + ([f'sleep {wait}'] if wait else []) + [f'mark shot {name}', f'shot {name}']
        self.live(*cmds)
        p = self.dir / f'{name}.png'
        ok = p.exists()
        if ok:
            shutil.copy(p, WORK / f'{name}.png')
        self.notes.write(f'{self.rid}\t{name}\t{at}\t{note}\n'); self.notes.flush()
        log(f'  кадр {name}: {"есть" if ok else "НЕТ"} {note}')
        return ok

    def click(self, at, what=''):
        return self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', f'mark click {what or at}', f'click {at[0]} {at[1]}', 'sleep 0.8')

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        for f in ('game.log', 'game.tlog', 'events.log', 'result.json'):
            if (RUNS / self.rid / f).exists():
                shutil.copy(RUNS / self.rid / f, WORK / f'{self.rid}.{f}')


def run_a():
    s = Session('e97-a', ['menu'])
    try:
        s.shot('A00-menu')
        s.click(MENU_TUT, 'tutorials'); s.live('sleep 1')
        s.shot('A01-select', note='экран выбора: урок 1 выбран сразу')
        s.shot('A01b-select-hover-lesson1', at=LESSON[0], note='курсор над кнопкой урока 1')
        for i in range(1, 7):
            s.click(LESSON[i], f'lesson{i + 1}'); s.shot(f'A{i + 1:02d}-lesson{i + 1}', note=f'выбран урок {i + 1}')
        s.click(LESSON[6], 'lesson7-again'); s.shot('A08-lesson7-again', note='повторный щелчок по выбранному')
        s.live(f'move {LESSON[2][0]} {LESSON[2][1]}', 'sleep 0.3', 'down', 'sleep 0.4')
        s.shot('A09-lesson3-down', at=None, wait=0.1, note='кнопка урока 3 нажата, не отпущена')
        s.live('up', 'sleep 0.6'); s.shot('A10-lesson3-up')
        s.live('mark keys', 'key Down', 'sleep 0.3', 'key Return', 'sleep 0.3', 'key 2', 'sleep 0.3', 'key space', 'sleep 0.5')
        s.shot('A11-keys', note='Down, Return, 2, пробел')
        s.live('mark escape', 'key Escape', 'sleep 1')
        s.shot('A12-escape', note='Escape на экране выбора')
        if not s.live('wait_log "^Inint menu buttons done" 1'):
            s.live(f'move {START[0]} {START[1]}', 'sleep 0.3', 'down', 'sleep 0.4')
            s.shot('A13-start-down', at=None, wait=0.1, note='Start нажата')
            s.live('up', 'mark start-no-movie', 'sleep 0.2')
            s.live('wait_log "playing Tutorial" 10', 'sleep 6')
            s.shot('A14-after-start-no-movie', note='Start без файла ролика (ролики спрятаны)')
            s.click(LESSON[0], 'lesson1'); s.shot('A15-lesson1')
            s.click(EXIT, 'exit'); s.live('wait_log "^Inint menu buttons done" 10', 'sleep 1')
            s.shot('A16-exit-menu', note='Exit → главное меню')
        else:
            log('  Escape закрыл экран выбора')
            s.shot('A13-escape-menu')
        s.click(MENU_TUT, 'tutorials-again'); s.live('sleep 1')
        s.shot('A17-reopen', note='вход заново: какой урок выбран')
        s.click(EXIT, 'exit2'); s.live('sleep 1')
    finally:
        s.quit()


def skip_start_movies(s):
    for name in ('ubi_logo', 'logo', 'intro'):
        if not s.live(f'wait_log "TheocracyMovie\\[{name}" 90', 'sleep 1.5', 'key Escape'):
            return False
    return s.live('wait_log "^Inint menu buttons done" 60', 'sleep 1.5')


def lesson1(s):
    s.click(LESSON[0], 'lesson1')
    s.live(f'move {START[0]} {START[1]}', 'sleep 0.3', 'mark start-lesson1', f'click {START[0]} {START[1]}')
    if not s.live('wait_log "TheocracyMovie\\[tutorial/tutorial1" 15', f'move {IN_MOVIE[0]} {IN_MOVIE[1]}'):
        return False
    t0 = time.time()
    for t in L1_TIMES:
        dt = t - (time.time() - t0)
        if dt > 0:
            time.sleep(dt)
        if not s.shot(f'B1-{int(t * 10):03d}', at=None, wait=0, note=f'урок 1, ~{t} с от строки TheocracyMovie'):
            return False
    time.sleep(max(0, 58 - (time.time() - t0)))
    s.shot('B1-end-58s', at=None, wait=0, note='урок 1 после конца ролика (55.5 с)')
    time.sleep(5)
    s.shot('B1-end-63s', at=None, wait=0, note='урок 1, ещё 5 с')
    if not s.alive():
        return False
    s.live('mark escape-after-end', 'key Escape', 'sleep 2')
    s.shot('B1-after-escape', note='после Escape (если ролик повис на конце)')
    return s.alive()


def lesson_n(s, i):
    s.click(LESSON[i - 1], f'lesson{i}')
    s.live(f'move {START[0]} {START[1]}', 'sleep 0.3', f'mark start-lesson{i}', f'click {START[0]} {START[1]}')
    # указатель — внутрь окна 640×480 ролика: без оконного менеджера клавиши идут окну под указателем (Start в y = 564 — вне окна)
    if not s.live(f'wait_log "TheocracyMovie\\[tutorial/tutorial{i}" 15', f'move {IN_MOVIE[0]} {IN_MOVIE[1]}', 'sleep 6'):
        return False
    if not s.shot(f'B{i}-06s', at=None, wait=0, note=f'урок {i}, ~6 с'):
        return False
    s.live('sleep 6')
    s.shot(f'B{i}-12s', at=None, wait=0, note=f'урок {i}, ~12 с')
    s.live(f'mark escape-lesson{i}', 'key Escape', 'sleep 2')
    s.shot(f'B{i}-escape', at=None, note=f'урок {i}: Escape → экран выбора')
    return s.alive()


def run_b(lessons=(1, 2, 3, 4, 5, 6, 7)):
    todo, fails = list(lessons), {}
    for attempt in range(5):
        stop_check()
        if not todo:
            break
        s = Session(f'e97-b{todo[0]}-{attempt}', [], ['--movies'])
        try:
            if not skip_start_movies(s):
                log('  старт с роликами не удался'); continue
            if todo[0] == 1 and attempt == 0:
                s.shot('B0-menu')
            s.click(MENU_TUT, 'tutorials'); s.live('sleep 1')
            while todo:
                stop_check()
                i = todo[0]
                ok = lesson1(s) if i == 1 else lesson_n(s, i)
                if not ok:
                    fails[i] = fails.get(i, 0) + 1
                    log(f'  урок {i}: сеанс упал/повис ({fails[i]}), перезапуск')
                    if fails[i] >= 2:
                        todo.pop(0)
                    break
                todo.pop(0)
            else:
                s.click(EXIT, 'exit'); s.live('wait_log "^Inint menu buttons done" 10', 'sleep 1')
                s.shot('B9-exit-menu', note='Exit → меню')
        finally:
            s.quit()
    log(f'не снято: {todo}')


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    which = sys.argv[2:] or ['a', 'b']   # run b 6 7 — только эти уроки
    if 'a' in which:
        run_a()
    if 'b' in which:
        nums = [int(x) for x in which if x.isdigit()]
        run_b(nums or (1, 2, 3, 4, 5, 6, 7))


def manifest():
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/97-tutorial/{p.relative_to(WORK.parent)}'
             for p in sorted(WORK.rglob('*')) if p.is_file() and '_sessions' not in p.parts]
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


def dec():
    """RSA4096: 7 байт заголовка, затем байт i XOR "theocracy sux"[i%13] XOR "mutant technology"[i%17] (formats.tsv этапа 1)."""
    k1, k2 = b'theocracy sux', b'mutant technology'
    data, out = MAIN / 'raw/installed/data', MAIN / 'work/97-tutorial/dec'
    srcs = {'tutorial': data / 'tutorial', 'scenario_panel': data / 'scenario/panel', 'locale_help': data / 'locale/help',
            'addon_tutorial': MAIN / 'work/0-oracle/disc2/Addon/data/tutorial'}
    for name, src in srcs.items():
        for f in src.rglob('*.txt'):
            b = f.read_bytes()
            if b[:7] == b'RSA4096':
                b = bytes(c ^ k1[i % 13] ^ k2[i % 17] for i, c in enumerate(b[7:]))
            o = out / name / f.relative_to(src)
            o.parent.mkdir(parents=True, exist_ok=True)
            o.write_bytes(b)
    log(f'расшифровано в {out}')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest, 'dec': dec}[sys.argv[1]]()
