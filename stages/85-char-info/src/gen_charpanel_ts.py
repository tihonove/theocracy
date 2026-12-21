#!/usr/bin/env python3
"""Таблица окна Character Info для порта: port/src/view/panels/province/charpanel.gen.ts.

    python3 -I stages/85-char-info/src/gen_charpanel_ts.py

Источник — out/charpanel-table.json (описание vtable +0x0c и большой портрет vtable +0xcc по касте; генератор —
charpanel_table.py) и таблицы героев cHero (vslot1 0x80b2c00, vslot49 0x80b2d80):
  описание героя по heroId — cLocaleEntry DAT_085a3fc0 + (heroId − 1)·0x18 (mandesc_hero<N>);
  большой портрет — cData DAT_085a3440 + (heroId − 1)·0x4c (emberek/hero/hero<N>.raw);
  без heroId — по касте 0x21 / 0x22 / 0x23: DAT_085a41b8 / DAT_085a41a0 / DAT_085a4188 и DAT_085a36ec / DAT_085a3570 / DAT_085a3784.
Жрецы-«Иуды» (vslot49 cMan_JudasPriest 0x823e000): vtable +0x8c ≠ 0 (верховный) — второе значение (fopap*), иначе первое.
"""
import json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import charpanel_table as t  # noqa: E402

REPO = HERE.parents[2]
OUT = REPO / 'port/src/view/panels/province/charpanel.gen.ts'
DESC_BASE, DESC_STEP = 0x85a3fc0, 0x18
BIG_BASE, BIG_STEP = 0x85a3440, 0x4c
HERO0 = {0x21: (0x85a41b8, 0x85a36ec), 0x22: (0x85a41a0, 0x85a3570), 0x23: (0x85a4188, 0x85a3784)}


def main():
    rows = json.loads((HERE.parent / 'out/charpanel-table.json').read_text())
    loc, dat = t.locale_map(), t.data_map()
    n = max(r['caste'] for r in rows) + 1
    classes = ['null'] * n
    for r in rows:
        if 'error' in r:
            continue
        c = r['caste']
        if c in HERO0:
            continue  # героев — по heroId (ниже)
        d, b = r['desc']['values'], r['bigIcon']['values']
        assert len(d) == 1, r
        if r['bigIcon']['branch']:
            assert len(b) == 2 and '/fo' in b[1], r  # [обычный, верховный]
            big = f"['{b[0]}', '{b[1]}']"
        else:
            assert len(b) == 1, r
            big = f"'{b[0]}'"
        soldier = r['soldier']['returns'] == ['1']
        classes[c] = f"{{ desc: '{d[0]}', big: {big}, soldier: {'true' if soldier else 'false'} }}"
    desc, big = [], []
    i = 0
    while loc.get(DESC_BASE + i * DESC_STEP, '').startswith('mandesc_hero') and dat.get(BIG_BASE + i * BIG_STEP):
        desc.append(loc[DESC_BASE + i * DESC_STEP])
        big.append(dat[BIG_BASE + i * BIG_STEP])
        i += 1
    hero0 = ', '.join(f"0x{c:x}: ['{loc[a]}', '{dat[b]}']" for c, (a, b) in HERO0.items())
    out = [
        '// Создано stages/85-char-info/src/gen_charpanel_ts.py из stages/85-char-info/out/charpanel-table.json и таблиц cHero',
        '// (vslot1 0x80b2c00, vslot49 0x80b2d80). Не править руками.',
        '/* eslint-disable */',
        '',
        '/** Окно Character Info по касте (индекс — каста): описание vtable +0x0c, большой портрет vtable +0xcc (жрецы — [обычный,',
        ' *  верховный] по vtable +0x8c), «боец» vtable +0x10. null — у касты нет класса с vtable (5 MitemObj) или это герой (CHAR_HERO*). */',
        'export const CHAR_CLASSES: readonly ({ desc: string; big: string | readonly [string, string]; soldier: boolean } | null)[] = [',
    ]
    for c, s in enumerate(classes):
        out.append(f'  {s}, // {c}')
    out += [
        '];',
        '',
        '/** Герой по heroId (1…): описание DAT_085a3fc0 + (heroId − 1)·0x18. */',
        'export const CHAR_HERO_DESC: readonly string[] = [' + ', '.join(f"'{x}'" for x in desc) + '];',
        '/** Герой по heroId (1…): большой портрет DAT_085a3440 + (heroId − 1)·0x4c. */',
        'export const CHAR_HERO_BIG: readonly string[] = [' + ', '.join(f"'{x}'" for x in big) + '];',
        '/** Герой без heroId — по касте: [описание, большой портрет]. */',
        f'export const CHAR_HERO0: Readonly<Record<number, readonly [string, string]>> = {{ {hero0} }};',
        '',
    ]
    OUT.write_text('\n'.join(out))
    print(f'{OUT}: каст {n}, героев {len(desc)}')


if __name__ == '__main__':
    main()
