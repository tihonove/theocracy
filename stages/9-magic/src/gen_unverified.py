#!/usr/bin/env python3
"""Полный перечень несверенного и ❓ этапа 9 → блок в out/assumptions.md (между маркерами).

Собирает механически: строки formulas.md / areas.md / original-bugs.md без ✅ эталона; строки с ❓ в документах out/;
строки с ❓, внесённые этапом вне port/src/magic (git diff от базы ветки). Запуск из корня репозитория:
  python3 -I stages/9-magic/src/gen_unverified.py
"""
import re, subprocess, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = ROOT / 'stages/9-magic/out'
BASE = 'f5636ee'  # main, от которого отведена ветка stage/9-magic
B, E = '<!-- несверенное: начало (stages/9-magic/src/gen_unverified.py) -->', '<!-- несверенное: конец -->'

def cells(line): return [c.strip() for c in line.strip().strip('|').split('|')]
def cut(s, n=230): return s if len(s) <= n else s[:n].rstrip() + '…'
def rows(name): return [(i + 1, l) for i, l in enumerate((OUT / name).read_text().split('\n')) if l.startswith('| ') and not l.startswith('|---')]

out = []
out.append('### 1. Формулы без сверки с эталоном (`formulas.md`: статус 📖 или ❓)')
for i, l in rows('formulas.md'):
    c = cells(l)
    if ('📖' in c[-1] or '❓' in c[-1]) and '✅' not in c[-1][:2]:
        out.append(f'- `formulas.md:{i}` — {cut(c[0] if not c[0].isdigit() else c[1])} — {cut(c[-1], 160)}')
out.append('')
out.append('### 2. Формулы, сверенные частично (`formulas.md`: в статусе есть и ✅, и 📖/❓)')
for i, l in rows('formulas.md'):
    c = cells(l)
    if c[-1].startswith('✅') and ('📖' in c[-1] or '❓' in c[-1]):
        out.append(f'- `formulas.md:{i}` — {cut(c[0] if not c[0].isdigit() else c[1], 120)} — {cut(c[-1], 260)}')
out.append('')
out.append('### 3. Формы областей без сверки (`areas.md`: строки таблиц с 📖)')
for i, l in rows('areas.md'):
    if '📖' in l:
        c = cells(l)
        out.append(f'- `areas.md:{i}` — {cut(c[0], 80)} — {cut(c[-1], 200)}')
out.append('')
out.append('### 4. Ошибки оригинала без подтверждения эталоном (`original-bugs.md`: столбец «эталон» без ✅)')
for i, l in rows('original-bugs.md'):
    c = cells(l)
    if len(c) >= 8 and c[0] != 'код' and not c[6].startswith('✅'):
        out.append(f'- `{c[0]}` — {cut(c[1], 150)} — эталон: {cut(c[6], 120)}')
out.append('')
out.append('### 5. Строки с ❓ в документах `out/`')
for name in ['mechanics.md', 'areas.md', 'original-bugs.md', 'scenarios.md', 'formulas.md', 'how-to-run.md', 'README.md']:
    for i, l in enumerate((OUT / name).read_text().split('\n')):
        if '❓' in l: out.append(f'- `{name}:{i + 1}` — {cut(l.strip().lstrip("-|# ").strip(), 200)}')
out.append('')
out.append('### 6. Строки с ❓, внесённые этапом вне `port/src/magic/` (бой, ядро, приложение, состояния, тесты, скрипты)')
d = subprocess.run(['git', 'diff', BASE, 'HEAD', '--', 'port', ':!port/src/magic', 'stages/9-magic/src', ':!stages/9-magic/src/gen_unverified.py'],
                   cwd=ROOT, capture_output=True, text=True, check=True).stdout
f = ''
for l in d.split('\n'):
    if l.startswith('+++ b/'): f = l[6:]
    elif l.startswith('+') and not l.startswith('+++') and '❓' in l: out.append(f'- `{f}` — `{cut(l[1:].strip(), 260)}`')

p = OUT / 'assumptions.md'
s = p.read_text()
block = B + '\n' + '\n'.join(out) + '\n' + E
s = re.sub(re.escape(B) + r'[\s\S]*?' + re.escape(E), lambda _: block, s) if B in s else s
assert B in s, 'нет маркеров блока в assumptions.md'
p.write_text(s)
print(len(out), 'строк')
