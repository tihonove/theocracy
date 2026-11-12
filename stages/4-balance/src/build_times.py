#!/usr/bin/env python3
"""Столбцы «8 рабов, сут.» и «1 строитель, сут.» таблицы цен в out/balance/construction.md — из balance/params.tsv.

Формула — как «Finish in» на панели (`Building_FinishInDays` 0x81b6ad0, ✅ verified.md):
  T_r = ⌊BUILDINTIME_*_r · 6 / n⌋ тиков на единицу ресурса r, сутки = Σ_r ⌊T_r · cost_r / 144⌋.
Проверяет, что Д/К/Др в таблице равны *_WOOD/_STONE/_JEWEL из params.tsv, и переписывает два последних столбца.
Скобки у зданий с драгоценностями сохраняются (одни рабы такое не построят). Запуск: python3 src/build_times.py
"""
import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUT, read_tsv

# тип → префикс ключей [Buildings]
PREFIX = {0: 'FARM1', 1: 'STORE1', 4: 'GOLDSMITH', 5: 'BLACKSMITH', 6: 'H_ARMOURER', 7: 'BOATHOUSE', 8: 'JLAIR',
          9: 'BARRACKA1', 10: 'HOSPITAL1', 11: 'RANCH', 12: 'LLAIR', 13: 'PYRAMIDA1', 16: 'HOSPITAL2', 17: 'HUT',
          18: 'MSTORE', 19: 'SCHOOLA1', 20: 'BARRACKB2', 21: 'FARM2', 22: 'FARM3', 23: 'SCHOOLA2', 24: 'SCHOOLA3',
          25: 'SCHOOLB1', 26: 'SCHOOLB2', 27: 'SCHOOLB3', 28: 'BARRACKB1', 29: 'BARRACKB3', 30: 'BARRACKA3',
          31: 'BARRACKA2', 32: 'STORE2', 33: 'STORE3', 34: 'PYRAMIDA2', 35: 'PYRAMIDB1', 36: 'PYRAMIDB2',
          37: 'HOSPITAL3', 38: 'PALACE', 39: 'PYRAMIDC2', 40: 'PYRAMIDC1', 41: 'PYRAMIDD2', 42: 'PYRAMIDD1',
          43: 'PYRAMIDE1', 44: 'PYRAMIDE2'}
RES = ('WOOD', 'STONE', 'JEWEL')
TICKS_PER_HOUR, TICKS_PER_DAY = 6, 144


def main():
    val = {r['key']: int(float(r['effective'])) for r in read_tsv(os.path.join(OUT, 'balance', 'params.tsv'))}
    def days(kind, n, cost):
        s = 0
        for res, c in zip(RES, cost):
            t = val[f'BUILDINTIME_{kind}_{res}'] * TICKS_PER_HOUR // n
            s += t * c // TICKS_PER_DAY
        return s
    path = os.path.join(OUT, 'balance', 'construction.md')
    lines = open(path, encoding='utf-8').read().split('\n')
    done, bad = 0, 0
    for i, l in enumerate(lines):
        m = re.match(r'\| (\d+) \|', l)
        if not m or int(m.group(1)) not in PREFIX:
            continue
        cells = l.split('|')[1:-1]
        p = PREFIX[int(m.group(1))]
        cost = [val.get(f'{p}_{r}', 0) for r in RES]
        shown = [0 if c.strip() == '—' else int(c) for c in cells[2:5]]
        if shown != cost:
            print(f'тип {m.group(1)}: в таблице {shown}, в params.tsv {cost}', file=sys.stderr)
            bad += 1
            continue
        s, b = days('SLAVE', 8, cost), days('BUILDER', 1, cost)
        mark = ' ✅' if '✅' in cells[7] else ''
        cells[7] = f' ({s}) ' if cost[2] else f' {s}{mark} '
        cells[8] = f' {b} '
        lines[i] = '|' + '|'.join(cells) + '|'
        done += 1
    open(path, 'w', encoding='utf-8').write('\n'.join(lines))
    print(f'строк пересчитано {done}, расхождений цен {bad}')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
