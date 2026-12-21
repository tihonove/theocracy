#!/usr/bin/env python3
"""Подписать ключи english.sdb в псевдокоде миссий (вспомогательное для out/formulas.md).

cLocaleEntry (0x18 байт): ключ — в конструкторе `cLocaleEntry::cLocaleEntry(&DAT_X,"key")`; текст — указатель +0x10,
флаг «имя файла» — +0x14. Скрипт собирает карту адрес → ключ по всему псевдокоду и печатает файл, дописывая к строкам
с DAT_Y комментарий `/* key[+off] */`, если Y попадает в запись.

    python3 -I annotate.py <каталог readable/theocracy.real> <файл.c> [...]
"""
import re
import sys
from pathlib import Path

ENTRY = 0x18


def locale_map(root: Path) -> dict[int, str]:
    pat = re.compile(r'cLocaleEntry::cLocaleEntry\(&DAT_([0-9a-f]+),"([^"]*)"')
    out: dict[int, str] = {}
    for f in root.rglob('*.c'):
        for m in pat.finditer(f.read_text(errors='replace')):
            out[int(m.group(1), 16)] = m.group(2)
    return out


def main() -> None:
    root = Path(sys.argv[1])
    entries = locale_map(root)
    starts = sorted(entries)
    import bisect
    def name(a: int) -> str | None:
        i = bisect.bisect_right(starts, a) - 1
        if i < 0:
            return None
        base = starts[i]
        off = a - base
        if off >= ENTRY:
            return None
        return entries[base] + ('' if off == 0 else f'+{off:#x}')
    for fn in sys.argv[2:]:
        for line in Path(fn).read_text(errors='replace').splitlines():
            keys = []
            for m in re.finditer(r'DAT_([0-9a-f]{8})', line):
                n = name(int(m.group(1), 16))
                if n and n not in keys:
                    keys.append(n)
            print(line + (f'   /* {", ".join(keys)} */' if keys else ''))


if __name__ == '__main__':
    main()
