#!/bin/sh
# Сборка rndshim.so компилятором woody (gcc-2.95) внутри chroot эталона, под блокировкой эталона.
# Выход: ~/workspace/theocracy/work/17-ai-tactics/rnd/rndshim.so (в git — только исходник; sha256 — в манифесте этапа).
set -e
HERE=$(dirname "$(realpath "$0")")
MAIN=$HOME/workspace/theocracy
CHROOT=$MAIN/work/0-oracle/chroot
OUT=$MAIN/work/17-ai-tactics/rnd
LOCK=$HERE/../../../0-oracle/out/lock
mkdir -p "$OUT"
T=tmp/rndshim-build
"$LOCK" sh -c "rm -rf '$CHROOT/$T' && mkdir -p '$CHROOT/$T' && cp '$HERE/rndshim.c' '$CHROOT/$T/' && \
  unshare -r chroot '$CHROOT' /usr/bin/env -i PATH=/usr/bin:/bin /bin/sh -c 'cd /$T && gcc-2.95 -shared -fPIC -O2 -fno-omit-frame-pointer -o rndshim.so rndshim.c -ldl' && \
  cp '$CHROOT/$T/rndshim.so' '$OUT/rndshim.so' && rm -rf '$CHROOT/$T'"
sha256sum "$OUT/rndshim.so"
