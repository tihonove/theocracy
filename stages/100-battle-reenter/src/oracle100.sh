#!/bin/sh
# Этап 100: запись эталона — бой в своей провинции 25 (начало Prophecy) до конца (враг консолью `man swordsman 1 N`, его
# убивают воины игрока), окно итогов → Realm → сохранение (A); Load → повторный вход в 25 → 10 с → Escape → Realm →
# сохранение (B). Наборы: s1 (N = 1), s5 (N = 5); d — бой с боевым ИИ из сохранения, собранного портом (сцена e-win этапа 51 без не-бойцов врага, battle-d.txt). Прогоны — work/100-battle-reenter/<набор>-{a,b}/, манифест —
# out/manifest-oracle100.sha256. Запуск: stages/100-battle-reenter/src/oracle100.sh [набор…] (out/run берёт блокировку сам).
set -eu
HERE=$(dirname "$(realpath "$0")")
ROOT=$HOME/workspace/theocracy
O=$ROOT/stages/0-oracle/out
W=$ROOT/work/100-battle-reenter
S=$O/scenarios
mkdir -p "$W"
for set in ${*:-s1 s5 d}; do
  [ -e "$ROOT/sprints/STOP" ] && { echo "STOP-файл"; exit 1; }
  rm -rf "$ROOT/work/0-oracle/runs/s100-$set-a" "$ROOT/work/0-oracle/runs/s100-$set-b"
  if [ "$set" = d ]; then
    # сохранение «до» собирает порт: cd port && THEO_WRITE_D=1 npx vitest run tests/battle-reenter-100-oracle.test.ts
    [ -f "$W/d-save/save00.tsg" ] || { echo "нет $W/d-save/save00.tsg"; exit 1; }
    A=$("$O/run" --id "s100-$set-a" --cdlog --env THEO_CD_TIMEEND=1 --saves "$W/d-save" "$S/menu.txt" "$S/load.txt" "$HERE/battle-d.txt" "$S/save.txt" | tail -1)
  else
    n=${set#s}
    sed "s/@N@/$n/g" "$HERE/battle-a.txt" > "$W/battle-a-$set.txt"
    A=$("$O/run" --id "s100-$set-a" --cdlog --env THEO_CD_TIMEEND=1 "$S/menu.txt" "$S/prophecy.txt" "$S/province.txt" "$W/battle-a-$set.txt" "$S/save.txt" | tail -1)
  fi
  rm -rf "$W/$set-a"; cp -r "$A" "$W/$set-a"
  B=$("$O/run" --id "s100-$set-b" --cdlog --env THEO_CD_TIMEEND=1 --saves "$W/$set-a/save" "$S/menu.txt" "$S/load.txt" "$HERE/reenter-b.txt" "$S/save.txt" | tail -1)
  rm -rf "$W/$set-b"; cp -r "$B" "$W/$set-b"
done
cd "$ROOT/work"
find 100-battle-reenter -mindepth 2 -type f \( -name '*.tsg' -o -name 'cd.log' -o -name 'game.log' -o -name '*.png' -o -name 'events.log' -o -name 'result.json' \) | sort | xargs sha256sum > "$HERE/../out/manifest-oracle100.sha256"
echo "OK $W"
