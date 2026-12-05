#!/usr/bin/env python3
"""Разведка (этап 47, замечание 21): сеанс эталона с Load сохранения и командным сервером (olib21.serve).

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/47-feedback-9/src/explore21.py <save.tsg> <id>
  echo 'print(m.day())' > ~/workspace/theocracy/work/47-feedback-9/_cmd   → ответ в _out
Только для разведки; записи эталона снимает oracle21.py.
"""
import shutil, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib21 import *  # noqa

src, rid = sys.argv[1], sys.argv[2]
tmp = WORK / '_in' / rid / 'save'
shutil.rmtree(tmp.parent, ignore_errors=True)
tmp.mkdir(parents=True)
shutil.copyfile(src, tmp / 'save00.tsg')
s = Session(rid, saves=tmp)
try:
    s.load(0)
    log('загружено')
    serve(s, str(WORK / '_cmd'), str(WORK / '_out'), {})
finally:
    s.quit()
