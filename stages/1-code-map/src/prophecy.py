#!/usr/bin/env python3
"""Функции и классы, вызываемые в Prophecy (черновой объём).

    prophecy.py <work> <0-oracle/out> <out>

Источники:
  gmon   — выборки PC профиля сценария Prophecy этапа 0 (gmon.out, если доступен и совпадает sha256
           с out/gmon/scenario.txt; иначе — адреса функций из scenario.txt). Нижняя граница.
  static — статическая достижимость от функций gmon и классов-корней Prophecy по графу:
           прямые вызовы (в т. ч. через PLT в libmvos), ссылки на функции, запись vptr
           (класс создаётся -> все его виртуальные методы). Не заходим в явно ненужное
           (кампания Chronicles cMission_S*/cScenario_N/..., мультиплеер, демо/титры).
"""
import hashlib
import json
import os
import re
import struct
import sys
from collections import defaultdict, deque

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ROOT_CLASSES = [r'^cScenarioCampaign$', r'^cRealmShell$', r'^cProvinceShell$', r'^cRealm$', r'^cProvince$']
EXCLUDE_CLASSES = [
    r'^cMission_S\d', r'^cMissionHandler_S\d', r'^cMissionTimer_S\d', r'^cScenario_\d', r'^cBaseScenarioVO$',
    r'^cVOScenarioLegend$',
]
EXCLUDE_SUBSYSTEMS = {'game.net', 'engine.net', 'game.demo'}
EXCLUDE_NAMES = [r'[Tt]utorial', r'RollingDemo', r'Multi(?:Game|play)', r'NetGame']


def load_gmon(path, sha):
    d = open(path, 'rb').read()
    if hashlib.sha256(d).hexdigest() != sha:
        return None
    assert d[:4] == b'gmon'
    i = 20
    pcs = defaultdict(int)
    while i < len(d):
        tag = d[i]
        i += 1
        if tag == 0:
            low, high, n, rate = struct.unpack_from('<IIII', d, i)
            i += 16 + 16
            step = (high - low) / n
            for k in range(n):
                c = struct.unpack_from('<H', d, i + 2 * k)[0]
                if c:
                    pcs[int(low + k * step)] += c
            i += 2 * n
        elif tag == 1:
            i += 12
        elif tag == 2:
            i += 8
        else:
            break
    return pcs


def main():
    work, oracle, out = sys.argv[1:4]
    # индекс функций
    funcs = {}           # (bin, addr) -> dict
    starts = defaultdict(list)
    for line in open(os.path.join(work, 'index', 'functions.tsv'), encoding='utf-8'):
        if line.startswith('bin\t'):
            continue
        b, a, name, nsrc, cls, csrc, fil, callees = line.rstrip('\n').split('\t')
        a = int(a, 16)
        funcs[(b, a)] = dict(bin=b, addr=a, name=name, cls=cls, file=fil,
                             callees=[int(x, 16) for x in callees.split(',') if x])
        starts[b].append(a)
    for b in starts:
        starts[b].sort()
    # подсистемы классов
    sub = {}
    for line in open(os.path.join(out, 'classes.tsv'), encoding='utf-8'):
        r = line.rstrip('\n').split('\t')
        if r[0] == 'class':
            continue
        sub[(r[1], r[0])] = r[7]
    # vtable
    vts = defaultdict(dict)   # bin -> addr -> (cls, entries)
    for line in open(os.path.join(work, 'index', 'vtables.tsv'), encoding='utf-8'):
        r = line.rstrip('\n').split('\t')
        if r[0] == 'bin':
            continue
        vts[r[0]][int(r[1], 16)] = (r[2], r[5].split(',') if r[5] else [])
    vt_at = defaultdict(dict)
    for b, d in vts.items():
        for a, v in d.items():
            vt_at[b][a] = v
            vt_at[b][a + 8] = v
    datarefs = defaultdict(dict)
    for line in open(os.path.join(work, 'index', 'datarefs.tsv'), encoding='utf-8'):
        r = line.rstrip('\n').split('\t')
        if r[0] == 'bin':
            continue
        datarefs[r[0]][int(r[1], 16)] = [int(x, 16) for x in r[2].split(',') if x]
    # импорты exe -> функции libmvos по имени символа
    sym2addr = {}
    plt = defaultdict(dict)
    for b in starts:
        f = json.load(open(os.path.join(work, 'facts', b + '.json')))
        for a, n, kind, bind in f['symbols']:
            if kind == 'func' and b != 'theocracy.real':
                sym2addr.setdefault(n, (b, int(a, 16)))
        for a, n in f['plt'].items():
            plt[b][int(a, 16)] = n
    base = {b: json.load(open(os.path.join(work, 'facts', b + '.json')))['ghidra_base'] for b in starts}
    # вызовы через PLT (refs.tsv Ghidra)
    plt_calls = defaultdict(set)
    for b in starts:
        p = os.path.join(work, 'ghidra-out', b, 'refs.tsv')
        for line in open(p, encoding='utf-8'):
            f, src, kind, tgt = line.rstrip('\n').split('\t')
            if tgt.startswith('ext:'):
                n = tgt[4:]
            else:
                t = int(tgt, 16) - base[b]
                n = plt[b].get(t)
            if n and n in sym2addr:
                plt_calls[(b, int(f, 16) - base[b])].add(sym2addr[n])

    def containing(b, pc):
        lst = starts[b]
        lo, hi = 0, len(lst)
        while lo < hi:
            m = (lo + hi) // 2
            if lst[m] <= pc:
                lo = m + 1
            else:
                hi = m
        return lst[lo - 1] if lo else None

    # gmon
    scen = os.path.join(oracle, 'gmon', 'scenario.txt')
    head = open(scen, encoding='utf-8').read()
    m = re.search(r'gmon.out: (\S+)\n#\s+sha256 ([0-9a-f]{64})', head)
    samples = defaultdict(int)
    gsrc = 'scenario.txt (адреса функций по прологу)'
    pcs = None
    if m:
        gpath = m.group(1)
        if not os.path.isabs(gpath):
            gpath = os.path.join(oracle, gpath)
        if os.path.exists(gpath):
            pcs = load_gmon(gpath, m.group(2))
            if pcs is None:
                gsrc = 'адреса функций из scenario.txt (sha256 gmon.out не совпал)'
        else:
            gsrc = ('адреса функций из scenario.txt «по прологу»: сам gmon.out, указанный в нём, отсутствует — '
                    + os.path.basename(gpath))
    if pcs:
        gsrc = 'gmon.out этапа 0 (sha256 совпал с out/gmon/scenario.txt), выборки PC -> функции Ghidra'
        for pc, c in pcs.items():
            fa = containing('theocracy.real', pc)
            if fa is not None:
                samples[('theocracy.real', fa)] += c
    else:
        for line in head.splitlines():
            if line.startswith('0x'):
                a, c = line.split()[:2]
                fa = containing('theocracy.real', int(a, 16))
                if fa is not None:
                    samples[('theocracy.real', fa)] += int(c)

    def excluded(k):
        f = funcs[k]
        if f['cls'] and any(re.search(r, f['cls']) for r in EXCLUDE_CLASSES):
            return True
        if f['cls'] and sub.get((f['bin'], f['cls'])) in EXCLUDE_SUBSYSTEMS:
            return True
        if any(re.search(r, f['name']) for r in EXCLUDE_NAMES):
            return True
        return False

    # корни
    roots = set(samples)
    for k, f in funcs.items():
        if f['bin'] == 'theocracy.real' and f['cls'] and any(re.search(r, f['cls']) for r in ROOT_CLASSES):
            roots.add(k)
    reach = {}
    q = deque()
    for k in sorted(roots):
        if k in funcs:
            reach[k] = 'gmon' if k in samples else 'static'
            q.append(k)
    inst_classes = set()
    while q:
        k = q.popleft()
        b, a = k
        nxt = []
        for c in funcs[k]['callees']:
            nxt.append((b, c))
        nxt.extend(sorted(plt_calls.get(k, ())))
        for d in datarefs[b].get(a, ()):
            if (b, d) in funcs:
                nxt.append((b, d))           # указатель на функцию
            v = vt_at[b].get(d)
            if v is not None:
                inst_classes.add((b, v[0]))
                for e in v[1]:
                    if not e.startswith('ext:'):
                        nxt.append((b, int(e, 16)))
        for n in nxt:
            if n in funcs and n not in reach and not excluded(n):
                reach[n] = 'static'
                q.append(n)

    # классы
    cls_rows = defaultdict(lambda: [0, 0, set()])
    for k, src in reach.items():
        f = funcs[k]
        if f['cls']:
            r = cls_rows[(f['bin'], f['cls'])]
            r[0 if src == 'gmon' else 1] += 1
    for k in inst_classes:
        cls_rows[k][2].add('vptr')
    nb = defaultdict(int)
    for k in reach:
        nb[k[0]] += 1
    lines = []
    lines.append('# Prophecy: функции и классы (ЧЕРНОВИК, объём приблизительный)')
    lines.append('# Сгенерировано out/dump (src/prophecy.py).')
    lines.append('# ВНИМАНИЕ: длинной партии человека нет (0-oracle/out/gmon/human.txt пуст), профиль — только')
    lines.append('# короткий сценарий этапа 0. Поэтому:')
    lines.append(f'#   gmon   — функция попала в выборки PC сценария Prophecy ({gsrc}); нижняя граница;')
    lines.append('#   static — достижима по коду от функций gmon и классов-корней Prophecy ('
                 + ', '.join(r.strip('^$') for r in ROOT_CLASSES) + ')')
    lines.append('#            по прямым вызовам (и через PLT в libmvos), указателям на функции и записи vptr')
    lines.append('#            (создаваемый класс -> все его виртуальные методы); это ВЕРХНЯЯ оценка с допущениями.')
    lines.append('#   Не заходим в: классы ' + ', '.join(r.strip('^') for r in EXCLUDE_CLASSES)
                 + '; подсистемы ' + ', '.join(sorted(EXCLUDE_SUBSYSTEMS)) + '; имена ~ '
                 + ', '.join(EXCLUDE_NAMES) + '.')
    lines.append(f'# Итого: функций {len(reach)} (gmon {sum(1 for v in reach.values() if v == "gmon")}, '
                 f'static {sum(1 for v in reach.values() if v == "static")}); по бинарникам: '
                 + ', '.join(f'{b} {n}' for b, n in sorted(nb.items()))
                 + f'; классов {len(cls_rows)}.')
    lines.append('#')
    lines.append('# == Классы: класс | бинарник | подсистема | функций gmon | функций static | создаётся (vptr)')
    for (b, c) in sorted(cls_rows):
        g, s, v = cls_rows[(b, c)]
        lines.append(f'C\t{c}\t{b}\t{sub.get((b, c), "")}\t{g}\t{s}\t{"vptr" if v else ""}')
    lines.append('#')
    lines.append('# == Функции: источник | бинарник | адрес | выборок gmon | класс | имя | файл в выгрузке')
    for k in sorted(reach):
        f = funcs[k]
        lines.append(f'F\t{reach[k]}\t{k[0]}\t{k[1]:08x}\t{samples.get(k, 0)}\t{f["cls"]}\t'
                     f'{f["name"] or "FUN_%08x" % k[1]}\t{f["file"]}')
    with open(os.path.join(out, 'prophecy-functions.txt'), 'w', encoding='utf-8') as fo:
        fo.write('\n'.join(lines) + '\n')
    print(f'prophecy: функций {len(reach)}, классов {len(cls_rows)}, gmon-функций {len(samples)}')


if __name__ == '__main__':
    main()
