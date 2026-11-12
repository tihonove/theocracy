#!/usr/bin/env python3
"""Таблицы вида провинции из кода оригинала → port/src/view/province/tables.gen.ts (кусок В этапа 6).

  python3 -I stages/6-shell/src/province_tables.py          # пересоздать таблицу (git diff покажет изменения)

Источники (только читаем; общие каталоги основного репозитория):
  - декомпилят theocracy.real этапа 1: ~/workspace/theocracy/work/1-code-map/decomp/theocracy.real/*.c
  - сам бинарник (статические данные .data): ~/workspace/theocracy/work/0-oracle/disc2/linux/theocracy.real

Постройки (класс cBld_<Тип>, функция настройки вызывается из конструктора; пример — cBld_Bossbld FUN_08290ab0):
  +0x5c — маска занятых клеток (байты w×h в .data, размеры — FUN_081aff40(&рег, &маска, w, h) в cBldReg_<Тип>);
  +0x6c — массив 8 × cData_AnimBitmap (шаг 0x5c): [стадия·2] — ближний вид, [стадия·2+1] — дальний (файлы «s…»);
          имена файлов — конструкторы cData_AnimBitmap(&DAT_адрес, "data/builds/…") статической инициализации;
  +0x74/+0x78 — анимации постройки (bldanims): таблица путей PTR_s_data_bldanims… (указатели в .data), место
          (+0xb, +0xf) — из таблицы DAT_… + i·8, заполняемой статической инициализацией (_DAT_… = число).
Люди (cMan::Paint 0x8099c00, FUN_08099990): PTR_DAT_084c9ee0[каста] → объект свойств касты; его +4 — массив
  вариантов (шаг 0xb4: «чем нагружен», cMan+0xb1); вариант +0 — список записей по 0x1c байт
  {u32 действие, char* .spn, …} до действия 0xb (FUN_0814ba70(&запись, spn, idx) — загрузка .idx).
"""
import json, re, struct, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
DECOMP = MAIN / 'work/1-code-map/decomp/theocracy.real'
BINARY = MAIN / 'work/0-oracle/disc2/linux/theocracy.real'
REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'port/src/view/province/tables.gen.ts'

BUILDING_TYPES = [
    'Farm1', 'Store1', 'RoadStone_N', 'Quarry', 'Goldsmith1', 'Blacksmith', 'Armourer', 'Boathouse', 'Jaguarlair', 'Barrack1',
    'Hosp1', 'Ranch', 'Lamal', 'PyramidA1', 'JadeMine', 'GoldMine', 'Hosp2', 'Hut', 'Mstore', 'School1',
    'Barrackb2', 'Farm2', 'Farm3', 'School2', 'School3', 'Schoolb1', 'Schoolb2', 'Schoolb3', 'Barrackb1', 'Barrackb3',
    'Barracka1', 'Barracka2', 'Store2', 'Store3', 'Pyrama2', 'Pyramb1', 'Pyramb2', 'Hosp3', 'Bossbld', 'Pyramc2',
    'Pyramc1', 'Pyramd2', 'Pyramd1', 'Pyrame1', 'Pyrame2', 'Monsta', 'Scroll', 'Mhut1', 'Mhut2', 'Mhut3',
    'Mhut4', 'Vampire', 'Tent', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Oracle', 'Ring',
]  # = BUILDING_TYPES загрузчика этапа 2 (savestate/building.ts)
CASTE_TABLE = 0x84c9ee0   # PTR_DAT_084c9ee0: свойства каст (cMan::Paint 0x8099c00)
CASTES = 42


# ---------------------------------------------------------------- бинарник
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

    def u32(self, va):
        return struct.unpack('<I', self.read(va, 4))[0]

    def cstr(self, va):
        out = bytearray()
        while True:
            c = self.read(va + len(out), 1)[0]
            if c == 0:
                return out.decode('latin1')
            out.append(c)


# ---------------------------------------------------------------- декомпилят
ASSIGN = re.compile(r'\b_?DAT_([0-9a-f]{8}) = (?:\([^)]*\))?\s*(&_?DAT_([0-9a-f]{8})|0x[0-9a-f]+|-?\d+|"[^"]*")\s*;')
ANIMBMP = re.compile(r'cData_AnimBitmap::cData_AnimBitmap\(&_?DAT_([0-9a-f]{8}),"([^"]+)"')
REC = re.compile(r'FUN_0814ba70\(&_?DAT_([0-9a-f]{8}),\s*"([^"]+)",\s*"([^"]+)"\s*\)')
MASKDIM = re.compile(r'FUN_081aff40\(&_?DAT_[0-9a-f]{8},&_?DAT_([0-9a-f]{8}),(\w+),(\w+)\)')


def num(s):
    return int(s, 16) if s.startswith('0x') else int(s)


def load_decomp():
    text = {p.name: p.read_text(errors='replace') for p in DECOMP.rglob('*.c')}
    ptr, val, bmp, rec, dims = {}, {}, {}, {}, {}
    for t in text.values():
        for m in ASSIGN.finditer(t):
            a = int(m.group(1), 16)
            if m.group(3):
                ptr.setdefault(a, int(m.group(3), 16))
            elif not m.group(2).startswith('"'):
                val.setdefault(a, num(m.group(2)))
        for m in ANIMBMP.finditer(t):
            bmp.setdefault(int(m.group(1), 16), m.group(2))
        for m in REC.finditer(t):
            rec[int(m.group(1), 16)] = (m.group(2), m.group(3))
        for m in MASKDIM.finditer(t):
            dims[int(m.group(1), 16)] = (num(m.group(2)), num(m.group(3)))
    return text, ptr, val, bmp, rec, dims


def buildings(elf, text, val, bmp, dims):
    out = []
    for t, name in enumerate(BUILDING_TYPES):
        cls = 'RoadStone' if name.startswith('RoadStone') else name
        src = text.get(f'cBld_{cls}.c')
        if src is None:
            raise SystemExit(f'нет cBld_{cls}.c')
        mask = re.search(r'\(param_1 \+ 0x5c\) = &_?DAT_([0-9a-f]{8})', src)
        bm = re.findall(r'\(param_1 \+ 0x6c\) = &_?DAT_([0-9a-f]{8})', src)
        alt = re.findall(r'puVar\d+ = &_?DAT_([0-9a-f]{8});', src)  # Bossbld: обычный / улучшенный (+0x230)
        bases = [int(x, 16) for x in bm] + [int(x, 16) for x in alt]
        # массивы, у которых есть файлы (иначе это не массив картинок)
        bases = list(dict.fromkeys(b for b in bases if b in bmp))
        if not mask or not bases:
            raise SystemExit(f'{name}: маска/картинки не найдены')
        ma = int(mask.group(1), 16)
        w, h = dims[ma]
        mbytes = list(elf.read(ma, w * h))
        sets = []
        for b in bases:
            files = [bmp.get(b + k * 0x5c) for k in range(8)]
            sets.append(files)
        # Bossbld: +0x6c = улучшенный, если vslot 0x70 (upgraded +0x230); иначе обычный — порядок [обычный, улучшенный]
        if cls == 'Bossbld':
            sets.sort(key=lambda f: any('up' in (x or '') for x in f))
        n = re.search(r'\(param_1 \+ 0x78\) = (\w+);', src)
        nanim = num(n.group(1)) if n else 0
        anims = []
        if nanim:
            tab = re.search(r'PTR_s_data_bldanims\w*_([0-9a-f]{8})\)\[', src)
            pos = re.search(r'&_?DAT_([0-9a-f]{8}) \+ uVar\d+ \* 8\)', src)
            for k in range(nanim):
                path = elf.cstr(elf.u32(int(tab.group(1), 16) + 4 * k)) if tab else None
                p = int(pos.group(1), 16) + 8 * k if pos else None
                x = val.get(p) if p else None
                y = val.get(p + 4) if p else None
                anims.append({'file': path, 'x': x, 'y': y})
        out.append({'type': t, 'name': name, 'w': w, 'h': h, 'mask': mbytes, 'sets': sets, 'anims': anims})
    return out


def castes(elf, ptr, val, rec):
    out = []
    for c in range(CASTES):
        x = elf.u32(CASTE_TABLE + 4 * c)
        if x == 0 or (x + 4) not in ptr:
            out.append(None)
            continue
        v0 = ptr[x + 4]
        variants = []
        k = 0
        while (v0 + k * 0xb4) in ptr and ptr[v0 + k * 0xb4] in rec:
            r = ptr[v0 + k * 0xb4]
            acts = {}
            while r in rec:
                act = val.get(r, 0)
                if act == 0xb:
                    break
                acts[act] = rec[r][0]
                r += 0x1c
            variants.append(acts)
            k += 1
        out.append(variants)
    return out


MAN_RECT_TABLE = 0x85a2000  # cMan.c статическая инициализация: {x, y, w, h} по касте (FUN_080991d0 — рамка человека)


def man_rects(val):
    out = []
    for c in range(CASTES):
        a = MAN_RECT_TABLE + c * 0x10
        r = [val.get(a + 4 * k) for k in range(4)]
        out.append(None if any(v is None for v in r) else r)
    return out


def main():
    elf = Elf(BINARY)
    text, ptr, val, bmp, rec, dims = load_decomp()
    b = buildings(elf, text, val, bmp, dims)
    c = castes(elf, ptr, val, rec)
    mr = man_rects(val)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    head = ('// СГЕНЕРИРОВАНО stages/6-shell/src/province_tables.py из кода оригинала (декомпилят этапа 1 + .data theocracy.real).\n'
            '// Не править руками. Что откуда — в docstring скрипта.\n\n')
    body = ('export interface BuildingGfx {\n  type: number; name: string; w: number; h: number;\n'
            '  /** Маска занятых клеток w×h (+0x5c), по строкам. */\n  mask: number[];\n'
            '  /** Наборы картинок (+0x6c): 8 файлов — [стадия·2] ближний вид, [стадия·2+1] дальний; у Bossbld [обычный, улучшенный]. */\n'
            '  sets: (string | null)[][];\n'
            '  /** Анимации постройки (+0x74): файл и место (+0xb, +0xf) относительно картинки. */\n'
            '  anims: { file: string | null; x: number | null; y: number | null }[];\n}\n\n'
            '/** По типу постройки (BUILDING_TYPES). */\n'
            f'export const BUILDING_GFX: BuildingGfx[] = {json.dumps(b, ensure_ascii=False)};\n\n'
            '/** По касте (CASTES): варианты (cMan+0xb1) → действие (cMan+0x11c) → .spn; .idx — то же имя. null — касты нет. */\n'
            f'export const CASTE_ANIMS: (Record<number, string>[] | null)[] = {json.dumps(c, ensure_ascii=False)};\n\n'
            '/** Рамка человека по касте {x, y, w, h} (0x85a2000 + каста·0x10; FUN_080991d0: left = центр.x − w/2 + x, top = центр.y − h + y; −3/+3 — у FUN_080992d0 дальнего вида). */\n'
            f'export const MAN_RECTS: (number[] | null)[] = {json.dumps(mr)};\n')
    OUT.write_text(head + body)
    print(f'{OUT}: построек {len(b)}, каст {sum(1 for x in c if x)}')


if __name__ == '__main__':
    sys.exit(main())
