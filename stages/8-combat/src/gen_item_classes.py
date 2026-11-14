#!/usr/bin/env python3
"""Классы магических предметов и маски «что может носить» каста → port/src/combat/itemclass.gen.ts.

Запуск: python3 -I stages/8-combat/src/gen_item_classes.py  (из корня репозитория; нужен псевдокод этапа 4).
Откуда (📖, этап 8, кусок Д2): конструктор cMI_<имя> пишет +4 — класс предмета (бит), +8 — тип 1…50; cMan_<класс>::vslot7
(vptr +0x24) возвращает маску классов, которые человек может надеть (FUN_080a81f0: (маска & класс) = 0 — «нельзя»);
касты — по комментариям port/src/core/castes.gen.ts («// <каста> cMan_<имя>»).
"""
import glob, os, re

RD = '/home/vscode/workspace/theocracy/work/4-balance/readable/theocracy.real'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))

bodies = {}
for f in glob.glob(RD + '/*.c') + glob.glob(RD + '/_other/*.c'):
    t = open(f, errors='replace').read()
    for m in re.finditer(r'// @ ([0-9a-f]{8})[^\n]*\n(.*?)(?=\n// ====|\Z)', t, re.S):
        bodies[int(m.group(1), 16)] = m.group(2)

cls = {}
for f in glob.glob(RD + '/cMI_*.c'):
    t = open(f, errors='replace').read()
    m = re.search(r'\*\(undefined4 \*\)\(this \+ 4\) = (0x[0-9a-f]+|\d+);\s*\n\s*\*\(undefined2 \*\)\(this \+ 8\) = (0x[0-9a-f]+|\d+);', t)
    if m:
        cls[int(m.group(2), 0)] = int(m.group(1), 0)

castes = {}
for line in open(os.path.join(ROOT, 'port/src/core/castes.gen.ts')):
    m = re.search(r'// (\d+) (cMan_\w+|cMitemObj)', line)
    if m:
        castes[int(m.group(1))] = m.group(2)

masks = []
for c in range(42):
    name = castes.get(c)
    if not name:
        masks.append(0)
        continue
    hdr = open(f'{RD}/{name}.c', errors='replace').read(4000)
    m = re.search(r'\[ 7\] \+0x24  ([0-9a-f]{8})', hdr)
    body = bodies.get(int(m.group(1), 16), '') if m else ''
    r = re.search(r'return (0x[0-9a-f]+|\d+);', body)
    masks.append(int(r.group(1), 0) if r else 0)

out = ['// СГЕНЕРИРОВАНО stages/8-combat/src/gen_item_classes.py из псевдокода theocracy.real. Не править руками.', '',
       '/** Класс магического предмета (cMI_<имя> ctor: +4) по типу 1…50 (0 — нет) 📖. */',
       'export const ITEM_CLASS: readonly number[] = [' + ', '.join(str(cls.get(i, 0)) for i in range(51)) + '];', '',
       '/** Маска классов предметов, которые может надеть каста (cMan_<класс>::vslot7, vptr +0x24) 📖. */',
       'export const ITEM_MASK: readonly number[] = [' + ', '.join(str(x) for x in masks) + '];', '']
open(os.path.join(ROOT, 'port/src/combat/itemclass.gen.ts'), 'w').write('\n'.join(out))
print(len(cls), cls, masks)
