#!/usr/bin/env python3
"""Этап 85, замечание 56 (окно Character Info — cVOCharPanel): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/85-char-info/src/oracle85.py run [a|b|ab]
  python3 -I stages/85-char-info/src/oracle85.py manifest     # → stages/85-char-info/out/manifest-oracle.sha256

По коду (out/research.md): портрет панели одного — cVOManPicOb (кнопка, id 0x14, клавиша eKeyCode 0xe = c) в
(0x280 + 0xf, 0x1e + 0x89 + 0x2b) = (655, 210), 44×60 → cVOManInfo::Notify → cVOCharPanel (alapos.raw 563×486) в (40, 55);
кнопка Close (gomb.raw 55×25) в (290, 509), клавиша Escape; слоты предметов 107×128 в (322, 113) и (444, 113).

Сеанс A — новая Prophecy (menu prophecy province), с журналом звуков (--soundlog, без --mute): открытие щелчком и c,
закрытие Escape / Close / пробел, повторное c, правый щелчок по портрету, группа, наведённый без выделения, игра под окном
(марш командира, окно открыто), касты консолью (`man <каста> 0 1`, выделение рамкой), герои консолью (`hero <id> 0 [mi1 [mi2]]`),
наведение и щелчки по предметам, враг. В конце — Escape → Realm → сохранение в слот 1 (save00).
Память игры не читается — только ввод, кадры, журнал игры (maninfo), журнал звуков и сохранение.
Сеанс — по образцу stages/84-feedback-21/src/oracle55.py (копия, чужой src не импортируем).
"""
import hashlib, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from png import read_png, px, diff  # noqa: E402

REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/85-char-info/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/85-char-info/out/manifest-oracle.sha256'
ALAPOS = MAIN / 'work/0-oracle/install/data/panel/charpanel/alapos.raw'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
SAVE_BTN = (120, 13)
SAVE_OK = (364, 330)
PARK = (400, 590)          # нижняя полоса: вне окна карты и вне окна Character Info
WIN = (40, 55)             # cVOCharPanel (0x28, 0x37)
PORTRAIT = (676, 240)      # cVOManPicOb 44×60 в (655, 210)
CLOSE = (317, 521)         # кнопка Close (290 + 27, 509 + 12)
ITEM = [(375, 177), (497, 177)]   # слоты 107×128 в (322, 113) и (444, 113) — середины
COMMANDER = (291, 290)
SCOUT = (114, 185)
GROUND = (450, 330)        # трава без людей (кадр A8 этапа 84)
SPOTS = [(420, 410), (500, 430), (340, 440), (250, 470), (430, 480), (520, 490), (170, 440), (360, 500)]


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '85-char-info' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def alapos_px(x, y):
    d = ALAPOS.read_bytes()
    w, h, n = struct.unpack_from('>HHH', d, 8)
    i = d[0x20 + 3 * n + y * w + x]
    return tuple(d[0x20 + 3 * i:0x20 + 3 * i + 3])


PROBES = [(10, 100), (20, 200), (30, 300), (15, 400), (545, 300), (550, 450)]


def is_open(png):
    img = read_png(png)
    ok = 0
    for (x, y) in PROBES:
        a, b = px(img, WIN[0] + x, WIN[1] + y), alapos_px(x, y)
        ok += all(abs(a[k] - b[k]) <= 24 for k in range(3))
    return ok >= 5


class Session:
    def __init__(self, rid, scen, extra=()):
        stop_check()
        self.rid, self.dir = rid, RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        (WORK / '_sessions').mkdir(parents=True, exist_ok=True)
        self.outf = WORK / '_sessions' / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), *scen, '--session', '--id', rid, '--idle', '900', '--timeout', '5000', *extra]
        env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '10800'))
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT, env=env)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 11000:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        log(f'сеанс {rid}')
        self.notes = (WORK / 'shots.tsv').open('a')

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name, at=PARK, wait=0.8, note=''):
        """Кадр; at=None — курсор не трогать."""
        cmds = ([f'move {at[0]} {at[1]}'] if at else []) + [f'sleep {wait}', f'mark shot {name}', f'shot {name}']
        self.live(*cmds)
        p = self.dir / f'{name}.png'
        if not p.exists():
            log(f'  кадр {name}: нет')
            return None
        shutil.copy(p, WORK / f'{name}.png')
        op = is_open(p)
        self.notes.write(f'{name}\t{at}\t{"окно" if op else "-"}\t{note}\n'); self.notes.flush()
        log(f'  кадр {name} курсор {at} окно={op} {note}')
        return op

    def close_if_open(self, name):
        p = self.dir / f'{name}.png'
        if p.exists() and is_open(p):
            self.live('key Escape', 'sleep 0.8')

    def console(self, cmd, at, wait='console\\|'):
        ok = self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 4', 'sleep 0.3',
                       f'type "{cmd}"', 'sleep 0.2', 'key Return', f'wait_log "{wait}" 5', 'sleep 0.3',
                       'keydown Alt_L', 'sleep 0.1', 'key c', 'sleep 0.1', 'keyup Alt_L', 'sleep 0.5')
        log(f'  консоль «{cmd}»: {ok}')
        return ok

    def box(self, at):
        x, y = at
        self.live(f'move {x - 24} {y - 46}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {x} {y - 20}', 'sleep 0.2',
                  f'move {x + 20} {y + 12}', 'sleep 0.3', 'up', 'sleep 1')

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


def caste_window(s, tag, spot, cmd, items=False):
    """Человек консолью в точке spot, выделить рамкой, maninfo, c — кадр окна; предметы — наведение и щелчки."""
    stop_check()
    s.console(cmd, spot, 'created|arrived|console\\|')
    s.box(spot)
    s.shot(f'{tag}-sel', note=cmd)
    s.console('maninfo', PARK)
    s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key c', 'sleep 1')
    op = s.shot(f'{tag}-win', note=cmd)
    if op and items:
        for k, at in enumerate(ITEM):
            s.shot(f'{tag}-item{k}-hover', at=at, note=f'наведение на слот {k}')
            s.live(f'click {at[0]} {at[1]}', 'sleep 0.8')
            s.shot(f'{tag}-item{k}-click1', at=at, note=f'щелчок по слоту {k}')
            s.shot(f'{tag}-item{k}-click1-park', note='курсор ушёл')
            s.live(f'move {at[0]} {at[1]}', 'sleep 0.5', f'click {at[0]} {at[1]}', 'sleep 0.8')
            s.shot(f'{tag}-item{k}-click2', at=at, note=f'второй щелчок по слоту {k}')
            s.shot(f'{tag}-item{k}-click2-park', note='курсор ушёл')
    if op:
        s.live('key Escape', 'sleep 0.8')
        if items:
            s.console('maninfo', PARK)   # после щелчков по предметам — бонусы (надет/снят)
    s.shot(f'{tag}-closed')
    s.close_if_open(f'{tag}-closed')


def session_a():
    s = Session('e85-a', ['menu', 'prophecy', 'province'], ['--soundlog'])
    try:
        s.shot('A00-start')
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 2')
        s.shot('A01-panel')
        s.live(f'move {COMMANDER[0]} {COMMANDER[1]}', 'sleep 0.3', 'mark sel-commander', f'click {COMMANDER[0]} {COMMANDER[1]}', 'sleep 1')
        s.shot('A02-sel-commander')
        s.console('maninfo', PARK)
        # щелчок по портрету: наведение, нажатие, отпускание
        s.shot('A03-pic-hover', at=PORTRAIT, wait=1.2)
        s.live('mark pic-down', 'down', 'sleep 0.5')
        s.shot('A04-pic-down', at=None, wait=0.2)
        s.live('mark pic-up', 'up', 'sleep 1')
        s.shot('A05-pic-up', at=None, wait=0.2)
        s.shot('A06-open-park')
        s.live('sleep 3')
        s.shot('A07-open-3s')
        # кнопка Close: наведение, нажатие, отпускание
        s.shot('A08-close-hover', at=CLOSE, wait=1.2)
        s.live('mark close-down', 'down', 'sleep 0.5')
        s.shot('A09-close-down', at=None, wait=0.2)
        s.live('mark close-up', 'up', 'sleep 1')
        s.shot('A10-close-up', at=None, wait=0.2)
        s.shot('A11-closed-park')
        stop_check()
        # клавиша c, повторное c, пробел, Escape
        s.live('mark key-c', 'key c', 'sleep 1')
        s.shot('A12-key-c')
        s.live('mark key-c-again', 'key c', 'sleep 1')
        s.shot('A13-key-c-again')
        s.live('mark key-space', 'key space', 'sleep 1')
        op = s.shot('A14-key-space')
        if op:
            s.live('mark key-escape', 'key Escape', 'sleep 1')
            s.shot('A15-key-escape')
        else:
            s.live('mark key-c-2', 'key c', 'sleep 1')
            s.shot('A15-key-c-2')
            s.live('mark key-escape', 'key Escape', 'sleep 1')
            s.shot('A15b-key-escape')
        s.close_if_open('A15b-key-escape') if (s.dir / 'A15b-key-escape.png').exists() else None
        # правый щелчок по портрету
        s.live(f'move {PORTRAIT[0]} {PORTRAIT[1]}', 'sleep 0.5', 'mark rclick-portrait', f'rclick {PORTRAIT[0]} {PORTRAIT[1]}', 'sleep 1')
        s.shot('A16-rclick-portrait', at=None)
        s.close_if_open('A16-rclick-portrait')
        # щелчок по портрету средней кнопкой — нет; двойной щелчок — нет. Дальше: игра под окном
        stop_check()
        s.live(f'move {PORTRAIT[0]} {PORTRAIT[1]}', 'sleep 0.5', f'click {PORTRAIT[0]} {PORTRAIT[1]}', 'sleep 1')
        op = s.shot('A17-open-again')
        if op:
            # под окном: щелчок по карте вне окна (x 610..639) и правый щелчок — что-то меняется?
            s.live('move 620 300', 'sleep 0.3', 'mark click-outside', 'click 620 300', 'sleep 1')
            s.shot('A18-click-outside', at=None)
            s.close_if_open('A18-click-outside')   # (в первом прогоне здесь было лишнее Escape — выход в Realm)
        # боковая панель скрыта (пробел) — клавиша c всё равно открывает?
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'mark hide-panel', 'key space', 'sleep 1.5')
        s.shot('A18b-panel-hidden')
        s.live('mark hidden-c', 'key c', 'sleep 1')
        s.shot('A18c-hidden-key-c')
        s.close_if_open('A18c-hidden-key-c')
        s.live('key space', 'sleep 1.5')
        s.shot('A18d-panel-back')
        s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        s.save(0)
    finally:
        s.quit()
    for f in ('game.log', 'sound.log', 'events.log'):
        if (RUNS / s.rid / f).exists():
            shutil.copy(RUNS / s.rid / f, WORK / f'a-{f}')
    p = RUNS / s.rid / 'save' / 'save00.tsg'
    if p.exists():
        (WORK / 'saves').mkdir(exist_ok=True)
        shutil.copy(p, WORK / 'saves' / 'a-save00.tsg')


def session_b():
    """Второй сеанс (новая партия): игра под окном (марш), группа, наведённый, касты, герои, враг; сохранение."""
    s = Session('e85-b', ['menu', 'prophecy', 'province'], ['--soundlog'])
    try:
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 2')
        s.shot('B01-panel')
        # марш командира: приказ, сразу c, 3 с под окном, закрыть кнопкой
        s.live(f'move {COMMANDER[0]} {COMMANDER[1]}', 'sleep 0.3', f'click {COMMANDER[0]} {COMMANDER[1]}', 'sleep 0.8')
        s.shot('A19-sel-commander-2')
        s.live('move 160 470', 'sleep 0.3', 'mark march', 'rclick 160 470', 'sleep 0.05', f'move {PARK[0]} {PARK[1]}', 'key c', 'mark march-open')
        s.shot('A20-march-open', wait=0.3)
        s.live('sleep 3')
        s.shot('A21-march-open-3s')
        s.live(f'move {CLOSE[0]} {CLOSE[1]}', 'sleep 0.3', 'mark march-close', f'click {CLOSE[0]} {CLOSE[1]}', 'sleep 0.3')
        s.shot('A22-march-closed', wait=0.2)
        s.close_if_open('A22-march-closed')
        s.live('sleep 3')
        s.shot('A23-march-after-3s')
        stop_check()
        # группа: рамка вокруг войска — c
        s.live('move 25 185', 'sleep 0.3', 'down', 'sleep 0.2', 'move 100 250', 'sleep 0.2', 'move 200 320', 'sleep 0.2',
               'move 310 375', 'sleep 0.5', 'up', 'sleep 1')
        s.shot('A24-group')
        s.live('mark group-c', 'key c', 'sleep 1')
        s.shot('A25-group-c')
        s.close_if_open('A25-group-c')
        # снять выделение щелчком по траве; наведённый без выделения + c
        s.live(f'move {GROUND[0]} {GROUND[1]}', 'sleep 0.3', f'click {GROUND[0]} {GROUND[1]}', 'sleep 1')
        s.shot('A26-deselect')
        s.live(f'move {SCOUT[0]} {SCOUT[1]}', 'sleep 0.8', 'mark hover-c', 'key c', 'sleep 1')
        s.shot('A27-hover-c', at=None)
        s.close_if_open('A27-hover-c')
        stop_check()
        # касты консолью
        caste_window(s, 'C1-slave', SPOTS[0], 'man slave 0 1')
        caste_window(s, 'C2-farmer', SPOTS[1], 'man farmer 0 1')
        caste_window(s, 'C3-sunpriest', SPOTS[2], 'man sunpriest 0 1')
        caste_window(s, 'C4-swordsman', SPOTS[3], 'man swordsman 0 1')
        caste_window(s, 'C5-lama', SPOTS[4], 'man lama 0 1')
        caste_window(s, 'C6-archer', SPOTS[5], 'man archer 0 1')
        # герои: с двумя предметами, с одним, без предметов
        caste_window(s, 'H1-hero1-items', SPOTS[6], 'hero 1 0 5 15', items=True)
        caste_window(s, 'H2-hero7-item', SPOTS[7], 'hero 7 0 27', items=True)
        caste_window(s, 'H3-hero2', (560, 330), 'hero 2 0')
        stop_check()
        # враг: консолью далеко справа внизу, щелчок по нему (без выделенных), c
        s.live(f'move {GROUND[0]} {GROUND[1]}', 'sleep 0.3', f'click {GROUND[0]} {GROUND[1]}', 'sleep 0.8')
        s.console('man swordsman 1 1', (590, 530), 'created|console\\|')
        s.live('move 590 515', 'sleep 0.2', 'mark click-enemy', 'click 590 515', 'sleep 0.5', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3')
        s.shot('E1-enemy-click', wait=0.2)
        s.live('mark enemy-c', 'key c', 'sleep 0.8')
        s.shot('E2-enemy-c', wait=0.2)
        s.close_if_open('E2-enemy-c')
        s.console('killtribe 1', PARK)
        s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        s.save(0)
    finally:
        s.quit()
    for f in ('game.log', 'sound.log', 'events.log'):
        if (RUNS / s.rid / f).exists():
            shutil.copy(RUNS / s.rid / f, WORK / f'b-{f}')
    p = RUNS / s.rid / 'save' / 'save00.tsg'
    if p.exists():
        (WORK / 'saves').mkdir(exist_ok=True)
        shutil.copy(p, WORK / 'saves' / 'b-save00.tsg')


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    if not (WORK / 'shots.tsv').exists():
        (WORK / 'shots.tsv').write_text('кадр\tкурсор\tокно\tчто\n')
    what = sys.argv[2] if len(sys.argv) > 2 else 'ab'
    if 'a' in what:
        session_a()
    stop_check()
    if 'b' in what:
        session_b()
    log('готово')


def manifest():
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and '_sessions' not in p.parts:
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/85-char-info/oracle/{p.relative_to(WORK)}')
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest}[sys.argv[1]]()
