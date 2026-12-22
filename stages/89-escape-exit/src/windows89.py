#!/usr/bin/env python3
"""Этап 89, часть 2: запись эталона — клавиши остальных окон (где код неоднозначен). Сеанс и формат — oracle89.py.

  ORACLE_LOCK_TIMEOUT=7200 python3 -I stages/89-escape-exit/src/windows89.py [name] [dip] [info] [pinfo] [hold]
  python3 -I stages/89-escape-exit/src/oracle89.py manifest      # манифест общий (все наборы frames/)

  name  — Save → слот → окно имени: Escape, затем Cancel; снова окно: Escape, Return (сохранение); Escape в списке слотов.
  dip   — Diplomacy с SureBox / JewelBox / ответом (cDipTextBox) поверх: Escape, Return, d.
  info  — Province Info из Realm с открытым поверх Storage Limit (кнопка Limit): Escape, Return, i, p; перед клавишей ▲
          первой строки — видно, записан ли лимит (окно открывается снова); в конце — сохранение.
  pinfo — то же в провинции; ещё окно паузы: Escape, Return.
  hold  — удержание клавиши (keydown … keyup, 2,5 с): буква в строке имени — сколько повторов пришло; Escape при Settings.
Все наборы — из oracle/s3-built@X (каталог этапа 5).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import oracle89 as o  # noqa: E402

# точки экрана — stages/14-panels/src/frames_realm.py
S3 = o.MAIN / 'work/5-core/saves/s3-built/X.tsg'
SAVE, SETTINGS, INFO, DIPLO = (120, 13), (145, 13), (185, 13), (237, 13)
OWN, INFO_LIMIT = (421, 352), (520, 14)
SLOT = (400, o.SLOT_Y[2])
NAME_CANCEL = (430, 330)
DIP = (0xa4, 0x77)
SWITCH = (DIP[0] + 0x76 + 13, DIP[1] + 0x38 + 12)
WAR, ALLY = (DIP[0] + 178, DIP[1] + 299), (DIP[0] + 178, DIP[1] + 279)
STO_UP = (244 + 0xab + 0x31 + 5, 119 + 99 + 4)


def name(s):
    s.click(SAVE)
    s.click(SLOT)
    s.shot('name')
    s.key('Escape', 'name-escape')
    s.click(NAME_CANCEL)
    s.shot('name-cancel')
    s.click(SLOT)
    s.key('Escape', 'name2-escape')
    s.key('Return', 'name2-return')        # Return — сохранить
    s.live('sleep 3')
    s.shot('saved')
    s.click(SAVE)
    s.shot('list')
    s.key('Return', 'list-return')
    s.key('Escape', 'list-escape')


def dip(s):
    def sel():
        s.click(DIPLO)
        s.click(SWITCH)
    sel()
    s.shot('dip')
    s.key('Return', 'dip-return')
    s.click(WAR)
    s.shot('sure')
    s.key('Escape', 'sure-escape')
    s.click(WAR)
    s.key('d', 'sure-d')
    sel()
    s.click(ALLY)
    s.shot('jewel')
    s.key('Escape', 'jewel-escape')
    s.click(ALLY)
    s.key('d', 'jewel-d')
    sel()
    s.click(WAR)
    s.key('Return', 'answer')              # Yes → ответ cDipTextBox
    s.key('Escape', 'answer-escape')
    s.key('Return', 'answer-return')
    s.key('Escape', 'dip-escape')


def storage_keys(s, opn):
    """opn — открыть Province Info; для каждой клавиши: Limit, ▲, клавиша, кадр; затем Escape до чистого экрана."""
    for k in ('Escape', 'Return', 'i', 'p'):
        opn()
        s.click(INFO_LIMIT)
        s.shot(f'sto-{k}-0')               # лимит, записанный прошлой клавишей
        s.click(STO_UP)
        s.shot(f'sto-{k}-1')
        s.key(k, f'sto-{k}-2')
    s.key('i', 'info-i')                   # после p осталось Province Info


def info(s):
    def opn():
        s.click(INFO)
        s.click(OWN, pause=1.5)
    storage_keys(s, opn)
    s.save(1, 'info.tsg')


def pinfo(s):
    s.click(OWN, right=True, pause=1)
    s.live('wait_log "Shell Changed to Province Shell" 30', 'sleep 2')
    s.shot('province')

    def opn():
        s.live(f'move {o.P[0]} {o.P[1]}', 'sleep 0.3', 'key i', 'sleep 1.5')
    storage_keys(s, opn)
    s.key('BackSpace', 'pause')
    s.key('Escape', 'pause-escape')
    s.key('Return', 'pause-return')


def hold(s):
    def held(k, shot, sec=2.5):
        s.live(f'move {o.P[0]} {o.P[1]}', 'sleep 0.3', f'keydown {k}', f'sleep {sec}', f'keyup {k}', 'sleep 1')
        s.shot(shot)
    s.click(SAVE)
    s.click(SLOT)
    s.shot('name')
    held('a', 'name-hold-a')
    s.click(NAME_CANCEL)
    s.key('Escape', 'realm-again')
    for i in range(4):                     # чётность числа повторов случайна — несколько проб
        s.click(SETTINGS)
        s.shot(f'settings-{i}')
        held('Escape', f'settings-hold-{i}', 2.5 + 0.07 * i)
        s.click((432, 331))                # No окна выхода (если открыто)


o.SETS.clear()
o.SETS.update({n: (S3, f) for n, f in (('name', name), ('dip', dip), ('info', info), ('pinfo', pinfo), ('hold', hold))})

if __name__ == '__main__':
    for n in sys.argv[1:] or list(o.SETS):
        o.shoot(n)
