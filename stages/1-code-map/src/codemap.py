#!/usr/bin/env python3
"""Генерируемые части code-map.md: подсистемы -> классы и «формат -> загрузчик» (критерий 4).

    codemap.py <work> <install> <out>

Берёт ручной список src/formats.tsv, подставляет раскодированные имена и файлы выгрузки из
<work>/index/functions.tsv, считает файлы по расширениям в <install>/data и сохранения/настройки.
Пишет <out>/formats.tsv и вставляет таблицу в <out>/code-map.md между метками
<!-- formats:begin --> и <!-- formats:end -->. Ошибка, если у расширения из data/ нет строки
или адрес не найден в выгрузке.
"""
import os
import re
import sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
EXTRA = ['.tsg', '.gamesettings', '.cfg']   # сохранения, настройки, mvos.cfg (вне data/)
# Шифр файлов по расширению (проверено по всем файлам install/data/: заголовок RSA4096 у 4473 из 4475
# текстовых; без заголовка только data/hero.cfg, data/mitem.cfg и вне data/ mvos.cfg — читаются как есть).
_TXT = ('RSA4096: 7 байт заголовка, затем байт i XOR "theocracy sux"[i%13] XOR "mutant technology"[i%17] '
        '(cTextFile::ReadChar @00054d90); без заголовка — открытый текст')
CIPHER = {'.txt': _TXT, '.cfg': _TXT, '.man': _TXT, '.dsc': _TXT, '.idx': _TXT, '.drn': _TXT,
          '.sdb': 'ключ и текст XOR 0x2a (cLocaleDataBase::Read @0005f8b0)'}


def main():
    work, install, out = sys.argv[1:4]
    idx = {}
    for line in open(os.path.join(work, 'index', 'functions.tsv'), encoding='utf-8'):
        r = line.rstrip('\n').split('\t')
        if r[0] == 'bin':
            continue
        idx[(r[0], r[1])] = (r[2] or f'FUN_{r[1]}', r[6])
    cnt = Counter()
    for dp, dn, fn in os.walk(os.path.join(install, 'data')):
        for f in fn:
            m = re.search(r'(\.[^./]+)$', f)
            cnt[m.group(1).lower() if m else '(без расширения)'] += 1
    rows = []
    for line in open(os.path.join(HERE, 'formats.tsv'), encoding='utf-8'):
        if line.startswith('#') or not line.strip():
            continue
        ext, role, b, addr, pro, note = line.rstrip('\n').split('\t')
        if b == '-':
            rows.append((ext, role, '—', '—', '—', '—', pro, note))
            continue
        if (b, addr) not in idx:
            sys.exit(f'formats: нет функции {b} {addr} в выгрузке ({ext})')
        name, fil = idx[(b, addr)]
        rows.append((ext, role, name, addr, b, fil, pro, note))
    have = {r[0] for r in rows}
    missing = [e for e in sorted(cnt) if e not in have] + [e for e in EXTRA if e not in have]
    if missing:
        sys.exit(f'formats: нет загрузчика для {missing}')
    with open(os.path.join(out, 'formats.tsv'), 'w', encoding='utf-8') as fo:
        fo.write('ext\tfiles_in_data\trole\tfunction\taddr\tbin\tfile\tprophecy\tnote\tcipher\n')
        for r in rows:
            fo.write('\t'.join([r[0], str(cnt.get(r[0], 0))] + list(r[1:]) + [CIPHER.get(r[0], '—')]) + '\n')
    # таблица для code-map.md
    by = defaultdict(list)
    for r in rows:
        by[r[0]].append(r)
    order = sorted(by, key=lambda e: (-cnt.get(e, 0), e))
    md = [f'Расширений в `install/data/`: **{len(cnt)}** ({sum(cnt.values())} файлов): '
          + ', '.join(f'`{e}` {cnt[e]}' for e in sorted(cnt, key=lambda e: (-cnt[e], e)))
          + '. Плюс вне data/: `.tsg` (сохранения), `.gamesettings`, `mvos.cfg`.', '',
          '**Шифр.** ' + ', '.join(f'`{e}`' for e in CIPHER if CIPHER[e] == _TXT) + ' — ' + _TXT
          + ' (у 4473 из 4475 таких файлов в data/; открытые — `data/hero.cfg`, `data/mitem.cfg`, а также `mvos.cfg`). '
          '`.sdb` — ' + CIPHER['.sdb'] + '. Колонка «шифр»: T — текстовый шифр RSA4096, X — XOR 0x2a, — нет.', '',
          '| формат | файлов | шифр | роль | функция (раскодированное имя) | адрес | бинарник | файл в выгрузке | Prophecy | примечание |',
          '|---|---|---|---|---|---|---|---|---|---|']
    for e in order:
        for r in by[e]:
            ci = {_TXT: 'T'}.get(CIPHER.get(e), 'X' if e in CIPHER else '—')
            md.append(f'| `{e}` | {cnt.get(e, 0)} | {ci} | {r[1]} | `{r[2]}` | {r[3]} | {r[4]} | '
                      f'{"`" + r[5] + "`" if r[5] != "—" else "—"} | {r[6]} | {r[7]} |')
    # подсистемы -> классы
    sys.path.insert(0, HERE)
    from subsystems import SUBSYSTEMS
    cls = defaultdict(list)
    for line in open(os.path.join(out, 'classes.tsv'), encoding='utf-8'):
        r = line.rstrip('\n').split('\t')
        if r[0] == 'class':
            continue
        cls[r[7]].append(r)
    fmt_of = defaultdict(set)
    for r in rows:
        if r[4] != '—':
            c = r[2].split('::')[0] if '::' in r[2] else None
            for k, lst in cls.items():
                if any(x[0] == c and x[1] == r[4] for x in lst):
                    fmt_of[k].add(r[0])
    sm = ['| подсистема | что это | Prophecy | классов | методов | форматы | заметка |', '|---|---|---|---|---|---|---|']
    for k, (n, p, note) in SUBSYSTEMS.items():
        lst = cls.get(k, [])
        sm.append(f'| `{k}` | {n} | **{p}** | {len(lst)} | {sum(int(x[5]) for x in lst)} | '
                  f'{", ".join(sorted(fmt_of.get(k, ()))) or "—"} | {note} |')
    sm.append('')
    for k, (n, p, note) in SUBSYSTEMS.items():
        lst = sorted(cls.get(k, []), key=lambda x: (x[1], -int(x[5]), x[0]))
        if not lst:
            continue
        sm.append(f'### `{k}` — {n} (Prophecy: {p})')
        for b in sorted({x[1] for x in lst}):
            items = [x for x in lst if x[1] == b]
            sm.append(f'- **{b}** ({len(items)}): ' + ', '.join(
                f'`{x[0]}`' + (f' ({x[5]})' if x[5] != '0' else '') for x in items))
        sm.append('')
    cm = os.path.join(out, 'code-map.md')
    if os.path.exists(cm):
        s = open(cm, encoding='utf-8').read()
        for tag, body in (('formats', md), ('subsystems', sm)):
            a, b = f'<!-- {tag}:begin -->', f'<!-- {tag}:end -->'
            if a in s and b in s:
                s = s[:s.index(a) + len(a)] + '\n' + '\n'.join(body) + '\n' + s[s.index(b):]
        open(cm, 'w', encoding='utf-8').write(s)
    print(f'formats: расширений {len(cnt)}, строк {len(rows)}')


if __name__ == '__main__':
    main()
