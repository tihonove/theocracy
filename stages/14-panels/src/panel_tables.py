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


CASTES = [
    'JudasPriest', 'Spearman', 'Jaguar', 'Shadow', 'Stonewarrior', 'MitemObj', 'Archer', 'Governor', 'Builder', None,
    'Comm1', None, None, 'Cortes', 'Kezmuves', 'Farmer', 'Agyus', 'Lovas', 'Musketas', 'Woodc',
    'Miner', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5', 'Slave', 'Swordsman', 'ChPriest', 'Lama', 'MoJaguar',
    'LamaDriver', 'Spy', 'Trader', 'Swordsman_Hero', 'Spearman_Hero', 'Archer_Hero', 'MainKnight', 'MainMusketeer', 'Vampire', 'BigVampire',
    'Dragonkiller', 'Dog',
]  # = CASTES загрузчика этапа 2 (savestate/man.ts; тест сверяет)

# Слоты vtable человека, нужные панели одного (cVOSelectedMan, FUN_080c7f40 / vslot6 0x80c9050; cVOManInfo):
#   +0x10 vslot2 — боец: полосы XP/ST/ATT/DEF (FUN_080c6080), кнопки holdpos/patrol (FUN_080c74b0);
#   +0x98 vslot36 — ведёт строй (панель строя FUN_080de8d0);
#   +0xb8 vslot44 — имя (строка english.sdb); +0xc8 vslot48 — портрет (cVOManPicOb::Paint);
#   +0xe0 vslot54 — в кого понизить, +0xe4 vslot55 — в кого повысить (0x2a — нельзя: кнопка недоступна, FUN_080c7e90).
#   +0xbc vslot45 — мирный (1) / войско (0): полосы здоровья Villagers/Army Province Info (FUN_0807b7e0, vtable[0x2f]).
MAN_SLOTS = {'soldier': 0x10, 'leads': 0x98, 'name': 0xb8, 'icon': 0xc8, 'demote': 0xe0, 'promote': 0xe4, 'infoFrame': 0xac, 'civil': 0xbc}


def vfunc(cls, slot):
    t = (READABLE / f'{cls}.c').read_text(errors='replace')
    m = re.search(r'//\s+\[\s*\d+\]\s+\+0x%x\s+([0-9a-f]{8})\s' % slot, t)
    addr = int(m.group(1), 16)
    for p in all_c():
        tt = p.read_text(errors='replace')
        if f'// @ {addr:08x}' in tt:
            return addr, func(tt, addr)
    raise SystemExit(f'нет функции {addr:x}')


def vvalue(body, loc, bm):
    """Значение слота: число / строка (ключ) / картинка; у жрецов — [обычный, верховный] (isHighPriest / vtable+0x8c);
    поле объекта — ('field', имя)."""
    def atom(s):
        s = s.strip()
        m = re.fullmatch(r'&?DAT_([0-9a-f]+)', s)
        if m:
            a = int(m.group(1), 16)
            if a in bm:
                return bm[a]
            if a - 0x10 in loc:
                return loc[a - 0x10]
        if re.fullmatch(r'0x[0-9a-f]+|\d+', s):
            return int(s, 0)
        m = re.fullmatch(r'this->(\w+)', s)
        if m:
            return ('field', m.group(1))
        return None
    rets = re.findall(r'return ([^;]+);', body)
    if len(rets) == 1 and atom(rets[0]) is not None:
        return atom(rets[0])
    # жрецы: if (this->isHighPriest == '\0') { x = A } else { x = B } / x = A; if (vtable+0x8c) x = B
    assigns = [atom(a) for a in re.findall(r'uVar\d = ([^;]+);|puVar\d = ([^;]+);', body) for a in a if a]
    assigns = [a for a in assigns if a is not None]
    if ('isHighPriest' in body or '+ 0x8c' in body) and len(assigns) == 2:
        return list(assigns)
    return ('code', None)


def man_classes(loc, bm):
    out = []
    for i, c in enumerate(CASTES):
        if not c:
            out.append(None)
            continue
        cls = 'cMitemObj' if c == 'MitemObj' else f'cMan_{c}'
        row = {}
        for k, s in MAN_SLOTS.items():
            addr, body = vfunc(cls, s)
            row[k] = vvalue(body, loc, bm)
            row[k + '@'] = addr
        out.append(row)
    return out


BINARY = MAIN / 'raw/installers/linux/theocracy.real'


def data_bytes(addr, n):
    """Байты .data исполняемого файла по адресу (ELF: секции по заголовкам)."""
    import struct
    b = BINARY.read_bytes()
    shoff, = struct.unpack_from('<I', b, 0x20)
    shentsize, shnum = struct.unpack_from('<HH', b, 0x2e)
    for i in range(shnum):
        _, _, _, sa, so, ss = struct.unpack_from('<IIIIII', b, shoff + i * shentsize)
        if sa <= addr < sa + ss:
            return b[so + addr - sa: so + addr - sa + n]
    raise SystemExit(f'адрес {addr:x} не в секциях')


BLD_SLOTS = {'resource': 0x18, 'mine': 0x7c, 'farm': 0x80, 'hut': 0x9c, 'animal': 0xa0, 'processor': 0xa4, 'store': 0xa8,
             'school': 0xac, 'barrack': 0xb0, 'hosp': 0xb4, 'pyramid': 0xb8, 'hweap': 0xc0, 'weap': 0xc4,
             'slaveWork': 0x68, 'cc': 0xcc, 'super': 0xc8}


def bld_classes():
    """Постройка по типу: слоты vtable cBld_<Тип>, по которым cVOBldPanel (FUN_080f9120) выбирает подпанель; мест — ключ
    selap из конструктора (cBuilding::cBuilding(this, поток, X_ROOM_FOR_PEOPLE))."""
    out = []
    for t in BUILDING_TYPES:
        p = READABLE / f'cBld_{t}.c'
        if not p.exists():
            out.append(None)
            continue
        row = {}
        for k, s in BLD_SLOTS.items():
            _, body = vfunc(f'cBld_{t}', s)
            r = re.findall(r'return ([^;]+);', body)
            v = r[-1].strip() if r else ''
            row[k] = int(v, 0) if re.fullmatch(r'0x[0-9a-f]+|\d+', v) else ('field' if v.startswith('this->') else 'code')
        # vslot30 (+0x80) = vslot31 (+0x84) || vslot35 (+0x94) || vslot36 (+0x98) — cBuilding::vslot30 0x81be440
        row['farm'] = int(any(vconst(f'cBld_{t}', q) == 1 for q in (0x84, 0x94, 0x98)))
        room = None
        for q in (p, READABLE / f'cBldReg_{t}.c'):
            if q.exists() and not room:
                m = re.search(r'Building\((?:this|[a-z]Var\d),param_\d,(\w+_ROOM_FOR_PEOPLE)\)', q.read_text(errors='replace'))
                room = m.group(1) if m else None
        row['room'] = room
        # +0xba: касты «людей в постройке» (cVOBldMIB FUN_080e16f0) — 3 байта .data из конструктора типа
        m = re.search(r'this \+ 0xba\) = \(&DAT_([0-9a-f]+)\)\[', p.read_text(errors='replace'))
        row['castes'] = list(data_bytes(int(m.group(1), 16), 3)) if m else None
        # цена стройки (cost[k] = КЛЮЧ selap) — cVOBldConstr (FUN_081be530 / +0x15c)
        txt = p.read_text(errors='replace')
        row['cost'] = {}
        for m in re.finditer(r'this->cost\[(\d)\] = (\w+);', txt):
            v = m.group(2)
            if re.fullmatch(r'[a-z]Var\d+', v):  # uVarN = КЛЮЧ; выше в той же функции
                prev = re.findall(re.escape(v) + r' = ([A-Z][A-Z0-9_]+);', txt[txt.rfind('\n// @ ', 0, m.start()):m.start()])
                v = prev[-1] if prev else None
            if v:
                row['cost'][int(m.group(1))] = v
        if row['resource'] == 'field':  # cProdBuilding/cMineBuilding: this->resource из …_SetProduction(this, ресурс, …)
            for q in (p, READABLE / f'cBldReg_{t}.c'):
                m = q.exists() and re.search(r'(?:Prod|Mine)Building_SetProduction\((?:this|[a-z]Var\d),(\d+),', q.read_text(errors='replace'))
                if m:
                    row['resource'] = int(m.group(1))
                    break
        out.append(row)
    return out


def vconst(cls, slot):
    _, body = vfunc(cls, slot)
    r = re.findall(r'return ([^;]+);', body)
    return int(r[-1], 0) if len(r) == 1 and re.fullmatch(r'0x[0-9a-f]+|\d+', r[-1].strip()) else None


def info_man_slots():
    """FUN_0807f4a0: место человека в списке Province Info по касте; у жрецов [обычный, верховный] (vtable+0x8c);
    0x2a — не показывать."""
    text = (READABLE / '_other/08070000-0807ffff.c').read_text(errors='replace')
    f = func(text, 0x0807f4a0)
    out = [0x2a] * 42
    blocks = re.split(r'\n\s*(?=case |default:)', f)
    for b in blocks:
        m = re.match(r'case (0x[0-9a-f]+|\d+):', b.strip())
        if not m:
            continue
        vals = [int(v, 0) for v in re.findall(r'uVar2 = (0x[0-9a-f]+|\d+);', b)]
        c = int(m.group(1), 0)
        if c < 42 and vals:
            out[c] = vals[0] if len(vals) == 1 else vals[:2]
    return out


def school_caste_texts(loc):
    """FUN_080e3ab0: *(param_1 + 0x364 + каста·4) = текст BLDTEXT_* — имя касты в «Next …» (cVOBldPalace::vslot1)."""
    text = (READABLE / '_other/080e0000-080effff.c').read_text(errors='replace')
    f = func(text, 0x080e3ab0)
    out = [None] * 42
    for m in re.finditer(r'\(param_1 \+ (0x[0-9a-f]+|\d+)\) = DAT_([0-9a-f]+);', f):
        off = int(m.group(1), 0)
        if 0x364 <= off < 0x364 + 42 * 4 and (off - 0x364) % 4 == 0:
            out[(off - 0x364) // 4] = loc.get(int(m.group(2), 16) - 0x10)
    return out


def lead_castes():
    """FUN_08099190 (CanLead): кого может вести каста — PTR_DAT_084c9ee0[каста] → дескриптор, +0x14 → строка каст до '*';
    указатель +0x14 пишет статическая инициализация cMan_<Класс> («_DAT_<дескр.+0x14> = &DAT_строка»)."""
    import struct
    rx = {}
    for q in READABLE.glob('cMan*.c'):
        for m in re.finditer(r'_DAT_([0-9a-f]{8}) = &DAT_([0-9a-f]{8});', q.read_text(errors='replace')):
            rx[int(m.group(1), 16)] = int(m.group(2), 16)
    out = []
    for c in range(42):
        d, = struct.unpack('<I', data_bytes(0x084c9ee0 + 4 * c, 4))
        a = rx.get(d + 0x14) if d else None
        if a is None:
            out.append(None)
            continue
        b = data_bytes(a, 64)
        out.append(list(b[:b.index(b'*')]))
    return out


def ts_val(v):
    if isinstance(v, list):
        return '[' + ', '.join(ts_val(x) for x in v) + ']'
    if isinstance(v, tuple):
        return 'null'  # поле объекта / код: разбирает man.ts (герои cHero, Comm1, предмет)
    if isinstance(v, str):
        return repr(v)
    return str(v)


ARRAYS = [
    ('BLD_ICONS', 0x085aa940, 0x3a, 'Картинка постройки по типу (cVOBuildingInfo::vslot1 0x80c3a00: DAT_085aa940 + тип·0x4c), 0x3a типов.'),
    ('MAN_BG', 0x085a9680, 8, 'Фон портрета человека по племени (cVOManPicOb::Paint 0x80d6a60: DAT_085a9680 + min(племя, 7)·0x4c; нажатый — DAT_085a9420).'),
    ('MAN_BG_DOWN', 0x085a9420, 8, 'Нажатый фон портрета по племени (cVOManPic::Paint 0x80d6450: DAT_085a9420 + min(племя, 7)·0x4c).'),
    ('CASTE_ICONS', 0x085a9ae0, 42, 'Значок касты (люди в постройке cVOBldMIB::vslot1 0x80e1020, портрет cVOBldManPic::vslot1 0x80e0740: DAT_085a9ae0 + каста·0x4c).'),
    ('CASTE_ICON_BG', 0x085a99e0, 3, 'Фон портрета cVOBldManPic::vslot1 0x80e0740: DAT_085a99e0 + (каста % 3)·0x4c.'),
    ('RES_ICONS', 0x085a79a0, 7, 'Значок ресурса (cVOGadgetNumber со значком: food.raw + ресурс·0x4c — cVOBldProducer::vslot2 0x80e4df0, cVOBldStore 0x80e66f0).'),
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
    # люди: слоты vtable по касте (панель одного cVOSelectedMan)
    loc = locale_keys()
    lines.append('')
    lines.append('/** Человек по касте — слоты vtable класса (cMan_<Класс>), нужные панели одного (cVOSelectedMan FUN_080c7f40,')
    lines.append(' *  vslot6 0x80c9050; cVOManInfo FUN_080c6080, vslot1 0x80c6980; cVOManPicOb::Paint 0x80d6a60; FUN_080c7e90):')
    lines.append(' *  soldier +0x10 (боец: XP/ST/ATT/DEF, holdpos/patrol), leads +0x98 (ведёт строй), name +0xb8 (ключ english.sdb),')
    lines.append(' *  icon +0xc8 (портрет), demote +0xe0 / promote +0xe4 (каста; 0x2a — нельзя). Массив [обычный, верховный] —')
    lines.append(' *  жрецы (isHighPriest); null — значение из поля объекта (Comm1 troopCaste, cFormationLeader, cHero heroId,')
    lines.append(' *  cMitemObj предмет) — разбирает province/man.ts. */')
    lines.append('export interface ManClassDef { soldier: number | null; leads: number | null; name: string | readonly string[] | null;')
    lines.append('  icon: string | readonly string[] | null; demote: number | readonly number[] | null; promote: number | readonly number[] | null;')
    lines.append('  /** +0xac (vslot41): кадр data/teamh/people.spn в списке людей Province Info (FUN_0807b7e0). */ infoFrame: number | readonly number[] | null;')
    lines.append('  /** +0xbc (vslot45): 1 — мирный (полоса Villagers), 0 — войско (Army) — здоровье Province Info (FUN_0807b7e0). */ civil: number | readonly number[] | null }')
    lines.append('export const MAN_CLASSES: readonly (ManClassDef | null)[] = [')
    for i, r in enumerate(man_classes(loc, bm)):
        if r is None:
            lines.append(f'  null, // {i}')
            continue
        f = ', '.join(f'{k}: {ts_val(r[k])}' for k in MAN_SLOTS)
        lines.append(f'  {{ {f} }}, // {i} {CASTES[i]} (+0xb8 0x{r["name@"]:x}, +0xc8 0x{r["icon@"]:x})')
    lines.append('];')
    lines.append('')
    lines.append('/** Герои cHero (vslot44 0x80b2b00 / vslot48 0x80b2d00): heroId 1…16 — имя DAT_085a41e0 + (id − 1)·0x18,')
    lines.append(' *  портрет DAT_085a3a00 + (id − 1)·0x4c. */')
    lines.append('export const HERO_NAMES: readonly (string | null)[] = [' + ', '.join(repr(loc.get(0x085a41e0 + i * 0x18)) if loc.get(0x085a41e0 + i * 0x18) else 'null' for i in range(16)) + '];')
    lines.append('export const HERO_ICONS: readonly (string | null)[] = [' + ', '.join(repr(bm.get(0x085a3a00 + i * 0x4c)) if bm.get(0x085a3a00 + i * 0x4c) else 'null' for i in range(16)) + '];')
    lines.append('/** Герой без heroId — по касте (0x21 Swordsman_Hero, 0x22 Spearman_Hero, 0x23 Archer_Hero): [имя, портрет]. */')
    hero0 = {0x21: (0x085a43d8, 0x085a3cac), 0x22: (0x085a43c0, 0x085a3b30), 0x23: (0x085a43a8, 0x085a3d44)}
    lines.append('export const HERO0: Readonly<Record<number, readonly [string, string]>> = { ' + ', '.join(
        f'0x{k:x}: [{loc[n]!r}, {bm[p]!r}]' for k, (n, p) in hero0.items()) + ' };')
    lines.append('/** Предмет-человек cMitemObj (vslot44 0x8242a90 / vslot48 0x8242b20) без предмета: [имя, портрет]. */')
    lines.append(f"export const MITEM_EMPTY: readonly [string, string] = [{loc[0x08667224]!r}, {bm[0x086671c0]!r}];")
    import struct
    mib = struct.unpack('<9i', data_bytes(0x084c9000, 36))
    lines.append('')
    lines.append('/** Места значков каст cVOBldMIB (FUN_080e16f0 / vslot1: DAT_084c9000 + (n − 1)·0xc + k·4) — x при n видимых кастах. */')
    lines.append('export const MIB_SLOTS: readonly (readonly number[])[] = [' + ', '.join('[' + ', '.join(str(x) for x in mib[i * 3:i * 3 + n]) + ']' for i, n in ((0, 1), (1, 2), (2, 3))) + '];')
    rc = list(data_bytes(0x084c8f62, 7))
    lines.append('/** Каста мастера по ресурсу постройки (vtable+0x18): DAT_084c8f62[ресурс] — счётчик mester (cVOBuildingInfo::vslot2 0x80c34d0). */')
    lines.append('export const MASTER_BY_RESOURCE: readonly number[] = [' + ', '.join(str(x) for x in rc) + '];')
    caps = struct.unpack('<5i', data_bytes(0x084c861d, 20))
    lines.append('/** Пределы полос человека (.data 0x84c861d: CAP_HP, CAP_ST, CAP_ATT, CAP_DEF, следующее слово) — balance/combat.md §2. */')
    lines.append('export const DATA_CAPS: readonly number[] = [' + ', '.join(str(x) for x in caps) + '];')
    lines.append('')
    lines.append('/** Постройка по типу — слоты vtable cBld_<Тип> (FUN_080f9120 выбирает подпанель): resource +0x18 (7 — нет; null —')
    lines.append(' *  поле объекта), mine +0x7c, farm +0x80 (null — по полю), hut +0x9c, animal +0xa0, processor +0xa4, store +0xa8,')
    lines.append(' *  school +0xac, barrack +0xb0, hosp +0xb4, pyramid +0xb8, hweap +0xc0, weap +0xc4, slaveWork +0x68, cc +0xcc;')
    lines.append(' *  у производящих resource — из …Building_SetProduction(this, ресурс, …); room — ключ selap мест (+0xaa);')
    lines.append(' *  super +0xc8 (особая постройка: без сноса, cVOBldSuper); castes — +0xba (касты cVOBldMIB, .data конструктора);')
    lines.append(' *  cost — ключи selap цены стройки по ресурсу (cost[k], cVOBldConstr). */')
    lines.append('export interface BldClassDef { ' + '; '.join(f'{k}: number | null' for k in BLD_SLOTS) + '; room: string | null; castes: readonly number[] | null; cost: Readonly<Record<number, string>> }')
    lines.append('export const BLD_CLASSES: readonly (BldClassDef | null)[] = [')
    for i, r in enumerate(bld_classes()):
        if r is None:
            lines.append(f'  null, // {i} {BUILDING_TYPES[i]}')
            continue
        f = ', '.join(f"{k}: {r[k] if isinstance(r[k], int) else 'null'}" for k in BLD_SLOTS)
        cs = '[' + ', '.join(map(str, r['castes'])) + ']' if r['castes'] else 'null'
        cost = '{ ' + ', '.join(f"{k}: '{v}'" for k, v in sorted(r['cost'].items())) + ' }' if r['cost'] else '{}'
        lines.append(f"  {{ {f}, room: {repr(r['room']) if r['room'] else 'null'}, castes: {cs}, cost: {cost} }}, // {i} {BUILDING_TYPES[i]}")
    lines.append('];')
    lines.append('')
    lines.append('/** Место человека в списке людей Province Info по касте (FUN_0807f4a0; [обычный, верховный] — жрецы; 0x2a — нет). */')
    lines.append('export const INFO_MAN_SLOT: readonly (number | readonly number[])[] = [' + ', '.join(str(x) if isinstance(x, int) else '[' + ', '.join(map(str, x)) + ']' for x in info_man_slots()) + '];')
    lines.append('/** Кадр data/teamh/highpriests.spn верховного жреца по касте (FUN_0807b7e0: local_134c[0, 0x15…0x18] = 0, 1…4). */')
    lines.append('export const INFO_HIGHPRIEST_FRAME: Readonly<Record<number, number>> = { 0: 0, 0x15: 1, 0x16: 2, 0x17: 3, 0x18: 4 };')
    lines.append('/** Каста — лидер отряда (IS_LEADER_CASTE, .data 0x84c7740, 42 байта; SelectedMen_CanFormSquad 0x81c4930, FUN_081c4bb0). */')
    lines.append('export const LEADER_CASTE: readonly number[] = [' + ', '.join(str(x) for x in data_bytes(0x084c7740, 42)) + '];')
    lines.append('/** Кого может вести каста (FUN_08099190 CanLead: строка каст дескриптора PTR_DAT_084c9ee0[каста] + 0x14 до «*»); null — нет строки. */')
    lines.append('export const LEADS: readonly (readonly number[] | null)[] = [' + ', '.join('null' if x is None else '[' + ', '.join(map(str, x)) + ']' for x in lead_castes()) + '];')
    lines.append('/** Имя обучаемой касты для «Next …» (FUN_080e3ab0: +0x364 + каста·4 = текст). */')
    lines.append('export const SCHOOL_CASTE_TEXT: readonly (string | null)[] = [' + ', '.join(repr(x) if x else 'null' for x in school_caste_texts(loc)) + '];')
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text('\n'.join(lines) + '\n')
    missing = [o for p in pages for o, _ in p if o not in by]
    print(f'{len(btns)} кнопок, страницы {[len(p) for p in pages]} → {OUT}', 'НЕТ КНОПОК ' + str(missing) if missing else '')


if __name__ == '__main__':
    main()
