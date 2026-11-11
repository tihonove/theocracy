#!/usr/bin/env bash
# Сверка src/demangle.py с эталонным c++filt 2.12 (binutils из Debian woody, `-s gnu`, gcc 2.x),
# который лежит в окружении эталона этапа 0. Имена — все dynsym/PLT шести бинарников.
# Печатает число имён и расхождений; последняя строка PASS/FAIL.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$(cd "$HERE" && git rev-parse --path-format=absolute --git-common-dir)")"
IN="$ROOT/work/0-oracle/disc2/linux"
CH="$ROOT/work/0-oracle/chroot"
[[ -x "$CH/usr/bin/c++filt" ]] || { echo "нет эталонного c++filt в $CH (этап 0: out/setup)"; echo FAIL; exit 1; }
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
for f in theocracy.real libmvos.so.0.9 libmvos_vvc_x.so.0.9 libmvos_keyboard_x.so.0.9 \
         libmvos_mouse_x.so.0.9 libmvos_pointer_x.so.0.9; do
  readelf --dyn-syms -W "$IN/$f" | awk 'NR>3 && $8!="" {print $8}' | sed 's/@.*//'
done | LC_ALL=C sort -u > "$T/names"
"$CH/lib/ld-linux.so.2" --library-path "$CH/lib:$CH/usr/lib" "$CH/usr/bin/c++filt" -s gnu < "$T/names" > "$T/ref"
python3 "$HERE/demangle.py" < "$T/names" > "$T/mine"
n=$(wc -l < "$T/names"); bad=$(paste "$T/names" "$T/ref" "$T/mine" | awk -F'\t' '$2!=$3' | tee "$T/diff" | wc -l)
echo "имён: $n, раскодировано эталоном: $(paste "$T/names" "$T/ref" | awk -F'\t' '$1!=$2' | wc -l), расхождений: $bad"
head -20 "$T/diff"
[[ $bad == 0 ]] && echo PASS || { echo FAIL; exit 1; }
