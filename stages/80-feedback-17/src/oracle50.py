#!/usr/bin/env python3
"""Этап 80, замечание 50 («в Transportation Panel бегунок списка людей каравана нарисован, но не берётся»): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/80-feedback-17/src/oracle50.py run
  python3 -I stages/80-feedback-17/src/oracle50.py manifest     # → stages/80-feedback-17/out/manifest-50.sha256

Слот 0 — состояние каталога порта built/fb80-caravan-scroll (.tsg пишет порт: work/80-feedback-17/fb80-caravan-scroll.tsg —
его кладёт tests/feedback-80-50-oracle.test.ts, или вручную «сохранить .tsg» в лаборатории): у города 25 один свой отряд,
15 каст (погонщик, ламы и 13 одиночек). Слот 1 — сохранение человека save02 (work/human-saves, в git нет): отряд 0 — 3 касты.
Load → щелчок по отряду (выделить) → второй щелчок — Transportation Panel (FUN_08196c70; в журнале «Slider settings:
Client.GetNum:%d SVALUE:%d *:%d» — число каст, ширина портрета, диапазон ползунка). Ползунок людей — cVOSlider (0x47, 0x16f,
0x1fd, 0xd) окна в (72, 46), бегунок cVODragBox (+2, +2). Кадры: открытие; щелчок по дорожке справа от бегунка; клавиши
(Right, Next, End); бегунок — взять, вести вправо на 10, 20, 60, 600 (за край), назад на 40 пикс. с кадром после каждого шага,
отпустить; Exit и снова открыть (значение заново 0?). Память игры не читается и не пишется — только ввод и кадры.
Сеанс — копия Session из stages/78-feedback-16/src/oracle49.py (чужой src не импортируем).
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/80-feedback-17/oracle50'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
HUMAN = MAIN / 'work/human-saves'
BUILT = MAIN / 'work/80-feedback-17/fb80-caravan-scroll.tsg'
MANIFEST = REPO / 'stages/80-feedback-17/out/manifest-50.sha256'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
# точка отряда = поля 10, 11 записи + начало карты (0, 30); попадание FUN_081a8f60: x − 10 … , y − 20 … — щёлкаем чуть выше точки
UNIT_AT = {'fb80': (423, 355), 'h02': (337, 357)}
TRADE = (72, 46)                                  # MoveToCenter 656×509
SLIDER = (TRADE[0] + 0x47, TRADE[1] + 0x16f)      # cVOSlider (0x47, 0x16f)
KNOB = (SLIDER[0] + 2 + 6, SLIDER[1] + 2 + 4)     # бегунок (+2, +2), точка взятия (6, 4)
EXIT = (TRADE[0] + 300 + 20, TRADE[1] + 0x1dd + 8)  # cVOAButton (0x12c, 0x1dd)
PARK = (790, 590)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '80-feedback-17' in txt:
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

    def open_trade(self, at):
        """Щелчок по отряду (выделить), второй щелчок — Transportation Panel (журнал: StartTradeReq / Slider settings)."""
        x, y = at
        for _ in range(3):
            self.mark()
            self.live(f'move {x} {y}', 'sleep 0.4', f'click {x} {y}', 'sleep 1.0', f'click {x} {y}')
            if self.live('wait_log "Slider settings" 8'):
                self.live('sleep 1.5')
                lines = [l for l in self.since().splitlines() if 'Slider settings' in l or 'StartTradeReq' in l]
                log('  ' + ' | '.join(lines))
                return
            self.live('key Escape', 'sleep 1')
        raise RuntimeError('окно торговли не открылось')

    def close_trade(self):
        self.live(f'move {EXIT[0]} {EXIT[1]}', 'sleep 0.3', f'click {EXIT[0]} {EXIT[1]}', 'sleep 1.5')


def drag_series(s, tag):
    """Бегунок: взять в KNOB, вести вправо по шагам; кадр после каждого шага (кнопка нажата — бегунок взят)."""
    x, y = KNOB
    s.live(f'move {x} {y}', 'sleep 0.4', 'down', 'sleep 0.3')
    for dx in (10, 20, 60, 600, 560):   # 600 — за правый край (Bound); 560 — назад на 40
        s.live(f'move {min(799, x + dx)} {y}', 'sleep 0.6')
        s.shot(f'{tag}-d{dx}', park=None)
    s.live('up', 'sleep 0.4')
    s.shot(f'{tag}-up')


def caravan(s, tag, at):
    s.open_trade(at)
    s.shot(f'{tag}-open')
    # щелчок по дорожке правее бегунка — у оригинала ничего (cVOSlider::vslot2 — только звук; ввод — у cVODragBox)
    s.live(f'move 640 {KNOB[1]}', 'sleep 0.3', f'click 640 {KNOB[1]}', 'sleep 0.8')
    s.shot(f'{tag}-track')
    # клавиши: Right, Next (PageDown), End
    s.live('move 400 470', 'sleep 0.3', 'key Right', 'sleep 0.3', 'key Next', 'sleep 0.3', 'key End', 'sleep 0.8')
    s.shot(f'{tag}-keys')
    drag_series(s, tag)
    s.close_trade()
    s.shot(f'{tag}-closed')
    s.open_trade(at)
    s.shot(f'{tag}-reopen')
    s.close_trade()


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    saves = WORK / 'saves'
    saves.mkdir(exist_ok=True)
    shutil.copy(BUILT, saves / 'save00.tsg')
    shutil.copy(HUMAN / 'save02.tsg', saves / 'save01.tsg')
    s = Session('e80-trade', saves)
    try:
        s.load(0)
        s.shot('fb80-realm')
        caravan(s, 'fb80', UNIT_AT['fb80'])
        stop_check()
        s.live('key Escape', 'sleep 1')   # окно выхода? — закрыть: ещё раз Escape
        s.shot('fb80-after')
    finally:
        s.quit()
    shutil.copy(RUNS / 'e80-trade' / 'game.log', WORK / 'game-fb80.log')
    stop_check()
    s = Session('e80-trade-h', saves)
    try:
        s.load(1)
        s.shot('h02-realm')
        caravan(s, 'h02', UNIT_AT['h02'])
    finally:
        s.quit()
    shutil.copy(RUNS / 'e80-trade-h' / 'game.log', WORK / 'game-h02.log')
    log('готово')


def manifest():
    lines = []
    for f in sorted(WORK.glob('*.png')) + sorted(WORK.glob('game-*.log')) + [WORK / 'saves/save00.tsg', WORK / 'saves/save01.tsg']:
        if f.exists():
            lines.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest}[sys.argv[1]]()
