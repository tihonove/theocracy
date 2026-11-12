#!/usr/bin/env python3
"""Этап 3, часть D: цена заклинаний (A1) и спрайт SPR\\0 на кадре (C2) — в эталоне.

  python3 src/d-check.py            — свежий прогон эталона (~1.5 мин): menu prophecy province src/d-scen/d-spell.txt
  python3 src/d-check.py --reuse    — последний прогон work/0-oracle/runs/d-spell-*
  python3 src/d-check.py --run DIR  — указанный прогон

Что сверяется (последняя строка PASS/FAIL):
 1. Цена из описания (1-code-map/out/game/magic.md, таблица «Все заклинания»: Nature2 20, Nature1 5, Moon2 25):
    а) мана в сохранении: блок маны племени игрока в .tsg — u32 5 и 5 × (u8, u32) с 0x84 (порядок Sun, Moon, Stars, Nature, Soul;
       найден в этом этапе: значения mannaking видны там побайтно) — Nature = 1444 − 20 − 5, Moon = 1555 − 25;
    б) опыт жреца после каждого заклинания (maninfo XP) = ⌊33·цена/100⌋ нарастающим итогом (magic.md: MANA_TO_EXPERIENCE_PERCENT=33,
       FUN_08157ce0) — разделяет заклинания по одному.
 2. SPR\\0: data/spell/nature1.sp0 (Winged Eye) на кадрах n1-* — найден поиском на 100 % (src/d-spr.ts, палитра spell/nature1.raw).
 3. Справочно (не в PASS): Ring of Love — data/spell/nature2.sp0, насыщающее сложение с фоном n2-0 (LFB16_PutBitmap8C1_Add),
    доля совпавших пикселей на устойчивом фоне; ответ myspell.
"""
import glob
import os
import re
import struct
import subprocess
import sys
import time

H = os.path.dirname(os.path.realpath(__file__))
STAGE = os.path.dirname(H)
O = os.path.join(STAGE, '..', '0-oracle', 'out')
MAIN = os.path.expanduser('~/workspace/theocracy')
RUNS = os.path.join(MAIN, 'work/0-oracle/runs')
STOP = os.path.join(MAIN, 'sprints/STOP')
MAGIC = os.path.join(STAGE, '..', '1-code-map', 'out', 'game', 'magic.md')
SPHERES = ['sun', 'moon', 'stars', 'nature', 'soul']
import importlib.util as _iu  # noqa: E402
_rs = _iu.spec_from_file_location('oracle_retry', os.path.join(H, 'oracle_retry.py'))
R = _iu.module_from_spec(_rs); _rs.loader.exec_module(R)


def cost_from_magic(cls):
    for line in open(MAGIC, encoding='utf-8'):
        m = re.match(r'\|\s*`%s`\s*\|[^|]*\|[^|]*\|\s*(\d+)\s*\|' % re.escape(cls), line)
        if m:
            return int(m.group(1))
    raise SystemExit('нет %s в magic.md' % cls)


def save_mana(path):
    d = open(path, 'rb').read()
    n = struct.unpack_from('<I', d, 0x84)[0]
    if n != 5:
        return None
    return [struct.unpack_from('<I', d, 0x89 + 5 * i)[0] for i in range(5)]


def main():
    a = sys.argv[1:]
    if '--run' in a:
        run = a[a.index('--run') + 1]
    elif '--reuse' in a:
        run, _ = R.latest_ok('d-spell')   # последний УСПЕШНЫЙ прогон (ok=true)
        if not run:
            print('нет успешного прогона d-spell-*'); print('FAIL'); return 1
    else:
        if os.path.exists(STOP):
            print('STOP-файл'); print('FAIL'); return 1
        rid = 'd-spell-' + time.strftime('%m%d%H%M%S')
        # повтор при сбое управления (src/oracle_retry.py); содержательный сбой сценария (нет «XP:» и т. п.) не повторяется
        run, res = R.run(['menu', 'prophecy', 'province', os.path.join(H, 'd-scen', 'd-spell.txt')], rid)
        if not res.get('ok'):
            print('прогон не прошёл:', run, res.get('error')); print('FAIL'); return 1
    print('Прогон:', run)
    fails = []
    log = open(os.path.join(run, 'game.log'), encoding='latin-1').read()

    c_n2, c_n1, c_m2 = cost_from_magic('cSpell_Nature2'), cost_from_magic('cSpell_Nature1'), cost_from_magic('cSpell_Moon2')
    print('Цена по magic.md: Nature2 %d, Nature1 %d, Moon2 %d' % (c_n2, c_n1, c_m2))

    # 1б. опыт
    xps = [int(x) for x in re.findall(r'^console\| XP: (\d+)', log, re.M)]
    exp = [33 * c_n2 // 100, 33 * c_n2 // 100 + 33 * c_n1 // 100, 33 * c_m2 // 100]
    print('maninfo XP после Nature2, Nature1 (тот же жрец), Moon2 (новый жрец): %s; ожидание ⌊33·цена/100⌋ нарастающим: %s' % (xps, exp))
    if xps != exp:
        fails.append('опыт жрецов')

    # 1а. мана в сохранении
    sp = os.path.join(run, 'save', 'save00.tsg')
    mana = save_mana(sp) if os.path.exists(sp) else None
    exp_mana = [0, 1555 - c_m2, 0, 1444 - c_n2 - c_n1, 0]
    print('мана в сохранении (Sun, Moon, Stars, Nature, Soul): %s; ожидание: %s' % (mana, exp_mana))
    if mana != exp_mana:
        fails.append('мана в сохранении')

    # справочно: myspell
    ms = re.findall(r'^console\| (My Spell Dump:|Spell:.*|End :\))', log, re.M)
    print('myspell:', ' / '.join(ms))

    # 2. SPR\0 nature1 на кадрах
    n1 = sorted(glob.glob(os.path.join(run, 'n1-[0-9]*.png')))
    r = subprocess.run(['node', os.path.join(H, 'd-spr.ts'), 'data/spell/nature1.sp0', ','.join(n1), '--min', '0.9',
                        '--box', '0,30,640,570', '--pal', 'spell/nature1.raw'],
                       capture_output=True, text=True, cwd=STAGE)
    print(r.stdout.rstrip())
    full = len(re.findall(r'← 100 %', r.stdout))
    print('nature1.sp0 (SPR\\0): кадров эталона с совпадением 100 %%: %d из %d' % (full, len(n1)))
    if r.returncode != 0 or full == 0:
        fails.append('SPR\\0 nature1 на кадре')

    # 3. справочно: nature2, сложение
    n2 = [os.path.join(run, 'n2-%d.png' % i) for i in range(1, 11)]
    r = subprocess.run(['node', os.path.join(H, 'd-spr.ts'), 'data/spell/nature2.sp0', ','.join(n2), '--bg', os.path.join(run, 'n2-0.png'),
                        '--box', '270,250,440,350', '--min', '0.8', '--pal', 'spell/nature2.raw', '--top', '--mincmp', '300'],
                       capture_output=True, text=True, cwd=STAGE)
    print('справочно, nature2.sp0 (сложение с фоном n2-0):')
    print(r.stdout.rstrip())

    print('ИТОГ:', 'всё сошлось' if not fails else 'не сошлось: ' + ', '.join(fails))
    print('PASS' if not fails else 'FAIL')
    return 0 if not fails else 1


if __name__ == '__main__':
    sys.exit(main())
