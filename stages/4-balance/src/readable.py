#!/usr/bin/env python3
"""Читаемый псевдокод: текстовая подстановка имён поверх псевдокода Ghidra этапа 1 (theocracy.real).

Таблицы (out/names/, в git; у каждой строки — колонка source):
  globals.tsv   addr size type name source comment     — глобальные; type: int/double/… или «cX*» (указатель на объект),
                                                         «cX*[]» (массив указателей: (&G)[i] — объект cX);
  functions.tsv addr name this ret vars source comment — функции: новое имя; this — класс param_1 (переопределяет класс
                                                         из index этапа 1; «-» — не метод); ret — класс возвращаемого
                                                         указателя; vars — «param_2=cMan;iVar3=cProvince»; comment — 1–3 строки
                                                         через « | », вставляются перед функцией;
  fields.tsv    class offset size type name source comment — поля объектов; type «cX*» — поле-указатель на объект cX
                                                         (тип протягивается дальше: this->prov->поле); «int[10]» — массив.
Порядок: 1) глобальные DAT_/_DAT_ → имя; 2) FUN_<адрес> → имя (везде), имена уже названных функций — в их определении;
3) поля: *(T *)(E + N), *(T *)((int)E + N), V[N] → E->имя, где класс E известен (this метода, vars, ret, поле-указатель,
глобальная-указатель, локальная, которой присваивают только объект одного класса); param_1 метода → this.
Проверка: ни одного токена с адресом из глобальных «ключ конфига» (параметров selap) — иначе код 1.
"""
import os, re, sys, json, argparse, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

OUTDIR = os.path.join(WORK, 'readable')
MANIFEST = os.path.join(OUT, 'manifest-readable.sha256')
# Целевые классы критерия 3: семейство = корень и все наследники; племя и держава — классы без RTTI, их имена задаёт кусок B.
TARGET_ROOTS = ['cMan', 'cBuilding', 'cProvince', 'cSpell', 'cTribe', 'cEmpireAI']
EXTRA_ROOTS = ['cFullMap']   # справочно (в итог не входит): карта провинции — база cFullMap внутри cProvince (+4)
REPORT_ROOTS = TARGET_ROOTS + EXTRA_ROOTS
TYPE_SIZE = {'char': 1, 'byte': 1, 'undefined1': 1, 'bool': 1, 'uchar': 1, 'short': 2, 'ushort': 2, 'undefined2': 2,
             'int': 4, 'uint': 4, 'undefined4': 4, 'float': 4, 'long': 4, 'ulong': 4, 'code': 4,
             'double': 8, 'undefined8': 8, 'longlong': 8, 'ulonglong': 8, 'longdouble': 10, 'undefined': 1}


# ---------------------------------------------------------------- таблицы
class Tables:
    def __init__(self, empty=False):
        # основной файл + дополнительные «<вид>.<область>.tsv» (слияние — read_names в common.py)
        g = [] if empty else read_names('globals')
        f = [] if empty else read_names('functions')
        d = [] if empty else read_names('fields')
        def check(name, rows):
            # строка без source: в основном файле — ошибка; в файле области (идёт работа) — пропуск с предупреждением
            bad = [r for r in rows if not r.get('source')]
            main = [r for r in bad if f'{name}.tsv' in r.get('_files', '').split(',')]
            if main:
                raise SystemExit(f'{name}.tsv: строки без source: {[r.get("name") or r.get("addr") for r in main[:5]]}')
            for r in bad:
                print(f'предупреждение: {r.get("_files")}: строка без source пропущена: '
                      f'{r.get("addr") or (r.get("class"), r.get("offset"))}', file=sys.stderr)
            return [r for r in rows if r.get('source')]
        g, f, d = check('globals', g), check('functions', f), check('fields', d)
        self.gspan = {}            # адрес байта → (база, имя)
        self.gtype = {}            # имя → тип
        self.params = set()        # адреса-базы параметров selap (для проверки)
        for r in g:
            a, n = int(r['addr'], 16), int(r['size'] or 4)
            for i in range(n):
                self.gspan[a + i] = (a, r['name'])
            self.gtype[r['name']] = r.get('type', '')
            if r['source'] == 'ключ конфига':
                self.params.update(range(a, a + n))
        self.arrays = sorted(n for n, t in self.gtype.items() if t.endswith('*[]'))
        self.funcs = {f"{int(r['addr'], 16):08x}": r for r in f}
        self.fields = collections.defaultdict(list)   # класс → [(off, size, elem, type, name)]
        for r in d:
            off = int(r['offset'], 0)
            t = r['type']
            m = re.match(r'^(.*)\[(\d+)\]$', t)
            elem = TYPE_SIZE.get(m.group(1).strip(), 4) if m else None
            size = int(r['size'], 0) if r.get('size') else (elem * int(m.group(2)) if m else TYPE_SIZE.get(t, 4))
            if m and r.get('size') and size % int(m.group(2)) == 0:
                elem = size // int(m.group(2))     # массив структур: «cManList[11]» размером 0x210 → шаг 0x30
            self.fields[r['class']].append((off, size, elem, t, r['name']))
        for c in self.fields:
            self.fields[c].sort()
        self.empty = empty


class Classes:
    """Иерархия классов theocracy.real из classes.tsv этапа 1 (первая база)."""
    def __init__(self):
        self.base = {}
        with open(os.path.join(REPO, 'stages/1-code-map/out/classes.tsv')) as f:
            hdr = f.readline().rstrip('\n').split('\t')
            for l in f:
                r = dict(zip(hdr, l.rstrip('\n').split('\t')))
                if r['bin'] == 'theocracy.real' and r['bases']:
                    self.base[r['class']] = re.split(r'[,@]', r['bases'])[0].strip()

    def chain(self, c):
        res, seen = [], set()
        while c and c not in seen:
            res.append(c); seen.add(c)
            c = self.base.get(c)
        return res

    def family(self, c):
        for x in self.chain(c):
            if x in REPORT_ROOTS:
                return x
        return None


# ---------------------------------------------------------------- разбор выражений
def match_paren(s, i):
    """s[i] == '(' → индекс парной ')' или -1."""
    d = 0
    for j in range(i, len(s)):
        c = s[j]
        if c == '(':
            d += 1
        elif c == ')':
            d -= 1
            if d == 0:
                return j
    return -1


def top_level_split_offset(inner):
    """«E + 0x10» на верхнем уровне → (E, 16); иначе None."""
    m = re.search(r'\s*\+\s*(0x[0-9a-f]+|\d+)\s*$', inner)
    if not m:
        return None
    base = inner[:m.start()]
    d = 0
    for c in base:
        d += (c == '(') - (c == ')')
        if d < 0:
            return None
    if d != 0:
        return None
    # «+» должен быть верхнего уровня: в base не должно быть незакрытых скобок, и это последний оператор
    return base.strip(), int(m.group(1), 0)


def is_placeholder(name):
    """Имя поля, которое не считается «по имени»: заглушка unk_<смещение> или обращение внутрь поля «имя@+k»."""
    return name.startswith('unk_') or '@+' in name


def line_at(s, i):
    a = s.rfind('\n', 0, i) + 1
    b = s.find('\n', i)
    return s[a:b if b >= 0 else len(s)].strip()[:200]


def split_terms(inner):
    """Слагаемые верхнего уровня «a + b + c» (по « + »); при « - » на верхнем уровне → None."""
    terms, d, cur = [], 0, 0
    for j, c in enumerate(inner):
        if c in '([':
            d += 1
        elif c in ')]':
            d -= 1
        elif d == 0 and c in '+-' and 0 < j < len(inner) - 1 and inner[j - 1].isspace() and inner[j + 1].isspace():
            if c == '-':
                return None
            terms.append(inner[cur:j].strip())
            cur = j + 1
    terms.append(inner[cur:].strip())
    return terms


NUM = re.compile(r'^(0x[0-9a-f]+|\d+)$')
STRIDE = re.compile(r'^(.*\S)\s*\*\s*(0x[0-9a-f]+|\d+)$', re.S)


def index_base(e):
    """«G[expr]» целиком (скобка после G закрывается последним символом) → «G», иначе None."""
    m = re.match(r'(\w+)\[', e)
    if not m or not e.endswith(']'):
        return None
    d = 0
    for j in range(m.end() - 1, len(e)):
        d += (e[j] in '([') - (e[j] in ')]')
        if d == 0:
            return m.group(1) if j == len(e) - 1 else None
    return None


def strip_outer(e):
    e = e.strip()
    while e.startswith('(') and match_paren(e, 0) == len(e) - 1:
        e = e[1:-1].strip()
    return e


CAST = re.compile(r'^\((?:int|uint|undefined4|char \*|byte \*|undefined1 \*|undefined \*|void \*|int \*|undefined4 \*)\)\s*')
DEREF = re.compile(r'\*\((?P<t>[A-Za-z_][\w ]*?) \*+\)\s*\(')   # *(T *)(…) и *(T **)(…) (поле-указатель)
DECL = re.compile(r'^\s+([A-Za-z_][\w ]*?)\s*(\*+)?\s*([A-Za-z_]\w*)(?:\s*\[[^\]]*\])?;\s*$')


class Func:
    def __init__(self, addr, lines, idx, tables, classes):
        self.addr, self.lines = addr, lines
        self.text = '\n'.join(lines)
        self.vtypes = {}       # переменная → (тип, глубина указателя)
        self.vclass = {}       # переменная → класс объекта
        self.eclass = {}       # переписанное выражение → класс
        self.named = collections.Counter()   # семейство → именованных обращений
        self.this_src = ''
        self.raw_list = []     # (класс, смещение, тип, строка) сырых обращений целевых семейств — для --dump-raw
        self.unk = collections.Counter()   # переписанные в заглушку unk_… / имя@+k (в метрике — сырые)
        self.unk_list = []
        fi = idx.get(('theocracy.real', addr), {}) if addr else {}
        row = tables.funcs.get(addr, {}) if addr else {}
        self.parse_decls()
        self.int_ptr_globals = set(re.findall(r'\(int\)(\w+)\b(?!\s*\()', self.text))
        cls = row.get('this') or fi.get('class', '')
        if cls == '-':
            cls = ''
        if cls and 'param_1' in self.vtypes:
            self.vclass['param_1'] = cls
            self.this_src = 'functions.tsv' if row.get('this') else fi.get('class_src', '')
        for kv in (row.get('vars') or '').split(';'):
            if '=' in kv:
                k, v = kv.split('=', 1)
                self.vclass[k.strip()] = v.strip()

    def parse_decls(self):
        sig_done = False
        for i, l in enumerate(self.lines):
            if not sig_done and re.match(r'^[A-Za-z_].*\(.*\)\s*$', l) and not l.startswith('//'):
                inside = l[l.index('(') + 1:l.rindex(')')]
                for p in inside.split(','):
                    m = re.match(r'^\s*(.*?)\s*(\*+)?\s*(\w+)\s*$', p)
                    if m and m.group(3).startswith('param_'):
                        self.vtypes[m.group(3)] = (m.group(1), len(m.group(2) or ''))
                sig_done = True
                continue
            if sig_done:
                m = DECL.match(l)
                # «return x;», «goto L;» похожи на объявление — не путать (иначе param_1 теряет тип и масштаб)
                if m and m.group(1).strip() not in ('return', 'goto', 'else', 'do', 'case') and m.group(3) not in self.vtypes:
                    self.vtypes[m.group(3)] = (m.group(1).strip(), len(m.group(2) or ''))

    def scale(self, v, casted):
        if casted:
            return 1
        t, depth = self.vtypes.get(v, ('int', 0))
        if depth == 1:
            return TYPE_SIZE.get(t, 1)
        return 1 if depth == 0 else 4

    def class_of(self, e, tables, casted=False):
        """Класс объекта, на который указывает выражение e, и масштаб арифметики. → (класс, масштаб) или (None, 1)."""
        e = strip_outer(e)
        m = CAST.match(e)
        if m:
            casted = True
            e = strip_outer(e[m.end():])
        if re.fullmatch(r'\w+', e):
            if e in self.vclass:
                return self.vclass[e], self.scale(e, casted)
            t = tables.gtype.get(e, '')
            if t.endswith('*') and not t.endswith('[]'):
                # Ghidra считает глобальную «int *», если в функции есть «(int)G»: тогда «G + N» без приведения — N*4 байт
                return t[:-1].strip(), (4 if not casted and e in self.int_ptr_globals else 1)
            return None, 1
        if e in self.eclass:
            return self.eclass[e], 1
        an = index_base(e)
        if an and an in tables.arrays:
            return tables.gtype[an][:-3].strip(), 1
        m = re.fullmatch(r'([\w:]+)\((.*)\)', e, re.S)
        if m:
            for a, r in tables.funcs.items():
                if r.get('ret') and r['name'] == m.group(1):
                    return r['ret'], 1
        return None, 1

    def field(self, tables, classes, cls, off):
        for c in classes.chain(cls):          # точное совпадение начала поля по всей цепочке — раньше попадания внутрь
            for (fo, size, elem, t, name) in tables.fields.get(c, ()):
                if fo == off:
                    return name, t
        for c in classes.chain(cls):
            for (fo, size, elem, t, name) in tables.fields.get(c, ()):
                if fo < off < fo + size:
                    k = off - fo
                    if elem and k % elem == 0:
                        return f'{name}[{k // elem}]', t[:t.index('[')]
                    return f'{name}@+{k}', ''
        return None, None

    def count_named(self, fam, name, cls, off, t, new):
        """Переписанное обращение. Заглушка unk_… и обращение внутрь поля «имя@+k» переписываются, но в метрике идут
        как сырые (не «по имени»)."""
        if is_placeholder(name):
            self.unk[fam] += 1
            self.unk_list.append((cls, off, t, new))
        else:
            self.named[fam] += 1

    def indexed(self, inner, tables):
        """«E + K + i*N» (слагаемые в любом порядке, ровно одно — объект известного класса, одно — индекс) →
        (E, K, класс, i, N); иначе None. Указатель с масштабом (int *) не берётся."""
        terms = split_terms(inner)
        if not terms or len(terms) < 2:
            return None
        k, base, rest = 0, None, []
        for t in terms:
            if NUM.match(t):
                k += int(t, 0)
                continue
            c, sc = self.class_of(t, tables)
            if c and sc == 1 and base is None:
                base = (t, c)
            else:
                rest.append(t)
        if not base or len(rest) != 1:
            return None
        m = STRIDE.match(rest[0])
        idx, stride = (m.group(1).strip(), int(m.group(2), 0)) if m else (rest[0], 1)
        return base[0], k, base[1], idx, stride

    def index_field(self, tables, classes, cls, off, idx, stride):
        """Поле-массив с началом в off и шагом stride → («имя[i]», тип элемента); иначе (None, None)."""
        for c in classes.chain(cls):
            for (fo, size, elem, t, name) in tables.fields.get(c, ()):
                if fo <= off < fo + size and elem and (off - fo) % elem == 0 and \
                        (elem == stride or (stride == 1 and elem > 1 and re.fullmatch(r'\w+', idx))):
                    k = (off - fo) // elem
                    i = strip_outer(idx)
                    if elem != stride:
                        # индекс уже умножен на размер элемента: «iVar3 + K + this» → имя[iVar3 / 4]
                        # (подставлять исходную переменную нельзя: Ghidra часто меняет её между умножением и обращением)
                        i = f'{i} / {elem}'
                    return f'{name}[{i}{" + " + str(k) if k else ""}]', t[:t.index('[')]
        return None, None

    def rewrite_pass(self, tables, classes, count_raw=None):
        """Один проход справа налево по *(T *)(…). count_raw — Counter семейство → сырые обращения (итоговый подсчёт)."""
        s = self.text
        starts = [m.start() for m in DEREF.finditer(s)]
        changed = False
        for st in reversed(starts):
            m = DEREF.match(s, st)
            if not m:
                continue
            op = m.end() - 1
            cl = match_paren(s, op)
            if cl < 0:
                continue
            inner = s[op + 1:cl]
            sp = top_level_split_offset(inner)
            ix = None
            if not sp:
                ix = self.indexed(inner, tables)      # E + K + i*N (в любом порядке) → E->массив[i]
                if not ix:
                    continue
                base, off, cls, idx, stride = ix
                sc = 1
            else:
                base, off = sp
                cls, sc = self.class_of(base, tables)
            if not cls:
                continue
            fam = classes.family(cls)
            boff = off * sc
            name, ftype = self.field(tables, classes, cls, boff)
            if ix and name:
                name, ftype = self.index_field(tables, classes, cls, boff, idx, stride)
            if not name:
                if count_raw is not None and fam:
                    count_raw[fam] += 1
                    self.raw_list.append((cls, boff, m.group('t') + ('[i]' if ix else ''), line_at(s, st)))
                continue
            b = strip_outer(base)
            mm = CAST.match(b)
            if mm:
                b = strip_outer(b[mm.end():])
            if not (re.fullmatch(r'[\w>\-.\[\]]+', b) or index_base(b)):
                b = '(' + b + ')'
            new = f'{b}->{name}'
            s = s[:st] + new + s[cl + 1:]
            if ftype and ftype.endswith('*') and not ftype.endswith('[]'):
                self.eclass[new] = ftype[:-1].strip()
            if fam:
                self.count_named(fam, name, cls, boff, m.group('t'), new)
            changed = True
        # V[N] для объявленных указателей
        def idx(m):
            nonlocal changed
            v = m.group(1)
            if v not in self.vclass or self.vtypes.get(v, ('', 0))[1] != 1:
                return m.group(0)
            cls = self.vclass[v]
            off = int(m.group(2), 0) * self.scale(v, False)
            name, ftype = self.field(tables, classes, cls, off)
            fam = classes.family(cls)
            if not name:
                if count_raw is not None and fam:
                    count_raw[fam] += 1
                    self.raw_list.append((cls, off, self.vtypes.get(v, ('?', 0))[0] + '[]', line_at(m.string, m.start())))
                return m.group(0)
            new = f'{v}->{name}'
            if fam:
                self.count_named(fam, name, cls, off, '[]', new)
            changed = True
            if ftype and ftype.endswith('*'):
                self.eclass[new] = ftype[:-1].strip()
            return new
        s = re.sub(r'\b(\w+)\[(0x[0-9a-f]+|\d+)\]', idx, s)
        self.text = s
        return changed

    def infer_locals(self, tables):
        """Локальной (iVarN и т.п.) приписывается класс, если ей присваивают только объекты одного класса (или 0)."""
        got = collections.defaultdict(set)
        for m in re.finditer(r'(?m)^\s*(\w+) = ([^;]+);', self.text):
            v, rhs = m.group(1), m.group(2).strip()
            if v.startswith('param_') or v in ('this',):
                continue
            if rhs in ('0', '(int *)0x0', '0x0') or re.fullmatch(r'\([\w ]+\*?\)0x0', rhs):
                continue
            c, _ = self.class_of(rhs, tables)
            got[v].add(c)
        # присваивание внутри выражения («if ((v = f(x)) != 0)») — класс неизвестен: такую переменную не типизируем
        for m in re.finditer(r'\((\w+) = ', self.text):
            got[m.group(1)].add(None)
        added = False
        for v, cs in got.items():
            if len(cs) == 1 and None not in cs and v not in self.vclass and v in self.vtypes:
                self.vclass[v] = next(iter(cs))
                added = True
        return added

    def run(self, tables, classes):
        for _ in range(4):
            self.rewrite_pass(tables, classes)
            if not self.infer_locals(tables):
                break
        raw = collections.Counter()
        self.rewrite_pass(tables, classes, count_raw=raw)
        self.raw = raw + self.unk
        self.raw_list += self.unk_list
        if self.this_src and self.vclass.get('param_1'):
            self.text = re.sub(r'\bparam_1\b', 'this', self.text)
        return self.text


# ---------------------------------------------------------------- глобальные и функции
GTOK = re.compile(r'\b(?:PTR_PTR_DAT|PTR_DAT|_DAT|DAT)_([0-9a-f]{8})\b')
FTOK = re.compile(r'\bFUN_([0-9a-f]{8})\b')


def subst_globals(text, tables):
    def g(m):
        a = int(m.group(1), 16)
        if a not in tables.gspan:
            return m.group(0)
        base, name = tables.gspan[a]
        pre = 'PTR_' if m.group(0).startswith('PTR_') else ''
        return pre + name + (f'@+{a - base}' if a != base else '')
    text = GTOK.sub(g, text)
    # массивы указателей на объекты: (&G)[i] → G[i]
    for name in tables.arrays:
        text = text.replace(f'(&{name})[', f'{name}[')
    return text


def subst_funcs(text, tables):
    def f(m):
        r = tables.funcs.get(m.group(1))
        return r['name'] if r and r.get('name') else m.group(0)
    return FTOK.sub(f, text)


def process(tables, write, idx, scope):
    classes = Classes()
    def sc_stats():
        return dict(fam_named=collections.Counter(), fam_raw=collections.Counter(), funcs=0, unnamed=0,
                    FUN_tokens=0, DAT_tokens=0, param_DAT_tokens=0, this_typed=0)
    # P — функции из prophecy-functions.txt; Pp — плюс методы классов подсистем Prophecy (Scope)
    stats = dict(files=0, funcs=0, violations=[], raw_list=[], P=sc_stats(), Pp=sc_stats())
    params_all = set()   # проверка — по таблице параметров, не по globals.tsv
    for r in read_tsv(os.path.join(OUT, 'balance/params.tsv')):
        a = int(r['addr'], 16)
        params_all.update(range(a, a + int(r['size'])))
    manifest = []
    renamed_named = {a: r for a, r in tables.funcs.items() if r.get('name')}
    for rel in decomp_files('theocracy.real'):
        text = open(os.path.join(DECOMP, rel), encoding='utf-8', errors='replace').read()
        stats['files'] += 1
        out = []
        for fa, s, lines in split_functions(text):
            stats['funcs'] += fa is not None
            body = '\n'.join(lines)
            body = subst_globals(body, tables)
            body = subst_funcs(body, tables)
            row = renamed_named.get(fa) if fa else None
            fi = idx.get(('theocracy.real', fa), {}) if fa else {}
            if row and fi.get('name') and not fi['name'].startswith('FUN_'):
                old = fi['name'].split('(')[0]
                body = re.sub(r'(?m)^(\S.*?)' + re.escape(old) + r'\(', lambda m: m.group(1) + row['name'] + '(', body, count=1)
            if fa:
                F = Func(fa, body.split('\n'), idx, tables, classes)
                body = F.run(tables, classes)
                sc = scope.of(fa)
                for key in (('P', 'Pp') if sc == 'P' else ('Pp',) if sc else ()):
                    S = stats[key]
                    S['fam_named'].update(F.named)
                    S['fam_raw'].update(F.raw)
                    S['funcs'] += 1
                    nm = (row or {}).get('name') or fi.get('name') or ''
                    if not nm or nm.startswith('FUN_'):
                        S['unnamed'] += 1
                    code = '\n'.join(l for l in body.split('\n') if not l.startswith('//'))
                    S['FUN_tokens'] += len(FTOK.findall(code))
                    toks = GTOK.findall(code)
                    S['DAT_tokens'] += len(toks)
                    S['param_DAT_tokens'] += sum(1 for t in toks if int(t, 16) in params_all)
                    S['this_typed'] += bool(F.this_src)
                if sc:
                    stats['raw_list'].extend((fa, sc) + x for x in F.raw_list)
                if row and row.get('comment'):
                    bl = body.split('\n')
                    k = next((i for i, l in enumerate(bl) if HDR.match(l)), 0)
                    while k + 1 < len(bl) and bl[k + 1].startswith('//'):
                        k += 1
                    cm = [f'// ▸ {c.strip()}' for c in row['comment'].split(' | ')] + [f'//   (источник: {row["source"]})']
                    bl[k + 1:k + 1] = cm
                    body = '\n'.join(bl)
                if row and row.get('name'):
                    body = re.sub(r'(?m)^// FUN_' + fa + r'$', f'// {row["name"]}', body)
            out.append(body)
        res = '\n'.join(out)
        # проверка: не осталось токенов с адресом параметра
        for m in re.finditer(r'\b\w*?([0-9a-f]{8})\w*\b', res):
            for h in re.findall(r'(?<![0-9a-f])([0-9a-f]{8})(?![0-9a-f])', m.group(0)):
                if int(h, 16) in params_all and not m.group(0).startswith('FUN_'):
                    line = res.count('\n', 0, m.start()) + 1
                    stats['violations'].append(f'{rel}:{line}: {m.group(0)}')
        if write:
            dst = os.path.join(OUTDIR, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            with open(dst, 'w', encoding='utf-8') as f:
                f.write(res)
            manifest.append((rel, sha256(dst)))
    return stats, manifest


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--metrics', action='store_true', help='посчитать метрики «до/после» и записать out/readability.md')
    ap.add_argument('--dump-raw', metavar='TSV', help='выписать сырые (неназванные) обращения к полям целевых классов: функция, охват, класс, смещение, тип')
    ap.add_argument('--outdir', metavar='DIR', help='писать читаемый псевдокод в DIR (без манифеста; для опытов, чтобы не мешать общему каталогу)')
    ap.add_argument('--no-write', action='store_true', help='не писать файлы (только проверка и метрики)')
    a = ap.parse_args()
    stop = os.path.join(MAIN, 'sprints/STOP')
    if os.path.exists(stop):
        print('стоп-файл есть — не запускаю'); return 2
    idx = load_functions_index()
    scope = Scope(idx)
    tables = Tables()
    global OUTDIR
    if a.outdir:
        OUTDIR = os.path.abspath(a.outdir)
    if not a.no_write:
        if os.path.isdir(OUTDIR):
            import shutil
            shutil.rmtree(OUTDIR)
    st, manifest = process(tables, not a.no_write, idx, scope)
    if a.dump_raw:
        with open(a.dump_raw, 'w') as f:
            f.write('func\tscope\tclass\toffset\ttype\tline\n')
            for fa, sc, c, o, t, ln in st['raw_list']:
                f.write(f'{fa}\t{sc}\t{c}\t{o:#x}\t{t}\t{ln}\n')
    if not a.no_write and a.outdir:
        print(f'записано {len(manifest)} файлов в {OUTDIR} (без манифеста)')
    elif not a.no_write:
        with open(MANIFEST, 'w') as f:
            f.write('# readable: псевдокод theocracy.real с именами; пути относительно ' + OUTDIR.replace(os.path.expanduser('~'), '~') + '\n')
            for rel, h in manifest:
                f.write(f'{h}  {rel}\n')
        print(f'записано {len(manifest)} файлов в {OUTDIR}; манифест {os.path.relpath(MANIFEST, REPO)}')
    for key in ('P', 'Pp'):
        S = st[key]
        print(f"[{key}] функций {S['funcs']}: без имени {S['unnamed']}, FUN_ {S['FUN_tokens']}, DAT_ {S['DAT_tokens']} "
              f"(параметров {S['param_DAT_tokens']}); поля: " +
              ', '.join(f"{k} {S['fam_named'][k]}/{S['fam_named'][k] + S['fam_raw'][k]}" for k in REPORT_ROOTS))
    if a.metrics:
        before, _ = process(Tables(empty=True), False, idx, scope)
        write_metrics(before, st)
    if st['violations']:
        print(f"ОШИБКА: осталось {len(st['violations'])} обращений к параметрам по адресу:")
        for v in st['violations'][:20]:
            print('  ' + v)
        return 1
    print('проверка: токенов DAT_ с адресом параметра нет — ок')
    return 0


def pct(a, b):
    return f'{100 * a / b:.1f} %' if b else '—'


def write_metrics(b, a):
    L = ['<!-- metrics:begin (генерирует out/metrics; не править руками) -->',
         '## Метрики «до / после»', '',
         'Считает `out/metrics` (`src/readable.py --metrics`). «До» — псевдокод этапа 1 как есть (пустые таблицы имён),',
         '«после» — с таблицами `out/names/*.tsv`. Два охвата: **P** — функции theocracy.real из `prophecy-functions.txt` этапа 1;',
         '**P+** — плюс методы классов подсистем Prophecy, которых нет в списке (список — статическая достижимость, он пропускает,',
         'например, методы `cBld_Quarry`, `cSpell_*`; см. `Scope` в `src/common.py`).', '']
    L += ['| что | P до | P после | P+ до | P+ после |', '|---|---|---|---|---|']
    def row(title, f):
        L.append(f'| {title} | ' + ' | '.join(f(st) for st in (b['P'], a['P'], b['Pp'], a['Pp'])) + ' |')
    row('функций', lambda S: str(S['funcs']))
    row('из них без имени (`FUN_…`)', lambda S: str(S['unnamed']))
    row('токенов `FUN_…` в телах', lambda S: str(S['FUN_tokens']))
    row('токенов `DAT_…` в телах', lambda S: str(S['DAT_tokens']))
    row('— из них параметры баланса (selap)', lambda S: str(S['param_DAT_tokens']))
    row('функций с известным классом `this`', lambda S: str(S['this_typed']))
    def fam(S, k):
        n, d = S['fam_named'][k], S['fam_named'][k] + S['fam_raw'][k]
        return f'{n} / {d} ({pct(n, d)})'
    for k in TARGET_ROOTS:
        row(f'поля `{k}`\\*: по имени / распознано', lambda S, k=k: fam(S, k))
    def tot(S):
        n = sum(S['fam_named'][k] for k in TARGET_ROOTS)
        d = n + sum(S['fam_raw'][k] for k in TARGET_ROOTS)
        return f'**{n} / {d} ({pct(n, d)})**'
    row('**поля целевых классов, итого**', tot)
    for k in EXTRA_ROOTS:
        row(f'справочно: поля `{k}` (не входит в итог)', lambda S, k=k: fam(S, k))
    L += ['', '\\* семейство = класс и все наследники по `classes.tsv` этапа 1 (касты `cMan_*`, `cBld_*`, `cSpell_*`);',
          '`cTribe` (племя) и `cEmpireAI` (держава — ИИ державы, имя из строк `Fatal`) — классы без RTTI: их тип задают',
          'колонки `this`/`vars`/`ret` в `functions*.tsv`, поля-указатели (`tribe->empireAI`) и глобальные (`gameInfo->tribes[i]`).', '',
          '**Как считается доля полей.** Обращение к полю — `*(T *)(E + N)`, `*(T *)((int)E + N)`, `V[N]` (V объявлен указателем)',
          'или индексное `*(T *)(E + K + i*S)` (слагаемые в любом порядке; переписывается в `E->массив[i]`, если по K лежит',
          'поле-массив с шагом S), где класс объекта E известен скрипту: `this` метода (класс функции из `index/functions.tsv`',
          'этапа 1 или колонка `this` в `functions*.tsv`), переменные из колонки `vars`, результат функции с `ret`, поле-указатель',
          'с типом `cX*`, глобальная с типом `cX*`/`cX*[]`, локальная, которой присваивают только объекты одного класса.',
          'Знаменатель — все такие обращения с базой из семейства целевого класса (после всех подстановок); числитель — переписанные',
          'в `E->имя`, **кроме** заглушек `unk_<смещение>` (поле есть, смысл не понят) и обращений внутрь поля `имя@+k`',
          '(не с начала поля и не по шагу массива): они переписываются, но считаются сырыми.',
          '«До» знаменатель меньше: без таблиц нет полей-указателей и глобальных массивов объектов, тип знает только `this`.',
          'Не распознаются (не входят в знаменатель): обращения через указатели неизвестного класса (локальные с разными',
          'присваиваниями, `puVar` на стеке, элементы списков, аргументы без `vars`), `*E` со смещением 0, отрицательные',
          'смещения, адрес поля без разыменования `(E + N)`, обращения через `curMap` — база `cFullMap` внутри провинции: отдельный класс,',
          'он показан строкой «справочно» и в итог не входит.',
          'Привязка функции к классу «соседи»/«вызовы» в этапе 1 — эвристика; ошибочную исправляет колонка `this` (`-` — не метод).',
          'Таблицы имён — основные `names/*.tsv` и дополнительные `names/*.<область>.tsv` (слияние — `read_names` в `src/common.py`).',
          '<!-- metrics:end -->']
    path = os.path.join(OUT, 'readability.md')
    old = open(path, encoding='utf-8').read() if os.path.exists(path) else \
        '# Читаемость псевдокода\n\n<!-- metrics:begin -->\n<!-- metrics:end -->\n\n## Было / стало\n\nTODO: 3–5 функций «было / стало» (добавят следующие куски).\n'
    new = re.sub(r'<!-- metrics:begin.*?<!-- metrics:end -->', lambda m: '\n'.join(L), old, flags=re.S)
    open(path, 'w', encoding='utf-8').write(new)
    print(f'метрики записаны в {os.path.relpath(path, REPO)}')


if __name__ == '__main__':
    sys.exit(main())
