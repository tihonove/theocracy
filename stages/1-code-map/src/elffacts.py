#!/usr/bin/env python3
"""Факты из ELF (i386, gcc 2.x / egcs 1.1) без Ghidra: символы, PLT, RTTI, vtable.

    elffacts.py <бинарник> <out.json>

RTTI egcs: у каждого полиморфного класса есть функция `__tf<тип>`:
    push ebp; mov ebp,esp; push ebx; mov ebx,$ti; cmpl $0,ti; jne done;
    call __tf<база>...; push ...; push $"имя"; push ebx; call __rtti_{si,class,user}
  __rtti_si(ti, имя, ti_базы); __rtti_class(ti, имя, массив{ti, смещение|флаги}, n); __rtti_user(ti, имя).
vtable (vtable-thunks): [0] = смещение (0 у главной, -k у вторичной), [1] = __tf класса, [2..] — методы
(vptr объекта указывает на [2]; [2] — деструктор).
"""
import json
import struct
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from demangle import demangle, P, Bad  # noqa: E402

R_386_32, R_386_PC32, R_386_COPY, R_386_GLOB_DAT, R_386_JMP_SLOT, R_386_RELATIVE = 1, 2, 5, 6, 7, 8


class Elf:
    def __init__(self, path):
        self.data = open(path, 'rb').read()
        d = self.data
        assert d[:4] == b'\x7fELF' and d[4] == 1
        (self.type, _, _, self.entry, _, shoff, _, _, _, _, shentsize, shnum, shstrndx) = \
            struct.unpack_from('<HHIIIIIHHHHHH', d, 16)
        secs = []
        for i in range(shnum):
            secs.append(struct.unpack_from('<IIIIIIIIII', d, shoff + i * shentsize))
        shstr = secs[shstrndx]
        self.sections = []
        for s in secs:
            name = self.cstr_at_off(shstr[4] + s[0])
            self.sections.append(dict(name=name, type=s[1], flags=s[2], addr=s[3], off=s[4],
                                      size=s[5], link=s[6], info=s[7], entsize=s[9]))
        self.sec = {s['name']: s for s in self.sections}
        self.load_dynsym()
        self.load_rels()
        self.load_plt()

    def cstr_at_off(self, off):
        e = self.data.index(b'\0', off)
        return self.data[off:e].decode('latin-1')

    def section_of(self, addr):
        for s in self.sections:
            if s['addr'] and s['addr'] <= addr < s['addr'] + s['size'] and s['flags'] & 2:
                return s
        return None

    def in_sec(self, addr, name):
        s = self.sec.get(name)
        return s is not None and s['addr'] <= addr < s['addr'] + s['size']

    def raw32(self, addr):
        s = self.section_of(addr)
        if s is None or s['type'] == 8:  # NOBITS
            return 0
        return struct.unpack_from('<I', self.data, s['off'] + addr - s['addr'])[0]

    def byte(self, addr):
        s = self.section_of(addr)
        if s is None or s['type'] == 8:
            return None
        return self.data[s['off'] + addr - s['addr']]

    def cstr(self, addr):
        s = self.section_of(addr)
        if s is None or s['type'] == 8:
            return None
        return self.cstr_at_off(s['off'] + addr - s['addr'])

    def load_dynsym(self):
        ds = self.sec['.dynsym']
        strs = self.sections[ds['link']]
        self.dynsyms = []
        for i in range(ds['size'] // 16):
            nm, val, size, info, other, shndx = struct.unpack_from('<IIIBBH', self.data, ds['off'] + i * 16)
            name = self.cstr_at_off(strs['off'] + nm) if nm else ''
            self.dynsyms.append(dict(name=name, value=val, size=size, type=info & 15, bind=info >> 4,
                                     shndx=shndx))
        # адрес -> имя (определённые и PLT-заглушки неопределённых функций)
        self.addr2name = {}
        self.name2addr = {}
        for s in self.dynsyms:
            if s['name'] and s['value'] and s['type'] in (1, 2):
                # предпочтение: GLOBAL над WEAK, затем лексикографически — детерминированно
                prev = self.addr2name.get(s['value'])
                if prev is None or s['name'] < prev:
                    self.addr2name[s['value']] = s['name']
                if s['shndx'] != 0:
                    self.name2addr[s['name']] = s['value']

    def load_rels(self):
        self.rel = {}
        for s in self.sections:
            if s['type'] != 9:  # SHT_REL
                continue
            for i in range(s['size'] // 8):
                off, info = struct.unpack_from('<II', self.data, s['off'] + i * 8)
                sym = self.dynsyms[info >> 8] if (info >> 8) else None
                self.rel[off] = (info & 255, sym)

    def load_plt(self):
        """Адрес PLT-заглушки -> имя импорта."""
        self.plt = {}
        plt = self.sec.get('.plt')
        relplt = self.sec.get('.rel.plt')
        if not plt or not relplt:
            return
        for i in range(relplt['size'] // 8):
            off, info = struct.unpack_from('<II', self.data, relplt['off'] + i * 8)
            sym = self.dynsyms[info >> 8]
            self.plt[plt['addr'] + 16 * (i + 1)] = sym['name']

    def ptr(self, addr):
        """Указатель, лежащий по addr: int (адрес) или 'ext:имя'."""
        r = self.rel.get(addr)
        raw = self.raw32(addr)
        if r is not None:
            t, sym = r
            if t == R_386_32 and sym is not None:
                if sym['shndx'] != 0:
                    return (sym['value'] + raw) & 0xffffffff
                return 'ext:' + sym['name']
            if t == R_386_RELATIVE:
                return raw
        return raw

    def call_target(self, p):
        """Цель `call rel32`, поле rel32 по адресу p."""
        r = self.rel.get(p)
        if r is not None and r[0] == R_386_PC32 and r[1] is not None:
            sym = r[1]
            if sym['shndx'] != 0:
                return sym['value']
            return 'ext:' + sym['name']
        rel = struct.unpack('<i', struct.pack('<I', self.raw32(p)))[0]
        return (p + 4 + rel) & 0xffffffff

    def name_of(self, t):
        if isinstance(t, str):
            return t[4:]
        if t in self.plt:
            return self.plt[t]
        return self.addr2name.get(t)

    def is_code(self, t):
        if isinstance(t, str):
            return True
        return self.in_sec(t, '.text') or self.in_sec(t, '.plt')


def type_name(mangled):
    p = P(mangled)
    t = p.type_()
    if p.i != len(mangled):
        raise Bad('tail')
    return t


def scan_tf(elf):
    """Все функции __tf: адрес -> {ti, kind, name, bases:[(ti, off, virt, access)], base_tf:[...]}."""
    text = elf.sec['.text']
    d = elf.data
    out = {}
    base = text['off']
    end = base + text['size']
    pat = b'\x55\x89\xe5\x53\xbb'
    i = d.find(pat, base, end)
    while i != -1:
        a = text['addr'] + i - base
        if d[i + 9:i + 11] == b'\x83\x3d' and d[i + 15] == 0 and d[i + 16] == 0x75:
            ti1 = elf.ptr(a + 5)
            ti2 = elf.ptr(a + 11)
            if ti1 == ti2:
                r = parse_tf(elf, a)
                if r is not None:
                    r['ti'] = ti1
                    out[a] = r
        i = d.find(pat, i + 1, end)
    return out


def parse_tf(elf, a):
    p = a + 18
    calls = []
    pushes = []
    for _ in range(64):
        b = elf.byte(p)
        if b == 0xe8:
            t = elf.call_target(p + 1)
            n = elf.name_of(t) or ''
            p += 5
            if n.startswith('__rtti_'):
                kind = n[7:]
                break
            calls.append(t)
        elif b == 0x6a:
            pushes.append(elf.byte(p + 1))
            p += 2
        elif b == 0x68:
            pushes.append(elf.ptr(p + 1))
            p += 5
        elif b == 0x53:
            p += 1
        else:
            return None
    else:
        return None
    # аргументы pushes — в обратном порядке (последний push = первый аргумент после ti)
    args = list(reversed(pushes))
    if not args:
        return None
    name = elf.cstr(args[0]) if isinstance(args[0], int) else None
    if name is None:
        return None
    r = dict(kind=kind, mname=name, base_tf=calls, bases=[])
    if kind == 'si':
        r['bases'] = [dict(ti=args[1], off=0, virt=False, access=1)]
    elif kind == 'class':
        arr, n = args[1], args[2]
        for k in range(n):
            ti = elf.ptr(arr + 8 * k)
            w = elf.raw32(arr + 8 * k + 4)
            r['bases'].append(dict(ti=ti, off=w & 0x1fffffff, virt=bool(w >> 29 & 1), access=w >> 30))
    return r


def build(path):
    elf = Elf(path)
    tfs = scan_tf(elf)
    # ti -> имя класса
    ti2cls = {}
    classes = {}
    for a in sorted(tfs):
        r = tfs[a]
        try:
            cname = type_name(r['mname'])
        except (Bad, ValueError, IndexError):
            cname = r['mname']
        r['cls'] = cname
        ti2cls[r['ti']] = cname
    # ti из других модулей (копии в .bss или внешние символы)
    def ti_name(ti):
        if ti in ti2cls:
            return ti2cls[ti]
        n = ti[4:] if isinstance(ti, str) else elf.addr2name.get(ti)
        if n and n.startswith('__ti'):
            try:
                return type_name(n[4:])
            except (Bad, ValueError, IndexError):
                return n
        return None

    tf_by_addr = {}
    for a in sorted(tfs):
        r = tfs[a]
        if r['kind'] not in ('si', 'class', 'user'):
            continue
        bases = []
        for b in r['bases']:
            bn = ti_name(b['ti'])
            bases.append(dict(name=bn if bn else f"?ti@{b['ti']}", off=b['off'], virt=b['virt'],
                              access=b['access']))
        c = r['cls']
        classes.setdefault(c, dict(name=c, tf=[], ti=None, kind=r['kind'], bases=bases, vtables=[]))
        classes[c]['tf'].append(a)
        classes[c]['ti'] = r['ti'] if isinstance(r['ti'], int) else None
        tf_by_addr[a] = c
    # __tf из символов, если шаблон не опознан (на всякий случай)
    for s in elf.dynsyms:
        if s['name'].startswith('__tf') and s['shndx'] != 0 and s['type'] == 2:
            if s['value'] not in tf_by_addr:
                try:
                    c = type_name(s['name'][4:])
                except (Bad, ValueError, IndexError):
                    continue
                tf_by_addr[s['value']] = c
                classes.setdefault(c, dict(name=c, tf=[s['value']], ti=None, kind='?', bases=[], vtables=[]))

    # vtable
    vts = {}
    vt_syms = sorted((s['value'], s['size'], s['name']) for s in elf.dynsyms
                     if s['name'].startswith('__vt_') and s['shndx'] != 0)
    for addr, size, name in vt_syms:
        d = demangle(name)
        path_ = d[:-len(' virtual table')] if d else name
        tf = elf.ptr(addr + 4)
        cls = tf_by_addr.get(tf) if isinstance(tf, int) else None
        if cls is None and isinstance(tf, str) and tf.startswith('ext:__tf'):
            try:
                cls = type_name(tf[8:])
            except (Bad, ValueError, IndexError):
                cls = None
        if cls is None:
            cls = path_.split('::')[0] if '::' in path_ and not path_.startswith('t') else path_
        n = size // 4
        vts[addr] = dict(addr=addr, sym=name, cls=cls, path=path_,
                         off=struct.unpack('<i', struct.pack('<I', elf.raw32(addr)))[0],
                         entries=[elf.ptr(addr + 4 * k) for k in range(2, n)])
    # поиск vtable без символов: слово [1] == __tf известного класса
    for secname in ('.rodata', '.data'):
        s = elf.sec.get(secname)
        if not s:
            continue
        starts = []
        for a in range(s['addr'], s['addr'] + s['size'] - 8, 4):
            t = elf.ptr(a + 4)
            if isinstance(t, int) and t in tf_by_addr:
                off = struct.unpack('<i', struct.pack('<I', elf.raw32(a)))[0]
                if -0x100000 < off <= 0:
                    starts.append(a)
        startset = set(starts)
        for a in starts:
            if a in vts:
                continue
            ents = []
            k = a + 8
            while k < s['addr'] + s['size'] and k not in startset and k not in vts:
                e = elf.ptr(k)
                if isinstance(e, str) or (e and elf.is_code(e)):
                    ents.append(e)
                    k += 4
                else:
                    break
            cls = tf_by_addr[elf.ptr(a + 4)]
            off = struct.unpack('<i', struct.pack('<I', elf.raw32(a)))[0]
            vts[a] = dict(addr=a, sym=None, cls=cls, path=None, off=off, entries=ents)
    # имена вторичных vtable: по смещению базы
    for a in sorted(vts):
        v = vts[a]
        if v['path'] is None:
            if v['off'] == 0:
                v['path'] = v['cls']
            else:
                c = classes.get(v['cls'])
                bn = None
                if c:
                    for b in c['bases']:
                        if b['off'] == -v['off']:
                            bn = b['name']
                v['path'] = f"{v['cls']}::{bn if bn else 'base@' + str(-v['off'])}"
        if v['cls'] in classes:
            classes[v['cls']]['vtables'].append(a)
        else:
            classes[v['cls']] = dict(name=v['cls'], tf=[], ti=None, kind='?', bases=[], vtables=[a])

    def enc(e):
        return e if isinstance(e, str) else f'{e:08x}'

    syms = []
    for s in elf.dynsyms:
        if s['name'] and s['shndx'] != 0 and s['type'] in (1, 2) and s['shndx'] < 0xff00:
            syms.append([f"{s['value']:08x}", s['name'], 'func' if s['type'] == 2 else 'object',
                         'weak' if s['bind'] == 2 else 'global'])
    syms.sort()
    ensure = set()
    for s in elf.dynsyms:
        if s['type'] == 2 and s['shndx'] != 0 and elf.in_sec(s['value'], '.text'):
            ensure.add(s['value'])
    for a in tf_by_addr:
        ensure.add(a)
    for v in vts.values():
        for e in v['entries']:
            if isinstance(e, int) and elf.in_sec(e, '.text'):
                ensure.add(e)
    out = dict(
        file=os.path.basename(path),
        ghidra_base=0x10000 if elf.type == 3 else 0,
        symbols=syms,
        plt={f'{a:08x}': n for a, n in sorted(elf.plt.items())},
        classes=[dict(name=c['name'], kind=c['kind'], tf=[f'{x:08x}' for x in sorted(c['tf'])],
                      ti=(f"{c['ti']:08x}" if c['ti'] is not None else None), bases=c['bases'],
                      vtables=[f'{x:08x}' for x in sorted(c['vtables'])])
                 for c in sorted(classes.values(), key=lambda c: c['name'])],
        vtables=[dict(addr=f'{v["addr"]:08x}', sym=v['sym'], cls=v['cls'], path=v['path'], off=v['off'],
                      entries=[enc(e) for e in v['entries']]) for _, v in sorted(vts.items())],
        ensure=[f'{a:08x}' for a in sorted(ensure)],
        text=[f"{elf.sec['.text']['addr']:08x}", f"{elf.sec['.text']['addr'] + elf.sec['.text']['size']:08x}"],
    )
    return out


def main():
    out = build(sys.argv[1])
    with open(sys.argv[2], 'w') as f:
        json.dump(out, f, indent=1, sort_keys=True)
        f.write('\n')
    print(f"{out['file']}: classes {len(out['classes'])}, vtables {len(out['vtables'])}, "
          f"symbols {len(out['symbols'])}, ensure {len(out['ensure'])}")


if __name__ == '__main__':
    main()
