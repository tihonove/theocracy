#!/bin/sh
# Этап 77, бой: сторож watch.ts на всех «армия пришла» (work/77-commanders-stuck/arrive-*.tsg) и save07/35; сиды $SEEDS.
#   sh stages/77-commanders-stuck/src/watch-all.sh [кадров] > work/77-commanders-stuck/watch-<...>.txt
W=$HOME/workspace/theocracy/work/77-commanders-stuck
F=${1:-2000}
for s in ${SEEDS:-1 2}; do
  echo "save07.tsg 35 $s"
  for a in $W/arrive-*.tsg; do b=${a##*-}; echo "$a ${b%.tsg} $s"; done
done | xargs -P ${J:-2} -L 1 sh -c 'node --import ./stages/77-commanders-stuck/src/alias.ts stages/77-commanders-stuck/src/watch.ts "$0" "$1" rand '"$F"' "$2" 2>&1 | grep "^!!\|находок\|пр\. " | sed "s|^|$(basename $0) s$2: |"'
