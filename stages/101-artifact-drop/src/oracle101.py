#!/usr/bin/env python3
"""Этап 101, замечание 61 («лучники подобрали артефакты после боя и не могут их скинуть»): запись эталона.

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/101-artifact-drop/src/oracle101.py run      # сеанс e101 (~8 мин под блокировкой)
  python3 -I stages/101-artifact-drop/src/oracle101.py manifest                          # → out/manifest-oracle.sha256

Один сеанс новой Prophecy (menu prophecy province), только ввод, кадры, журнал игры и сохранения (память не читается).
Предмет на земле — консолью `mitem <тип>` в точке курсора (тот же cMitemObj prov vslot52, что выпадает из убитого: FUN_080a83b0).
Подбор — правый щелчок по предмету при выделенном человеке. Бросок — щелчок по кнопке предмета панели одного (cVOMagicItemPanel,
кнопки 44×39 в (665, 377) и (735, 377)): Notify 0x80d3030 печатает «Drop item 0/1» в game.log. После каждого шага с изменением
предметов — Escape → Realm → сохранение в свой слот (сохранения — «до» и «после» для сверки порта), обратно — правый щелчок по 25.
Координаты — по кадрам первого (ручного) сеанса e101-x того же сценария; кадры и maninfo сеанса сверяются ниже (check()).

Слоты сохранений (saves/<имя>.tsg):
  0 pre    — лучник 275 подобрал Vulture Bow 35 (надет, ATT 25→65) и Axe of Nature 15 (лучнику не по касте — несёт)
  1 post1  — бросил слот 1 (топор, ненадетый)                       2 post2 — затем слот 0 (лук, надетый, ATT 65→25)
  3 pre3   — подобрал снова оба                                      4 post3 — бросил слот 0 при двух: топор сдвинулся в слот 0
  5 group  — подобрал лук (слот 1), Character Info: щелчок по слоту лука — снят, не брошен; второй лучник, рамка вокруг двух —
             панель группы, щелчки на месте кнопок предметов — ничего (Drop item нет)
  6 post4  — снова один лучник: бросил слот 1 (лук, снятый в окне)
  7 pre5   — мечник подобрал топор (надет: HP +50, ATT +20)          8 post5 — бросил слот 0
"""
import hashlib, os, re, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/101-artifact-drop/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/101-artifact-drop/out/manifest-oracle.sha256'
RID = 'e101'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK, SAVE_BTN, SAVE_OK, HOME_AT = (760, 300), (120, 13), (364, 330), (421, 352)
PARK = (400, 590)                       # нижняя полоса: вне окна карты
ITEM_BTN = [(687, 396), (757, 396)]     # кнопки предметов панели одного — середины
WIN_SLOT = [(375, 177), (497, 177)]     # слоты окна Character Info (этап 85)
BOW, AXE = 35, 15


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '101-artifact-drop' in txt:
            sys.exit('STOP: стоп-файл, выходим')


class Session:
    def __init__(self):
        stop_check()
        self.dir = RUNS / RID
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        (WORK / '_sessions').mkdir(parents=True, exist_ok=True)
        (WORK / 'saves').mkdir(exist_ok=True)
        self.outf = WORK / '_sessions' / f'{RID}.out'
        cmd = [str(ORACLE / 'run'), 'menu', 'prophecy', 'province', '--session', '--id', RID, '--idle', '900', '--timeout', '5000']
        env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '10800'))
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT, env=env)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 11000:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        log(f'сеанс {RID}')
        self.notes = (WORK / 'shots.tsv').open('w')
        self.notes.write('кадр\tчто\n')

    def live(self, *cmds):
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        if r.returncode != 0:
            log('  ошибка ввода:', r.stdout[-500:], r.stderr[-500:])
        return r.returncode == 0

    def shot(self, name, note='', at=PARK, wait=0.8):
        self.live(*([f'move {at[0]} {at[1]}'] if at else []), f'sleep {wait}', f'mark shot {name}', f'shot {name}')
        p = self.dir / f'{name}.png'
        if p.exists():
            shutil.copy(p, WORK / f'{name}.png')
            self.notes.write(f'{name}\t{note}\n'); self.notes.flush()
        log(f'  кадр {name} {note}' if p.exists() else f'  кадр {name}: нет')

    def console(self, cmd, at=PARK):
        return self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 4', 'sleep 0.3',
                         f'type "{cmd}"', 'sleep 0.2', 'key Return', 'wait_log "console\\|" 5', 'sleep 0.3',
                         'keydown Alt_L', 'sleep 0.1', 'key c', 'sleep 0.1', 'keyup Alt_L', 'sleep 0.5')

    def box(self, a, b):
        self.live(f'move {a[0]} {a[1]}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {(a[0] + b[0]) // 2} {(a[1] + b[1]) // 2}', 'sleep 0.2',
                  f'move {b[0]} {b[1]}', 'sleep 0.3', 'up', 'sleep 1')

    def click(self, at, mark, wait=1.0, button='click'):
        self.live(f'move {at[0]} {at[1]}', 'sleep 0.4', f'mark {mark}', f'{button} {at[0]} {at[1]}', f'sleep {wait}')

    def save(self, slot, name):
        self.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5',
                  f'move {SAVE_BTN[0]} {SAVE_BTN[1]}', 'sleep 0.3', f'click {SAVE_BTN[0]} {SAVE_BTN[1]}', 'wait_log "^Saving Game" 5',
                  'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1', f'click {SAVE_OK[0]} {SAVE_OK[1]}',
                  f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1')
        src = GAME_SAVE / f'save{slot:02d}.tsg'   # сеанс жив — сохранение берём из chroot сразу
        shutil.copy(src, WORK / 'saves' / f'{name}.tsg')
        log(f'  сохранено {name} (слот {slot + 1})')

    def home(self):
        self.live(f'move {HOME_AT[0]} {HOME_AT[1]}', 'sleep 0.3', f'rclick {HOME_AT[0]} {HOME_AT[1]}',
                  'wait_log "Shell Changed to Province Shell" 30', 'sleep 2')

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        for f in ('game.log', 'events.log'):
            if (self.dir / f).exists():
                shutil.copy(self.dir / f, WORK / f)


def session():
    s = Session()
    try:
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 2')
        # (а) лучник подбирает лук и топор
        s.console('man archer 0 1', (420, 410))
        s.box((396, 364), (440, 422))
        s.console('maninfo')
        s.shot('A01-archer-sel', 'лучник 275 выделен: панель одного, рамок предметов нет')
        s.console(f'mitem {BOW}', (480, 410))
        s.console(f'mitem {AXE}', (420, 465))
        s.shot('A02-items-on-ground', 'лук и топор на земле')
        s.click((465, 389), 'pick-bow', wait=6, button='rclick')
        s.console('maninfo')
        s.shot('A03-picked-bow', 'лук надет: ATT 65, кнопка предмета 0')
        s.click((402, 451), 'pick-axe', wait=6, button='rclick')
        s.console('maninfo')
        s.shot('A04-picked-axe', 'топор — слот 1 (лучнику не по касте: ATT тот же)')
        s.save(0, 'pre')
        stop_check()
        # (б) кнопки предметов панели одного: слот 1 (топор, ненадетый), затем слот 0 (лук, надетый)
        s.home()
        s.box((380, 372), (424, 432))
        s.shot('B01-sel', 'лучник выделен после входа')
        s.live(f'move {ITEM_BTN[1][0]} {ITEM_BTN[1][1]}', 'sleep 1.2')
        s.shot('B02-hover-item1', 'наведение на кнопку предмета 1', at=None)
        s.click(ITEM_BTN[1], 'drop-item1')
        s.console('maninfo')
        s.shot('B03-dropped-item1', 'Drop item 1: топор рядом, на панели только лук')
        s.save(1, 'post1')
        s.home()
        s.box((380, 372), (424, 432))
        s.click(ITEM_BTN[0], 'drop-item0')
        s.console('maninfo')
        s.shot('B04-dropped-item0', 'Drop item 0: лук рядом, ATT 25, рамок нет')
        s.save(2, 'post2')
        stop_check()
        # (б) слот 0 при двух — второй сдвигается; брошенное снова подбирается
        s.home()
        s.box((395, 375), (420, 428))
        s.click((385, 438), 'pick-bow-again', wait=5, button='rclick')
        s.click((384, 417), 'pick-axe-again', wait=5, button='rclick')
        s.console('maninfo')
        s.shot('B05-picked-again', 'брошенные лук и топор снова подобраны')
        s.save(3, 'pre3')
        s.home()
        s.box((380, 372), (424, 432))
        s.click(ITEM_BTN[0], 'drop-item0-of-two')
        s.console('maninfo')
        s.shot('B06-dropped-item0-of-two', 'Drop item 0: лук брошен, топор сдвинулся в слот 0')
        s.save(4, 'post3')
        stop_check()
        # (г) окно Character Info: щелчок по слоту — снять, не бросить
        s.home()
        s.box((395, 375), (420, 428))
        s.click((384, 417), 'pick-bow-3', wait=5, button='rclick')
        s.shot('C01-two-items', 'топор (слот 0), лук (слот 1, надет)')
        s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key c', 'sleep 1')
        s.shot('C02-charpanel', 'окно Character Info')
        s.click(WIN_SLOT[1], 'win-slot1', wait=0.8)
        s.shot('C03-charpanel-slot1', 'щелчок по слоту лука: снят (ATT 25), в слоте остался')
        s.live('key Escape', 'sleep 0.8')
        s.console('maninfo')
        s.shot('C04-closed', 'окно закрыто: оба предмета у лучника, оба не надеты')
        # (в) группа: панели предметов нет — бросить нельзя
        s.console('man archer 0 1', (450, 440))
        s.box((370, 370), (470, 450))
        s.shot('D01-group-sel', 'два лучника: панель группы, кнопок предметов нет')
        s.click(ITEM_BTN[0], 'group-item0')
        s.click(ITEM_BTN[1], 'group-item1')
        s.shot('D02-group-clicks', 'щелчки на месте кнопок предметов: ничего')
        s.save(5, 'group')
        stop_check()
        s.home()
        s.box((385, 372), (416, 432))
        s.click(ITEM_BTN[1], 'drop-item1-unworn')
        s.console('maninfo')
        s.shot('D03-dropped-unworn', 'один лучник: Drop item 1 — снятый в окне лук брошен')
        s.save(6, 'post4')
        stop_check()
        # (а) для сравнения — мечник: топор ему по касте (надет)
        s.home()
        s.console('man swordsman 0 1', (300, 460))
        s.console(f'mitem {AXE}', (360, 470))
        s.box((270, 385), (312, 442))
        s.console('maninfo')
        s.click((340, 451), 'sw-pick-axe', wait=6, button='rclick')
        s.console('maninfo')
        s.shot('E01-sw-picked-axe', 'мечник 298: топор надет, HP 170, ATT 60')
        s.save(7, 'pre5')
        s.home()
        s.box((284, 395), (326, 452))
        s.click(ITEM_BTN[0], 'sw-drop-item0')
        s.console('maninfo')
        s.shot('E02-sw-dropped', 'Drop item 0: HP 120, ATT 40')
        s.save(8, 'post5')
    finally:
        s.quit()


def check():
    """Журнал сеанса: броски — ровно 5 (группа — ни одного), ATT по maninfo."""
    g = (WORK / 'game.log').read_text(errors='replace')
    drops = re.findall(r'^Drop item (\d)', g, re.M)
    att = re.findall(r'Index : (\d+).*?ATT: (\d+)/', g, re.S)
    log('броски:', drops, '\nmaninfo (номер, ATT):', att)
    ok = drops == ['1', '0', '0', '1', '0'] and all((WORK / 'saves' / f'{n}.tsg').exists()
                                                    for n in ('pre', 'post1', 'post2', 'pre3', 'post3', 'group', 'post4', 'pre5', 'post5'))
    log('PASS' if ok else 'FAIL')
    return ok


def run():
    WORK.mkdir(parents=True, exist_ok=True)
    session()
    sys.exit(0 if check() else 1)


def manifest():
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and '_sessions' not in p.parts:
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/101-artifact-drop/{p.relative_to(WORK.parent)}')
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'manifest': manifest, 'check': lambda: sys.exit(0 if check() else 1)}[sys.argv[1]]()
