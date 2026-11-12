#!/usr/bin/env python3
"""Раскладка псевдокода по классам + таблицы имён и классов.

    layout.py <work> <out>

<work>/facts/<bin>.json   — elffacts.py
<work>/ghidra-out/<bin>/  — DumpAll.java: functions.tsv, refs.tsv, decomp.c
Пишет:
  <work>/decomp/<bin>/<Класс>.c, <work>/decomp/<bin>/_other/<диапазон>.c
  <work>/index/functions.tsv (полный индекс функций)
  <out>/names.tsv, <out>/names-report.md, <out>/classes.tsv
Всё детерминировано: сортировки по адресу/имени, без дат и абсолютных путей.
"""
import json
import os
import re
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from demangle import demangle  # noqa: E402
from subsystems import SUBSYSTEMS, classify  # noqa: E402

BINS = ['theocracy.real', 'libmvos.so.0.9', 'libmvos_vvc_x.so.0.9', 'libmvos_keyboard_x.so.0.9',
        'libmvos_mouse_x.so.0.9', 'libmvos_pointer_x.so.0.9']
BUILTIN_TYPES = {'bool', 'char', 'signed char', 'unsigned char', 'short', 'unsigned short', 'int',
                 'unsigned int', 'long', 'unsigned long', 'long long', 'unsigned long long', 'float',
                 'double', 'long double', 'void', 'wchar_t'}
CHUNK = 0x10000
# Точечные поправки привязки функция -> класс (эвристика «вызовы» отнесла их к вызывающему классу).
CLASS_OVERRIDE = {
    ('theocracy.real', 0x081ae4d0): ('cVOTime', 'конструктор ползунка времени (пределы 1..100, пишет поля cVOTime); '
                                                'вызывается из загрузки Realm'),
    ('theocracy.real', 0x081fba80): ('cRealm', 'загрузка объекта Realm (поля +0x1408, +0x1468, +0x1f394; '
                                               'вызов из iScenario::vslot3)'),
    ('theocracy.real', 0x081fb920): ('cRealm', 'сохранение объекта Realm (пишет те же поля в поток; '
                                               'вызов из iScenario::vslot2)'),
    ('theocracy.real', 0x081fc270): ('cRealm', 'после загрузки Realm: связывает перекрёстки, дороги, провинции (+0x1490, +0x147c, +0x1468)'),
    ('theocracy.real', 0x081fc4b0): ('cRealm', 'конструктор объекта Realm: пишет vptr cRealm (08396ad8) в +0x1f3b0, создаёт cRealmShell, коллекции'),
}


def split_top(s, sep='::'):
    """Разбить по sep вне <> и ()."""
    out, depth, cur, i = [], 0, '', 0
    while i < len(s):
        c = s[i]
        if c in '<(':
            depth += 1
        elif c in '>)':
            depth -= 1
        if depth == 0 and s.startswith(sep, i):
            out.append(cur)
            cur = ''
            i += len(sep)
            continue
        cur += c
        i += 1
    out.append(cur)
    return out


def qual_of(dem):
    """Класс и короткое имя из раскодированного имени функции. -> (класс|None, короткое)."""
    if dem is None:
        return None, None
    m = re.match(r'virtual function thunk \(delta:-?\d+\) for (.*)$', dem)
    if m:
        c, s = qual_of(m.group(1))
        return c, (s + '__thunk') if s else None
    if dem.endswith(' type_info function') or dem.endswith(' type_info node'):
        t = dem.rsplit(' type_info ', 1)[0]
        return (None if t in BUILTIN_TYPES else t), (t + '::__tf')
    if dem.startswith('global constructors keyed to') or dem.startswith('global destructors keyed to'):
        return None, None
    # отрезать аргументы: последняя '(' на верхнем уровне
    depth = 0
    cut = None
    for i, c in enumerate(dem):
        if c == '<':
            depth += 1
        elif c == '>':
            depth -= 1
        elif c == '(' and depth == 0:
            cut = i
            break
    head = dem[:cut] if cut is not None else dem
    parts = split_top(head)
    if len(parts) == 1:
        return None, head
    return '::'.join(parts[:-1]), head


def safe(s):
    s = re.sub(r'[^A-Za-z0-9_]+', '_', s).strip('_')
    return s or '_'


def last_comp(cls):
    p = split_top(cls)[-1]
    return p.split('<', 1)[0]


class Bin:
    def __init__(self, work, name):
        self.name = name
        self.facts = json.load(open(os.path.join(work, 'facts', name + '.json')))
        self.base = self.facts.get('ghidra_base', 0)
        g = os.path.join(work, 'ghidra-out', name)
        self.funcs = {}       # elf addr -> dict
        t0, t1 = (int(x, 16) for x in self.facts['text'])
        self.text = (t0, t1)
        for line in open(os.path.join(g, 'functions.tsv'), encoding='utf-8'):
            ent, gname, thunk, ext, body = line.rstrip('\n').split('\t')
            a = int(ent, 16) - self.base
            if not (t0 <= a < t1):
                continue
            ranges = []
            for r in body.split(','):
                if r:
                    x, y = r.split('-')
                    ranges.append((int(x, 16) - self.base, int(y, 16) - self.base))
            self.funcs[a] = dict(addr=a, gname=gname, ranges=ranges, raw=None, dem=None, short=None,
                                 nsrc=None, cls=None, csrc=None, note=None)
        self.calls_to = defaultdict(set)    # callee -> callers
        self.calls_from = defaultdict(set)
        self.datarefs = defaultdict(set)    # func -> адреса данных
        for line in open(os.path.join(g, 'refs.tsv'), encoding='utf-8'):
            f, src, kind, tgt = line.rstrip('\n').split('\t')
            fa = int(f, 16) - self.base
            if tgt.startswith('ext:'):
                continue
            ta = int(tgt, 16) - self.base
            if kind == 'C' or (kind == 'J' and ta in self.funcs and ta != fa):
                if ta in self.funcs:
                    self.calls_to[ta].add(fa)
                    self.calls_from[fa].add(ta)
            else:
                self.datarefs[fa].add(ta)
        self.code = {}
        cur = None
        buf = []
        for line in open(os.path.join(g, 'decomp.c'), encoding='utf-8'):
            if line.startswith('//@@FUNC '):
                if cur is not None:
                    self.code[cur] = ''.join(buf)
                cur = int(line[9:].strip(), 16) - self.base
                buf = []
            else:
                buf.append(line)
        if cur is not None:
            self.code[cur] = ''.join(buf)
        self.plt = {int(a, 16): n for a, n in self.facts['plt'].items()}


def main():
    work, out = sys.argv[1], sys.argv[2]
    bins = [Bin(work, b) for b in BINS if os.path.exists(os.path.join(work, 'facts', b + '.json'))]
    byname = {b.name: b for b in bins}
    engine_classes = set()

    # ---- классы и иерархия (глобально; база — из того бинарника, где есть RTTI) ----
    cls_info = {}   # (bin, cls) -> dict
    bases_global = {}
    for b in bins:
        for c in b.facts['classes']:
            if c['name'] in BUILTIN_TYPES:
                continue
            cls_info[(b.name, c['name'])] = dict(rtti=c['kind'] != '?', bases=c['bases'], vtables=c['vtables'],
                                                kind=c['kind'])
            if c['kind'] != '?' and (c['name'] not in bases_global or b.name.startswith('libmvos')):
                bases_global[c['name']] = [x['name'] for x in c['bases']]
            if b.name != 'theocracy.real':
                engine_classes.add(c['name'])

    def bases_of(c):
        return bases_global.get(c, [])

    depth_cache = {}

    def depth(c, stack=()):
        if c in depth_cache:
            return depth_cache[c]
        if c in stack:
            return 0
        bs = bases_of(c)
        d = 0 if not bs else 1 + max(depth(x, stack + (c,)) for x in bs)
        depth_cache[c] = d
        return d

    def ancestors(c):
        res, todo = set(), list(bases_of(c))
        while todo:
            x = todo.pop()
            if x not in res:
                res.add(x)
                todo.extend(bases_of(x))
        return res

    # ---- имена из символов ----
    name_rows = []   # для names.tsv
    for b in bins:
        func_syms = defaultdict(list)
        for addr, name, kind, bind in b.facts['symbols']:
            a = int(addr, 16)
            if kind == 'func' and a in b.funcs:
                func_syms[a].append((0 if bind == 'global' else 1, name))
        for a, lst in func_syms.items():
            lst.sort()
            f = b.funcs[a]
            f['raw'] = lst[0][1]
            f['aliases'] = [n for _, n in lst[1:]]
            d = demangle(f['raw'])
            f['dem'] = d if d is not None else f['raw']
            f['nsrc'] = 'symbol'
    # ---- __tf ----
    for b in bins:
        for c in b.facts['classes']:
            for t in c['tf']:
                a = int(t, 16)
                f = b.funcs.get(a)
                if f is not None and f['dem'] is None:
                    f['dem'] = f"{c['name']} type_info function"
                    f['nsrc'] = 'rtti'

    # ---- vtable: имена слотов ----
    primary = {}   # cls -> (bin, vtable dict) — первая главная vtable (сначала libmvos)
    vt_by_bin = {}
    for b in sorted(bins, key=lambda x: (x.name == 'theocracy.real', x.name)):
        vt_by_bin[b.name] = b.facts['vtables']
        for v in b.facts['vtables']:
            if v['off'] == 0 and v['cls'] not in primary:
                primary[v['cls']] = (b, v)

    def entry_name(b, e):
        """Раскодированное имя записи vtable (если известно)."""
        if e.startswith('ext:'):
            n = e[4:]
            return demangle(n) or n
        a = int(e, 16)
        if a in b.plt:
            n = b.plt[a]
            return demangle(n) or n
        f = b.funcs.get(a)
        if f is not None and f['nsrc'] == 'symbol':
            return f['dem']
        return None

    def slot_method(cls, k, seen=()):
        """Метод слота k у класса или его предков: 'Имя(аргументы)' или None."""
        if cls in seen:
            return None
        p = primary.get(cls)
        if p is not None:
            b, v = p
            if k < len(v['entries']):
                d = entry_name(b, v['entries'][k])
                if d:
                    c, short = qual_of(d)
                    if c is not None and d.startswith(c + '::'):
                        return d[len(c) + 2:]
        for base in bases_of(cls)[:1]:
            r = slot_method(base, k, seen + (cls,))
            if r:
                return r
        return None

    def base_at(cls, off):
        info = None
        for b in bins:
            info = cls_info.get((b.name, cls)) or info
        if info:
            for x in info['bases']:
                if x['off'] == off:
                    return x['name']
        return None

    # кандидаты имён функций из vtable
    for b in bins:
        occ = defaultdict(list)   # addr -> [(prim?, depth, cls, refcls, k, off)]
        for v in b.facts['vtables']:
            ref = v['cls'] if v['off'] == 0 else base_at(v['cls'], -v['off'])
            for k, e in enumerate(v['entries']):
                if e.startswith('ext:'):
                    continue
                a = int(e, 16)
                if a in b.funcs:
                    occ[a].append((0 if v['off'] == 0 else 1, depth(v['cls']), v['cls'], ref, k, v['off']))
        b.vt_occ = occ
        for a, lst in sorted(occ.items()):
            f = b.funcs[a]
            lst.sort()
            prim, _, cls, ref, k, off = lst[0]
            f['vslots'] = [(c, k2, o) for _, _, c, _, k2, o in lst]
            if f['dem'] is not None:
                continue
            if prim == 0:
                if k == 0:
                    f['dem'] = f'{cls}::~{last_comp(cls)}(void)'
                else:
                    m = slot_method(cls, k)
                    f['dem'] = f'{cls}::{m}' if m else f'{cls}::vslot{k}()'
                f['nsrc'] = 'vtable'
            else:
                if ref is None:
                    m = None
                elif k == 0:
                    m = f'~{last_comp(cls)}(void)'
                else:
                    m = slot_method(ref, k)
                m = m or f'vslot{k}()'
                f['dem'] = f'virtual function thunk (delta:{off}) for {cls}::{m}'
                f['nsrc'] = 'vtable'

    # ---- конструкторы по записи vptr ----
    # Конструктор (или невиртуальный деструктор) класса C пишет vptr C в *this (param_1).
    # Если vptr пишется не в param_1 — объект создаётся внутри функции (встроенный конструктор):
    # имя не даём, только пометку.
    hexrx = re.compile(r'_([0-9a-f]{8})\b')
    vtsymrx = re.compile(r'__vt_[A-Za-z0-9_]+')
    for b in bins:
        vt_cls = {}
        vt_sym = {}
        for v in b.facts['vtables']:
            a = int(v['addr'], 16)
            for x in (a, a + 8):
                vt_cls[x] = (v['cls'], v['off'])
            if v['sym']:
                vt_sym[re.sub(r'[.$]', '_', v['sym'])] = a
        for a in sorted(b.funcs):
            f = b.funcs[a]
            if f['dem'] is not None:
                continue
            S = sorted({vt_cls[x][0] for x in b.datarefs.get(a, ()) if x in vt_cls})
            if not S:
                continue
            this_cls = set()
            for line in b.code.get(a, '').splitlines():
                if '=' not in line or '==' in line:
                    continue
                lhs, rhs = line.split('=', 1)
                if not re.search(r'\bparam_1\b', lhs):
                    continue
                for h in hexrx.findall(rhs):
                    x = int(h, 16) - b.base
                    if x in vt_cls:
                        this_cls.add(vt_cls[x][0])
                for t in vtsymrx.findall(rhs):
                    if t in vt_sym:
                        this_cls.add(vt_cls[vt_sym[t]][0])
            T = sorted(this_cls)
            best = [c for c in T if all(o == c or o in ancestors(c) for o in T)]
            if len(best) == 1:
                c = best[0]
                f['dem'] = f'{c}::{last_comp(c)}(?)'
                f['nsrc'] = 'vptr'
                f['note'] = 'пишет vptr в *this: конструктор (или невиртуальный деструктор)'
            else:
                f['note'] = 'создаёт объекты (пишет vptr): ' + ', '.join(S[:8]) + (' …' if len(S) > 8 else '')

    # ---- классы функций ----
    known_cls = set(c for (_, c) in cls_info)
    for b in bins:
        for a in sorted(b.funcs):
            f = b.funcs[a]
            c, short = qual_of(f['dem'])
            f['short'] = short
            if c is not None:
                f['cls'] = c
                f['csrc'] = 'имя'
                known_cls.add(c)
                if b.name != 'theocracy.real':
                    engine_classes.add(c)
    # соседи: между двумя функциями одного класса
    for b in bins:
        addrs = sorted(b.funcs)
        strong = [(a, b.funcs[a]['cls']) for a in addrs if b.funcs[a]['cls']]
        idx = 0
        prev = None
        for a in addrs:
            f = b.funcs[a]
            while idx < len(strong) and strong[idx][0] <= a:
                prev = strong[idx][1]
                idx += 1
            if f['cls'] is None:
                nxt = strong[idx][1] if idx < len(strong) else None
                if prev is not None and prev == nxt:
                    f['cls'] = prev
                    f['csrc'] = 'соседи'
    # вручную: точечные поправки, где эвристика «вызовы» ошибается (до неё, чтобы не тянуть за собой
    # вызываемые функции в чужой класс). Причины — в комментариях.
    for (bn, a), (c, why) in CLASS_OVERRIDE.items():
        if bn in byname and a in byname[bn].funcs:
            f = byname[bn].funcs[a]
            if f['csrc'] in (None, 'соседи', 'вызовы'):
                f['cls'] = c
                f['csrc'] = 'вручную'
                f['note'] = (f['note'] + '; ' if f['note'] else '') + 'класс задан вручную: ' + why
    # вызовы: все вызывающие — методы одного класса
    for b in bins:
        changed = True
        while changed:
            changed = False
            for a in sorted(b.funcs):
                f = b.funcs[a]
                if f['cls'] is not None:
                    continue
                callers = b.calls_to.get(a)
                if not callers:
                    continue
                cs = {b.funcs[x]['cls'] for x in callers if x in b.funcs}
                if len(cs) == 1 and None not in cs:
                    f['cls'] = cs.pop()
                    f['csrc'] = 'вызовы'
                    changed = True

    # ---- карта переименований для псевдокода ----
    def c_ident(f):
        s = f['short']
        if not s:
            return None
        if f['nsrc'] == 'vtable' and f['dem'].startswith('virtual function thunk'):
            return s
        return s

    for b in bins:
        ren = {}
        for a, f in b.funcs.items():
            ci = c_ident(f)
            if not ci:
                continue
            ga = a + b.base
            ren[f'FUN_{ga:08x}'] = ci
            ren[f'thunk_FUN_{ga:08x}'] = 'thunk_' + ci
            if f['raw']:
                ren[re.sub(r'[.$]', '_', f['raw'])] = ci
                for al in f.get('aliases', []):
                    ren[re.sub(r'[.$]', '_', al)] = ci
        # импорты и прочие символы (vtable, ti) — по всем символам бинарника
        for addr, name, kind, bind in b.facts['symbols']:
            k = re.sub(r'[.$]', '_', name)
            if k in ren:
                continue
            d = demangle(name)
            if d is None:
                continue
            if d.endswith(' virtual table'):
                ren[k] = 'vtable_' + safe(d[:-14])
            elif d.endswith(' type_info node'):
                ren[k] = 'typeinfo_' + safe(d[:-15])
            else:
                c, short = qual_of(d)
                if short:
                    ren[k] = short
        for n in b.plt.values():
            k = re.sub(r'[.$]', '_', n)
            d = demangle(n)
            if d and k not in ren:
                c, short = qual_of(d)
                if short:
                    ren[k] = short
                elif d.endswith(' type_info node'):
                    ren[k] = 'typeinfo_' + safe(d[:-15])
        for v in b.facts['vtables']:
            a = int(v['addr'], 16) + b.base
            for x in (a, a + 8):
                for pre in ('PTR_FUN_', 'PTR_LAB_', 'PTR_', 'DAT_', 'PTR_thunk_FUN_'):
                    ren.setdefault(f'{pre}{x:08x}', 'vtable_' + safe(v['path']) + ('' if x == a else '_vptr'))
        for c in b.facts['classes']:
            if c['ti']:
                ga = int(c['ti'], 16) + b.base
                ren.setdefault(f'DAT_{ga:08x}', 'typeinfo_' + safe(c['name']))
        b.ren = ren

    tok = re.compile(r'[A-Za-z_][A-Za-z0-9_]*')

    def rewrite(b, text):
        return tok.sub(lambda m: b.ren.get(m.group(0), m.group(0)), text)

    # ---- подсистемы классов ----
    def subsystem(c, binname):
        bn = binname
        if binname == 'theocracy.real' and c in engine_classes:
            bn = 'libmvos.so.0.9'
        s, how = classify(c, bn, bases_of)
        return s, how

    # ---- запись псевдокода ----
    dec = os.path.join(work, 'decomp')
    files_of = {}
    for b in bins:
        d = os.path.join(dec, b.name)
        os.makedirs(os.path.join(d, '_other'), exist_ok=True)
        groups = defaultdict(list)
        for a in sorted(b.funcs):
            f = b.funcs[a]
            if f['cls']:
                groups[('cls', f['cls'])].append(a)
            else:
                groups[('other', a // CHUNK * CHUNK)].append(a)
        used = {}
        for key in sorted(groups, key=lambda k: (k[0], str(k[1]))):
            if key[0] == 'cls':
                fn = safe(key[1])
                n = 2
                base_fn = fn
                while fn.lower() in used:
                    fn = f'{base_fn}_{n}'
                    n += 1
                used[fn.lower()] = key
                rel = f'{b.name}/{fn}.c'
            else:
                lo = key[1]
                rel = f'{b.name}/_other/{lo:08x}-{lo + CHUNK - 1:08x}.c'
            for a in groups[key]:
                b.funcs[a]['file'] = rel
            files_of[(b.name, key)] = rel
        # содержимое
        for key, addrs in sorted(groups.items(), key=lambda kv: files_of[(b.name, kv[0])]):
            rel = files_of[(b.name, key)]
            lines = []
            if key[0] == 'cls':
                c = key[1]
                info = cls_info.get((b.name, c))
                sub, how = subsystem(c, b.name)
                lines.append(f'// Класс {c} — {b.name}')
                lines.append(f'// подсистема: {sub} ({how})')
                bs = bases_of(c)
                if info and info['bases']:
                    lines.append('// базы: ' + ', '.join(
                        f"{x['name']}@+{x['off']}" + (' virtual' if x['virt'] else '') for x in info['bases']))
                elif bs:
                    lines.append('// базы: ' + ', '.join(bs))
                if info:
                    for va in info['vtables']:
                        v = next(x for x in b.facts['vtables'] if x['addr'] == va)
                        lines.append(f"// vtable {v['path']} @ {va} (смещение {v['off']}); "
                                     f"слот [N]: вызов по vptr+0x(8+4N) -> функция")
                        for k, e in enumerate(v['entries']):
                            nm = entry_name(b, e)
                            if nm is None and not e.startswith('ext:'):
                                ff = b.funcs.get(int(e, 16))
                                nm = ff['dem'] if ff and ff['dem'] else None
                            lines.append(f'//   [{k:2d}] +0x{8 + 4 * k:02x}  {e}  {nm or "?"}')
                lines.append('')
            else:
                lines.append(f'// {b.name}: функции без класса, адреса {key[1]:08x}-{key[1] + CHUNK - 1:08x}')
                lines.append('')
            for a in addrs:
                f = b.funcs[a]
                lines.append('// ' + '=' * 70)
                lines.append(f"// {f['dem'] or f['gname']}")
                meta = f"// @ {a:08x}"
                if b.base:
                    meta += f" (ghidra {a + b.base:08x})"
                meta += f"  имя: {f['nsrc'] or 'нет'}"
                if f['raw']:
                    meta += f"  сырое: {f['raw']}"
                if f['cls']:
                    meta += f"  класс: {f['csrc']}"
                lines.append(meta)
                if f.get('note'):
                    lines.append(f"// {f['note']}")
                code = b.code.get(a)
                if code is None:
                    lines.append('// (нет псевдокода)')
                else:
                    lines.append(rewrite(b, code).rstrip('\n'))
                lines.append('')
            p = os.path.join(dec, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, 'w', encoding='utf-8') as fo:
                fo.write('\n'.join(lines) + '\n')

    # ---- индекс функций ----
    os.makedirs(os.path.join(work, 'index'), exist_ok=True)
    with open(os.path.join(work, 'index', 'functions.tsv'), 'w', encoding='utf-8') as fo:
        fo.write('bin\taddr\tname\tname_src\tclass\tclass_src\tfile\tcallees\n')
        for b in bins:
            for a in sorted(b.funcs):
                f = b.funcs[a]
                callees = ','.join(f'{x:08x}' for x in sorted(b.calls_from.get(a, ())))
                fo.write(f"{b.name}\t{a:08x}\t{f['dem'] or ''}\t{f['nsrc'] or ''}\t{f['cls'] or ''}\t"
                         f"{f['csrc'] or ''}\t{f['file']}\t{callees}\n")
    # vtable-индекс (для достижимости)
    with open(os.path.join(work, 'index', 'vtables.tsv'), 'w', encoding='utf-8') as fo:
        fo.write('bin\taddr\tclass\tpath\toff\tentries\n')
        for b in bins:
            for v in b.facts['vtables']:
                fo.write(f"{b.name}\t{v['addr']}\t{v['cls']}\t{v['path']}\t{v['off']}\t{','.join(v['entries'])}\n")
    with open(os.path.join(work, 'index', 'datarefs.tsv'), 'w', encoding='utf-8') as fo:
        fo.write('bin\tfunc\trefs\n')
        for b in bins:
            for a in sorted(b.datarefs):
                fo.write(f"{b.name}\t{a:08x}\t{','.join(f'{x:08x}' for x in sorted(b.datarefs[a]))}\n")

    # ---- names.tsv ----
    rows = []
    stats = defaultdict(lambda: defaultdict(int))
    undecoded = []
    for b in bins:
        for addr, name, kind, bind in b.facts['symbols']:
            a = int(addr, 16)
            d = demangle(name)
            f = b.funcs.get(a) if kind == 'func' else None
            rows.append((b.name, addr, kind, name, d if d is not None else '', 'symbol',
                         (f['cls'] or '') if f else '', f['file'] if f else ''))
            stats[b.name]['symbols'] += 1
            stats[b.name]['decoded' if d else 'plain'] += 1
            if d is None:
                undecoded.append((b.name, name))
        for pa, name in sorted(b.plt.items()):
            d = demangle(name)
            rows.append((b.name, f'{pa:08x}', 'import', name, d if d is not None else '', 'import', '', ''))
            stats[b.name]['imports'] += 1
            stats[b.name]['decoded' if d else 'plain'] += 1
            if d is None:
                undecoded.append((b.name, name))
        for a in sorted(b.funcs):
            f = b.funcs[a]
            if f['nsrc'] in ('rtti', 'vtable', 'vptr'):
                rows.append((b.name, f'{a:08x}', 'func', '', f['dem'], f['nsrc'], f['cls'] or '', f['file']))
                stats[b.name]['inferred_' + f['nsrc']] += 1
            elif f['nsrc'] is None:
                stats[b.name]['unnamed'] += 1
            stats[b.name]['functions'] += 1
            stats[b.name]['with_class'] += 1 if f['cls'] else 0
            if f['csrc']:
                stats[b.name]['class_by_' + f['csrc']] += 1
    rows.sort()
    with open(os.path.join(out, 'names.tsv'), 'w', encoding='utf-8') as fo:
        fo.write('bin\taddr\tkind\traw\tdemangled\tsource\tclass\tfile\n')
        for r in rows:
            fo.write('\t'.join(r) + '\n')

    # не-C++ ли нераскодированные: признаки манглинга
    mangled_rx = re.compile(r'^(_\._|_\$_|__vt_|__t[if]|__thunk_|_GLOBAL_[.$])|__[0-9QtFCV]')
    suspicious = sorted({n for _, n in undecoded if mangled_rx.search(n.lstrip('_')) or
                         re.search(r'[a-z]__[0-9QtFCVH]', n)})
    with open(os.path.join(out, 'names-report.md'), 'w', encoding='utf-8') as fo:
        fo.write('# Имена функций и символов: счётчик раскодирования\n\n')
        fo.write('Генерируется `out/dump` (src/layout.py). Раскодировщик — `src/demangle.py` (gcc 2.x, формат '
                 'старого `c++filt -s gnu`). Сверка с эталонным c++filt 2.12 (binutils Debian woody, `-s gnu`) на всех '
                 'именах dynsym/PLT шести бинарников: `src/test_demangle.sh` (0 расхождений). «Без имени» — функции, '
                 'у которых нет ни символа, ни имени по RTTI/vtable/vptr (в выгрузке — `FUN_<адрес>`).\n\n')
        fo.write('| бинарник | символов (dynsym) | импортов (PLT) | раскодировано | не C++ (как есть) | '
                 'функций (Ghidra, .text) | имя по RTTI | по vtable | по vptr (ctor?) | без имени | с классом |\n')
        fo.write('|---|---|---|---|---|---|---|---|---|---|---|\n')
        tot = defaultdict(int)
        for b in bins:
            s = stats[b.name]
            for k, v in s.items():
                tot[k] += v
            fo.write(f"| {b.name} | {s['symbols']} | {s['imports']} | {s['decoded']} | {s['plain']} | "
                     f"{s['functions']} | {s['inferred_rtti']} | {s['inferred_vtable']} | {s['inferred_vptr']} | "
                     f"{s['unnamed']} | {s['with_class']} |\n")
        fo.write(f"| **всего** | {tot['symbols']} | {tot['imports']} | {tot['decoded']} | {tot['plain']} | "
                 f"{tot['functions']} | {tot['inferred_rtti']} | {tot['inferred_vtable']} | {tot['inferred_vptr']} | "
                 f"{tot['unnamed']} | {tot['with_class']} |\n\n")
        fo.write('Привязка функций к классам: ' + ', '.join(
            f"{k[9:]} — {v}" for k, v in sorted(tot.items()) if k.startswith('class_by_')) + '.\n\n')
        fo.write(f'**Нераскодированных имён с признаками манглинга C++: {len(suspicious)}**'
                 + (' — ' + ', '.join(f'`{x}`' for x in suspicious) if suspicious else '') + '\n\n')
        plain = sorted({n for _, n in undecoded})
        fo.write(f'Имена без манглинга (C-функции, данные libc/libgcc, символы компоновщика), '
                 f'оставлены как есть — {len(plain)} уникальных:\n\n')
        fo.write(', '.join(f'`{x}`' for x in plain) + '\n')

    # ---- classes.tsv ----
    methods = defaultdict(int)
    for b in bins:
        for f in b.funcs.values():
            if f['cls']:
                methods[(b.name, f['cls'])] += 1
    allc = set(cls_info) | set(methods)
    derived = defaultdict(set)
    for c, bs in bases_global.items():
        for x in bs:
            derived[x].add(c)
    crow = []
    missing = []
    for key in sorted(allc):
        bn, c = key
        if c in BUILTIN_TYPES:
            continue
        info = cls_info.get(key)
        sub, how = subsystem(c, bn)
        if sub is None:
            missing.append(key)
        bases = (', '.join(x['name'] + (f"@+{x['off']}" if x['off'] else '') + (' virtual' if x['virt'] else '')
                           for x in info['bases']) if info else ', '.join(bases_of(c)))
        crow.append((c, bn, 'rtti' if info and info['rtti'] else ('vtable' if info else 'имена'),
                     bases, str(len(derived.get(c, ()))), str(methods.get(key, 0)),
                     str(len(info['vtables']) if info else 0), sub or '', how or '',
                     files_of.get((bn, ('cls', c)), '')))
    with open(os.path.join(out, 'classes.tsv'), 'w', encoding='utf-8') as fo:
        fo.write('class\tbin\tsource\tbases\tderived\tmethods\tvtables\tsubsystem\tsubsystem_by\tfile\n')
        for r in crow:
            fo.write('\t'.join(r) + '\n')
    with open(os.path.join(out, 'subsystems.tsv'), 'w', encoding='utf-8') as fo:
        fo.write('id\tname\tprophecy\tnote\tclasses\n')
        cnt = defaultdict(int)
        for r in crow:
            cnt[r[7]] += 1
        for k, (n, p, note) in SUBSYSTEMS.items():
            fo.write(f'{k}\t{n}\t{p}\t{note}\t{cnt.get(k, 0)}\n')
    print('classes:', len(crow), 'without subsystem:', len(missing), missing[:20])
    for b in bins:
        s = stats[b.name]
        print(b.name, dict(sorted(s.items())))
    print('suspicious undecoded:', suspicious[:20])


if __name__ == '__main__':
    main()
