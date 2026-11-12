#!/usr/bin/env python3
"""Таблица параметров баланса → out/balance/params.tsv и out/names/globals.tsv (часть «баланс»).

Источник регистраций — машинный код theocracy.real (objdump): функция-загрузчик selap.txt 0x80b3e70
зовёт FindClass(<секция>) и затем для каждого параметра «push <строка-ключ>; push <адрес>; call <чтец>»:
  0x80b3de0 — целое (strtol, 4 байта), 0x80b3e30 — double (strtod, 8 байт).
Сверка: (1) число вызовов чтецов во всём .text (objdump) = числу разобранных регистраций;
        (2) регистрации из псевдокода cApplication.c (строки FUN_080b3de0(&DAT_…,"КЛЮЧ")) совпадают с машинным кодом.
Читающие/пишущие функции — по ссылкам Ghidra (index/datarefs.tsv этапа 1) и по токенам в псевдокоде.
"""
import os, re, sys, struct, subprocess, json, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

LOADER = 0x80b3e70
READERS = {0x80b3de0: ('int', 4), 0x80b3e30: ('double', 8)}
FINDCLASS = 'FindClass__10cEnvSystemPCc'


def objdump():
    os.makedirs(WORK, exist_ok=True)
    path = os.path.join(WORK, 'theocracy.real.objdump')
    stamp = path + '.src-sha256'
    h = sha256(BIN)
    if not (os.path.exists(path) and os.path.exists(stamp) and open(stamp).read() == h):
        with open(path, 'w') as f:
            subprocess.run(['objdump', '-d', '--no-show-raw-insn', BIN], stdout=f, check=True)
        open(stamp, 'w').write(h)
    return open(path).read().split('\n')


INS = re.compile(r'^ +([0-9a-f]+):\t(\S+)\s*(.*)$')


def registrations(elf, dis):
    """Разбор загрузчика: [(порядок, секция, ключ, адрес, тип, размер, адрес вызова)]."""
    regs, pushes, cls, on = [], [], None, False
    for l in dis:
        m = INS.match(l)
        if not m:
            continue
        a = int(m.group(1), 16)
        if a == LOADER:
            on = True
        if not on:
            continue
        op, arg = m.group(2), m.group(3)
        if op == 'push':
            mm = re.match(r'\$0x([0-9a-f]+)$', arg)
            pushes.append(int(mm.group(1), 16) if mm else None)
        elif op == 'call':
            t = int(arg.split()[0], 16)
            if FINDCLASS in arg:
                cls = elf.cstr(pushes[-2])   # push <имя>; push %esi (this)
            elif t in READERS:
                typ, size = READERS[t]
                key, addr = elf.cstr(pushes[-2]), pushes[-1]
                regs.append(dict(order=len(regs) + 1, cls=cls, key=key, addr=addr, type=typ, size=size, site=a))
            pushes = []
        elif op == 'ret':
            break
    return regs


def count_reader_calls(dis):
    n = collections.Counter()
    for l in dis:
        m = INS.match(l)
        if m and m.group(2) == 'call':
            t = m.group(3).split()[0]
            if re.fullmatch(r'[0-9a-f]+', t) and int(t, 16) in READERS:
                n[int(t, 16)] += 1
    return n


def regs_from_pseudocode():
    path = os.path.join(DECOMP, 'theocracy.real/cApplication.c')
    pat = re.compile(r'FUN_080b3(de0|e30)\(&DAT_([0-9a-f]{8}),"([^"]*)"\)')
    return [(m.group(3), int(m.group(2), 16)) for m in pat.finditer(open(path).read())]


def selap_values():
    out = os.path.join(WORK, 'selap.tsv')
    r = subprocess.run(['node', os.path.join(STAGE, 'src/selap.mjs'), INI_TS, SELAP],
                       capture_output=True, text=True, check=True)
    open(out, 'w').write(r.stdout)
    vals, dup = {}, []
    for l in r.stdout.split('\n'):
        if not l:
            continue
        g, k, v = l.split('\t')
        if (g, k) in vals:
            dup.append((g, k))
        else:
            vals[(g, k)] = json.loads(v)   # cEnvClass::FindVariable берёт первую переменную с именем ❓ (дубли отмечаются)
    return vals, dup


def c_strtol(s):
    m = re.match(r'\s*([+-]?\d+)', s)
    return int(m.group(1)) if m else 0


def c_strtod(s):
    m = re.match(r'\s*([+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)', s)
    return float(m.group(1)) if m else 0.0


TOK = re.compile(r'\b(?:[A-Za-z]+_)*?(?:DAT|PTR_DAT|_DAT)_([0-9a-f]{8})\b')


def main():
    elf = Elf(BIN)
    dis = objdump()
    regs = registrations(elf, dis)
    calls = count_reader_calls(dis)
    ncalls = sum(calls.values())
    ok = True
    print(f'регистраций в загрузчике 0x{LOADER:x} (машинный код): {len(regs)}; '
          f'вызовов чтецов во всём .text: {ncalls} '
          + ', '.join(f'0x{k:x}={v}' for k, v in sorted(calls.items())))
    if ncalls != len(regs):
        print('ОШИБКА: число вызовов чтецов не равно числу разобранных регистраций'); ok = False
    pc = regs_from_pseudocode()
    if pc != [(r['key'], r['addr']) for r in regs]:
        print('ОШИБКА: регистрации в псевдокоде cApplication.c не совпадают с машинным кодом'); ok = False
    else:
        print(f'псевдокод cApplication.c: {len(pc)} регистраций, совпадают с машинным кодом')

    # параметры: уникальные адреса (один адрес может быть зарегистрирован дважды под разными ключами)
    by_addr = collections.OrderedDict()
    for r in regs:
        by_addr.setdefault(r['addr'], []).append(r)
    keys = collections.Counter((r['cls'], r['key']) for r in regs)
    print(f'уникальных адресов: {len(by_addr)}; уникальных (секция, ключ): {len(keys)}')
    for a, rs in by_addr.items():
        if len(rs) > 1:
            print(f'  адрес 0x{a:x} зарегистрирован {len(rs)} раза: ' + ', '.join(f"{r['cls']}/{r['key']}" for r in rs))
    for k, n in keys.items():
        if n > 1:
            print(f'  ключ {k[0]}/{k[1]} зарегистрирован {n} раза')
    # перекрытия адресов (параметр шире зазора до следующего)
    addrs = sorted(by_addr)
    for a, b in zip(addrs, addrs[1:]):
        if a + by_addr[a][0]['size'] > b:
            print(f'  ВНИМАНИЕ: 0x{a:x} ({by_addr[a][0]["size"]} байт) перекрывает 0x{b:x}')

    selap, dup = selap_values()
    if dup:
        print('дубли в selap.txt: ' + ', '.join(f'{g}/{k}' for g, k in dup))

    # ---- кто читает / пишет: три источника ----
    fidx = load_functions_index()
    scope = Scope(fidx)
    span = {}   # адрес байта → адрес параметра
    for a, rs in by_addr.items():
        for i in range(rs[0]['size']):
            span[a + i] = a
    refs, src = collect_refs(dis, span, fidx)
    for name, pairs in sorted(src.items()):
        print(f'  ссылок (параметр, функция) по источнику «{name}»: {len(pairs)}')
    allp = set().union(*src.values())
    for name, pairs in sorted(src.items()):
        miss = allp - pairs
        if miss:
            ex = ', '.join(f'{by_addr[p][0]["key"]}@{f}' for p, f in sorted(miss)[:12])
            print(f'    нет в «{name}»: {len(miss)} (напр. {ex})')

    meaning = {(r['class'], r['key']): r for r in read_names('meaning')}   # meaning.tsv + meaning.<область>.tsv
    ournames = {r['addr'].lower().zfill(8): r['name'] for r in read_names('functions', warn=False) if r.get('name')}
    rows, stats = [], collections.Counter()
    done = set()
    for r in regs:
        if (r['cls'], r['key']) in done:
            continue
        done.add((r['cls'], r['key']))
        p = r['addr']
        sval = selap.get((r['cls'], r['key']))
        if r['type'] == 'int':
            dflt = struct.unpack('<i', elf.read(p, 4))[0]
            eff = c_strtol(sval) if sval is not None else dflt
        else:
            dflt = struct.unpack('<d', elf.read(p, 8))[0]
            eff = c_strtod(sval) if sval is not None else dflt
        funcs = {fa: kinds for fa, kinds in refs[p].items() if int(fa, 16) != LOADER}
        fl, inp, outp, writers = [], [], [], []
        for fa in sorted(funcs):
            fi = fidx.get(('theocracy.real', fa), {})
            nm = ournames.get(fa) or fi.get('name', '') or f'FUN_{fa}'
            sc = scope.of(fa)
            kinds = sorted(funcs[fa])
            fl.append(f"{fa} {nm} [{'/'.join(kinds)}]{' ' + sc if sc else ''}")
            if sc:
                inp.append(sc)
            else:
                outp.append(scope.why_not(fa))
            if 'w' in kinds:
                writers.append(fa)
        m = meaning.get((r['cls'], r['key']))
        mm = (m['meaning'] + (' ' + m['mark'] if m.get('mark') else '')) if m and m.get('meaning') else ''
        if not funcs:
            status, mean = 'не читается', 'не читается' + (f' ({mm})' if mm else '')
        elif inp:
            status = 'Prophecy' if 'P' in inp else 'Prophecy (по классу)'
            mean = mm or 'TODO'
        else:
            status = 'вне Prophecy'
            reason = 'читают только ' + '; '.join(sorted(set(outp)))
            mean = 'вне Prophecy: ' + (mm + '; ' if mm else '') + reason
        stats[status] += 1
        if status.startswith('Prophecy') and mean == 'TODO':
            stats['Prophecy, смысл TODO'] += 1
        nreg = sum(1 for x in regs if x['addr'] == p)
        rows.append(dict(
            n=r['order'], key=r['key'], cls=r['cls'], addr=f"{p:08x}", type=r['type'], size=r['size'],
            default=fmt(dflt), default_src=elf.section_of(p),
            selap='нет в selap' if sval is None else sval.replace('\t', '\\t'), effective=fmt(eff),
            status=status, n_funcs=len(funcs), funcs='; '.join(fl), writers=','.join(writers),
            note=(f'зарегистрирован {nreg} раза подряд' if nreg > 1 else ''), meaning=mean))
    hdr = ['n', 'key', 'cls', 'addr', 'type', 'size', 'default', 'default_src', 'selap', 'effective',
           'status', 'n_funcs', 'funcs', 'writers', 'note', 'meaning']
    write_tsv(os.path.join(OUT, 'balance/params.tsv'), hdr, rows, comments=[
        'Сгенерировано src/params.py — не править руками; смысл — в balance/meaning.tsv.',
        'n — порядок первой регистрации в загрузчике 0x80b3e70; cls — секция selap.txt (FindClass); addr — глобальная в theocracy.real;',
        'default — значение в .data бинарника (до чтения selap); selap — строка из selap.txt как есть («нет в selap» — ключа в файле нет); effective — strtol/strtod(selap), иначе default;',
        'funcs — «адрес имя [виды] P|p»: P — функция есть в prophecy-functions.txt; p — нет в списке, но класс из подсистемы Prophecy',
        '  и не Chronicles/сеть/туториал (см. Scope в src/common.py); загрузчик 0x80b3e70 исключён.',
        '  виды (машинный код): r чтение, w запись (операнд-приёмник, inc/dec), a взят адрес (push/lea/mov $адрес), x индексное [адрес+рег];',
        '  +off — обращение внутрь параметра не с начала; g — только ссылка Ghidra (datarefs), в машинном коде нет.',
        'status: Prophecy — читает функция P; «Prophecy (по классу)» — только функции p; «вне Prophecy» — только прочие (причина в meaning);',
        '  «не читается» — кроме загрузчика ссылок нет ни в машинном коде, ни у Ghidra, ни в псевдокоде.',
    ])
    # globals.tsv: часть «баланс» генерируется, ручная часть сохраняется
    gpath = os.path.join(NAMES, 'globals.tsv')
    manual = [g for g in read_tsv(gpath) if g.get('source') != 'ключ конфига']
    manual_addrs = {g['addr'] for g in manual}
    grows, seen = [], set()
    for r in regs:
        if r['addr'] in seen or f"{r['addr']:08x}" in manual_addrs:
            continue
        seen.add(r['addr'])
        grows.append(dict(addr=f"{r['addr']:08x}", size=r['size'], type=r['type'], name=r['key'], source='ключ конфига',
                          comment=f"selap.txt [{r['cls']}] {r['key']}"))
    grows = sorted(grows + manual, key=lambda g: g['addr'])
    write_tsv(gpath, ['addr', 'size', 'type', 'name', 'source', 'comment'], grows, comments=[
        'Глобальные theocracy.real: адрес → имя. Строки source=«ключ конфига» генерирует src/params.py из регистраций selap.txt;',
        'остальные строки — ручные (source: строка / поле сейва / панель / эталон / догадка ❓); params.py их сохраняет.',
        'size — байт; обращение к любому байту внутри [addr, addr+size) переименовывается (со смещением).',
    ])
    print(f"параметров (строк params.tsv): {len(rows)} (регистраций {len(regs)}, адресов {len(by_addr)}); "
          + '; '.join(f'{k}: {v}' for k, v in sorted(stats.items())))
    return 0 if ok else 1


def func_starts(fidx):
    import bisect
    starts = sorted(int(a, 16) for (b, a) in fidx if b == 'theocracy.real')
    def owner(x):
        i = bisect.bisect_right(starts, x) - 1
        return f'{starts[i]:08x}' if i >= 0 else None
    return owner


WRITE_OPS = re.compile(r'^(mov|movl|movw|movb|add|addl|sub|subl|inc|incl|dec|decl|and|or|xor|fst|fstp|fstpl|fistp|fistpl|fstl|fistl|shl|sar|shr|neg|negl|not)\b')


def collect_refs(dis, span, fidx):
    """Ссылки на параметры: машинный код (objdump), datarefs Ghidra, токены псевдокода. → refs[p][func] = {виды}, src[имя] = {(p, func)}."""
    refs = collections.defaultdict(lambda: collections.defaultdict(set))
    src = collections.defaultdict(set)
    owner = func_starts(fidx)
    lo, hi = min(span), max(span)
    num = re.compile(r'(\$?)0x([0-9a-f]+)(\([^)]*\))?')
    for l in dis:
        m = INS.match(l)
        if not m:
            continue
        op, args = m.group(2), m.group(3)
        for n in num.finditer(args):
            v = int(n.group(2), 16)
            if not (lo <= v <= hi) or v not in span:
                continue
            p = span[v]
            f = owner(int(m.group(1), 16))
            if n.group(1):
                kind = 'a'
            elif n.group(3):
                kind = 'x'
            else:
                is_dest = args.rstrip().endswith(n.group(0)) or ',' not in args
                kind = 'w' if is_dest and WRITE_OPS.match(op) and not op.startswith(('cmp', 'test', 'push', 'imul', 'fld', 'fild')) else 'r'
                if op in ('inc', 'incl', 'dec', 'decl'):
                    kind = 'w'
            if v != p:
                kind += '+off'
            refs[p][f].add(kind)
            src['машинный код'].add((p, f))
    with open(os.path.join(INDEX, 'datarefs.tsv')) as fh:
        fh.readline()
        for l in fh:
            b, fn, rr = l.rstrip('\n').split('\t')
            if b != 'theocracy.real':
                continue
            for x in rr.split(','):
                if x and int(x, 16) in span:
                    p = span[int(x, 16)]
                    src['datarefs Ghidra'].add((p, fn))
                    if not refs[p].get(fn):
                        refs[p][fn].add('g')
    for rel in decomp_files('theocracy.real'):
        text = open(os.path.join(DECOMP, rel), encoding='utf-8', errors='replace').read()
        for fa, s, lines in split_functions(text):
            if fa is None:
                continue
            for mm in TOK.finditer('\n'.join(lines)):
                a = int(mm.group(1), 16)
                if a in span:
                    src['псевдокод'].add((span[a], fa))
                    if not refs[span[a]].get(fa):
                        refs[span[a]][fa].add('g')
    for p in refs:
        refs[p].pop(f'{LOADER:08x}', None)
    for k in src:
        src[k] = {(p, f) for p, f in src[k] if f != f'{LOADER:08x}'}
    return refs, src


def fmt(v):
    if isinstance(v, float):
        return repr(v)
    return str(v)


if __name__ == '__main__':
    sys.exit(main())
