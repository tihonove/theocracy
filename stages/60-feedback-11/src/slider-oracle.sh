#!/bin/sh
# Этап 60, замечание 26: записи эталона — ползунок времени Realm тянут (журнал звуков). Пересоздаёт
# work/60-feedback-11/runs/f60-26-slider-{1,2} и манифест out/oracle-slider.sha256.
# Эталон — только через блокировку (out/run берёт её сам; ORACLE_LOCK_TIMEOUT — сколько ждать соседа).
set -eu
ROOT=$HOME/workspace/theocracy
SRC=$(dirname "$(realpath "$0")")
OUT=$SRC/../out
WORK=$ROOT/work/60-feedback-11/runs
export ORACLE_LOCK_TIMEOUT=${ORACLE_LOCK_TIMEOUT:-3600}
mkdir -p "$WORK"
for n in 1 2; do
  sc=$SRC/slider-time.txt; [ "$n" = 2 ] && sc=$SRC/slider-time-2.txt
  d=$("$ROOT/stages/0-oracle/out/run" menu prophecy province realm "$sc" --soundlog --id "f60-26-slider-$n")
  rm -rf "$WORK/f60-26-slider-$n"; cp -r "$d" "$WORK/f60-26-slider-$n"
done
cd "$ROOT/work/60-feedback-11"
for n in 1 2; do
  for f in sound.log events.log slider-before.png slider-mid.png slider-right.png slider-after.png pause-after.png pause-pressed.png; do
    [ -f "runs/f60-26-slider-$n/$f" ] && sha256sum "runs/f60-26-slider-$n/$f"
  done
done > "$OUT/oracle-slider.sha256"
# итог: строк slider3 (кроме загрузки сэмпла) в журналах — должно быть 0
grep -h 'slider3' runs/f60-26-slider-*/sound.log | grep -vc 'ev=load' || true
