#!/usr/bin/env python3
"""Разведка (этап 48, замечание 25): сеанс эталона с Load сохранения и командным сервером (olib25.serve).

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/48-feedback-10/src/explore25.py <save.tsg> <id>
  echo 'print(m.day())' > ~/workspace/theocracy/work/48-feedback-10/_cmd   → ответ в _out
Только для разведки; записи эталона снимает oracle25.py.
"""
import shutil, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib25 import *  # noqa

src, rid = sys.argv[1], sys.argv[2]
tmp = WORK / '_in' / rid / 'save'
shutil.rmtree(tmp.parent, ignore_errors=True)
tmp.mkdir(parents=True)
shutil.copyfile(src, tmp / 'save00.tsg')
s = Session(rid, saves=tmp)
import olib25 as L
try:
    s.load(0)
    log('загружено')
    serve(s, str(WORK / '_cmd'), str(WORK / '_out'), {})
finally:
    s.quit()
