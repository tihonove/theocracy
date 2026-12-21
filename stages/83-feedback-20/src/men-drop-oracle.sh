#!/bin/sh
# Этап 83, замечание 54: запись эталона — «−» касты в панели выделенных людей и значок касты (журнал звуков).
# Пересоздаёт work/83-feedback-20/runs/f83-54-drop-1 и манифест out/oracle-54.sha256.
# Эталон — только через блокировку (out/run берёт её сам; ORACLE_LOCK_TIMEOUT — сколько ждать соседа).
set -eu
ROOT=$HOME/workspace/theocracy
SRC=$(dirname "$(realpath "$0")")
OUT=$SRC/../out
WORK=$ROOT/work/83-feedback-20/runs
export ORACLE_LOCK_TIMEOUT=${ORACLE_LOCK_TIMEOUT:-10800}
mkdir -p "$WORK" "$OUT"
d=$("$ROOT/stages/0-oracle/out/run" menu prophecy province "$SRC/men-drop-54.txt" --soundlog --id f83-54-drop-1)
rm -rf "$WORK/f83-54-drop-1"; cp -r "$d" "$WORK/f83-54-drop-1"
cd "$ROOT/work/83-feedback-20"
for f in sound.log events.log men-panel.png drop-1.png drop-hold.png caste-click.png; do
  [ -f "runs/f83-54-drop-1/$f" ] && sha256sum "runs/f83-54-drop-1/$f"
done > "$OUT/oracle-54.sha256"
