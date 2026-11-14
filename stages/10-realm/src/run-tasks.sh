#!/bin/sh
# Задачи съёмки по очереди, журнал каждой — work/10-realm/_sessions/<задача>.log. Стоп-файл — проверяет сам скрипт.
cd "$(dirname "$0")/../../.." || exit 1
for t in "$@"; do
  [ -e "$HOME/workspace/theocracy/sprints/STOP" ] && { echo STOP; exit 0; }
  timeout 2400 python3 -I stages/10-realm/src/realm_oracle.py "$t" > "$HOME/workspace/theocracy/work/10-realm/_sessions/$t.log" 2>&1
  echo "== $t: $(tail -1 "$HOME/workspace/theocracy/work/10-realm/_sessions/$t.log" | cut -c1-300)"
done
