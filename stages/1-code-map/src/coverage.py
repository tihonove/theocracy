#!/usr/bin/env python3
"""Машинная проверка покрытия (критерии 3, 4, 5, 6, 9, 10). Запуск: out/coverage. Последняя строка — PASS/FAIL.

3  каждый класс в out/classes.tsv отнесён к подсистеме из out/subsystems.tsv;
4  каждое расширение из install/data (+ .tsg, .gamesettings, mvos.cfg) есть в out/formats.tsv; у используемых —
   функция-загрузчик, у прочих — «нет загрузчика» с причиной;
5  разделы описания (out/game/) есть все; все cMan_* из classes.tsv названы в game/units.md; пять сфер — в magic.md;
6  каждая подсистема из out/prophecy-functions.txt есть в таблице «Подсистема → где описана» (code-map.md), файлы из
   таблицы существуют и называют подсистему; «ниже» — есть пункт `- \\`подсистема\\`` в code-map.md;
9  out/marks.md есть, доля ❓ видна в marks.md, game/README.md, summary.md;
10 summary.md ≤ 90 строк и ≤ 7000 знаков, есть блок «Чего я не понял».
"""
import os
import re
import subprocess
import sys

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'out')
ROOT = os.path.dirname(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'],
                                               cwd=OUT, text=True).strip())
fails = []


def check(crit, ok, msg):
    print(f"{'PASS' if ok else 'FAIL'}  [{crit}] {msg}")
    if not ok:
        fails.append(crit)


def tsv(name):
    L = [ln.rstrip('\n').split('\t') for ln in open(os.path.join(OUT, name), encoding='utf-8')]
    return [dict(zip(L[0], r)) for r in L[1:]]


def read(p):
    return open(os.path.join(OUT, p), encoding='utf-8').read()


# 3
subs = {r['id'] for r in tsv('subsystems.tsv')}
cls = tsv('classes.tsv')
bad = [r['class'] for r in cls if r['subsystem'] not in subs]
check(3, not bad, f'классов {len(cls)}, без подсистемы или с неизвестной: {len(bad)} {bad[:5]}')

# 4
cnt = set()
for dp, dn, fn in os.walk(os.path.join(ROOT, 'work', '0-oracle', 'install', 'data')):
    for f in fn:
        m = re.search(r'(\.[^./]+)$', f)
        cnt.add(m.group(1).lower() if m else '(без расширения)')
fm = tsv('formats.tsv')
have = {}
for r in fm:
    have.setdefault(r['ext'], []).append(r)
need = sorted(cnt) + ['.tsg', '.gamesettings']
miss = [e for e in need if e not in have]
noload = [e for e in need if e in have and all(r['function'] == '—' for r in have[e])
          and not all('нет загрузчика' in r['role'] and r['note'] for r in have[e])]
mvos = any('mvos.cfg' in r['role'] and r['function'] != '—' for r in have.get('.cfg', []))
check(4, not miss and not noload and mvos and bool(cnt),
      f'расширений в data/ {len(cnt)} (+.tsg, .gamesettings, mvos.cfg); нет строки: {miss}; без загрузчика и причины: {noload}; '
      f'mvos.cfg: {"есть" if mvos else "нет"}')

# 5
game = os.path.join(OUT, 'game')
sections = {'flow.md': 'общий поток', 'time.md': 'время', 'units.md': 'юниты', 'buildings.md': 'здания',
            'economy.md': 'экономика', 'magic.md': 'магия', 'combat.md': 'бой', 'ai.md': 'ИИ'}
nos = [f for f in sections if not os.path.exists(os.path.join(game, f))]
check(5, not nos, f'разделы «Рамки»: {", ".join(sections.values())}; нет файлов: {nos}')
units = read('game/units.md')
men = sorted({r['class'] for r in cls if r['class'].startswith('cMan_')})
nomen = [c for c in men if f'`{c}`' not in units]
check(5, not nomen, f'cMan_* в classes.tsv: {len(men)}, не названы в units.md: {nomen}')
magic = read('game/magic.md')
sph = [s for s in ('Sun', 'Moon', 'Stars', 'Nature', 'Soul') if s not in magic]
check(5, not sph, f'пять сфер в magic.md; нет: {sph}')
flow = read('game/flow.md')
steps = [h for h in ('Меню → старт', 'Realm', 'Province', 'Победа и поражение', 'Сохранение', 'Главный цикл')
         if h not in flow]
check(5, not steps, f'поток игры: старт, Realm, Province, победа/поражение, сохранения, цикл; нет: {steps}')

# 6
cm = read('code-map.md')
part = cm[cm.index('## Подсистема → где описана'):]
table = {}
for ln in part.split('\n'):
    if ln.startswith('| `'):
        cells = [c.strip() for c in ln.strip('|').split('|')]
        for sub in re.findall(r'`([a-z.*]+)`', cells[0]):
            table[sub] = cells[1]
pro = sorted({ln.split('\t')[3] for ln in open(os.path.join(OUT, 'prophecy-functions.txt'), encoding='utf-8')
              if ln.startswith('C\t')})
probs = []
for sub in pro:
    where = table.get(sub) or (table.get('engine.*') if sub.startswith('engine.') else None)
    if where is None:
        probs.append(f'{sub}: нет в таблице')
        continue
    for f in re.findall(r'`(game/[\w.-]+\.md)`', where):
        if not os.path.exists(os.path.join(OUT, f)):
            probs.append(f'{sub}: нет файла {f}')
        elif f'`{sub}`' not in read(f):
            probs.append(f'{sub}: {f} её не называет')
    if 'ниже' in where and not re.search(r'^- `[^\n]*`' + re.escape(sub) + '`', part, re.M) \
            and not re.search(r'^- [^\n]*`' + re.escape(sub) + '`', part, re.M):
        probs.append(f'{sub}: нет пункта «ниже»')
check(6, not probs, f'подсистем в prophecy-functions.txt: {len(pro)}; проблемы: {probs}')

# 9
ok9 = os.path.exists(os.path.join(OUT, 'marks.md')) and 'доля ❓' in read('marks.md')
for f in ('game/README.md', 'summary.md'):
    ok9 = ok9 and os.path.exists(os.path.join(OUT, f)) and re.search(r'доля ❓ [\d.]+ %', read(f)) is not None
check(9, ok9, 'доля ❓ в marks.md, game/README.md, summary.md (out/marks)')

# 10
if os.path.exists(os.path.join(OUT, 'summary.md')):
    s = read('summary.md')
    nl, nc = s.count('\n'), len(s)
    check(10, nl <= 90 and nc <= 7000 and 'Чего я не понял' in s, f'summary.md: {nl} строк, {nc} знаков, блок «Чего я не понял»: '
          f'{"есть" if "Чего я не понял" in s else "нет"}')
else:
    check(10, False, 'нет summary.md')

print('PASS' if not fails else 'FAIL')
sys.exit(1 if fails else 0)
