#!/bin/sh
# Задачи съёмки по очереди (каждая — свой сеанс эталона под блокировкой этапа 0); журнал — work/11-ai/_sessions/<задача>.log.
# Без аргументов — всё по порядку (daily нужен прочим: их «до» — daily/t03.tsg). Стоп-файл проверяется перед каждой задачей.
cd "$(dirname "$0")/../../.." || exit 1
L="$HOME/workspace/theocracy/work/11-ai/_sessions"; mkdir -p "$L"
[ $# -eq 0 ] && set -- daily long enter-31 enter-31-emulate enter-32 attack-neutral attack-player-men attack-player-empty attack-player-empty2 declare-war date-jump
for t in "$@"; do
  [ -e "$HOME/workspace/theocracy/sprints/STOP" ] && { echo STOP; exit 0; }
  timeout 3600 python3 -I stages/11-ai/src/ai_oracle.py "$t" > "$L/$t.log" 2>&1
  echo "== $t: $(tail -1 "$L/$t.log" | cut -c1-300)"
done
python3 -I stages/11-ai/src/ai_oracle.py manifest
