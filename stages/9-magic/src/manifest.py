#!/usr/bin/env python3
"""Манифест записей эталона этапа 9 (кусок В): stages/9-magic/out/manifest.sha256 (пути от work/ + sha256).
  python3 -I stages/9-magic/src/manifest.py
Входят: spells/, mana/ (без in/ — копий стартовых сохранений, _sessions/, _repl/, probe/ — разведка)."""
import hashlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
WORK = MAIN / 'work/9-magic'
OUT = REPO / 'stages/9-magic/out/manifest.sha256'
PARTS = ('spells', 'mana', 'ceremony')

rows = []
for part in PARTS:
    for p in sorted((WORK / part).rglob('*')) if (WORK / part).exists() else []:
        rel = p.relative_to(MAIN / 'work')
        if not p.is_file() or '/in/' in f'/{rel}/':
            continue
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {rel}')
OUT.write_text('# записи эталона этапа 9 (кусок В); пересоздать — stages/9-magic/out/scenarios.md, «Записи эталона».\n'
               '# Живой эталон: кадры провинции недетерминированы (момент ввода — настенное время), байты записей от прогона\n'
               '# к прогону другие; сверяются числа (out/records/*.json), а не байты.\n'
               '# проверка: cd ~/workspace/theocracy/work && sha256sum -c <этот файл> (строки без #)\n'
               + '\n'.join(rows) + '\n')
print(len(rows), 'файлов →', OUT)
