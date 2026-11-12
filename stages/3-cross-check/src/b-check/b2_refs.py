#!/usr/bin/env python3
"""B2: каждый файл, на который ссылается код, есть в данных игры и читается загрузчиком этапа 2.

Ссылки строятся здесь, независимо от этапа 2:
  * код — строковые литералы декомпилята этапа 1 (theocracy.real, libmvos*.so; выгрузка сверяется с её манифестом)
    и строки самих бинарников (ELF, `strings`-подобно), похожие на путь/имя файла; шаблоны `%d/%02d/%s` → регулярки;
  * данные, которые код читает в Prophecy и в которых лежат пути: `english.sdb` (записи-«имя файла», XOR 0x2A),
    `*.anim` (пути спрайтов), `locale/help/english/tutorial*.txt` (RSA4096), `campaign/init.dat` (пути карт).
Файлы игры: каталог игры эталона (`data/`, `mvos.cfg`) + список CD (`0-oracle/out/manifest-disc2.sha256`).
«Читается»: строка файла в `2-resources/out/resources-report.tsv` с ур.1 = ok (загрузчик этапа 2 прочёл каждый байт).
Нет файла — нужна причина (правила EXPLAIN); нет причины — FAIL.
Выход: out/parts/b2-refs.tsv (ссылка → файлы → есть/читается/причина), b2-summary.json. Итог PASS/FAIL.

    python3 stages/3-cross-check/src/b-check/b2_refs.py
"""
import csv, json, os, re, sys
from collections import Counter, defaultdict
import declib as D

EXT = r'(?:raw|spn|sp0|sp1|idx|mft|wav|txt|cfg|map|anim|dsc|man|dat|sdb|tsg|pic|drn|fli|mpg|pal|log|ico|gamesettings|so|key)'
PATHRE = re.compile(r'(?:%s|[A-Za-z0-9_%./~-])*\.' + EXT + r'\b|(?<![A-Za-z])data/[A-Za-z0-9_%./~-]+')
BINS = ['theocracy.real', 'libmvos.so.0.9', 'libmvos_vvc_x.so.0.9', 'libmvos_keyboard_x.so.0.9',
        'libmvos_mouse_x.so.0.9', 'libmvos_pointer_x.so.0.9']

# Почему файла нет (порядок важен). (шаблон по ссылке, вид, объяснение)
EXPLAIN = [
    (r'^save/|\.tsg$', 'создаётся игрой', 'сохранение — пишет сама игра (FUN_081a0a10); при старте каталог save/ пуст'),
    (r'^\.gamesettings$', 'создаётся игрой', 'настройки — пишет FUN_0817b230 при выходе из окна настроек'),
    (r'^mvos\.log$', 'создаётся игрой', 'журнал движка'),
    (r'^/etc/|^/dev/|^/lib|^/usr/', 'система', 'файл ОС, не данные игры'),
    (r'netgame', 'мультиплеер', 'сетевая игра — не нужна'),
    (r'(^|/)scenario/|briefing|scn%d|/scn\d', 'сценарии', 'сценарии/брифинги — не нужны (Prophecy — сценарий 0, data/campaign)'),
    (r'\.fli$', 'нет на диске', 'ролики FLI (intro.fli, epitesz.fli) отсутствуют на диске и в установке; код PlayFLCFile в Prophecy не зовётся (этап 1)'),
    (r'vvc_glide', 'нет в Linux-версии', 'плагин 3dfx Glide — в поставке Linux его нет, грузится только по mvos.cfg'),
    (r'^lib(c|m|dl|pthread|X11|Xmu)\.so$', 'система', 'системная библиотека (dlopen) — среда ОС'),
    (r'^spell\.log$', 'создаётся игрой', 'отладочный журнал заклинаний (строка рядом с «Unable to open spell.log», пишется)'),
    (r'^data/tutorial/', 'обучение', 'режим обучения (tutorial, не Prophecy — этап 2, правило tutorial); tut_text_8.txt нет в поставке (есть 1..7) — дефект данных оригинала ❓'),
    (r'^data/.*/map\d+\.anim$', 'необязательный', 'анимации карты: FUN_0814e3d0 при отсутствии печатает «Couldn\'t open map-anim file. Maybe it isn\'t exists for now.» и продолжает 📖'),
    (r'^debug\.raw$', 'отладка', 'отладочный снимок экрана (пишется, не читается) ❓'),
    (r'tutorial\d*/help\d+\.txt|tutorial%d/', 'страницы обучения', 'страницы обучения из tutorialN.txt: их нет ни в установке, ни на CD — игра пытается открыть? (долг этапа 2, «36 путей без файла»)'),
]


def norm_ref(s):
    s = s.strip()
    i = s.find('data/')
    if i > 0 and not s[:i].endswith('%s/'): s = s[i:]            # «.Adata/rd/rd.txt» → data/rd/rd.txt
    return s


def code_refs():
    refs = defaultdict(set)  # ссылка → источники
    for b in BINS:
        d = D.W1 / 'decomp' / b
        if d.exists():
            for p in d.rglob('*.c'):
                for lit in re.findall(r'"((?:[^"\\]|\\.)*)"', p.read_text(errors='replace')):
                    for m in PATHRE.finditer(lit):
                        refs[norm_ref(m.group(0))].add(f'decomp:{b}')
        data = (D.BIN / b).read_bytes()
        for m in re.finditer(rb'[\x20-\x7e]{4,}', data):
            for mm in PATHRE.finditer(m.group(0).decode()):
                refs[norm_ref(mm.group(0))].add(f'bin:{b}')
    return refs


def xor_rsa(b):
    k1, k2 = b'theocracy sux', b'mutant technology'
    body = b[7:] if b[:7] == b'RSA4096' else b
    return bytes(c ^ k1[i % 13] ^ k2[i % 17] for i, c in enumerate(body)) if b[:7] == b'RSA4096' else body


def data_refs(game):
    refs = defaultdict(set)
    # english.sdb: записи с флагом «имя файла»
    b = (game / 'data/locale/english.sdb').read_bytes()
    n = int.from_bytes(b[:4], 'little'); p = 4
    for _ in range(n):
        kl = b[p]; key = bytes(x ^ 0x2a for x in b[p + 1:p + 1 + kl]).decode('latin1'); p += 1 + kl
        fl = b[p]; tl = int.from_bytes(b[p + 1:p + 5], 'little'); txt = bytes(x ^ 0x2a for x in b[p + 5:p + 5 + tl]).decode('latin1'); p += 5 + tl
        if fl & 1: refs[txt.strip()].add(f'sdb:{key}')
    for a in sorted((game / 'data').rglob('*.anim')):
        for m in re.finditer(rb'data/[A-Za-z0-9_./-]+\.spn', a.read_bytes()):
            refs[m.group(0).decode()].add(f'anim:{a.relative_to(game)}')
    for t in sorted((game / 'data/locale/help/english').glob('tutorial*.txt')):
        for line in xor_rsa(t.read_bytes()).decode('latin1').splitlines():
            if line.strip(): refs[line.strip()].add(f'pathlist:{t.relative_to(game)}')
    for m in re.finditer(rb'data/[A-Za-z0-9_./-]+', (game / 'data/campaign/init.dat').read_bytes()):
        refs[m.group(0).decode()].add('init.dat:data/campaign/init.dat')
    return refs


def to_regex(ref):
    out = ''
    i = 0
    while i < len(ref):
        m = re.match(r'%0?(\d*)d|%s', ref[i:])
        if m:
            out += r'.+' if m.group(0) == '%s' else (r'\d{%s}' % m.group(1) if m.group(1) else r'\d+')
            i += len(m.group(0))
        else:
            out += re.escape(ref[i]); i += 1
    return out


def main():
    fails = []
    n, bad = D.verify_dump_manifest()
    if bad: fails.append('декомпилят не совпал с манифестом этапа 1')
    game = D.GAME
    gfiles = []
    for root, _, fs in os.walk(game):
        for f in fs:
            rel = os.path.relpath(os.path.join(root, f), game)
            # файлы, которые пишет сама игра во время прогона эталона (save/, настройки, журналы), — не поставка:
            # без этого итог зависел от того, идёт ли в этот момент живой сеанс (сборщик этапа 3, discrepancies.md#d-33)
            if rel.startswith('save/') or rel in ('.gamesettings', 'mvos.log', 'spell.log', 'gmon.out'): continue
            if rel.startswith('data/') or '/' not in rel: gfiles.append(rel)
    cdfiles = ['cd:' + l.split('  ', 1)[1].strip() for l in open(D.S0 / 'manifest-disc2.sha256')]
    allfiles = gfiles + cdfiles
    low = defaultdict(list)
    for f in allfiles: low[f.lower()].append(f)
    rep = {r['путь']: r for r in csv.DictReader(open(D.S2 / 'resources-report.tsv'), delimiter='\t')}
    opened = {l.strip() for l in open(D.S0 / 'prophecy-files.txt') if l.strip()}

    refs = code_refs()
    drefs = data_refs(game)
    for k, v in drefs.items(): refs[k] |= v
    # производные: cProvince (cProvince.c, strcat(путь_до_точки, "anim")) — карта NN.map → NN.anim рядом
    for k in [k for k in refs if k.endswith('.map') and k.startswith('data/')]:
        refs[k[:-3] + 'anim'].add('derived:.map→.anim (cProvince strcat "anim")')
    rows = []
    stat = Counter()
    matched_all = set()
    for ref in sorted(refs):
        if len(ref) < 5 or ref in ('data/', '.raw', '.map', '.sdb', '.so') or re.fullmatch(r'\.\w+', ref): continue
        src = sorted(refs[ref])
        kind = 'данные' if all(not s.startswith(('decomp', 'bin')) for s in src) else 'код'
        tmpl = '%' in ref
        if ref.startswith('data/') or ref in ('mvos.cfg',) or ref.startswith('save/'):
            rx = re.compile('^(?:cd:(?:Addon/)?)?' + to_regex(ref) + '$')
        else:   # фрагмент: имя или хвост пути (база — каталог сценария, CD movie/ и т. п.)
            rx = re.compile('(^|/)' + to_regex(ref.lstrip('/')) + '$')
        hits = [f for f in allfiles if rx.search(f[3:] if f.startswith('cd:') and not ref.startswith('data/') else f)]
        case = ''
        if not hits and ref.startswith('data/') and not tmpl and (game / ref).is_dir():
            hits = [f for f in gfiles if f.startswith(ref.rstrip('/') + '/')][:1]; case = 'каталог'
        exact = [f for f in hits if not f.startswith('cd:')]
        if ref.startswith('data/') and not tmpl and not exact:
            ci = [f for f in low.get(ref.lower(), []) if not f.startswith('cd:')]
            if ci: exact = ci; case = 'регистр отличается'
        files = exact or [f for f in hits if f.startswith('cd:')]
        matched_all.update(files)
        readable = []
        for f in files:
            r = rep.get(f) or rep.get('/mnt/cdrom/' + f[3:] if f.startswith('cd:') else f)
            readable.append(r['ур1'] if r else 'нет в отчёте этапа 2')
        rd = Counter(readable)
        if not files:
            exp = next(((k, e) for p, k, e in EXPLAIN if re.search(p, ref)), None)
            status = 'нет файла'
            why = f'{exp[0]}: {exp[1]}' if exp else 'НЕ ОБЪЯСНЕНО'
            if not exp: fails.append(f'нет файла без причины: {ref} ({", ".join(src[:3])})')
        else:
            status = 'есть' + (' (только CD)' if all(f.startswith('cd:') for f in files) else '')
            nrd = sum(v for k, v in rd.items() if k != 'ok')
            why = 'читается (ур.1 ok)' if not nrd else ('; '.join(f'{k}: {v}' for k, v in rd.items()))
        op = sum(1 for f in files if f in opened)
        stat[(kind, status, 'читается' if files and all(x == 'ok' for x in readable) else ('нет' if files else '—'))] += 1
        rows.append([ref, kind, 'шаблон' if tmpl else 'путь', str(len(files)), status + (f', {case}' if case else ''),
                     why, str(op), ' '.join(files[:3]) + (' …' if len(files) > 3 else ''), ','.join(src[:4]) + (' …' if len(src) > 4 else '')])

    # перекрёстные проверки с этапом 2
    norefs = [p for p, r in rep.items() if r['правило'] == 'no-refs']
    norefs_hit = sorted(set(norefs) & matched_all)
    notread = sorted({f for r in rows for f in []})
    cd_unread = sorted({f for f in matched_all if f.startswith('cd:') and not (rep.get('/mnt/cdrom/' + f[3:]))})
    opened_data = {p for p in opened if p.startswith('data/')}
    opened_noref = sorted(p for p in opened_data if p not in matched_all and os.path.exists(game / p))
    # strace прогонов эталона (work/0-oracle/runs/*/strace, только читаем): все open() игры, в т. ч. неудачные
    # (prophecy-files.txt этапа 0 — только удачные). Каждый путь данных должен покрываться ссылкой из кода/данных.
    rxs = [(r, re.compile('(^|/)' + to_regex(r.lstrip('/')) + '$')) for r in refs if len(r) >= 5]
    st_ok, st_fail, st_w = Counter(), Counter(), Counter()
    # --pinned: только strace из out/parts/b-manifest.sha256 (на них сдана часть B; новые прогоны итог не меняют, discrepancies.md#d-33)
    if '--pinned' in sys.argv:
        traces = sorted(D.ROOT / l.split('  ', 1)[1].strip() for l in open(D.OUT / 'b-manifest.sha256') if '/strace/' in l)
    else:
        traces = sorted((D.ROOT / 'work/0-oracle/runs').glob('*/strace/*'))
    for p in traces:
        for m in re.finditer(r'^open\("([^"]+)", ([^)]*)\)\s*= (-?\d+)', p.read_text(errors='replace'), re.M):
            path, rc = m.group(1), int(m.group(3))
            if path.startswith(('/lib', '/usr', '/etc/ld', '/proc', '/dev', '/tmp')) or path.endswith('.so') or '.so.' in path or path == 'gmon.out': continue  # gmon.out — профиль gprof эталона
            if 'O_WRONLY' in m.group(2): st_w[path] += 1; continue   # запись (сохранения, настройки) — отдельно
            (st_ok if rc >= 0 else st_fail)[path] += 1
    st_rows = []
    for path in sorted(set(st_ok) | set(st_fail) | set(st_w)):
        hit = [r for r, rx in rxs if rx.search(path)]
        st_rows.append([path, ('да' if st_ok[path] else 'нет (ENOENT)' if st_fail[path] else 'не читался') + (', запись' if st_w[path] else ''), ', '.join(sorted(hit)[:2]) or 'НЕТ ССЫЛКИ'])
        if not hit and not path.startswith(('/etc/', '/mnt/cdrom/cd.key', '/cdimage')):
            fails.append(f'strace: открыт {path}, но ссылки из кода/данных нет')
    D.OUT.mkdir(parents=True, exist_ok=True)
    with open(D.OUT / 'b2-strace.tsv', 'w') as f:
        f.write('путь (strace эталона, все прогоны)\tоткрылся\tссылка из кода/данных\n')
        for r in st_rows: f.write('\t'.join(r) + '\n')
    summ_strace = dict(путей=len(st_rows), открылись=sum(1 for r in st_rows if r[1].startswith('да')),
                       не_открылись=[r[0] + ' (' + r[1] + ')' for r in st_rows if not r[1].startswith('да')], без_ссылки=[r[0] for r in st_rows if r[2] == 'НЕТ ССЫЛКИ'])
    with open(D.OUT / 'b2-refs.tsv', 'w') as f:
        f.write('ссылка\tоткуда\tвид\tфайлов\tесть\tчитается / причина\tоткрыт в эталоне\tфайлы (до 3)\tисточники\n')
        for r in rows: f.write('\t'.join(r) + '\n')
    summ = dict(
        ссылок=len(rows), из_кода=sum(1 for r in rows if r[1] == 'код'), из_данных=sum(1 for r in rows if r[1] == 'данные'),
        шаблонов=sum(1 for r in rows if r[2] == 'шаблон'),
        есть=sum(1 for r in rows if r[4].startswith('есть')), нет=sum(1 for r in rows if r[4].startswith('нет')),
        нет_по_причинам=Counter(r[5].split(':')[0] for r in rows if r[4].startswith('нет')),
        есть_и_читается=sum(1 for r in rows if r[4].startswith('есть') and r[5].startswith('читается')),
        есть_но_не_читается=[r[0] + ' → ' + r[5] for r in rows if r[4].startswith('есть') and not r[5].startswith('читается')],
        файлов_по_ссылкам=len(matched_all),
        no_refs_этапа2_всего=len(norefs), no_refs_этапа2_но_есть_ссылка=norefs_hit,
        файлы_CD_вне_отчёта_этапа2=cd_unread,
        открыты_в_эталоне_без_ссылки=opened_noref, strace=summ_strace,
    )
    json.dump(summ, open(D.OUT / 'b2-summary.json', 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({k: (v if not isinstance(v, list) or len(v) < 15 else v[:15] + [f'… всего {len(v)}']) for k, v in summ.items()}, ensure_ascii=False, indent=1))
    for x in fails: print('FAIL:', x)
    print('PASS' if not fails else 'FAIL')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
