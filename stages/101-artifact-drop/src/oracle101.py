#!/usr/bin/env python3
"""Этап 101, замечание 61 («лучники подобрали артефакты после боя и не могут их скинуть»): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/101-artifact-drop/src/oracle101.py run [a|b|ab]
  python3 -I stages/101-artifact-drop/src/oracle101.py manifest     # → stages/101-artifact-drop/out/manifest-oracle.sha256

По коду (out/research.md): кнопки предметов панели одного — cVOMagicItemPanel (FUN_080d2430 в (0x16, 0xcf) от cVOSelectedMan
(0, 0x89) боковой панели (0x280, 0x1e)): рамки mibor.raw 49×44 в (662, 374) и (732, 374), кнопка (3, 3) 44×39;
cVOMagicItemPanel::Notify 0x80d3030 печатает «Drop item 0/1» (printf → game.log) и зовёт FUN_080a83b0.
Предмет на земле — консолью `mitem <тип>` в точке курсора (cProvinceShell: MagicItem_Create + prov vslot52 — тот же
cMitemObj, что выпадает из убитого). Подбор — правый щелчок по предмету при выделенном лучнике.

Сеанс A — новая Prophecy (menu prophecy province): свой лучник консолью, Vulture Bow (35) и Axe of Nature (15) на земле,
лучник подбирает оба, maninfo; Escape → Realm → сохранение в слот 1 (a-save00.tsg — лучник с двумя предметами).
Сеанс B — то же, затем кнопки предметов панели: слот 1 (топор), слот 0 (лук) — кадры, maninfo; новый лук (mitem) —
подобрать; окно Character Info (c) — щелчок по слоту (снять, не бросить); группа (второй лучник, рамка) — щелчок на месте
кнопки предмета; Escape → Realm → сохранение (b-save00.tsg). Память игры не читается — только ввод, кадры, журнал, сохранения.
Сеанс — по образцу stages/85-char-info/src/oracle85.py (копия, чужой src не импортируем).
"""
import hashlib, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/101-artifact-drop/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/101-artifact-drop/out/manifest-oracle.sha256'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
SAVE_BTN = (120, 13)
SAVE_OK = (364, 330)
PARK = (400, 590)                 # нижняя полоса: вне окна карты
ITEM_BTN = [(687, 396), (757, 396)]  # кнопки предметов 44×39 в (665, 377) и (735, 377) — середины
WIN_SLOT0 = (375, 177)            # слот 0 окна Character Info (этап 85)
S = (420, 410)                    # лучник
I1, I2, I3 = (480, 410), (420, 465), (360, 430)   # лук, топор, второй лук
BOW, AXE = 35, 15                 # Vulture Bow (BA_ATT), Axe of Nature (лучнику не по касте)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '101-artifact-drop' in txt:
            sys.exit('STOP: стоп-файл, выходим')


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
        cmds = ([f'move {at[0]} {at[1]}'] if at else []) + [f'sleep {wait}', f'mark shot {name}', f'shot {name}']
        self.live(*cmds)
        p = self.dir / f'{name}.png'
        if not p.exists():
            log(f'  кадр {name}: нет')
            return
        shutil.copy(p, WORK / f'{name}.png')
        self.notes.write(f'{name}\t{at}\t{note}\n'); self.notes.flush()
        log(f'  кадр {name} {note}')

    def console(self, cmd, at, wait='console\\|'):
        ok = self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 4', 'sleep 0.3',
                       f'type "{cmd}"', 'sleep 0.2', 'key Return', f'wait_log "{wait}" 5', 'sleep 0.3',
                       'keydown Alt_L', 'sleep 0.1', 'key c', 'sleep 0.1', 'keyup Alt_L', 'sleep 0.5')
        log(f'  консоль «{cmd}»: {ok}')
        return ok

    def box(self, a, b):
        self.live(f'move {a[0]} {a[1]}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {(a[0] + b[0]) // 2} {(a[1] + b[1]) // 2}', 'sleep 0.2',
                  f'move {b[0]} {b[1]}', 'sleep 0.3', 'up', 'sleep 1')

    def click(self, at, mark, wait=1.0, button='click'):
        self.live(f'move {at[0]} {at[1]}', 'sleep 0.4', f'mark {mark}', f'{button} {at[0]} {at[1]}', f'sleep {wait}')

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def to_realm_save(self, slot):
        self.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        self.shot('realm', at=None)
        ok = self.live(f'move {SAVE_BTN[0]} {SAVE_BTN[1]}', 'sleep 0.3', f'click {SAVE_BTN[0]} {SAVE_BTN[1]}', 'wait_log "^Saving Game" 5',
                       'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1', f'click {SAVE_OK[0]} {SAVE_OK[1]}',
                       f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1')
        log(f'  сохранено в слот {slot + 1}: {ok}')

    def collect(self, tag):
        for f in ('game.log', 'events.log'):
            if (self.dir / f).exists():
                shutil.copy(self.dir / f, WORK / f'{tag}-{f}')
        p = self.dir / 'save' / 'save00.tsg'
        if p.exists():
            (WORK / 'saves').mkdir(exist_ok=True)
            shutil.copy(p, WORK / 'saves' / f'{tag}-save00.tsg')


def pickup_both(s, tag):
    """Лучник консолью, выделить, лук и топор на земле, подобрать оба правым щелчком."""
    s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 2')
    s.console('man archer 0 1', S, 'created|arrived|console\\|')
    s.box((S[0] - 24, S[1] - 46), (S[0] + 20, S[1] + 12))
    s.shot(f'{tag}01-archer-sel')
    s.console('maninfo', PARK)
    s.console(f'mitem {BOW}', I1)
    s.console(f'mitem {AXE}', I2)
    s.shot(f'{tag}02-items-on-ground')
    s.click(I1, 'pick-bow', wait=6, button='rclick')
    s.shot(f'{tag}03-picked-bow')
    s.console('maninfo', PARK)
    s.click(I2, 'pick-axe', wait=6, button='rclick')
    s.shot(f'{tag}04-picked-axe', note='топор лучнику — «cannot use»? (несёт ненадетым)')
    s.console('maninfo', PARK)


def session_a():
    s = Session('e101-a', ['menu', 'prophecy', 'province'])
    try:
        pickup_both(s, 'A')
        s.to_realm_save(0)
    finally:
        s.quit()
    s.collect('a')


def session_b():
    s = Session('e101-b', ['menu', 'prophecy', 'province'])
    try:
        pickup_both(s, 'B')
        stop_check()
        s.shot('B05-hover-item1', at=ITEM_BTN[1], wait=1.2, note='подсказка кнопки предмета 1')
        s.click(ITEM_BTN[1], 'drop-item1')
        s.shot('B06-dropped-item1', note='кнопка слота 1 (топор)')
        s.console('maninfo', PARK)
        s.click(ITEM_BTN[0], 'drop-item0')
        s.shot('B07-dropped-item0', note='кнопка слота 0 (лук, надет)')
        s.console('maninfo', PARK)
        stop_check()
        # новый лук — подобрать; окно Character Info: щелчок по слоту — снять (не бросить)
        s.console(f'mitem {BOW}', I3)
        s.click(I3, 'pick-bow2', wait=6, button='rclick')
        s.shot('B08-picked-bow2')
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key c', 'sleep 1')
        s.shot('B09-charpanel')
        s.click(WIN_SLOT0, 'win-slot0', wait=0.8)
        s.shot('B10-charpanel-slot0-click', note='снять в окне')
        s.live('key Escape', 'sleep 0.8')
        s.shot('B11-closed', note='предмет ненадетым на панели')
        s.console('maninfo', PARK)
        stop_check()
        # группа: второй лучник рядом, рамка вокруг обоих — панель группы; щелчок на месте кнопки предмета
        s.console('man archer 0 1', (I3[0] + 25, I3[1]), 'created|arrived|console\\|')
        s.box((I3[0] - 50, I3[1] - 55), (I3[0] + 50, I3[1] + 25))
        s.shot('B12-group-sel', note='два лучника')
        s.click(ITEM_BTN[0], 'group-item0')
        s.shot('B13-group-item0-click', note='на месте кнопки предмета — ничего?')
        s.to_realm_save(0)
    finally:
        s.quit()
    s.collect('b')


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    if not (WORK / 'shots.tsv').exists():
        (WORK / 'shots.tsv').write_text('кадр\tкурсор\tчто\n')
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
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/101-artifact-drop/{p.relative_to(WORK.parent)}')
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest}[sys.argv[1]]()
