#!/usr/bin/env bash
# Этап 43: грузит ли оригинал .tsg с лишними байтами в конце файла («хвост» — кандидат места памяти своего ИИ).
# Берёт эталонное сохранение этапа 0 (prophecy-1419-07-08/save00.tsg), дописывает 64 КиБ (метка AI2TAIL + псевдослучайные
# байты), грузит оригиналом (Load → слот 1), пускает время ~6 с (суточные шаги ИИ), пауза, сохраняет в слот 2.
# Затем: разбор обоих файлов кодеком порта (src/peek-tsg.ts). Эталон — только через блокировку.
# Запуск: stages/43-ai2-design/src/tail-probe.sh   → итог в work/43-ai2-design/tail/result.txt
set -euo pipefail
MAIN=~/workspace/theocracy
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../../.." && pwd)
W=$MAIN/work/43-ai2-design/tail
SRC=$MAIN/work/0-oracle/saves/prophecy-1419-07-08/save00.tsg
[ -e $MAIN/sprints/STOP ] && { echo "STOP-файл — не запускаю"; exit 2; }
rm -rf "$W"; mkdir -p "$W/in"
cp "$SRC" "$W/in/save00.tsg"
python3 - "$W/in/save00.tsg" <<'EOF'
import sys, random
r = random.Random(43)
tail = b'AI2TAIL\0' + bytes(r.randrange(256) for _ in range(65536 - 8))
open(sys.argv[1], 'ab').write(tail)
EOF
sha256sum "$SRC" "$W/in/save00.tsg" | sed "s/save00.tsg$/save00.tsg-tailed/" > "$W/in.sha256"
SLOT2_Y=$((156 + 31))
RUN=$($MAIN/stages/0-oracle/out/lock $MAIN/stages/0-oracle/out/run menu load --saves "$W/in" --id ai2-tail --timeout 300 \
  -c 'click 277 13' -c 'sleep 6' -c 'click 277 13' -c 'sleep 1' -c 'shot after-time' \
  -c 'click 120 13' -c 'wait_log "^Saving Game" 5' -c 'sleep 1' -c "click 400 $SLOT2_Y" -c 'sleep 1' -c 'click 364 330' \
  -c 'wait_log "^save: save/save01.tsg" 30' -c 'wait_log "^Saving OK" 30' -c 'sleep 1' | tail -1) || true
echo "run: $RUN" | tee "$W/result.txt"
cp -r "$RUN" "$W/run" 2>/dev/null || true
# Файл с хвостом — не родной .tsg: общий тест порта tests/save.test.ts читает ВСЕ *.tsg из work/ и на хвосте падает.
# Поэтому после прогона эталона все копии с хвостом переименовываются (эталону при загрузке нужно имя save00.tsg).
TAILED=$W/in/save00.tsg-tailed
mv "$W/in/save00.tsg" "$TAILED"
for f in "$RUN/save/save00.tsg" "$W/run/save/save00.tsg"; do [ -e "$f" ] && mv "$f" "$f-tailed"; done
{
  echo "--- журнал (загрузка/сохранение)"
  grep -E "load:|Loading|save:|Saving|Shell Changed|rror|atal" "$W/run/game.log" || true
  echo "--- result.json"; cat "$W/run/result.json" 2>/dev/null; echo
  echo "--- порт: файл с хвостом как есть"
  node --import "$HERE/register.mjs" "$HERE/peek-tsg.ts" "$TAILED"
  echo "--- порт: файл с хвостом без 65536 байт"
  node --import "$HERE/register.mjs" "$HERE/peek-tsg.ts" "$TAILED" --tail 65536
  echo "--- порт: пересохранённый оригиналом save01.tsg"
  node --import "$HERE/register.mjs" "$HERE/peek-tsg.ts" "$W/run/save/save01.tsg"
  echo "--- размеры"; ls -l "$SRC" "$TAILED" "$W/run/save/"*.tsg
  echo "--- AI2TAIL в пересохранённом:"; grep -c AI2TAIL "$W/run/save/save01.tsg" || true
} 2>&1 | tee -a "$W/result.txt"
