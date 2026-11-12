#!/usr/bin/env python3
"""Таблицы панелей провинции из кода вида оригинала → port/src/view/panels/province/tables.gen.ts (этап 14, кусок А).

  python3 -I stages/14-panels/src/panel_tables.py          # пересоздать (git diff покажет изменения)

Источник — читаемый псевдокод этапа 4 (stages/4-balance/out/readable → ~/workspace/theocracy/work/4-balance/readable):
  - пути картинок: статическая инициализация cData_Bitmap::cData_Bitmap(&DAT_адрес, "data/…") (любой файл);
  - панель построек BuildPanel_Create 0x80d6f20: кнопки cVOAButton(…, &DAT_картинка, &DAT_нажатая, …, сообщение, 0),
    тип постройки — short по (кнопка + 0xf0) (FUN_080de8b0: доступна, если DAT_0865a760[тип] ≠ 0);
  - раскладка по рамкам FUN_080dcf10: страница 0 (+0x70 = 0, «Buildings») / страница 1 (пирамиды) — кнопка → рамка
    (+0xe8 + 4·номер рамки); рамки — 24 шт. 0x32×0x2d, 3 в ряд (BuildPanel_Create, цикл по local_25d < 0x18).
"""
import re
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
READABLE = MAIN / 'work/4-balance/readable/theocracy.real'
REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'port/src/view/panels/province/tables.gen.ts'


def all_c():
    return [p for p in READABLE.rglob('*.c')]


def bitmaps():
    """DAT_адрес → путь (cData_Bitmap / cData_AnimBitmap / cFont…)."""
    rx = re.compile(r'cData_([A-Za-z]+)::cData_[A-Za-z]+\s*\(\s*&DAT_([0-9a-f]+)\s*,\s*"([^"]+)"')
    out = {}
    for p in all_c():
        for m in rx.finditer(p.read_text(errors='replace')):
            out[int(m.group(2), 16)] = m.group(3)
    return out


def func(text, addr):
    i = text.index(f'// @ {addr:08x}')
    j = text.find('\n// @ ', i + 10)
    return text[i:j if j > 0 else len(text)]


def build_panel(bm):
    text = (READABLE / '_other/080d0000-080dffff.c').read_text()
    f = func(text, 0x080d6f20)
    # кнопки: смещение (uVarN = param_1 + OFF) … cVOAButton(uVarN, &local, &DAT_A, &DAT_B, …, ID, 0); тип — (OFF+0xf0) = T
    btns = []
    for m in re.finditer(r'(uVar\d+) = param_1 \+ (0x[0-9a-f]+);\s*\n\s*local_\w+ = 4;\s*\n\s*cVOAButton::cVOAButton\s*\n?\s*\(\1,&local_\w+,&DAT_([0-9a-f]+),&DAT_([0-9a-f]+),[^;]*?,(0x[0-9a-f]+),0\);', f):
        off = int(m.group(2), 16)
        t = re.search(r'\(param_1 \+ ' + hex(off + 0xf0) + r'\) = (0x[0-9a-f]+|\d+);', f)
        btns.append(dict(off=off, img=bm[int(m.group(3), 16)], pressed=bm[int(m.group(4), 16)], msg=int(m.group(5), 16),
                         type=int(t.group(1), 0) if t else None))
    # первая кнопка: «local_3c = 4; uVar8 = param_1 + 0x148;» — порядок строк другой
    m = re.search(r'local_3c = 4;\s*\n\s*uVar8 = param_1 \+ (0x[0-9a-f]+);\s*\n\s*local_38 = 4;\s*\n\s*cVOAButton::cVOAButton\s*\n\s*\(uVar8,&local_3c,&DAT_([0-9a-f]+),&DAT_([0-9a-f]+),[^;]*?,(0x[0-9a-f]+),0\);', f)
    if m and not any(b['off'] == int(m.group(1), 16) for b in btns):
        off = int(m.group(1), 16)
        t = re.search(r'\(param_1 \+ ' + hex(off + 0xf0) + r'\) = (0x[0-9a-f]+|\d+);', f)
        btns.append(dict(off=off, img=bm[int(m.group(2), 16)], pressed=bm[int(m.group(3), 16)], msg=int(m.group(4), 16),
                         type=int(t.group(1), 0) if t else 0))
    # остальные: «local_X = 4; uVarN = param_1 + OFF; local_Y = 4; cVOAButton(uVarN, …)»
    for m in re.finditer(r'(uVar\d+) = param_1 \+ (0x[0-9a-f]+);\s*\n\s*local_\w+ = 4;\s*\n\s*cVOAButton::cVOAButton\s*\n\s*\(\1,&local_\w+,&DAT_([0-9a-f]+),&DAT_([0-9a-f]+),[^;]*?,(0x[0-9a-f]+),0\);', f):
        pass
    for m in re.finditer(r'local_\w+ = 4;\s*\n\s*(uVar\d+) = param_1 \+ (0x[0-9a-f]+);\s*\n\s*local_\w+ = 4;\s*\n\s*cVOAButton::cVOAButton\s*\n\s*\(\1,&local_\w+,&DAT_([0-9a-f]+),&DAT_([0-9a-f]+),[^;]*?,(0x[0-9a-f]+),0\);', f):
        off = int(m.group(2), 16)
        if any(b['off'] == off for b in btns):
            continue
        t = re.search(r'\(param_1 \+ ' + hex(off + 0xf0) + r'\) = (0x[0-9a-f]+|\d+);', f)
        btns.append(dict(off=off, img=bm[int(m.group(3), 16)], pressed=bm[int(m.group(4), 16)], msg=int(m.group(5), 16),
                         type=int(t.group(1), 0) if t else 0))
    btns.sort(key=lambda b: b['off'])
    # раскладка FUN_080dcf10: «puVar3 = param_1 + КНОПКА; … iVar2 = *(param_1 + РАМКА)», страница по ветке +0x70
    lay = func(text, 0x080dcf10)
    split = lay.index('else {\n    puVar3') if 'else {\n    puVar3' in lay else None
    pages = []
    body = re.findall(r'puVar3 = \(undefined4 \*\)\(param_1 \+ (0x[0-9a-f]+)\);.*?iVar2 = \*\(int \*\)\(param_1 \+ (0x[0-9a-f]+|\d+)\);', lay, re.S)
    cur = []
    for b, fr in body:
        cur.append((int(b, 16), (int(fr, 0) - 0xe8) // 4))
    # страница 1 начинается с кнопки 0x1de0 (первая пирамида) — после 24 записей страницы 0
    p0 = [x for x in cur if x[0] < 0x1de0]
    p1 = [x for x in cur if x[0] >= 0x1de0]
    return btns, [p0, p1]


BUILDING_TYPES = [
    'Farm1', 'Store1', 'RoadStone_N', 'Quarry', 'Goldsmith1', 'Blacksmith', 'Armourer', 'Boathouse', 'Jaguarlair', 'Barrack1',
    'Hosp1', 'Ranch', 'Lamal', 'PyramidA1', 'JadeMine', 'GoldMine', 'Hosp2', 'Hut', 'Mstore', 'School1',
    'Barrackb2', 'Farm2', 'Farm3', 'School2', 'School3', 'Schoolb1', 'Schoolb2', 'Schoolb3', 'Barrackb1', 'Barrackb3',
    'Barracka1', 'Barracka2', 'Store2', 'Store3', 'Pyrama2', 'Pyramb1', 'Pyramb2', 'Hosp3', 'Bossbld', 'Pyramc2',
    'Pyramc1', 'Pyramd2', 'Pyramd1', 'Pyrame1', 'Pyrame2', 'Monsta', 'Scroll', 'Mhut1', 'Mhut2', 'Mhut3',
    'Mhut4', 'Vampire', 'Tent', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Oracle', 'Ring',
]  # = BUILDING_TYPES загрузчика этапа 2 (тест сверяет)


def locale_keys():
    """DAT_адрес → ключ строки (cLocaleEntry::cLocaleEntry(&DAT_адрес, "ключ"))."""
    rx = re.compile(r'cLocaleEntry::cLocaleEntry\s*\(\s*&DAT_([0-9a-f]+)\s*,\s*"([^"]+)"')
    out = {}
    for p in all_c():
        for m in rx.finditer(p.read_text(errors='replace')):
            out[int(m.group(1), 16)] = m.group(2)
    return out


def building_names(loc):
    """Имя постройки: конструктор cBld_<Тип> пишет this->name = DAT_X — текст cLocaleEntry по адресу X − 0x10."""
    out = []
    for t in BUILDING_TYPES:
        p = READABLE / f'cBld_{t}.c'
        key = None
        if p.exists():
            m = re.search(r'this->name = DAT_([0-9a-f]+);', p.read_text(errors='replace'))
            if m:
                key = loc.get(int(m.group(1), 16) - 0x10)
        out.append(key)
    return out


def info_icons(bm):
    """Значок постройки в Province Info: конструктор cBld_<Тип> пишет this->unk_68 = &DAT_X (cData_Bitmap
    data/provinfo/bldicons/…); FUN_0807b7e0 берёт его через vtable+0x28 (поле +0x68 ≠ 0 — постройка в списке)."""
    out = []
    for t in BUILDING_TYPES:
        p = READABLE / f'cBld_{t}.c'
        v = None
        if p.exists():
            m = re.search(r'this->unk_68 = &DAT_([0-9a-f]+);', p.read_text(errors='replace'))
            if m:
                v = bm.get(int(m.group(1), 16))
        out.append(v)
    return out


def switch_table(addr, n, default):
    """switch(param_1) { case a: case b: uVar1 = v; break; … default: uVar1 = d } → список по индексу."""
    text = None
    for p in all_c():
        t = p.read_text(errors='replace')
        if f'// @ {addr:08x}' in t:
            text = func(t, addr)
            break
    out = [default] * n
    cases = []
    for line in text.splitlines():
        line = line.strip()
        m = re.match(r'case (0x[0-9a-f]+|\d+):', line)
        if m:
            cases.append(int(m.group(1), 0))
            continue
        m = re.match(r'uVar1 = (0x[0-9a-f]+|\d+);', line)
        if m:
            for c in cases:
                if c < n:
                    out[c] = int(m.group(1), 0)
            cases = []
        if line.startswith('default:'):
            cases = []
    return out


ARRAYS = [
    ('BLD_ICONS', 0x085aa940, 0x3a, 'Картинка постройки по типу (cVOBuildingInfo::vslot1 0x80c3a00: DAT_085aa940 + тип·0x4c), 0x3a типов.'),
    ('WORKER_ICONS', 0x085a72a0, 8, 'Значок касты работников (cVOBuildingInfo::vslot1: DAT_085a72a0 + i·0x4c; i по касте 0x13→0, 0x14→1, 0xf→2, 0xe→3, 8→4, 0x1a→5, 1→6, 6→7).'),
]


def main():
    bm = bitmaps()
    btns, pages = build_panel(bm)
    by = {b['off']: b for b in btns}
    lines = [
        '// СГЕНЕРИРОВАНО stages/14-panels/src/panel_tables.py из кода вида оригинала (читаемый псевдокод этапа 4) — руками не править.',
        '// Панель построек BuildPanel_Create 0x80d6f20: кнопка = картинка, нажатая, сообщение, тип постройки (+0xf0);',
        '// раскладка FUN_080dcf10: страница → [кнопка, рамка 0…23].',
        '',
        'export interface BuildButtonDef { off: number; img: string; pressedImg: string; msg: number; type: number }',
        '',
        'export const BUILD_BUTTONS: readonly BuildButtonDef[] = [',
    ]
    for b in btns:
        lines.append(f"  {{ off: 0x{b['off']:x}, img: '{b['img']}', pressedImg: '{b['pressed']}', msg: 0x{b['msg']:x}, type: {b['type']} }},")
    lines.append('];')
    lines.append('')
    lines.append('/** Страница 0 — постройки, 1 — пирамиды (+0x70): [смещение кнопки, рамка]. */')
    lines.append('export const BUILD_PAGES: readonly (readonly (readonly [number, number])[])[] = [')
    for p in pages:
        lines.append('  [' + ', '.join(f'[0x{o:x}, {s}]' for o, s in p) + '],')
    lines.append('];')
    # массивы картинок cData_Bitmap с шагом 0x4c (размер объекта): база, число, где используются
    for name, base, n, doc in ARRAYS:
        lines.append('')
        lines.append(f'/** {doc} */')
        lines.append(f'export const {name}: readonly (string | null)[] = [')
        for i in range(n):
            v = bm.get(base + i * 0x4c)
            lines.append(f"  {repr(v) if v else 'null'}, // {i}")
        lines.append('];')
    names = building_names(locale_keys())
    lines.append('')
    lines.append('/** Ключ имени постройки в english.sdb по типу (cBld_<Тип>: this->name = текст cLocaleEntry; cBuilding::vslot8 0x81be870). */')
    lines.append('export const BLD_NAME_KEYS: readonly (string | null)[] = [')
    for i, k in enumerate(names):
        lines.append(f"  {repr(k) if k else 'null'}, // {i} {BUILDING_TYPES[i]}")
    lines.append('];')
    lines.append('')
    lines.append('/** Значок постройки в Province Info по типу (cBld_<Тип>: this->unk_68 = cData_Bitmap data/provinfo/bldicons/…). */')
    lines.append('export const INFO_BLD_ICONS: readonly (string | null)[] = [')
    for i, v in enumerate(info_icons(bm)):
        lines.append(f"  {repr(v) if v else 'null'}, // {i} {BUILDING_TYPES[i]}")
    lines.append('];')
    slots = switch_table(0x0807f6c0, len(BUILDING_TYPES), 0x3a)
    lines.append('')
    lines.append('/** Место постройки в списке Province Info по типу (FUN_0807f6c0; 0x3a — не показывается). */')
    lines.append('export const INFO_BLD_SLOT: readonly number[] = [' + ', '.join(str(x) for x in slots) + '];')
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text('\n'.join(lines) + '\n')
    missing = [o for p in pages for o, _ in p if o not in by]
    print(f'{len(btns)} кнопок, страницы {[len(p) for p in pages]} → {OUT}', 'НЕТ КНОПОК ' + str(missing) if missing else '')


if __name__ == '__main__':
    main()
