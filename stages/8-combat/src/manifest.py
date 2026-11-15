#!/usr/bin/env python3
"""Манифест записей эталона этапа 8: stages/8-combat/out/manifest-scenarios.sha256 (пути от work/ + sha256).
  python3 -I stages/8-combat/src/manifest.py
Входят: routes/, battles/, capture/, gameover/, formulas/, …, owner/ (без in/ — копии стартовых сохранений, — _sessions/, probe/)."""
import hashlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
WORK = MAIN / 'work/8-combat'
OUT = REPO / 'stages/8-combat/out/manifest-scenarios.sha256'
PARTS = ('routes', 'battles', 'capture', 'gameover', 'formulas', 'formation-probe', 'orders', 'squad', 'panels', 'inbattle', 'owner')

rows = []
for part in PARTS:
    for p in sorted((WORK / part).rglob('*')) if (WORK / part).exists() else []:
        rel = p.relative_to(MAIN / 'work')
        if not p.is_file() or '/in/' in f'/{rel}/':
            continue
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {rel}')
OUT.write_text('# пересоздать: см. stages/8-combat/out/scenarios.md, «Записи эталона» (живой эталон; записи от прогона к прогону\n'
               '# другие — кадры провинции недетерминированы, сверяются числа в out/records/*.json, а не байты)\n'
               + '\n'.join(rows) + '\n')
print(len(rows), 'файлов →', OUT)
