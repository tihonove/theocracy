#!/bin/sh
# Кадры эталона для части 1 (Chronicles): экран выбора, легенда и провинция сценария 1, окно поражения,
# возврат на экран выбора, легенда/провинция/Realm сценария 7. Короткий прогон (~2 мин) под блокировкой эталона.
# Кадры -> ~/workspace/theocracy/work/99-chronicles-research/frames/, манифест -> out/frames-manifest.sha256.
# Первичная съёмка шла живым сеансом (out/run menu --session) той же последовательностью команд.
set -e
HERE=$(cd "$(dirname "$0")/.." && pwd)
ORACLE="$HERE/../0-oracle"
DST="$HOME/workspace/theocracy/work/99-chronicles-research/frames"
ID="chron99-frames-$(date +%Y%m%d%H%M%S)"
[ -e "$HOME/workspace/theocracy/sprints/STOP" ] && { echo "STOP"; exit 1; }
export ORACLE_LOCK_TIMEOUT=${ORACLE_LOCK_TIMEOUT:-7200}
RUN=$("$ORACLE/out/run" menu --id "$ID" --timeout 400 \
  -c 'click 60 231' -c 'sleep 4' -c 'shot c01-select' \
  -c 'click 168 414' -c 'sleep 4' -c 'shot c03-select-s7' \
  -c 'click 168 132' -c 'sleep 1' -c 'click 586 563' \
  -c 'wait_log "Scenario Load" 30' -c 'sleep 4' -c 'shot c04-s1-legend' \
  -c 'click 588 537' -c 'wait_log "Province Shell" 30' -c 'sleep 3' -c 'shot c05-s1-province' \
  -c 'sleep 5' -c 'key Escape' -c 'sleep 3' -c 'shot c07-s1-escape-dlg' \
  -c 'click 365 331' -c 'sleep 3' -c 'click 398 405' -c 'sleep 4' -c 'shot c09-s1-defeat' \
  -c 'click 464 537' -c 'sleep 4' -c 'shot c10-after-defeat-ok' \
  -c 'click 168 414' -c 'sleep 1' -c 'click 586 563' \
  -c 'wait_log "Scenario Load" 30' -c 'sleep 4' -c 'shot c11-s7-legend' \
  -c 'click 588 537' -c 'wait_log "Province Shell" 30' -c 'sleep 3' -c 'shot c12-s7-province' \
  -c 'key Escape' -c 'sleep 2' -c 'click 365 331' -c 'sleep 2' -c 'click 398 405' -c 'sleep 4' \
  -c 'shot c13-s7-after-yes' -c 'click 400 423' \
  -c 'wait_log "Restored to Realm Shell" 30' -c 'sleep 4' -c 'shot c14-s7-realm' | tail -1)
# (после Yes бывает окно Battlestat — Ok в (400,423); бывает сразу Realm — тогда клик по карте ничего не меняет)
mkdir -p "$DST"
cp "$RUN"/c*.png "$DST"/
cp "$RUN"/game.log "$DST/game-$ID.log"
cd "$DST" && find . -name 'c*.png' | sort | xargs sha256sum | sed 's|  \./|  work/99-chronicles-research/frames/|' > "$HERE/out/frames-manifest.sha256"
echo "$RUN"
