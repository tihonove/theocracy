#!/usr/bin/env python3
"""Доля пометок ✅ / 📖 / ❓ в описании (критерий 9). Запуск: out/marks.

Считает вхождения знаков в out/game/*.md (кроме README.md) и out/code-map.md, по файлам и всего; пишет out/marks.md
и обновляет строку доли в out/game/README.md и out/summary.md (между метками <!-- marks --> … <!-- /marks -->).
Строки легенды («Пометки: ✅ … 📖 … ❓ …») не считаются. Сгенерированные таблицы code-map.md пометок не содержат.
"""
import os
import re

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'out')
SIGNS = ('✅', '📖', '❓')
LEGEND = re.compile(r'Пометки|пометки:|✅ подтверждено|✅ эталон|✅ видно|✅ видел')


def count(path):
    c = dict.fromkeys(SIGNS, 0)
    for ln in open(path, encoding='utf-8'):
        if LEGEND.search(ln) and all(s in ln for s in SIGNS):
            continue
        for s in SIGNS:
            c[s] += ln.count(s)
    return c


def main():
    files = sorted(os.path.join('game', f) for f in os.listdir(os.path.join(OUT, 'game'))
                   if f.endswith('.md') and f != 'README.md') + ['code-map.md']
    rows, tot = [], dict.fromkeys(SIGNS, 0)
    for f in files:
        c = count(os.path.join(OUT, f))
        for s in SIGNS:
            tot[s] += c[s]
        rows.append((f, c))

    def share(c):
        n = sum(c.values())
        return f"{100 * c['❓'] / n:.1f} %" if n else '—'
    n = sum(tot.values())
    line = (f"Пометок всего {n}: ✅ {tot['✅']}, 📖 {tot['📖']}, ❓ {tot['❓']} — **доля ❓ {share(tot)}** "
            f"(считает `out/marks`, по файлам — `out/marks.md`).")
    md = ['# Доля пометок ✅ / 📖 / ❓', '',
          'Генерирует `out/marks` (`src/marks.py`): число знаков в тексте, строки легенды не считаются.',
          '✅ — подтверждено в эталоне, 📖 — только по коду/данным, ❓ — предположение.', '', line, '',
          '| файл | ✅ | 📖 | ❓ | всего | доля ❓ |', '|---|---|---|---|---|---|']
    for f, c in rows:
        md.append(f"| `{f}` | {c['✅']} | {c['📖']} | {c['❓']} | {sum(c.values())} | {share(c)} |")
    md.append(f"| **всего** | {tot['✅']} | {tot['📖']} | {tot['❓']} | {n} | **{share(tot)}** |")
    open(os.path.join(OUT, 'marks.md'), 'w', encoding='utf-8').write('\n'.join(md) + '\n')
    for f in ('game/README.md', 'summary.md'):
        p = os.path.join(OUT, f)
        if os.path.exists(p):
            s = open(p, encoding='utf-8').read()
            s2 = re.sub(r'<!-- marks -->.*?<!-- /marks -->', '<!-- marks -->' + line + '<!-- /marks -->', s, flags=re.S)
            if s2 != s:
                open(p, 'w', encoding='utf-8').write(s2)
    print(line)
    for f, c in rows:
        print(f"  {f}: ✅ {c['✅']} 📖 {c['📖']} ❓ {c['❓']} ({share(c)})")


if __name__ == '__main__':
    main()
