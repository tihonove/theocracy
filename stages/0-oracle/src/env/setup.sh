#!/bin/bash
# Собрать chroot эталона с нуля: work/0-oracle/chroot/ ← oracle/rootfs (woody i386, вход «на месте»)
#   + данные из work/0-oracle (out/extract) + наш overlay + dspshim.so (собирается gcc-2.95 внутри).
# Вызывается из out/setup под блокировкой эталона. Старый chroot удаляется целиком.
#   setup.sh            — пересобрать
#   setup.sh --check    — 0, если chroot собран из текущих входов (штамп совпадает), иначе 1
#   setup.sh --manifest — переписать out/manifest-rootfs.sha256 (sha256 файлов rootfs, кроме исключённых)
set -eu
. "$(dirname "$(realpath "$0")")/../lib.sh"
ENV=$SRC/env
GB=usr/games/theocracy_base

# Что из rootfs не берём: остатки прежних прогонов и podman, старые копии наших файлов и бинарников игры
# (их кладём заново из disc2/ и src/). Этот же список — исключения манифеста rootfs.
EXCLUDE=(./cdrom ./run ./out ./shim ./cdimage/disc2.mdf "./$GB" ./usr/local/bin ./usr/local/lib/dspshim.so
         ./etc/cdtracks.txt ./tmp)

stamp() {   # что определяет chroot: манифест rootfs, наши исходники, манифесты данных
  { cat "$OUT/manifest-rootfs.sha256" "$OUT/manifest-install.sha256" "$OUT/manifest-disc2.sha256" "$OUT/manifest-files.sha256"
    (cd "$ENV" && find setup.sh overlay shim -type f | sort | xargs sha256sum)
    echo "${THEO_ROOTFS:-}"; } | sha256sum | cut -d' ' -f1
}

manifest() {
  local ex=() e
  for e in "${EXCLUDE[@]}"; do ex+=(-path "$e" -prune -o); done
  (cd "$ROOTFS" && find . "${ex[@]}" -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) > "$OUT/manifest-rootfs.sha256"
  echo "$OUT/manifest-rootfs.sha256: $(wc -l < "$OUT/manifest-rootfs.sha256") файлов"
}

case "${1:-}" in
  --check) [ -f "$CHROOT/.oracle-stamp" ] && [ "$(cat "$CHROOT/.oracle-stamp")" = "$(stamp)" ]; exit ;;
  --manifest) manifest; exit ;;
  "") ;;
  *) sed -n 2,7p "$0"; exit 2 ;;
esac

[ -d "$ROOTFS/bin" ] || die "нет rootfs: $ROOTFS"
[ -d "$WORK/install/data" ] && [ -d "$WORK/disc2/linux" ] || die "нет данных — сначала out/extract"
[ -f "$IMAGES/THEOCRACY_DISC2.mdf" ] || die "нет $IMAGES/THEOCRACY_DISC2.mdf"

log "сверка rootfs с манифестом"
(cd "$ROOTFS" && sha256sum --quiet -c "$OUT/manifest-rootfs.sha256") || die "rootfs не совпадает с out/manifest-rootfs.sha256"

log "копия rootfs → $CHROOT"
if [ -e "$CHROOT" ]; then
  # устройства, созданные sudo mknod, принадлежат root
  sudo rm -rf "$CHROOT"
fi
NEW=$CHROOT.new
sudo rm -rf "$NEW"
mkdir -p "$NEW"
ex=(); for e in "${EXCLUDE[@]}"; do ex+=(--exclude="$e"); done
tar -C "$ROOTFS" "${ex[@]}" -cf - . | tar -C "$NEW" -xf -
mkdir -p "$NEW/$GB" "$NEW/usr/local/bin" "$NEW/usr/local/lib" "$NEW/cdimage" "$NEW/tmp" "$NEW/mnt"
chmod 1777 "$NEW/tmp"

log "бинарники игры из disc2/linux, mvos.cfg и servers.txt из install"
cp "$WORK/disc2/linux/theocracy.real" "$NEW/$GB/"; chmod 755 "$NEW/$GB/theocracy.real"
for f in libmvos.so.0.9 libmvos_keyboard_x.so.0.9 libmvos_mouse_x.so.0.9 \
         libmvos_pointer_x.so.0.9 libmvos_vvc_x.so.0.9 libsmpeg.so.1.0; do
  cp "$WORK/disc2/linux/$f" "$NEW/$GB/$f"; chmod 755 "$NEW/$GB/$f"
  ln -s "$f" "$NEW/$GB/${f%.*.*}"   # libmvos.so -> libmvos.so.0.9 и т. п.
done
cp "$WORK/install/mvos.cfg" "$WORK/install/servers.txt" "$NEW/$GB/"
mkdir -p "$NEW/$GB/save" "$NEW/$GB/movie"
# чистое состояние игры — для сброса перед каждым прогоном (run.py копирует отсюда)
mkdir -p "$NEW/.pristine"; cp "$WORK/install/servers.txt" "$NEW/.pristine/"

log "данные: жёсткие ссылки (без копирования)"
cp -al "$WORK/install/data" "$NEW/$GB/data"
rm -rf "$NEW/mnt/cdrom"; cp -al "$WORK/disc2" "$NEW/mnt/cdrom"
ln "$WORK/disc2.iso" "$NEW/dev/cdrom"
ln "$IMAGES/THEOCRACY_DISC2.mdf" "$NEW/cdimage/disc2.mdf" 2>/dev/null || cp "$IMAGES/THEOCRACY_DISC2.mdf" "$NEW/cdimage/disc2.mdf"
cp "$WORK/cdtracks.txt" "$NEW/etc/cdtracks.txt"

log "overlay"
cp -a "$ENV/overlay/." "$NEW/"

log "устройства (sudo mknod) и FIFO звука"
sudo mknod -m 666 "$NEW/dev/null" c 1 3
sudo mknod -m 666 "$NEW/dev/zero" c 1 5
sudo mknod -m 666 "$NEW/dev/random" c 1 8
sudo mknod -m 666 "$NEW/dev/urandom" c 1 9
mkfifo -m 666 "$NEW/dev/dsp"

log "dspshim.so: gcc-2.95 внутри окружения"
mkdir -p "$NEW/tmp/shim"; cp "$ENV/shim/dspshim.c" "$NEW/tmp/shim/"
unshare -r chroot "$NEW" /usr/bin/env -i PATH=/usr/bin:/bin /bin/sh -c \
  'cd /tmp/shim && gcc-2.95 -shared -fPIC -O2 -Wall -o /usr/local/lib/dspshim.so dspshim.c -ldl'
rm -rf "$NEW/tmp/shim"

stamp > "$NEW/.oracle-stamp"
mv "$NEW" "$CHROOT"
log "готово: $CHROOT"
