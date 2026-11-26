#!/usr/bin/env bash
# Этап 25, критерий 8: тот же замер, что этап 19 (port/tests/e2e/feedback-timing.spec.ts, playwright.timing.config.ts —
# спокойно и CPU ×4 по 35 с), вперемешку: код до этапа 25 (main f184670 — временный worktree, node_modules симлинком)
# и ветка этапа 25. Как stages/19-frame-pacing/src/timing-series.sh, свой порт (5345) и каталоги.
#   stages/25-animations/src/timing.sh "base=<scratch>/base/port s25=$PWD/port" [раундов]
# Сцена с водой (кусок D): TIMING_CONFIG=playwright.anim-timing.config.ts TIMING_OUT=…/out/timing/water — спек
# tests/e2e/anim-water-timing.spec.ts (в base — скопировать оба файла).
# Сводки — stages/25-animations/out/timing/<метка>-r<N>-<режим>-1.json, сырые — work/25-animations/timing/.
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
OUT=${TIMING_OUT:-$HERE/out/timing}
RAW=${TIMING_RAW:-$HOME/workspace/theocracy/work/25-animations/timing}
LOG=$OUT/series.log
STOP=$HOME/workspace/theocracy/sprints/STOP
ROUNDS=${2:-3}
CONFIG=${TIMING_CONFIG:-playwright.timing.config.ts}
LP=${TIMING_LOG_PREFIX:-$([ "$CONFIG" = playwright.timing.config.ts ] || echo water-)}   # сырые логи сцены с водой — свои имена
mkdir -p "$OUT" "$RAW"
read -ra SPEC <<< "$1"
for ((r = 1; r <= ROUNDS; r++)); do
  n=${#SPEC[@]}
  for ((j = 0; j < n; j++)); do
    IFS='=' read -r label dir <<< "${SPEC[$(((j + r - 1) % n))]}"
    [ -e "$STOP" ] && { echo "$(date -Is) STOP — выход" >> "$LOG"; exit 3; }
    echo "$(date -Is) $label r$r start load $(cut -d' ' -f1-3 /proc/loadavg)" >> "$LOG"
    (cd "$dir" && TIMING_TAG="$label-r$r-" TIMING_RUNS=1 TIMING_OUT="$OUT" TIMING_RAW="$RAW" E2E_PORT=5345 \
      npx playwright test -c "$CONFIG" --reporter=line > "$RAW/$LP$label-r$r.log" 2>&1; echo "exit $?" >> "$LOG")
    tail -3 "$RAW/$LP$label-r$r.log" >> "$LOG"
    echo "$(date -Is) $label r$r end load $(cut -d' ' -f1-3 /proc/loadavg)" >> "$LOG"
  done
done
