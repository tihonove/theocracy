"""Общее для скриптов этапа 4: пути, ELF, псевдокод этапа 1, список функций Prophecy."""
import os, re, sys, struct, subprocess, hashlib

STAGE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))          # stages/4-balance
REPO = os.path.dirname(os.path.dirname(STAGE))                                  # корень worktree
MAIN = os.path.expanduser(os.environ.get('THEO_MAIN', '~/workspace/theocracy'))  # основной каталог (данные, work/)
GAME = os.path.join(MAIN, 'work/0-oracle/chroot/usr/games/theocracy_base')
BIN = os.path.join(GAME, 'theocracy.real')
SELAP = os.path.join(GAME, 'data/selap.txt')
DECOMP = os.path.join(MAIN, 'work/1-code-map/decomp')
INDEX = os.path.join(MAIN, 'work/1-code-map/index')
WORK = os.path.join(MAIN, 'work/4-balance')
OUT = os.path.join(STAGE, 'out')
NAMES = os.environ.get('THEO_NAMES') or os.path.join(OUT, 'names')
PROPHECY = os.path.join(REPO, 'stages/1-code-map/out/prophecy-functions.txt')
INI_TS = os.path.join(REPO, 'stages/2-resources/out/loaders/src/formats/ini.ts')


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


class Elf:
    """Минимальный разбор ELF32 LE: секции и чтение байтов по виртуальному адресу."""
    def __init__(self, path):
        self.data = open(path, 'rb').read()
        d = self.data
        assert d[:4] == b'\x7fELF' and d[4] == 1, 'нужен ELF32'
        shoff, = struct.unpack_from('<I', d, 0x20)
        shentsize, shnum, shstrndx = struct.unpack_from('<HHH', d, 0x2e)
        secs = []
        for i in range(shnum):
            name, typ, flags, addr, off, size = struct.unpack_from('<IIIIII', d, shoff + i * shentsize)
            secs.append([name, typ, addr, off, size])
        stro = secs[shstrndx][3]
        self.sections = {}
        for name, typ, addr, off, size in secs:
            n = d[stro + name:d.index(b'\0', stro + name)].decode()
            self.sections[n] = (typ, addr, off, size)

    def section_of(self, va):
        for n, (typ, addr, off, size) in self.sections.items():
            if addr and addr <= va < addr + size:
                return n
        return None

    def read(self, va, n):
        for name, (typ, addr, off, size) in self.sections.items():
            if addr and addr <= va and va + n <= addr + size:
                if typ == 8:   # NOBITS (.bss)
                    return b'\0' * n
                return self.data[off + va - addr: off + va - addr + n]
        raise ValueError(f'адрес {va:#x} вне секций')

    def cstr(self, va):
        s = b''
        while True:
            c = self.read(va + len(s), 1)
            if c == b'\0':
                return s.decode('latin-1')
            s += c


HDR = re.compile(r'^// @ ([0-9a-f]{8})\b')


def decomp_files(binname='theocracy.real'):
    """Все .c файлы псевдокода бинарника (отсортированы, относительные пути)."""
    root = os.path.join(DECOMP, binname)
    res = []
    for dp, dn, fn in os.walk(root):
        dn.sort()
        for f in sorted(fn):
            if f.endswith('.c'):
                res.append(os.path.relpath(os.path.join(dp, f), DECOMP))
    return sorted(res)


def split_functions(text):
    """Режет файл псевдокода на функции по заголовку «// @ адрес». Возвращает [(addr|None, start_line, lines)]."""
    lines = text.split('\n')
    starts = []
    for i, l in enumerate(lines):
        m = HDR.match(l)
        if m:
            # заголовок функции начинается с линии «// =====» двумя строками выше
            s = i
            while s > 0 and not lines[s - 1].startswith('// ====='):
                s -= 1
                if i - s > 3:
                    s = i
                    break
            starts.append((s - 1 if s > 0 and lines[s - 1].startswith('// =====') else s, m.group(1)))
    res = []
    if not starts or starts[0][0] > 0:
        res.append((None, 0, lines[:starts[0][0] if starts else len(lines)]))
    for k, (s, a) in enumerate(starts):
        e = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        res.append((a, s, lines[s:e]))
    return res


def load_functions_index():
    """index/functions.tsv этапа 1: (bin, addr) → dict(name, class, file)."""
    res = {}
    with open(os.path.join(INDEX, 'functions.tsv')) as f:
        hdr = f.readline().rstrip('\n').split('\t')
        for l in f:
            r = dict(zip(hdr, l.rstrip('\n').split('\t')))
            res[(r['bin'], r['addr'])] = r
    return res


def load_prophecy():
    """Множество (bin, addr) функций Prophecy и словарь класс→подсистема из prophecy-functions.txt."""
    funcs = {}
    with open(PROPHECY) as f:
        for l in f:
            p = l.rstrip('\n').split('\t')
            if p[0] == 'F':
                funcs[(p[2], p[3])] = {'src': p[1], 'class': p[5], 'name': p[6]}
    return funcs


def load_classes_subsys():
    res = {}
    with open(os.path.join(REPO, 'stages/1-code-map/out/classes.tsv')) as f:
        hdr = f.readline().rstrip('\n').split('\t')
        for l in f:
            r = dict(zip(hdr, l.rstrip('\n').split('\t')))
            res[(r['bin'], r['class'])] = r.get('subsystem', '')
    return res


def read_tsv(path):
    """TSV с заголовком; строки, начинающиеся с «#», — комментарии."""
    rows = []
    if not os.path.exists(path):
        return rows
    with open(path, encoding='utf-8') as f:
        hdr = None
        for l in f:
            l = l.rstrip('\n')
            if not l or l.startswith('#'):
                continue
            p = l.split('\t')
            if hdr is None:
                hdr = p
                continue
            rows.append(dict(zip(hdr, p + [''] * (len(hdr) - len(p)))))
    return rows


# Ключ строки по виду таблицы (строки с одинаковым ключом из разных файлов сливаются).
MERGE_KEY = {
    'globals': lambda r: f"{int(r['addr'], 16):08x}" if r.get('addr') else '',
    'functions': lambda r: f"{int(r['addr'], 16):08x}" if r.get('addr') else '',
    'fields': lambda r: (r.get('class', ''), int(r['offset'], 0)) if r.get('offset') else '',
    'meaning': lambda r: (r.get('class', ''), r.get('key', '')),
}
MERGE_NAMECOL = {'globals': 'name', 'functions': 'name', 'fields': 'name', 'meaning': 'meaning'}


def row_tier(kind, r):
    """Приоритет строки при слиянии: 0 — уверенная, 1 — догадка (❓ в mark/source), 2 — заглушка (unk_…, FUN_…)."""
    nm = r.get(MERGE_NAMECOL[kind], '')
    if kind != 'meaning' and re.match(r'^(unk_|FUN_|field_)', nm):
        return 2
    if kind == 'meaning' and r.get('source', '').strip() == 'имя ключа':
        return 2          # черновик seed_meaning.py уступает любой строке с разбором кода
    if '❓' in r.get('mark', '') or '❓' in r.get('source', '') or (kind == 'meaning' and '❓' in nm):
        return 1
    return 0


def read_names(kind, main_path=None, warn=True):
    """Таблица имён вида kind (globals/functions/fields/meaning): основной файл + дополнительные «<вид>.<область>.tsv»
    рядом с ним. Строки одного ключа (адрес / класс+смещение / класс+ключ) сливаются по непустым колонкам.
    Порядок старшинства: сначала уровень (уверенная < догадка ❓ < заглушка unk_), затем основной файл,
    затем дополнительные по алфавиту имён файлов. Разные непустые имена — предупреждение в stderr; побеждает старший.
    Для meaning черновая строка ❓ (seed_meaning.py) уступает строке с 📖/✅ из любого файла."""
    if main_path is None:
        main_path = os.path.join(OUT, 'balance/meaning.tsv') if kind == 'meaning' else os.path.join(NAMES, f'{kind}.tsv')
    d, base = os.path.dirname(main_path), os.path.basename(main_path)[:-len('.tsv')]
    extra = sorted(f for f in os.listdir(d) if re.fullmatch(re.escape(base) + r'\.[\w-]+\.tsv', f)) if os.path.isdir(d) else []
    files = [main_path] + [os.path.join(d, f) for f in extra]
    keyf, ncol = MERGE_KEY[kind], MERGE_NAMECOL[kind]
    groups, order = {}, []
    for fi, path in enumerate(files):
        for r in read_tsv(path):
            k = keyf(r)
            if k == '':
                continue
            r['_file'] = os.path.basename(path)
            if k not in groups:
                groups[k] = []
                order.append(k)
            groups[k].append((row_tier(kind, r), fi, len(groups[k]), r))
    res = []
    for k in order:
        g = sorted(groups[k], key=lambda x: x[:3])
        merged = {}
        win = next((r[ncol] for *_, r in g if r.get(ncol)), '')
        for _, _, _, r in g:
            if r.get(ncol) and r[ncol] != win:
                continue          # строку с другим именем не смешиваем (тип/размер/источник — только от победителя)
            for c, v in r.items():
                if v != '' and not merged.get(c):
                    merged[c] = v
        names = []
        for t, _, _, r in g:   # заглушка unk_ уступает молча
            if r.get(ncol) and r[ncol] not in [n for n, _ in names] and not (t == 2 and names):
                names.append((r[ncol], r['_file']))
        if warn and len(names) > 1:
            print(f'предупреждение: {kind} {k}: разные имена ' +
                  '; '.join(f'«{n}» ({f})' for n, f in names) + f' — взято «{names[0][0]}»', file=sys.stderr)
        merged['_files'] = ','.join(sorted({r['_file'] for *_, r in g}))
        res.append(merged)
    return res


def write_tsv(path, hdr, rows, comments=()):
    with open(path, 'w', encoding='utf-8') as f:
        for c in comments:
            f.write('# ' + c + '\n')
        f.write('\t'.join(hdr) + '\n')
        for r in rows:
            f.write('\t'.join(str(r.get(h, '')) for h in hdr) + '\n')


# Исключения из рамки Prophecy — как в шапке prophecy-functions.txt этапа 1.
NOT_PROPHECY_CLASS = re.compile(r'^(cMission_S\d|cMissionHandler_S\d|cMissionTimer_S\d|cScenario_\d|cBaseScenarioVO$|cVOScenarioLegend$)|[Tt]utorial|RollingDemo|Multi(?:Game|play)|NetGame|^cManSelect$')
# cManSelect (выбор армии за цену *_PRICE) — добавлен этапом 4: вызывается только из cVOSetMultiGame (0x82b6ac0 ← 0x82a92c0/0x82ab160/0x82b17c0).


def load_subsys_prophecy():
    """Подсистема → «да»/«частично»/«нет» из таблицы code-map.md этапа 1."""
    res = {}
    for l in open(os.path.join(REPO, 'stages/1-code-map/out/code-map.md'), encoding='utf-8'):
        m = re.match(r'^\| `([a-z.]+)` \|[^|]*\| \*\*(да|нет|частично)\*\*', l)
        if m:
            res[m.group(1)] = m.group(2)
    return res


class Scope:
    """Принадлежность функции theocracy.real к Prophecy.
    'P' — функция есть в prophecy-functions.txt (этап 1);
    'p' — нет в списке, но её класс из подсистемы Prophecy «да/частично» и не исключён (Chronicles, сеть, туториал, демо):
          список этапа 1 — статическая достижимость, он пропускает, напр., методы cBld_Quarry, cSpell_*, cHero ❓;
    ''  — вне Prophecy (класс исключён / подсистема «нет» / функция без класса и не в списке)."""
    def __init__(self, fidx):
        self.fidx = fidx
        self.proph = load_prophecy()
        self.cls_sub = load_classes_subsys()
        self.sub = load_subsys_prophecy()

    def cls(self, fa):
        return self.fidx.get(('theocracy.real', fa), {}).get('class', '')

    def of(self, fa):
        if ('theocracy.real', fa) in self.proph:
            return 'P'
        c = self.cls(fa)
        if not c or NOT_PROPHECY_CLASS.search(c):
            return ''
        if self.sub.get(self.cls_sub.get(('theocracy.real', c), ''), 'нет') in ('да', 'частично'):
            return 'p'
        return ''

    def why_not(self, fa):
        c = self.cls(fa)
        if not c:
            return 'функция без класса, нет в prophecy-functions.txt'
        if re.match(r'c(Mission|MissionHandler|MissionTimer)_S\d|cScenario_\d', c):
            return f'{c} — Chronicles (сценарий)'
        if NOT_PROPHECY_CLASS.search(c):
            return f'{c} — Chronicles/туториал/сеть/демо'
        ss = self.cls_sub.get(('theocracy.real', c), '') or '?'
        return f'{c} — подсистема {ss} ({self.sub.get(ss, "?")})'
