#!/usr/bin/env bash
# Замер «до» этапа 19: один и тот же спек feedback-timing.spec.ts против разных коммитов порта, серии вперемешку.
#   timing-series.sh <расписание: метка=каталог-port=правило ...> [раундов]
# метка — приставка сводок (pre18 / pace18 / head), каталог — port/ нужного worktree (туда скопированы нынешние спек и
# конфиг), правило — old|new (TIMING_REPLAY). Раунд r — серии в порядке расписания, сдвинутом на r (A B C, B C A, C A B).
# Перед серией — ждать load1 < LOAD_MAX (по умолчанию 2), проверка раз в минуту, всего не дольше WAIT_BUDGET с (2400);
# стоп-файл — выйти. Каждая серия: TIMING_RUNS=1 (спокойно + CPU ×4), сводки — TIMING_OUT, сырые — TIMING_RAW.
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
OUT=${TIMING_OUT:-$HERE/out/timing}
RAW=${TIMING_RAW:-$HOME/workspace/theocracy/work/19-frame-pacing/timing}
LOG=$OUT/series.log
STOP=$HOME/workspace/theocracy/sprints/STOP
LOAD_MAX=${LOAD_MAX:-2}; BUDGET=${WAIT_BUDGET:-2400}; ROUNDS=${ROUNDS:-3}
mkdir -p "$OUT" "$RAW"
read -ra SPEC <<< "$1"
waited=0
l1() { cut -d' ' -f1 /proc/loadavg; }
for ((r = 1; r <= ROUNDS; r++)); do
  n=${#SPEC[@]}
  for ((j = 0; j < n; j++)); do
    IFS='=' read -r label dir rule <<< "${SPEC[$(((j + r - 1) % n))]}"
    [ -e "$STOP" ] && { echo "$(date -Is) STOP — выход" >> "$LOG"; exit 3; }
    while awk -v a="$(l1)" -v b="$LOAD_MAX" 'BEGIN{exit !(a >= b)}' && [ "$waited" -lt "$BUDGET" ]; do
      sleep 60; waited=$((waited + 60))
    done
    echo "$(date -Is) $label r$r start load $(cut -d' ' -f1-3 /proc/loadavg) waited=${waited}s" >> "$LOG"
    (cd "$dir" && TIMING_TAG="$label-r$r-" TIMING_RUNS=1 TIMING_REPLAY="$rule" TIMING_OUT="$OUT" TIMING_RAW="$RAW" E2E_PORT=5340 \
      npx playwright test -c playwright.timing.config.ts --reporter=line > "$RAW/$label-r$r.log" 2>&1; echo "exit $?" >> "$LOG")
    tail -3 "$RAW/$label-r$r.log" >> "$LOG"
    echo "$(date -Is) $label r$r end load $(cut -d' ' -f1-3 /proc/loadavg)" >> "$LOG"
  done
done
