#!/usr/bin/env python3
"""Самопроверка этапа 4 по критериям 1–4 (без эталона). Строка на проверку, код 0 — только если всё сходится.

1. Параметры: строк params.tsv = уникальных адресов регистраций в машинном коде (считается здесь же по objdump);
   у каждого заполнены ключ, класс, адрес, умолчание, selap (или «нет в selap»), список функций (или «не читается»).
2. Смысл: у читаемых функциями Prophecy (оба охвата) — непустой, не TODO, не черновик seed_meaning.py («имя ключа»);
   ❓ — только со ссылкой на код; у остальных — «не читается» / «вне Prophecy: причина».
3. Функции, читающие/пишущие параметр: имя из таблиц этапа 4 (не FUN_, не vslotN), комментарий 1–3 строки,
   не шаблонный («читает X», «Конструктор …: КЛЮЧ, КЛЮЧ.» и т. п.).
4. readable: два прогона в разные каталоги — одинаковые манифесты (и = out/manifest-readable.sha256); нет DAT_ с адресом
   параметра; нет предупреждений о конфликте имён; доля полей по имени ≥ 80 % (readability.md и свежий прогон).
"""
import os, re, sys, subprocess, hashlib, shutil, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

OBJDUMP = os.path.join(WORK, 'theocracy.real.objdump')
READERS = ('80b3de0', '80b3e30')       # Selap_ReadInt / Selap_ReadDouble
results = []


def check(name, ok, detail):
    results.append(ok)
    print(f"{'ок ' if ok else 'НЕТ'} {name}: {detail}")


def binary_registrations():
    """Вызовы чтецов selap в машинном коде и адрес глобальной (последний push $0x84c…/0x84d… перед вызовом)."""
    regs, last = [], None
    with open(OBJDUMP, encoding='utf-8', errors='replace') as f:
        for l in f:
            m = re.search(r'\tpush\s+\$0x(84[c-d][0-9a-f]{4})\b', l)
            if m:
                last = m.group(1)
                continue
            m = re.search(r'\tcall\s+([0-9a-f]+) ', l)
            if m and m.group(1) in READERS:
                regs.append(last)
                last = None
    return regs


def manifest(d):
    out = []
    for root, _, files in os.walk(d):
        for fn in files:
            p = os.path.join(root, fn)
            out.append((os.path.relpath(p, d), hashlib.sha256(open(p, 'rb').read()).hexdigest()))
    return sorted(out)


TEMPLATE = [
    re.compile(r'(?i)^\s*(читает|использует|обращается к)( параметр\w*)? [A-Z_]'),
    re.compile(r'^Конструктор (при загрузке сейва|нового здания в точке) c\w+: [A-Za-z0-9_, ]+\.$'),
    re.compile(r'^Общая инициализация c\w+: .* из selap: [A-Za-z0-9_, ]+\.$'),
    re.compile(r'^(TODO|FIXME|\?+|❓)$'),
]


def is_template(c):
    if any(t.search(c) for t in TEMPLATE):
        return True
    rest = re.sub(r'\b[A-Z][A-Za-z0-9]*_[A-Za-z0-9_]+\b', '', c)          # без ключей
    rest = re.sub(r'[\s,.;:()|=+\-·/*\d%«»❓📖✅]+', ' ', rest).strip()
    return len(rest) < 10


def main():
    if os.path.exists(os.path.join(MAIN, 'sprints/STOP')):
        print('стоп-файл есть — не запускаю'); return 2
    P = read_tsv(os.path.join(OUT, 'balance/params.tsv'))

    # --- 1. Параметры
    regs = binary_registrations()
    uniq = set(regs)
    check('регистрации в машинном коде', None not in regs and len(regs) > 0,
          f'вызовов чтецов {len(regs)}, без адреса {regs.count(None)}, уникальных адресов {len(uniq)}')
    addrs = {p['addr'].lower() for p in P}
    check('params.tsv = регистрации', len(P) == len(uniq) and addrs == {a.zfill(8) for a in uniq if a},
          f'строк {len(P)}, уникальных адресов в бинарнике {len(uniq)}, '
          f'нет в params {len({a.zfill(8) for a in uniq if a} - addrs)}, лишних {len(addrs - {a.zfill(8) for a in uniq if a})}')
    bad = [p['key'] or p['n'] for p in P if not all(p.get(c, '').strip() for c in ('key', 'cls', 'addr', 'default'))]
    check('ключ, класс, адрес, умолчание', not bad, f'пустых {len(bad)} {bad[:5]}')
    nosel = [p['key'] for p in P if p.get('selap', '') == '']
    nsel = sum(p.get('selap') == 'нет в selap' for p in P)
    check('значение selap', not nosel, f'пустых {len(nosel)}, «нет в selap» {nsel}')
    nof = [p['key'] for p in P if not p['funcs'].strip() and p['status'] != 'не читается']
    check('список функций', not nof, f'без функций и не «не читается»: {len(nof)}; '
          f'статусы: ' + ', '.join(f'{k} {v}' for k, v in sorted(collections.Counter(p['status'] for p in P).items())))

    # --- 2. Смысл
    M = {(r['class'], r['key']): r for r in read_names('meaning', warn=False)}
    stub_rows = sum(1 for f in [os.path.join(OUT, 'balance', x) for x in os.listdir(os.path.join(OUT, 'balance'))
                                if re.fullmatch(r'meaning(\.[\w-]+)?\.tsv', x)]
                    for r in read_tsv(f) if r.get('source', '').strip() == 'имя ключа')
    read_p = [p for p in P if p['status'].startswith('Prophecy')]
    empty, todo, stub, q_noref, q = [], [], [], [], 0
    for p in read_p:
        m = M.get((p['cls'], p['key']), {})
        mean, src = m.get('meaning', '').strip(), m.get('source', '')
        if not mean:
            empty.append(p['key'])
        elif 'TODO' in mean or p['meaning'].startswith('TODO'):
            todo.append(p['key'])
        elif src.strip() == 'имя ключа':
            stub.append(p['key'])
        if '❓' in mean or '❓' in m.get('mark', ''):
            q += 1
            if not re.search(r'0x[0-9a-f]{6,8}|\b0?8[0-9a-f]{6,7}\b|код|objdump|эталон', src + ' ' + mean):
                q_noref.append(p['key'])
    check('смысл у читаемых в Prophecy', not (empty or todo or stub or q_noref),
          f'параметров {len(read_p)}: пустых {len(empty)}, TODO {len(todo)}, черновиков «имя ключа» {len(stub)}, '
          f'с ❓ {q} (без ссылки на код {len(q_noref)}); строк-черновиков в таблицах {stub_rows}')
    other = [p for p in P if not p['status'].startswith('Prophecy')]
    badother = [p['key'] for p in other if not re.match(r'^(не читается|вне Prophecy: .+)', p['meaning'])]
    check('смысл у остальных', not badother,
          f'параметров {len(other)}, без «не читается»/«вне Prophecy: причина»: {len(badother)} {badother[:5]}')

    # --- 3. Функции-читатели
    F = {r['addr'].lower().zfill(8): r for r in read_names('functions', warn=False)}
    fs = sorted({f.split()[0] for p in P for f in p['funcs'].split('; ') if f.strip()})
    noname, nocom, badlines, tmpl = [], [], [], []
    for fa in fs:
        r = F.get(fa, {})
        nm, com = r.get('name', ''), r.get('comment', '').strip()
        if not nm or nm.startswith('FUN_') or re.search(r'::vslot\d+$', nm):
            noname.append(fa)
        if not com:
            nocom.append(fa)
            continue
        n = len([x for x in com.split(' | ') if x.strip()])
        if not 1 <= n <= 3:
            badlines.append(fa)
        if is_template(com):
            tmpl.append(f'{fa} {nm}')
    check('имена функций-читателей', not noname, f'функций {len(fs)}, без имени этапа 4 {len(noname)} {noname[:5]}')
    check('комментарии функций-читателей', not (nocom or badlines or tmpl),
          f'без комментария {len(nocom)}, не 1–3 строки {len(badlines)}, шаблонных {len(tmpl)} {tmpl[:5]}')

    # --- 4. readable
    tmp = os.path.join(WORK, 'check')
    shutil.rmtree(tmp, ignore_errors=True)
    runs = []
    for d in ('a', 'b'):
        od = os.path.join(tmp, d)
        r = subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'readable.py'), '--outdir', od],
                           capture_output=True, text=True)
        runs.append((od, r))
    ra, rb = runs[0][1], runs[1][1]
    check('readable отработал', ra.returncode == 0 and rb.returncode == 0, f'коды {ra.returncode}, {rb.returncode}')
    ma, mb = manifest(runs[0][0]), manifest(runs[1][0])
    committed = []
    mp = os.path.join(OUT, 'manifest-readable.sha256')
    if os.path.exists(mp):
        for l in open(mp, encoding='utf-8'):
            if l.startswith('#') or not l.strip():
                continue
            h, rel = l.rstrip('\n').split('  ', 1)
            committed.append((rel, h))
    committed.sort()
    check('детерминированность', ma == mb and len(ma) > 0, f'файлов {len(ma)} / {len(mb)}, манифесты {"равны" if ma == mb else "РАЗНЫЕ"}')
    check('манифест в out/ свежий', ma == committed,
          f'out/manifest-readable.sha256 {"= свежему прогону" if ma == committed else "≠ свежему прогону (запусти out/readable)"}')
    paddr = {int(p['addr'], 16) for p in P}
    span = {}
    for p in P:
        a = int(p['addr'], 16)
        for k in range(int(p['size'])):
            span[a + k] = p['key']
    left = collections.Counter()
    for root, _, files in os.walk(runs[0][0]):
        for fn in files:
            for m in re.finditer(r'\b(?:_?DAT|PTR_DAT|PTR)_([0-9a-f]{8})\b', open(os.path.join(root, fn), encoding='utf-8', errors='replace').read()):
                a = int(m.group(1), 16)
                if a in span:
                    left[span[a]] += 1
    check('DAT_ с адресом параметра', not left, f'осталось {sum(left.values())} {list(left)[:5]}')
    warn = [l for l in (ra.stderr + rb.stderr).splitlines() if 'предупреждение' in l]
    check('конфликты имён', not warn, f'предупреждений {len(warn)}' + (f': {warn[0][:150]}' if warn else ''))
    m = re.search(r'\[P\][^\n]*поля: ([^\n]*)', ra.stdout)
    m2 = re.search(r'\[Pp\][^\n]*поля: ([^\n]*)', ra.stdout)
    def share(s):
        n = d = 0
        for cls, a, b in re.findall(r'(\w+) (\d+)/(\d+)', s):
            if cls != 'cFullMap':
                n += int(a); d += int(b)
        return n, d
    nP, dP = share(m.group(1)) if m else (0, 1)
    nQ, dQ = share(m2.group(1)) if m2 else (0, 1)
    rd = open(os.path.join(OUT, 'readability.md'), encoding='utf-8').read()
    mm = re.search(r'\*\*поля целевых классов, итого\*\* \| [^|]* \| \*\*(\d+) / (\d+)[^|]*\| [^|]* \| \*\*(\d+) / (\d+)', rd)
    doc = tuple(map(int, mm.groups())) if mm else None
    check('доля полей по имени ≥ 80 %', dP and nP / dP >= 0.8 and dQ and nQ / dQ >= 0.8 and doc == (nP, dP, nQ, dQ),
          f'P {nP}/{dP} ({100 * nP / dP:.1f} %), P+ {nQ}/{dQ} ({100 * nQ / dQ:.1f} %); readability.md '
          + ('совпадает' if doc == (nP, dP, nQ, dQ) else f'НЕ совпадает {doc} (запусти out/metrics)'))
    shutil.rmtree(tmp, ignore_errors=True)

    bad = results.count(False)
    print(f'итого: проверок {len(results)}, не прошло {bad}')
    return 0 if bad == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
