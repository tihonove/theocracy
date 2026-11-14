#!/usr/bin/env python3
"""Строй (mechanics.md §5) из бинарника → port/src/combat/formation.gen.ts.

Запуск: python3 -I stages/8-combat/src/gen_formation.py  (из корня репозитория; нужен бинарник этапа 0).
Откуда (📖, этап 8, кусок Д2):
  • шаблоны строя — 6 таблиц 11×11 short в .data 0x84c9780 + 0x100·k (k = 0…5; указатели PTR_DAT_084c9d74[k], собирает
    FUN_081a6730): в клетке — номер места (1, 2, …), −1 — командир, 0 — места нет; строка таблицы = x сетки, столбец = y;
"""
import os, struct

B = '/home/vscode/workspace/theocracy/work/0-oracle/disc2/linux/theocracy.real'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
d = open(B, 'rb').read()

# ELF32: заголовки программы — отображение VA → смещение файла
e_phoff, = struct.unpack_from('<I', d, 0x1c)
e_phentsize, e_phnum = struct.unpack_from('<HH', d, 0x2a)
segs = []
for i in range(e_phnum):
    p_type, p_offset, p_vaddr, _, p_filesz, _, _, _ = struct.unpack_from('<8I', d, e_phoff + i * e_phentsize)
    if p_type == 1:
        segs.append((p_vaddr, p_offset, p_filesz))


def off(va):
    for v, o, n in segs:
        if v <= va < v + n:
            return va - v + o
    raise ValueError(hex(va))


def u32(va): return struct.unpack_from('<I', d, off(va))[0]
def s16(va): return struct.unpack_from('<h', d, off(va))[0]


TEMPLATES = [[s16(0x84c9780 + 0x100 * k + 2 * i) for i in range(121)] for k in range(6)]
lines = [
    '// СГЕНЕРИРОВАНО stages/8-combat/src/gen_formation.py из бинарника theocracy.real. Не править руками.',
    '',
    '/** Шаблоны строя (.data 0x84c9780 + 0x100·k, k = 0…5): 11×11, индекс = строка·11 + столбец, строка — x сетки, столбец — y;',
    ' *  n > 0 — номер места, −1 — командир, 0 — места нет 📖. */',
    'export const FORMATION_TEMPLATES: readonly (readonly number[])[] = [',
]
for t in TEMPLATES:
    lines.append('  [' + ', '.join(str(v) for v in t) + '],')
lines += ['];', '']
open(os.path.join(ROOT, 'port/src/combat/formation.gen.ts'), 'w').write('\n'.join(lines))
print('ok', [max(t) for t in TEMPLATES])
