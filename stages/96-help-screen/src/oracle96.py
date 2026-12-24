#!/usr/bin/env python3
"""Этап 96 (экран справки FUN_08131400): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/96-help-screen/src/oracle96.py run
  python3 -I stages/96-help-screen/src/oracle96.py manifest     # → stages/96-help-screen/out/manifest-oracle.sha256

Один сеанс: новая Prophecy → провинция → Shift+F1: оглавление, Hotkeys, прокрутка (стрелки, PageDown, бегунок, дорожка),
страницы с картинками, BACK / FWD мышью и клавишами, повторный щелчок по пункту, Escape; F1 без Shift — вид; Realm → сохранение
в слот 1 → Shift+F1 → страницы → кнопка Exit → сохранение в слот 2. Журнал звуков (--soundlog). Память игры не читается.
Кадры, журналы, сохранения — work/96-help-screen/oracle (не в git). Сеанс — по образцу stages/85-char-info/src/oracle85.py (копия).
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/96-help-screen/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/96-help-screen/out/manifest-oracle.sha256'

PARK = (400, 590)          # ниже панели справки (main.raw 668×515 в (66, 35)) — чёрное поле
REALM_PARK = (760, 300)
SAVE_BTN, SAVE_OK = (120, 13), (364, 330)
SLOT_Y = [156 + 31 * i for i in range(10)]
# пункты — середины прямоугольников раскладки порта (port/src/view/help/layout.ts)
MENU = {'gameplay': (197, 95), 'units': (326, 95), 'movement': (459, 95), 'warfare': (609, 95),
        'magic': (176, 120), 'buildings': (304, 120), 'economy': (449, 120), 'diplomacy': (600, 120)}
SUB = [(135, 170 + 25 * i) for i in range(6)]
BACK, FWD, EXIT = (225, 500), (361, 500), (577, 500)
KNOB = (690, 155)
SHIFT_F1 = ('keydown Shift_L', 'sleep 0.1', 'key F1', 'sleep 0.1', 'keyup Shift_L', 'sleep 1.2')


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '96-help-screen' in txt:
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
        self.notes = (WORK / 'shots.tsv').open('w')

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name, at=PARK, wait=0.6, note=''):
        cmds = ([f'move {at[0]} {at[1]}'] if at else []) + [f'sleep {wait}', f'mark shot {name}', f'shot {name}']
        self.live(*cmds)
        p = self.dir / f'{name}.png'
        ok = p.exists()
        if ok:
            shutil.copy(p, WORK / f'{name}.png')
        self.notes.write(f'{name}\t{at}\t{note}\n'); self.notes.flush()
        log(f'  кадр {name}: {"есть" if ok else "НЕТ"} {note}')

    def click(self, at, what=''):
        return self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', f'mark click {what or at}', f'click {at[0]} {at[1]}', 'sleep 0.6')

    def key(self, k, n=1):
        for _ in range(n):
            self.live(f'mark key {k}', f'key {k}', 'sleep 0.25')

    def save(self, slot):
        ok = self.live(f'move {SAVE_BTN[0]} {SAVE_BTN[1]}', 'sleep 0.3', f'click {SAVE_BTN[0]} {SAVE_BTN[1]}', 'wait_log "^Saving Game" 5',
                       'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1', f'click {SAVE_OK[0]} {SAVE_OK[1]}',
                       f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1')
        log(f'  сохранено в слот {slot + 1}: {ok}')

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def run():
    s = Session('e96-a', ['menu', 'prophecy', 'province'], ['--soundlog'])
    try:
        s.shot('A00-province')
        s.live('mark f1-plain', 'key F1', 'sleep 0.8'); s.shot('A01-f1-plain', note='F1 без Shift — ближний вид')
        s.live('mark shift-f1', *SHIFT_F1); s.shot('A02-open', note='Shift+F1: оглавление')
        s.live('sleep 3'); s.shot('A03-open-3s')
        s.click(MENU['gameplay'], 'gameplay'); s.shot('A04-gameplay', note='раздел GAMEPLAY')
        s.click(SUB[5], 'hotkeys'); s.shot('A05-hotkeys', note='Hotkeys')
        s.key('Down'); s.shot('A06-hotkeys-down1')
        s.key('Down', 3); s.shot('A07-hotkeys-down4')
        s.key('Up'); s.shot('A08-hotkeys-up1')
        s.key('Next'); s.shot('A09-hotkeys-pgdn1')
        s.key('Next', 5); s.shot('A10-hotkeys-end')
        s.key('Prior'); s.shot('A11-hotkeys-pgup1')
        s.key('Prior', 5); s.shot('A12-hotkeys-top')
        s.live(f'move {KNOB[0]} {KNOB[1]}', 'sleep 0.3', 'mark drag', 'down', 'sleep 0.2', f'move {KNOB[0]} {KNOB[1] + 60}', 'sleep 0.3', f'move {KNOB[0]} {KNOB[1] + 100}', 'sleep 0.5')
        s.shot('A13-hotkeys-drag', at=None, note='бегунок взят и сдвинут на 100')
        s.live('up', 'sleep 0.3'); s.shot('A14-hotkeys-dragged')
        s.click((690, 440), 'track'); s.shot('A15-hotkeys-track', note='щелчок по дорожке ниже бегунка')
        s.live('mark wheel', 'move 450 300', 'sleep 0.3', 'click 450 300', 'sleep 0.3'); s.shot('A16-hotkeys-click-text')
        stop_check()
        s.click(MENU['buildings'], 'buildings'); s.shot('A17-buildings')
        s.click(SUB[1], 'buildings2'); s.shot('A18-buildings-page', note='страница с картинками')
        s.key('Next', 2); s.shot('A19-buildings-pgdn2')
        s.click(MENU['economy'], 'economy'); s.click(SUB[0], 'resources'); s.shot('A20-resources', note='текст рядом с картинкой')
        s.key('Next'); s.shot('A21-resources-pgdn1')
        s.live(f'move {BACK[0]} {BACK[1]}', 'sleep 0.4', 'mark back-down', 'down', 'sleep 0.4'); s.shot('A22-back-down', at=None, wait=0.1, note='BACK нажата')
        s.live('mark back-up', 'up', 'sleep 0.6'); s.shot('A23-back1')
        s.click(BACK, 'back'); s.shot('A24-back2')
        s.key('Left'); s.shot('A25-back3-key')
        s.key('Right'); s.shot('A26-fwd-key')
        s.click(FWD, 'fwd'); s.shot('A27-fwd')
        s.key('Left', 12); s.shot('A28-back-all', note='назад до начала')
        s.key('Right', 12); s.shot('A29-fwd-all')
        s.click(SUB[0], 'resources-again'); s.shot('A30-sub-off', note='повторный щелчок по выбранному подпункту')
        s.click(MENU['economy'], 'economy-again'); s.shot('A31-menu-off', note='повторный щелчок по выбранному разделу')
        stop_check()
        s.click(MENU['units'], 'units'); s.click(SUB[2], 'villagers'); s.shot('A32-villagers')
        s.click(MENU['diplomacy'], 'diplomacy'); s.click(SUB[1], 'relationships'); s.shot('A33-relationships')
        s.click(MENU['magic'], 'magic'); s.click(SUB[1], 'spheres'); s.shot('A34-spheres')
        s.key('Next', 4); s.shot('A35-spheres-pgdn4')
        s.live('mark key-return', 'key Return', 'sleep 0.3', 'mark key-F3', 'key F3', 'sleep 0.5'); s.shot('A36-other-keys', note='Return и F3 — ничего')
        s.live('mark key-escape', 'key Escape', 'sleep 1'); s.shot('A37-closed', note='назад в провинцию')
        s.live(*SHIFT_F1); s.shot('A38-reopen', note='открыта заново — с начала')
        s.live('key Escape', 'sleep 0.8')
        s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2'); s.shot('B00-realm', at=REALM_PARK)
        s.save(0)
        s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5'); s.shot('B01-realm-before', at=REALM_PARK)
        s.live('mark realm-shift-f1', *SHIFT_F1); s.shot('B02-open', note='Realm: Shift+F1')
        s.click(MENU['gameplay'], 'gameplay'); s.click(SUB[5], 'hotkeys'); s.shot('B03-hotkeys')
        s.click(MENU['movement'], 'movement'); s.click(SUB[0], 'province'); s.shot('B04-movement-province')
        s.live('sleep 5')
        s.click(EXIT, 'exit'); s.shot('B05-realm-after', at=REALM_PARK, note='кнопка Exit — назад на Realm')
        s.save(1)
    finally:
        s.quit()
    for f in ('game.log', 'sound.log', 'events.log'):
        if (RUNS / s.rid / f).exists():
            shutil.copy(RUNS / s.rid / f, WORK / f)
    (WORK / 'saves').mkdir(exist_ok=True)
    for p in sorted((RUNS / s.rid / 'save').glob('save0*.tsg')):
        shutil.copy(p, WORK / 'saves' / p.name)
        log(p.name, hashlib.sha256(p.read_bytes()).hexdigest())


def manifest():
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/96-help-screen/{p.relative_to(WORK.parent)}'
             for p in sorted(WORK.rglob('*')) if p.is_file() and '_sessions' not in p.parts]
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest}[sys.argv[1]]()
