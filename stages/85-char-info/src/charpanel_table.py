#!/usr/bin/env python3
"""Таблица окна Character Info по классам людей: описание (vtable +0x0c, vslot1), большой портрет (vtable +0xcc, vslot49),
боец (vtable +0x10, vslot2), имя (vtable +0xb8, vslot44) — из читаемого псевдокода этапа 4.

    python3 -I stages/85-char-info/src/charpanel_table.py > stages/85-char-info/out/charpanel-table.json

Каста → класс: порядок фабрики FUN_081bece0 (CASTES порта; берём из комментариев port/.../tables.gen.ts «// N Класс»).
Функция с одним `return DAT_X` / `return &DAT_X` — значение; с ветками (жрецы-«Иуды», герои) — все найденные значения по
порядку и пометка branch=true (разбирать по коду: research.md).
"""
import json, re, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
READ = MAIN / 'work/4-balance/readable/theocracy.real'
REPO = Path(__file__).resolve().parents[3]
TABLES = REPO / 'port/src/view/panels/province/tables.gen.ts'
ENTRY = 0x18


def locale_map():
    pat = re.compile(r'cLocaleEntry::cLocaleEntry\(&DAT_([0-9a-f]+),"([^"]*)"')
    out = {}
    for f in READ.rglob('*.c'):
        for m in pat.finditer(f.read_text(errors='replace')):
            out[int(m.group(1), 16)] = m.group(2)
    return out


def data_map():
    pat = re.compile(r'cData_[A-Za-z]+::cData_[A-Za-z]+\s*\(\s*&DAT_([0-9a-f]+),\s*"([^"]+)"')
    out = {}
    for f in READ.rglob('*.c'):
        for m in pat.finditer(f.read_text(errors='replace')):
            out[int(m.group(1), 16)] = m.group(2)
    return out


def bodies():
    out = {}
    for f in READ.rglob('*.c'):
        t = f.read_text(errors='replace')
        for m in re.finditer(r'^// @ ([0-9a-f]{8}).*?\n(.*?)(?=^// ={10,}|\Z)', t, re.S | re.M):
            out[int(m.group(1), 16)] = m.group(2)
    return out


def vtables():
    pat = re.compile(r'^// vtable (\S+) @ ([0-9a-f]+)', re.M)
    slot = re.compile(r'^//\s+\[\s*(\d+)\] \+0x[0-9a-f]+\s+([0-9a-f]{8})', re.M)
    out = {}
    for f in READ.glob('*.c'):
        t = f.read_text(errors='replace')
        m = pat.search(t)
        if not m:
            continue
        out[m.group(1)] = {int(s.group(1)): int(s.group(2), 16) for s in slot.finditer(t)}
    return out


def main():
    loc, dat, bod, vt = locale_map(), data_map(), bodies(), vtables()
    starts = sorted(loc)
    import bisect

    def key(a):
        i = bisect.bisect_right(starts, a) - 1
        if i >= 0 and 0 <= a - starts[i] < ENTRY:
            off = a - starts[i]
            return loc[starts[i]] + ('' if off == 0x10 else f'+{off:#x}')
        return None

    castes = []
    for line in TABLES.read_text().splitlines():
        m = re.search(r'\}, // (\d+) (\w+) \(\+0xb8', line)
        if m and 'MAN_CLASSES' not in line:
            castes.append((int(m.group(1)), m.group(2)))
    seen, rows = set(), []
    for n, cls in castes:
        if n in seen:
            continue
        seen.add(n)
        v = vt.get(f'cMan_{cls}') or vt.get(cls)
        row = {'caste': n, 'class': cls}
        if not v:
            row['error'] = 'нет vtable'
            rows.append(row); continue
        for name, s in (('desc', 1), ('soldier', 2), ('name', 44), ('bigIcon', 49)):
            a = v.get(s)
            b = bod.get(a, '')
            if name == 'soldier':
                r = re.findall(r'return (\w+);', b)
                row[name] = {'fn': f'{a:#x}', 'returns': r}
                continue
            vals = []
            for m in re.finditer(r'return (&?)DAT_([0-9a-f]{8});', b):
                x = int(m.group(2), 16)
                vals.append(dat.get(x) if m.group(1) else key(x))
            for m in re.finditer(r'= &DAT_([0-9a-f]{8});', b):  # ветки: puVar = &DAT_X (жрецы: верховный / обычный)
                x = int(m.group(1), 16)
                vals.append(dat.get(x) or key(x))
            for m in re.finditer(r'&DAT_([0-9a-f]{8})\s*\+', b):  # таблицы героев: база + индекс·шаг
                vals.append(('table:' + (dat.get(int(m.group(1), 16)) or key(int(m.group(1), 16)) or m.group(1))))
            row[name] = {'fn': f'{a:#x}', 'values': vals, 'branch': len(vals) != 1}
        rows.append(row)
    json.dump(rows, sys.stdout, ensure_ascii=False, indent=1)
    print()


if __name__ == '__main__':
    main()
