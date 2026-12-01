#!/usr/bin/env python3
"""Таблицы вида провинции из кода оригинала → port/src/view/province/tables.gen.ts (кусок В этапа 6).

  python3 -I stages/6-shell/src/province_tables.py          # пересоздать таблицу (git diff покажет изменения)

Источники (только читаем; общие каталоги основного репозитория):
  - декомпилят theocracy.real этапа 1: ~/workspace/theocracy/work/1-code-map/decomp/theocracy.real/*.c
  - сам бинарник (статические данные .data): ~/workspace/theocracy/work/0-oracle/disc2/linux/theocracy.real

Постройки (класс cBld_<Тип>, функция настройки вызывается из конструктора; пример — cBld_Bossbld FUN_08290ab0):
  +0x5c — маска занятых клеток (байты w×h по строкам в .data, размеры — FUN_081aff40(&рег, &маска, h, w) в cBldReg_<Тип>);
  +0x6c — массив 8 × cData_AnimBitmap (шаг 0x5c): [стадия·2] — ближний вид, [стадия·2+1] — дальний (файлы «s…»);
          имена файлов — конструкторы cData_AnimBitmap(&DAT_адрес, "data/builds/…") статической инициализации;
  +0x74/+0x78 — анимации постройки (bldanims): таблица путей PTR_s_data_bldanims… (указатели в .data), место
          (+0xb, +0xf) — из таблицы DAT_… + i·8, заполняемой статической инициализацией (_DAT_… = число).
Люди (cMan::Paint 0x8099c00, FUN_08099990): PTR_DAT_084c9ee0[каста] → объект свойств касты; его +4 — массив
  вариантов (шаг 0xb4: «чем нагружен», cMan+0xb1); вариант +0 — список записей по 0x1c байт
  {u32 действие, char* .spn, …} до действия 0xb (FUN_0814ba70(&запись, spn, idx) — загрузка .idx).
Туман войны (кусок В2):
  - маски мягкого края FUN_0807ae20: cData_Bitmap(&DAT_адрес, "data/8/visible/(s)vvNNN.raw") и таблицы
    «стороны тьмы → маска» по 256 указателей: ближний вид DAT_0859f860 (vv…), дальний DAT_0859f460 (svv…)
    (FUN_08075f40 / FUN_08076d50: *(DAT_0859f860 + стороны·4)); пустые — 0 (без маски);
  - клетка человека → клетка карты: таблица DAT_0865a420 {dx, dy} по (x % 3 + (y % 6)·4) (статическая инициализация
    cProvince.c; FUN_080759b0, Man_IsVisibleToPlayer 0x8099a30);
  - потолок обзора CAP_VISION — int в .data по адресу 0x84c8631 (Man_UpdateVision 0x8093cd0);
  - обзор постройки — байт +0x72, ставится в FUN_081b5000 (конструктор cBuilding) и нигде больше не меняется;
  - флаг «туман включён» — байт .data 0x84c76e7 (Man_IsVisibleToPlayer 0x8099a30, радар FUN_08124490).
Анимации карты (кусок В2): список исключений PTR_s_cshalasz1_084c9480 (char*, до 0; загрузчик .anim 0x814e3d0 удаляет
  записи с этими именами) и таблица «можно встать» DAT_084c9320 (байт на тип клетки; cProvince 0x81c81d0 ставит тип 0xb
  клетке под анимацией, если таблица ≠ 0).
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
            dims[int(m.group(1), 16)] = (num(m.group(3)), num(m.group(2)))  # (w, h): аргументы (h, w) — как CreateAt (+0xa0 = w, +0xa4 = h), этап 41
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


FOG_NEAR, FOG_FAR = 0x859f860, 0x859f460  # таблицы масок края (FUN_08075f40 / FUN_08076d50)
MAN_TO_CELL = 0x865a420                   # {dx, dy} × 24 (FUN_080759b0)
CAP_VISION_VA = 0x84c8631                 # int CAP_VISION (Man_UpdateVision 0x8093cd0)
FOG_FLAG_VA = 0x84c76e7                   # байт «туман включён» (Man_IsVisibleToPlayer, FUN_08124490)
ANIM_SKIP_VA = 0x84c9480                  # char*[] до 0: анимации карты, которые загрузчик удаляет (0x814e3d0)
PASSABLE_VA = 0x84c9320                   # u8[256]: байт [0] клетки → можно встать (cProvince::Appear, 0x81c81d0)


def fog(text, val, elf):
    src = text['08070000-0807ffff.c']
    body = src[src.index('// FUN_0807ae20'):]
    body = body[:body.index('// =====', 10)]
    files = {int(a, 16): f for a, f in re.findall(r'cData_Bitmap::cData_Bitmap\(&_?DAT_([0-9a-f]{8}),"(data/8/visible/[^"]+)"', body)}
    near, far = {}, {}
    for a, b in re.findall(r'_DAT_([0-9a-f]{8}) = &_?DAT_([0-9a-f]{8});', body):
        a, f = int(a, 16), files.get(int(b, 16))
        if f is None:
            continue
        for base, tab in ((FOG_NEAR, near), (FOG_FAR, far)):
            if base <= a < base + 0x400:
                tab[(a - base) // 4] = f  # позже в коде — поверх
    if not near or not far or any('/svv' in f for f in near.values()) or any('/vv' in f for f in far.values()):
        raise SystemExit('таблицы масок тумана не разобраны')
    cells = []
    for k in range(24):
        dx, dy = val.get(MAN_TO_CELL + 8 * k), val.get(MAN_TO_CELL + 8 * k + 4)
        cells.append([dx or 0, dy or 0])
    cap = struct.unpack('<i', elf.read(CAP_VISION_VA, 4))[0]
    m = re.search(r'\(param_1 \+ 0x72\) = (0x[0-9a-f]+|\d+);', text['cBuilding.c'])
    if not m:
        raise SystemExit('обзор постройки (+0x72) не найден')
    return {'near': near, 'far': far}, cells, cap, num(m.group(1)), elf.read(FOG_FLAG_VA, 1)[0]


def main():
    elf = Elf(BINARY)
    text, ptr, val, bmp, rec, dims = load_decomp()
    b = buildings(elf, text, val, bmp, dims)
    c = castes(elf, ptr, val, rec)
    mr = man_rects(val)
    fm, mcell, cap, bvis, fogon = fog(text, val, elf)
    skip, k = [], 0
    while elf.u32(ANIM_SKIP_VA + 4 * k):
        skip.append(elf.cstr(elf.u32(ANIM_SKIP_VA + 4 * k)))
        k += 1
    passable = list(elf.read(PASSABLE_VA, 256))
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
            f'export const MAN_RECTS: (number[] | null)[] = {json.dumps(mr)};\n\n'
            '/** Маски мягкого края тумана по «сторонам тьмы» клетки (байт +0xe): ближний вид (DAT_0859f860, vv…) и дальний\n'
            ' *  (DAT_0859f460, svv…), FUN_0807ae20; нет записи — без маски. */\n'
            f'export const FOG_MASKS: {{ near: Record<number, string>; far: Record<number, string> }} = {json.dumps(fm)};\n\n'
            '/** Клетка человека (x, y) → клетка карты: (x/3 + dx, (y/6)·2 + dy), запись [x % 3 + (y % 6)·4] (DAT_0865a420). */\n'
            f'export const MAN_TO_CELL: number[][] = {json.dumps(mcell)};\n\n'
            '/** Потолок обзора человека CAP_VISION (.data 0x84c8631; Man_UpdateVision 0x8093cd0). */\n'
            f'export const CAP_VISION = {cap};\n\n'
            '/** Обзор постройки, байт +0x72 (FUN_081b5000; радиус = он + max(w, h)/2, FUN_081b0880). */\n'
            f'export const BUILDING_VISION = {bvis};\n\n'
            '/** Туман войны включён (байт .data 0x84c76e7; Man_IsVisibleToPlayer 0x8099a30, радар FUN_08124490). */\n'
            f'export const FOG_ENABLED = {"true" if fogon else "false"};\n\n'
            '/** Анимации карты, которые загрузчик .anim удаляет (имя файла без каталога и .spn; PTR 0x84c9480). */\n'
            f'export const MAP_ANIM_SKIP: string[] = {json.dumps(skip)};\n\n'
            '/** Байт [0] клетки (тип и флаги 0x40/0x80) → можно встать (DAT_084c9320). */\n'
            f'export const PASSABLE: number[] = {json.dumps(passable)};\n')
    OUT.write_text(head + body)
    print(f'{OUT}: построек {len(b)}, каст {sum(1 for x in c if x)}')


if __name__ == '__main__':
    sys.exit(main())
