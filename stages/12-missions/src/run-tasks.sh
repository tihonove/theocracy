#!/bin/sh
# Задачи съёмки по очереди (каждая — свой сеанс эталона под блокировкой этапа 0); журнал — work/12-missions/_sessions/<задача>.log.
# Без аргументов — всё по порядку (start нужен прочим: их «до» — start/t01.tsg). Стоп-файл проверяется перед каждой задачей.
cd "$(dirname "$0")/../../.." || exit 1
L="$HOME/workspace/theocracy/work/12-missions/_sessions"; mkdir -p "$L"
[ $# -eq 0 ] && set -- start m3-scroll m11-m9 conds m1-walk m1-skip enter-23 enter-11 spain-early spain spain-win defeat-aztec \
  enter-19-win enter-23-win enter-11-fail m3-win defeat-spain after-win
for t in "$@"; do
  [ -e "$HOME/workspace/theocracy/sprints/STOP" ] && { echo STOP; exit 0; }
  timeout 3000 python3 -I stages/12-missions/src/mission_oracle.py "$t" > "$L/$t.log" 2>&1
  echo "== $t: $(tail -1 "$L/$t.log" | cut -c1-300)"
done
python3 -I stages/12-missions/src/mission_oracle.py manifest
