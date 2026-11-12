#!/usr/bin/env python3
"""Этап 3, C1/C2: манифест жирного (не в git), на которое ссылается out/parts/c.md.
  src/c-manifest.py ПРОГОН… → out/parts/c-manifest.sha256 (sha256, путь от ~/workspace/theocracy/)
Берёт из каталогов прогонов эталона: кадры *.png, strace/*, save/*, .gamesettings, result.json, game.log;
плюс склейки work/3-cross-check/c/refs/*.png. --check — сверить существующий манифест."""
import hashlib, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
OUT = Path(__file__).resolve().parent.parent / 'out/parts/c-manifest.sha256'


def files(run):
    r = Path(run)
    yield from sorted(r.glob('*.png'))
    for sub in ('strace', 'save'):
        if (r / sub).is_dir(): yield from sorted((r / sub).iterdir())
    for n in ('.gamesettings', 'result.json', 'game.log'):
        if (r / n).exists(): yield r / n


def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()


if sys.argv[1:2] == ['--check']:
    bad = 0
    for l in OUT.read_text().splitlines():
        if l.startswith('#') or not l.strip(): continue
        h, p = l.split('  ', 1)
        f = MAIN / p
        if not f.exists() or sha(f) != h: print('расходится:', p); bad += 1
    print('PASS' if not bad else 'FAIL'); sys.exit(1 if bad else 0)

lines = ['# Жирное этапа 3, ячейки C1/C2 (не в git). Пути от ~/workspace/theocracy/. Пересоздать: src/c-check all --fresh',
         '# Прогоны: ' + ' '.join(Path(r).name for r in sys.argv[1:])]
items = [f for r in sys.argv[1:] for f in files(r)] + sorted((MAIN / 'work/3-cross-check/c/refs').glob('*.png'))
for f in items: lines.append(f'{sha(f)}  {f.relative_to(MAIN)}')
OUT.write_text('\n'.join(lines) + '\n')
print(f'{len(items)} файлов → {OUT}')
