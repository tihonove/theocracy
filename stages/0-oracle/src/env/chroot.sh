#!/bin/bash
# Эталон на x86-64 без podman: обычный chroot (внутри dev-контейнера podman не может монтировать).
# i386-код идёт нативно, qemu и NPTL-загрузчик не нужны.
#
#   ./chroot.sh setup                 — собрать oracle/chroot/ из rootfs/ + данные жёсткими ссылками
#   ./chroot.sh shot <ждать> <N> <инт> — Xvfb + игра + N снимков в chroot/out/ (как oracle-shot)
#   ./chroot.sh run <команда…>        — произвольная команда внутри
#
# Монтирований нет, поэтому данные кладутся жёсткими ссылками (тот же диск, место не тратят):
#   ../install/data → theocracy_base/data, ../disc2 → /mnt/cdrom, .iso → /dev/cdrom, .mdf → /cdimage/disc2.mdf.
# Нет и отдельного пространства процессов/сети: всё, что запустили, гасим сами (cleanup).
set -eu
O=$(dirname "$(realpath "$0")")
W=$(realpath "$O/..")
C="$O/chroot"
: "${THEO_IMAGES:=$W/raw/images}"

setup() {
  [ -e "$C" ] && { echo "$C уже есть; удалите его вручную, чтобы пересобрать"; exit 1; }
  cp -a "$O/rootfs" "$C"
  B="$C/usr/games/theocracy_base"
  rmdir "$B/data" 2>/dev/null || true
  cp -al "$W/install/data" "$B/data"
  rmdir "$C/mnt/cdrom"
  cp -al "$W/disc2" "$C/mnt/cdrom"
  rm -f "$C/cdimage/disc2.mdf"                      # пустая точка монтирования от podman
  ln "$THEO_IMAGES/THEOCRACY_DISC2.mdf" "$C/cdimage/disc2.mdf"
  ln "$THEO_IMAGES/THEOCRACY_DISC2.iso" "$C/dev/cdrom"
  sudo mknod -m 666 "$C/dev/null" c 1 3
  sudo mknod -m 666 "$C/dev/zero" c 1 5
  sudo mknod -m 666 "$C/dev/urandom" c 1 9
  mkfifo -m 666 "$C/dev/dsp"
  mkdir -p "$C/out"
  sudo chmod 1777 "$C/tmp"
  echo "готово: $C"
}

DRAIN=
cleanup() {
  # всё, что запущено из chroot (Xvfb, игра), — по корню процесса
  for p in $(sudo ls /proc | grep -E '^[0-9]+$'); do
    [ "$(sudo readlink "/proc/$p/root" 2>/dev/null)" = "$C" ] && sudo kill -9 "$p" 2>/dev/null || true
  done
  [ -n "$DRAIN" ] && { pkill -P "$DRAIN" 2>/dev/null; kill "$DRAIN" 2>/dev/null; } || true
  sudo rm -f "$C/tmp/.X0-lock"; sudo rm -rf "$C/tmp/.X11-unix"
}

inside() {
  trap cleanup EXIT
  cleanup
  # звук: /dev/dsp — FIFO, читаем и выбрасываем (без читателя игра повиснет на open)
  ( while :; do cat "$C/dev/dsp" >/dev/null; done ) & DRAIN=$!
  sudo chroot "$C" /usr/bin/env -i PATH=/usr/bin:/bin:/usr/X11R6/bin HOME=/root \
    LD_LIBRARY_PATH=/usr/games/theocracy_base:/usr/X11R6/lib THEO_CDIMAGE=/cdimage/disc2.mdf \
    LD_PRELOAD=/usr/local/lib/dspshim.so ${THEO_SPEED:+THEO_SPEED=$THEO_SPEED} \
    /bin/sh -c 'cd /usr/games/theocracy_base && exec "$@"' sh "$@"
}

case "${1:-}" in
  setup) setup ;;
  shot)  shift; sudo rm -f "$C"/out/*; inside /usr/local/bin/oracle-shot "$@" || true
         for f in "$C"/out/shot*.xwd; do python3 "$O/xwd2png.py" "$f" "${f%.xwd}.png"; done ;;
  run)   shift; inside "$@" ;;
  *)     sed -n 2,10p "$0"; exit 1 ;;
esac
