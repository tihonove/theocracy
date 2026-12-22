#!/bin/bash
# Этап 91, часть Б: серия e2e под нагрузкой — vitest крутится по кругу всё время серии. Запускать под блокировкой эталона:
#   ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock stages/91-tails/src/e2e-load.sh <имя> <воркеров vitest> <аргументы playwright test…>
# BURN=<n> — ещё n пустых циклов на ядро (сверх vitest): сильнее нагрузка, чтобы воспроизвести падение.
# Логи: ~/workspace/theocracy/work/91-tails/e2e/<имя>.{log,load.log,uptime.log}
set -u
NAME=$1 WORKERS=$2; shift 2
OUT=~/workspace/theocracy/work/91-tails/e2e; mkdir -p "$OUT"
cd "$(dirname "$(realpath "$0")")/../../../port" || exit 1
export E2E_PORT=${E2E_PORT:-5440}
# нагрузка — своя группа процессов, чтобы остановить ровно её
setsid bash -c 'while :; do echo "=== vitest $(date -Is)"; npx vitest run tests/*-lab.test.ts --maxWorkers='"$WORKERS"' --reporter=dot; echo "=== конец $? $(date -Is)"; done' >"$OUT/$NAME.load.log" 2>&1 &
LOAD=$!
setsid bash -c 'for ((i=0;i<${BURN:-0};i++)); do (while :; do :; done) & done; wait' &
BURNERS=$!
( while :; do echo "$(date -Is) $(cut -d' ' -f1-3 /proc/loadavg) свободно $(free -m | awk '/^Mem/{print $7}') МБ"; sleep 20; done ) >"$OUT/$NAME.uptime.log" &
MON=$!
trap 'kill -- -$LOAD -$BURNERS 2>/dev/null; kill $MON 2>/dev/null' EXIT
sleep 20 # нагрузка разогналась
{ echo "# $(date -Is) $(git rev-parse --short HEAD) vitest×$WORKERS BURN=${BURN:-0} npx playwright test $*"; npx playwright test "$@" --reporter=list; echo "# код $? $(date -Is)"; } >"$OUT/$NAME.log" 2>&1
