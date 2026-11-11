# Общие пути этапа 0. Подключается из out/* и src/*: . "$(dirname "$(realpath "$0")")/../src/lib.sh"
# STAGE — папка этапа в git (worktree или основной каталог).
# ROOT  — основной каталог проекта (общие raw/, work/, oracle/rootfs), по git-common-dir:
#         из worktree и из основного каталога даёт одно и то же. Можно переопределить THEO_ROOT.
STAGE=$(realpath "$(dirname "${BASH_SOURCE[0]}")/..")
SRC=$STAGE/src
OUT=$STAGE/out
if [ -z "${THEO_ROOT:-}" ]; then
  _gcd=$(git -C "$STAGE" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)
  THEO_ROOT=${_gcd:+$(dirname "$_gcd")}
  : "${THEO_ROOT:=$HOME/workspace/theocracy}"
fi
ROOT=$THEO_ROOT
IMAGES=${THEO_IMAGES:-$ROOT/raw/images}
ROOTFS=${THEO_ROOTFS:-$ROOT/oracle/rootfs}
WORK=$ROOT/work/0-oracle
CHROOT=$WORK/chroot
RUNS=$WORK/runs
LOCKFILE=$WORK/oracle.lock
STOPFILE=$ROOT/sprints/STOP
mkdir -p "$WORK"

die() { echo "ОШИБКА: $*" >&2; exit 1; }
log() { echo "[$(date +%H:%M:%S)] $*" >&2; }
