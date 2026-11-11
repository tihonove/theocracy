#!/bin/sh
# Запуск команды внутри i386-окружения (Debian woody, rootfs/) через podman (на arm64 — через qemu-user).
# Пример: ./run.sh            — запустить игру
#         ./run.sh /bin/sh    — шелл внутри окружения
# Переменные:
#   THEO_IMAGES — папка с образом диска: THEOCRACY_DISC2.{mdf,iso} (по умолчанию ~/Downloads/Теократия)
#   ROOTFS      — окружение (по умолчанию ./rootfs, собирается ./setup.sh)
#   NO_MOVIES=1 — спрятать ролики; PODMAN_EXTRA — свои ключи podman
O=$(dirname "$(realpath "$0")")
W=$(realpath "$O/..")
: "${THEO_IMAGES:=$HOME/Downloads/Теократия}"
: "${ROOTFS:=$O/rootfs}"
# Без аргументов — запустить саму игру.
[ $# -eq 0 ] && set -- /usr/games/theocracy_base/theocracy.real
TTY=; [ -t 0 ] && TTY=-t
ISO=; [ -f "$THEO_IMAGES/THEOCRACY_DISC2.iso" ] && ISO="$THEO_IMAGES/THEOCRACY_DISC2.iso"
MDF=; [ -f "$THEO_IMAGES/THEOCRACY_DISC2.mdf" ] && MDF="$THEO_IMAGES/THEOCRACY_DISC2.mdf"
mkdir -p "$O/saves" "$O/empty"
exec podman run --rm -i $TTY --name "theo-$$" --init --tmpfs /tmp --platform linux/386 --network none \
  -e LD_LIBRARY_PATH=/usr/games/theocracy_base:/usr/X11R6/lib -e HOME=/root \
  -w /usr/games/theocracy_base \
  -v "$W/install/data:/usr/games/theocracy_base/data:ro" \
  -v "$O/saves:/usr/games/theocracy_base/save" \
  -v "$W/disc2:/mnt/cdrom:ro" \
  ${ISO:+-v "$ISO:/dev/cdrom:ro"} \
  ${MDF:+-v "$MDF:/cdimage/disc2.mdf:ro" -e THEO_CDIMAGE=/cdimage/disc2.mdf} \
  ${NO_MOVIES:+-v "$O/empty:/mnt/cdrom/movie:ro"} \
  ${PODMAN_EXTRA} --rootfs "$ROOTFS" "$@"
