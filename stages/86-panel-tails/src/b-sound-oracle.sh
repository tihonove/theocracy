#!/bin/sh
# Этап 86, часть Б: запись эталона — звук нажатия Governor дворца и кнопок Realm (журнал звуков).
# Использование: b-sound-oracle.sh <имя сценария без .txt> [id прогона]  (по умолчанию b-sound-1 → b86-sound-1).
# Пересоздаёт work/86-panel-tails/runs/<id> и манифест out/oracle-b.sha256 (все прогоны части Б).
# Эталон — только через блокировку (out/run берёт её сам; ORACLE_LOCK_TIMEOUT — сколько ждать соседа).
set -eu
ROOT=$HOME/workspace/theocracy
SRC=$(dirname "$(realpath "$0")")
OUT=$SRC/../out
WORK=$ROOT/work/86-panel-tails/runs
SC=${1:-b-sound-1}
ID=${2:-b86-${SC#b-}}
export ORACLE_LOCK_TIMEOUT=${ORACLE_LOCK_TIMEOUT:-10800}
mkdir -p "$WORK" "$OUT"
d=$("$ROOT/stages/0-oracle/out/run" menu prophecy province "$SRC/$SC.txt" --soundlog --id "$ID")
rm -rf "$WORK/$ID"; cp -r "$d" "$WORK/$ID"
cd "$ROOT/work/86-panel-tails"
for r in runs/b86-*; do
  for f in sound.log events.log "$r"/*.png; do
    f=${f#"$r"/}; [ -f "$r/$f" ] && sha256sum "$r/$f"
  done
done > "$OUT/oracle-b.sha256"
