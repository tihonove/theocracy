#!/usr/bin/env python3
"""Таблицы анимаций карты из кода и данных оригинала → port/src/view/province/anim-tables.gen.ts (этап 25, out/anim.md).

  python3 -I stages/25-animations/src/gen_anim_tables.py [--check]

Источники (только чтение):
  theocracy.real (Linux 1.0, не PIE): .data DAT_084c76c2 (вода включена, консоль «water on/off» — cProvinceShell 0x81eed90),
    DAT_084c76c3[16] — шаг воды по счётчику кадров cMap+0x10 & 0xf (FUN_08075f40 0x8075f40);
  install/data/campaign/map/realm/*.anim — какие спрайты data/mapanim/ нужны карте (формат — этап 2, mapanim.ts).
"""
import struct, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
BIN = MAIN / 'raw/installers/linux/theocracy.real'
ANIMS = MAIN / 'install/data/campaign/map/realm'
OUT = REPO / 'port/src/view/province/anim-tables.gen.ts'


def segs(f):
    ph, n = struct.unpack_from('<I', f, 0x1c)[0], struct.unpack_from('<H', f, 0x2c)[0]
    out = []
    for i in range(n):
        t, off, va, _pa, fs, ms, _fl, _al = struct.unpack_from('<8I', f, ph + i * 32)
        if t == 1:
            out.append((va, off, fs, ms))
    return out


def rd(f, a, k):
    for va, off, fs, ms in segs(f):
        if va <= a < va + ms:
            return f[off + a - va:off + a - va + k]
    raise KeyError(hex(a))


def anim_paths(p):
    b = p.read_bytes()
    n = struct.unpack_from('<I', b, 4)[0]
    pos, out = 8, []
    for _ in range(n):
        ln = struct.unpack_from('<I', b, pos + 4)[0]
        out.append(b[pos + 8:pos + 8 + ln - 1].decode('latin1'))
        pos += 8 + ln + 8 + 1 + 1 + 4
    assert pos == len(b), p
    return out


def main():
    f = BIN.read_bytes()
    on = rd(f, 0x84c76c2, 1)[0]
    step = list(rd(f, 0x84c76c3, 16))
    maps = {}
    for p in sorted(ANIMS.glob('*.anim')):
        maps[f'data/campaign/map/realm/{p.name}'] = sorted(set(anim_paths(p)))
    lines = [
        '// СГЕНЕРИРОВАНО stages/25-animations/src/gen_anim_tables.py из кода и данных оригинала (out/anim.md). Не править руками.',
        '',
        '/** DAT_084c76c2: вода анимирована (1; консоль провинции «water off» — 0, cProvinceShell 0x81eed90). */',
        f'export const WATER_ON = {on};',
        '/** DAT_084c76c3[16]: шаг воды по счётчику cMap+0x10 & 0xf (FUN_08075f40): 0 — тайл как есть, k — сдвиг tablejo{k+1}. */',
        f'export const WATER_STEP: readonly number[] = {step};',
        '/** Спрайты анимаций карты по файлу .anim (все записи, в т. ч. удаляемые загрузчиком 0x814e3d0 — их число кадров не нужно). */',
        'export const MAP_ANIM_SPRITES: Readonly<Record<string, readonly string[]>> = {',
        *[f'  {k!r}: {v!r},'.replace("'", '"') for k, v in maps.items()],
        '};',
        '',
    ]
    text = '\n'.join(lines)
    if '--check' in sys.argv:
        ok = OUT.exists() and OUT.read_text() == text
        print('PASS' if ok else 'FAIL: anim-tables.gen.ts устарел')
        sys.exit(0 if ok else 1)
    OUT.write_text(text)
    print(OUT, len(maps), 'карт')


if __name__ == '__main__':
    main()
