#!/bin/sh
# Этап 75, критерий 1 (✅): суток в секунду Realm у эталона по журналу кадров (out/run --soundlog: строка ev=tick на каждый
# cScreen::BeginRefresh с датой Realm и мс). Разбор — oracle-soundlog.ts. Прогоны 2026-12-18 (load 3–6):
#   new    — новая Prophecy (menu prophecy province realm: время уже идёт), клавиши m → n → b по 4–5 с;
#   save02 — сохранение человека (menu load), клавиша m или n, затем 8 щелчков Pause раз в 1,5 с (сообщения сами запирают время).
#   stages/75-realm-speed/src/oracle-speed.sh new | save02 m|n
set -e
SRC=$1; KEY=${2:-m}
ROOT=$HOME/workspace/theocracy
OR=$ROOT/stages/0-oracle/out
W=$ROOT/work/75-realm-speed/oracle
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$W"
if [ "$SRC" = new ]; then
  RUN=$("$OR/run" menu prophecy province realm --soundlog --id "s75-new-$$" -c "key m" -c "sleep 0.5" -c "shot a" -c "sleep 4" -c "shot c" \
    -c "key n" -c "sleep 0.5" -c "shot d" -c "sleep 3" -c "shot e" -c "key b" -c "sleep 0.5" -c "shot f" -c "sleep 4" -c "shot g" | tail -1)
else
  mkdir -p "$W/saves-$SRC"; cp "$ROOT/work/human-saves/$SRC.tsg" "$W/saves-$SRC/save00.tsg"
  set -- -c "key $KEY" -c "sleep 0.5"
  for i in 1 2 3 4 5 6 7 8; do set -- "$@" -c "click 277 13" -c "sleep 1.5"; done
  RUN=$("$OR/run" menu load --saves "$W/saves-$SRC" --soundlog --id "s75-$SRC-$KEY-$$" "$@" -c "shot end" | tail -1)
fi
echo "$RUN"
node "$HERE/oracle-soundlog.ts" "$RUN/sound.log" 1000
