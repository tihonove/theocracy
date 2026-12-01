#!/bin/sh
# Этап 39, Б: манифест записей эталона (не в git) → stages/39-province-enter/out/manifest-oracle-b.sha256.
# Записи пересоздаются: owner-tent.txt (out/run, см. how-to-run-b.md), carrier.py, plus3.py, boxed.py.
set -e
OUT="$(cd "$(dirname "$0")/../.." && pwd)/out/manifest-oracle-b.sha256"
cd "$HOME/workspace/theocracy/work"
find 0-oracle/runs/b39-owner-tent 0-oracle/runs/b39-carrier 0-oracle/runs/b39-plus3 0-oracle/runs/b39-boxed 39-province-enter/b \
  -type f \( -name '*.tsg' -o -name '*.json' -o -name '*.log' -o -name '*.png' -o -name '*.out' \) 2>/dev/null \
  | grep -v '/gmon' | LC_ALL=C sort | xargs sha256sum > "$OUT"
echo "$OUT: $(wc -l < "$OUT") файлов"
