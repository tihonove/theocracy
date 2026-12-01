#!/usr/bin/env python3
"""Этап 50, М: порядок статической инициализации списков мест выхода (FUN_081b0060 → FUN_081b0410) по эталону и readable.

  python3 -I stages/50-province-enter-2/src/static_init_order.py

Серии вызовов RandomServer до Load в записи эталона этапа 39 (work/39-province-enter/a/s3/rnd.jsonl: `at[2]` — конструктор
cBldReg_<тип>, вызвавший FUN_081b0060) → имя типа по readable (функция пишет vtable_cBldReg_<тип>, иначе — по имени файла
cBldReg_<тип>.c). Печатает [адрес, длина серии, тип] — ожидание теста feedback-50-mut-place.test.ts."""
import glob, json, re
from pathlib import Path

W = Path.home() / 'workspace/theocracy/work'
RD = W / '4-balance/readable/theocracy.real'
ser = []
for l in open(W / '39-province-enter/a/s3/rnd.jsonl'):
    r = json.loads(l)
    if not r['at'][0].startswith('FUN_081b0410'):
        break
    k = r['at'][2].split('+')[0]
    if not ser or ser[-1][0] != k:
        ser.append([k, 0, None])
    ser[-1][1] += 1
txt = {Path(f): Path(f).read_text(errors='replace') for f in glob.glob(str(RD / '*.c')) + glob.glob(str(RD / '_other/*.c'))}
for s in ser:
    for f, t in txt.items():
        i = t.find('// ' + s[0] + '\n')
        if i < 0:
            continue
        end = t.find('// ======', i + 10)
        m = re.search(r'vtable_cBldReg_(\w+)', t[i:end if end > 0 else i + 4000])
        fm = re.match(r'cBldReg_(\w+)\.c$', f.name)
        s[2] = m.group(1) if m else (fm.group(1) if fm else None)
        break
print(json.dumps(ser))
