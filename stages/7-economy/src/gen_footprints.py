#!/usr/bin/env python3
"""След построек на карте и «можно встать» из бинарника theocracy.real → port/src/economy/footprints.gen.ts (кусок Г2).

Запуск: python3 -I stages/7-economy/src/gen_footprints.py  (из корня репозитория; git diff покажет изменения).
Источники (только читаем; общие каталоги основного репозитория):
  - декомпилят этапа 1: ~/workspace/theocracy/work/1-code-map/decomp/theocracy.real/*.c
  - бинарник (.data): ~/workspace/theocracy/work/0-oracle/disc2/linux/theocracy.real
Что откуда (📖):
  - маска следа +0x5c: `*(param_1 + 0x5c) = &DAT_адрес` в <Тип>_InitCommon (cBld_<Тип>.c); байты w·h по строкам
    (строка — h, столбец — w: FUN_081b2c30 пишет флаг 0x40 по маске подряд, столбцы шагом +0x40080 = W+1, строки +0x40088 = W);
  - размеры — третий и четвёртый аргументы FUN_081aff40(&расширенная, &маска, h, w) (cBldReg_<Тип>: расширенная маска
    (w+2)×(h+2) +0x60 — клетки следа 2, соседи 1) и FUN_081b0060(&места выхода, &маска, h, w); сверяются с
    CreateAt (+0xa0 = w, +0xa4 = h);
  - маска поиска леса/воды +0x18c (только Hut и Boathouse: cBld_Hut::vslot5 0x8286d90, cBld_Boathouse::vslot5 0x82802c0),
    (w+2)·(h+2) байт по строкам;
  - DAT_084c9320 — 256 байт «можно встать» по байту [0] клетки (cBuilding::vslot5 0x81b3900, FUN_081b4360).
"""
import json, re, struct
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
DECOMP = MAIN / 'work/1-code-map/decomp/theocracy.real'
BINARY = MAIN / 'work/0-oracle/disc2/linux/theocracy.real'
REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'port/src/economy/footprints.gen.ts'

BUILDING_TYPES = [
    'Farm1', 'Store1', 'RoadStone_N', 'Quarry', 'Goldsmith1', 'Blacksmith', 'Armourer', 'Boathouse', 'Jaguarlair', 'Barrack1',
    'Hosp1', 'Ranch', 'Lamal', 'PyramidA1', 'JadeMine', 'GoldMine', 'Hosp2', 'Hut', 'Mstore', 'School1',
    'Barrackb2', 'Farm2', 'Farm3', 'School2', 'School3', 'Schoolb1', 'Schoolb2', 'Schoolb3', 'Barrackb1', 'Barrackb3',
    'Barracka1', 'Barracka2', 'Store2', 'Store3', 'Pyrama2', 'Pyramb1', 'Pyramb2', 'Hosp3', 'Bossbld', 'Pyramc2',
    'Pyramc1', 'Pyramd2', 'Pyramd1', 'Pyrame1', 'Pyrame2', 'Monsta', 'Scroll', 'Mhut1', 'Mhut2', 'Mhut3',
    'Mhut4', 'Vampire', 'Tent', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Oracle', 'Ring',
]  # = BUILDING_TYPES ядра (порядок прототипов загрузчика)
STANDABLE_VA = 0x84c9320


class Elf:
    def __init__(self, path):
        self.b = path.read_bytes()
        phoff = struct.unpack_from('<I', self.b, 0x1c)[0]
        size, n = struct.unpack_from('<HH', self.b, 0x2a)
        self.segs = []
        for i in range(n):
            t, off, va, _pa, fs, _ms, _fl, _al = struct.unpack_from('<8I', self.b, phoff + i * size)
            if t == 1:
                self.segs.append((va, off, fs))

    def read(self, va, n):
        for s, off, fs in self.segs:
            if s <= va and va + n <= s + fs:
                return self.b[off + va - s: off + va - s + n]
        raise KeyError(hex(va))


def num(s):
    return int(s, 16) if s.startswith('0x') else int(s)


def main():
    elf = Elf(BINARY)
    text = {p.name: p.read_text(errors='replace') for p in DECOMP.rglob('*.c')}
    dims = {}
    for t in text.values():
        for m in re.finditer(r'FUN_081(?:aff40|b0060)\(&_?DAT_[0-9a-f]{8},&_?DAT_([0-9a-f]{8}),(\w+),(\w+)\)', t):
            d = (num(m.group(3)), num(m.group(2)))  # (w, h): аргументы (h, w)
            a = int(m.group(1), 16)
            if dims.setdefault(a, d) != d:
                raise SystemExit(f'разные размеры маски {a:x}: {dims[a]} {d}')
    out = []
    for t, name in enumerate(BUILDING_TYPES):
        cls = 'RoadStone' if name.startswith('RoadStone') else name
        src = text[f'cBld_{cls}.c']
        mk = re.search(r'\(param_1 \+ 0x5c\) = &_?DAT_([0-9a-f]{8})', src)
        if not mk:
            raise SystemExit(f'{name}: нет маски +0x5c')
        ma = int(mk.group(1), 16)
        w, h = dims[ma]
        reg = text.get(f'cBldReg_{name}.c', '')
        cw = re.search(r'\+ 0xa0\) = (\w+);', reg)
        ch = re.search(r'\+ 0xa4\) = (\w+);', reg)
        if cw and ch and (num(cw.group(1)), num(ch.group(1))) != (w, h):
            raise SystemExit(f'{name}: CreateAt {cw.group(1)}×{ch.group(1)} ≠ маска {w}×{h}')
        rec = {'type': t, 'name': name, 'w': w, 'h': h, 'mask': list(elf.read(ma, w * h))}
        near = re.search(r'\(param_1 \+ 0x18c\) = &_?DAT_([0-9a-f]{8})', src)
        if near:
            rec['near'] = list(elf.read(int(near.group(1), 16), (w + 2) * (h + 2)))
        out.append(rec)
    standable = list(elf.read(STANDABLE_VA, 256))
    lines = [
        '// СГЕНЕРИРОВАНО stages/7-economy/src/gen_footprints.py из кода оригинала (декомпилят этапа 1 + .data theocracy.real).',
        '// Не править руками. Что откуда — в docstring скрипта.',
        '',
        'export interface Footprint {',
        '  type: number; name: string;',
        '  /** Столбцов (+0xa0) и строк (+0xa4) следа. */',
        '  w: number; h: number;',
        '  /** Маска следа +0x5c: w·h байт по строкам (строка r, столбец c — [r·w + c]). */',
        '  mask: readonly number[];',
        '  /** Маска поиска леса/воды +0x18c (Hut, Boathouse): (w+2)·(h+2) байт по строкам. */',
        '  near?: readonly number[];',
        '}',
        '',
        '/** По типу постройки (BUILDING_TYPES). */',
        'export const FOOTPRINTS: readonly Footprint[] = [',
    ]
    for r in out:
        lines.append('  ' + json.dumps(r, ensure_ascii=False).replace('"type"', 'type').replace('"name"', 'name')
                     .replace('"w"', 'w').replace('"h"', 'h').replace('"mask"', 'mask').replace('"near"', 'near') + ',')
    lines += [
        '];',
        '',
        '/** Байт [0] клетки (тип и флаги 0x40/0x80) → можно встать (DAT_084c9320). */',
        f'export const STANDABLE: readonly number[] = {json.dumps(standable)};',
        '',
    ]
    OUT.write_text('\n'.join(lines))
    print(f'{OUT.relative_to(REPO)}: {len(out)} типов')


if __name__ == '__main__':
    main()
