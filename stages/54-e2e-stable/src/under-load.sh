#!/bin/sh
# Этап 54: выполнить команду под фоновой нагрузкой на все ядра (кр. 4 — «20 из 20 под нагрузкой»).
#   stages/54-e2e-stable/src/under-load.sh [-n ЧИСЛО_ЦИКЛОВ] команда...
# Нагрузка: N (по умолчанию 4 — по числу ядер) процессов node с пустым бесконечным циклом; у каждого своё ядро занято на
# 100 %. Гасятся по своим PID при выходе (в том числе по Ctrl-C). В начале и в конце печатается loadavg.
n=4
if [ "$1" = "-n" ]; then n=$2; shift 2; fi
pids=""
i=0
while [ "$i" -lt "$n" ]; do
  node -e 'for(;;){}' &
  pids="$pids $!"
  i=$((i + 1))
done
trap 'kill $pids 2>/dev/null' EXIT INT TERM
echo "under-load: $n циклов node, PID:$pids; loadavg до: $(cut -d' ' -f1-3 /proc/loadavg)"
"$@"
rc=$?
echo "under-load: loadavg после: $(cut -d' ' -f1-3 /proc/loadavg); код команды: $rc"
exit $rc
