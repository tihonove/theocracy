#!/usr/bin/env python3
"""Счёт пометок ✅ / 📖 / ❓ → out/marks.md.

Тексты: все out/**/*.md (кроме самого marks.md), число знаков; строки легенды («✅ эталон / 📖 по коду / ❓ догадка»)
не считаются. Таблицы: колонки source и mark в out/names/*.tsv и out/balance/meaning*.tsv (строки-комментарии «#» не считаются).
Обновляет блок доли (2 строки) в out/summary.md и out/verdict.md между метками <!-- marks --> … <!-- /marks -->
(сам этот блок не считается, поэтому один прогон даёт итоговые числа).
"""
import os, re, sys, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUT, read_tsv

SYM = ('✅', '📖', '❓')
MARKS_BLOCK = '<!-- marks -->'
DOCS = ('summary.md', 'verdict.md')      # куда вписывается строка доли
LEGEND = re.compile(r'✅[^\n]*📖[^\n]*❓')       # все три знака подряд в одной строке — легенда


def count_md(path):
    c = [0, 0, 0]
    inblk = False
    for l in open(path, encoding='utf-8'):
        if LEGEND.search(l) and re.search(r'(эталон|подтвержд)', l) and re.search(r'(догадк|предполож)', l):
            continue
        if MARKS_BLOCK in l:          # блок доли, который пишет этот скрипт (может занимать несколько строк)
            inblk = '<!-- /marks -->' not in l
            continue
        if inblk:
            inblk = '<!-- /marks -->' not in l
            continue
        for i, s in enumerate(SYM):
            c[i] += l.count(s)
    return c


def count_tsv(path):
    c = [0, 0, 0]
    for r in read_tsv(path):
        txt = r.get('source', '') + ' ' + r.get('mark', '')
        for i, s in enumerate(SYM):
            c[i] += txt.count(s)
    return c


def pct(c):
    t = sum(c)
    return f'{100 * c[2] / t:.1f} %' if t else '—'


def main():
    md = sorted(p for p in glob.glob(os.path.join(OUT, '**/*.md'), recursive=True) if os.path.basename(p) != 'marks.md')
    tsv = sorted(glob.glob(os.path.join(OUT, 'names/*.tsv')) + glob.glob(os.path.join(OUT, 'balance/meaning*.tsv')))
    rows_md = [(os.path.relpath(p, OUT), count_md(p)) for p in md]
    rows_tsv = [(os.path.relpath(p, OUT), count_tsv(p)) for p in tsv]
    tot = lambda rows: [sum(c[i] for _, c in rows) for i in range(3)]
    tm, tt = tot(rows_md), tot(rows_tsv)
    ta = [tm[i] + tt[i] for i in range(3)]
    line = lambda name, c, bold=False: (f'| {name} | {c[0]} | {c[1]} | {c[2]} | {sum(c)} | ' +
                                        (f'**{pct(c)}** |' if bold else f'{pct(c)} |'))
    L = ['# Доля пометок ✅ / 📖 / ❓', '',
         'Генерирует `out/marks` (`src/marks.py`). ✅ — подтверждено в эталоне, 📖 — только по коду/данным, ❓ — предположение.',
         'Тексты — число знаков во всех `out/**/*.md` (строки легенды не считаются); таблицы — колонки `source`/`mark`',
         'в `names/*.tsv` и `balance/meaning*.tsv` (у имени/смысла без знака пометки нет: источник — ключ конфига, строка, поле сейва).', '',
         f'Пометок всего {sum(ta)}: ✅ {ta[0]}, 📖 {ta[1]}, ❓ {ta[2]} — **доля ❓ {pct(ta)}**; '
         f'в текстах {pct(tm)}, в таблицах {pct(tt)}.', '',
         '## Тексты (`.md`)', '', '| файл | ✅ | 📖 | ❓ | всего | доля ❓ |', '|---|---|---|---|---|---|']
    L += [line(f'`{n}`', c) for n, c in rows_md if sum(c)]
    L += [line('**всего тексты**', tm, True), '', '## Таблицы (колонки source / mark)', '',
          '| файл | ✅ | 📖 | ❓ | всего | доля ❓ |', '|---|---|---|---|---|---|']
    L += [line(f'`{n}`', c) for n, c in rows_tsv if sum(c)]
    L += [line('**всего таблицы**', tt, True), '', f'**Всё вместе:** {sum(ta)} пометок, доля ❓ **{pct(ta)}**.', '']
    open(os.path.join(OUT, 'marks.md'), 'w', encoding='utf-8').write('\n'.join(L))
    share = (f'Пометок всего {sum(ta)}: ✅ {ta[0]}, 📖 {ta[1]}, ❓ {ta[2]} — **доля ❓ {pct(ta)}**\n'
             f'(в текстах {pct(tm)}, в таблицах имён и смыслов {pct(tt)}; считает `out/marks`, по файлам — `marks.md`).')
    for d in DOCS:
        p = os.path.join(OUT, d)
        if not os.path.exists(p):
            continue
        s = open(p, encoding='utf-8').read()
        s2 = re.sub(r'<!-- marks -->.*?<!-- /marks -->', '<!-- marks -->' + share + '<!-- /marks -->', s, flags=re.S)
        if s2 != s:
            open(p, 'w', encoding='utf-8').write(s2)
    print(f'пометок {sum(ta)}: ✅ {ta[0]}, 📖 {ta[1]}, ❓ {ta[2]}, доля ❓ {pct(ta)} '
          f'(тексты {sum(tm)}, {pct(tm)}; таблицы {sum(tt)}, {pct(tt)}) → out/marks.md')
    return 0


if __name__ == '__main__':
    sys.exit(main())
