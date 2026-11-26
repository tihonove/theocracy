#!/usr/bin/env python3
"""Таблицы анимаций карты из кода и данных оригинала → port/src/view/province/anim-tables.gen.ts (этап 25, out/anim.md).

  python3 -I stages/25-animations/src/gen_anim_tables.py [--check]

Источники (только чтение):
  theocracy.real (Linux 1.0, не PIE): .data DAT_084c76c2 (вода включена, консоль «water on/off» — cProvinceShell 0x81eed90),
    DAT_084c76c3[16] — шаг воды по счётчику кадров cMap+0x10 & 0xf (FUN_08075f40 0x8075f40);
  install/data/campaign/map/realm/*.anim — какие спрайты data/mapanim/ нужны карте (формат — этап 2, mapanim.ts);
  анимации построек (out/anim.md §3): work/4-balance/theocracy.real.objdump — записи movw $n, 0x7a…0x82(this) в функциях
    классов cBld_* (animGroupLen u16[5] +0x7a; cBuilding::cBuilding 0x81b505c их обнуляет); work/4-balance/readable — карта
    «функция → класс» (// @ адрес), слоты vtable классов (шапки файлов), ресурс и каста мастера (Prod/MineBuilding_SetProduction);
    .data DAT_084c8f62[7] — каста мастера по ресурсу; имя класса ↔ тип постройки — BUILDING_GFX (port/src/view/province/tables.gen.ts).
"""
import bisect, json, re, struct, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
BIN = MAIN / 'raw/installers/linux/theocracy.real'
ANIMS = MAIN / 'install/data/campaign/map/realm'
OUT = REPO / 'port/src/view/province/anim-tables.gen.ts'
READ = MAIN / 'work/4-balance/readable/theocracy.real'
OBJD = MAIN / 'work/4-balance/theocracy.real.objdump'
GFX = REPO / 'port/src/view/province/tables.gen.ts'
SLOTS = (4, 6, 20, 44, 52, 62, 67)   # vtable: +0x18 ресурс/7, +0x20 vslot6 (включён ли слой), +0x58 каста, +0xb8, +0xd8, +0x100, +0x114 корм


def func_text(addr, cache={}):
    """Текст функции readable по адресу («// @ адрес» … «}»)."""
    if not cache:
        for f in [*READ.glob('*.c'), *(READ / '_other').glob('*.c')]:
            t = f.read_text(errors='replace')
            for m in re.finditer(r'^// @ ([0-9a-f]{8})', t, re.M):
                cache[m.group(1)] = (t, m.start())
    if addr not in cache:
        return ''
    t, i = cache[addr]
    return t[i:t.find('\n}\n', i) + 3]


def const_return(addr):
    """Функция вида «return n;» (vslot44 пирамид, vslot67 корма логова) → n; иначе None."""
    rs = re.findall(r'^\s+return (\w+);', func_text(addr), re.M)
    return int(rs[0], 0) if len(rs) == 1 else None


def bld_tables():
    """Тип постройки → группы слоёв (animGroupLen) и слоты vtable класса, ресурс/каста мастера."""
    starts = []
    for f in [*READ.glob('*.c'), *(READ / '_other').glob('*.c')]:
        for m in re.finditer(r'^// @ ([0-9a-f]{8})', f.read_text(errors='replace'), re.M):
            starts.append((int(m.group(1), 16), f.stem))
    starts.sort()
    keys = [a for a, _ in starts]
    pat = re.compile(r'^ ([0-9a-f]+):\tmovw +\$0x([0-9a-f]+),0x(7a|7c|7e|80|82)\(%e[a-z]+\)')
    groups = {}
    for line in OBJD.open():
        m = pat.match(line)
        if not m:
            continue
        a = int(m.group(1), 16)
        cls = starts[bisect.bisect_right(keys, a) - 1][1]
        if cls.startswith('cBld_'):
            groups.setdefault(cls, [0] * 5)[(int(m.group(3), 16) - 0x7a) // 2] = int(m.group(2), 16)
    # места слоёв: статические инициализаторы «_DAT_<адрес> = n;» (таблица +0xb/+0xf, по 8 байт на слой)
    init = {}
    for f in [*READ.glob('cBldReg_*.c'), *(READ / '_other').glob('*.c')]:
        for m in re.finditer(r'^\s+_?DAT_([0-9a-f]{8}) = (-?(?:0x[0-9a-f]+|\d+));', f.read_text(errors='replace'), re.M):
            init[int(m.group(1), 16)] = int(m.group(2), 0)
    fbin = BIN.read_bytes()
    gfx = json.loads(re.search(r'BUILDING_GFX: BuildingGfx\[\] = (\[.*?\]);\n', GFX.read_text(), re.S).group(1))
    out = []
    for g in gfx:
        f = READ / f'cBld_{g["name"]}.c'
        if not f.exists():
            out.append(None)
            continue
        t = f.read_text(errors='replace')
        sl = {}
        for k in SLOTS:
            m = re.search(rf'^//   \[ ?{k}\] \+0x[0-9a-f]+  ([0-9a-f]{{8}})', t, re.M)
            sl[k] = m.group(1) if m else None
        reg = READ / f'cBldReg_{g["name"]}.c'
        rt = reg.read_text(errors='replace') if reg.exists() else ''
        # ресурс/мастер: конструктор класса или (Farm2/Farm3) cBldReg_<класс>::CreateAt/LoadFromStream
        pr = re.search(r'(Prod|Mine)Building_SetProduction\(\w+,(\w+)(?:,(\w+))?', t + rt)
        res = int(pr.group(2), 0) if pr else None
        master = int(pr.group(3), 0) if pr and pr.group(1) == 'Prod' else None
        layers = []
        nm = re.search(r'this->animLayerCount = (\w+);', t)
        pm = re.search(r'\(&PTR_s_\w*_([0-9a-f]{8})\)\[uVar\d+\]', t)
        cm = re.search(r'\+ 0xb\) = \*\(undefined4 \*\)\(&DAT_([0-9a-f]{8}) \+ uVar\d+ \* 8\)', t)
        if nm and pm and cm:
            n, pa, ca = int(nm.group(1), 0), int(pm.group(1), 16), int(cm.group(1), 16)
            for k in range(n):
                sp = struct.unpack('<I', rd(fbin, pa + 4 * k, 4))[0]
                name = rd(fbin, sp, 64).split(b'\0')[0].decode('latin1')
                layers.append([name, init.get(ca + 8 * k), init.get(ca + 8 * k + 4)])
        # ветка +0x84 (FUN_081b20f0): u8 +0x84 класса и байты слоя +0 (режим: 0 ключ, иначе Add своей палитрой), +1 (пауза
        # после круга), +2 (флаг Create / вариант), u16 +7 (длина паузы) — константа или таблица .data по номеру слоя
        m84 = re.search(r'this->unk_84 = (\w+);', t)
        def lb(off):
            pat = (r'\*\*\(undefined1? \*\*\)\(this->animLayers \+ uVar\d+ \* 4\) = ' if off == 0 else
                   rf'\*\(undefined\d? \*\)\(\*\(int \*\)\(this->animLayers \+ uVar\d+ \* 4\) \+ {off}\) = ')
            m = re.search(pat + r'(?:\(&DAT_([0-9a-f]{8})\)\[uVar\d+\]|(\w+));', t)
            if not m:
                return [0] * len(layers)
            if m.group(1):
                a = int(m.group(1), 16)
                return list(rd(fbin, a, len(layers))) if off != 7 else [struct.unpack('<H', rd(fbin, a + 2 * k, 2))[0] for k in range(len(layers))]
            return [int(m.group(2), 0)] * len(layers)
        lay84 = [list(x) for x in zip(lb(0), lb(1), lb(2), lb(7))] if layers else []
        # extraAnimGroupLen u16[5] +0x230 (казармы, школы: конструктор класса), «первые слои шахты» u16 +0x190 (шахты),
        # educateForever u8 +0x22c (cBldReg_<класс> «+0x22c = n» или конструктор «educateForever = n»)
        extra = [0] * 5
        for m in re.finditer(r'this->extraAnimGroupLen(?:\[(\d)\])? = (\w+);', t):
            extra[int(m.group(1) or 0)] = int(m.group(2), 0)
        mf = re.search(r'\(this \+ 400\) = (\w+);', t)
        fv = re.findall(r'(?:0x22c\) = |educateForever = )(\w+);', t + rt)
        out.append(dict(type=g['type'], cls=f'cBld_{g["name"]}', groups=groups.get(f'cBld_{g["name"]}', [0] * 5), layers=layers,
                        s4=sl[4], s6=sl[6], s20=sl[20], s44=sl[44], s52=sl[52], s62=sl[62], resource=res, master=master,
                        extra=extra, mineFirst=int(mf.group(1), 0) if mf else 0, forever=int(fv[-1], 0) if fv else 0,
                        v44=const_return(sl[44]) if sl[44] else None, food=const_return(sl[67]) if sl[67] else None,
                        u84=int(m84.group(1), 0) if m84 else 0, lay84=lay84))
    return out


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
    caste_by_res = list(rd(f, 0x84c8f62, 7))
    blds = bld_tables()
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
        '/** DAT_084c8f62[ресурс]: каста мастера по ресурсу (cBuilding::vslot6 0x81b2f20 — счёт людей этой касты внутри). */',
        f'export const MASTER_BY_RESOURCE: readonly number[] = {caste_by_res};',
        '/** Постройка по типу (out/anim.md §3): groups — animGroupLen u16[5] (+0x7a, конструктор класса); s4…s62 — функции слотов',
        ' *  vtable +0x18, +0x20 (vslot6), +0x58, +0xb8, +0xd8, +0x100; resource/master — Prod/MineBuilding_SetProduction; layers — слои',
        ' *  [файл, x, y] (+0x14 из таблицы строк класса, +0xb/+0xf из таблицы мест — статический инициализатор); extra —',
        ' *  extraAnimGroupLen u16[5] +0x230 (казармы, школы); mineFirst — u16 +0x190 (шахты: слои, включённые всегда на стадиях 0/1);',
        ' *  forever — educateForever u8 +0x22c (cBldReg_*); v44 — что возвращает vslot44 (+0xb8, «return n»); food — vslot67',
        ' *  (+0x114, корм логова, «return n»); u84 — u8 +0x84 (ветка FUN_081b20f0), lay84 — по слоям [+0 режим, +1 пауза после круга,',
        ' *  +2, u16 +7 длина паузы]. null — класса нет. */',
        'export interface BldAnimClass { cls: string; groups: readonly number[]; layers: readonly (readonly [string, number | null, number | null])[]; s4: string; s6: string; s20: string; s44: string; s52: string; s62: string; resource: number | null; master: number | null; extra: readonly number[]; mineFirst: number; forever: number; v44: number | null; food: number | null; u84: number; lay84: readonly (readonly number[])[] }',
        'export const BLD_ANIM_CLASSES: readonly (BldAnimClass | null)[] = [',
        *[f'  {json.dumps({k: v for k, v in b.items() if k != "type"}, ensure_ascii=False)}, // {b["type"]}' if b else '  null,' for b in blds],
        '];',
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
