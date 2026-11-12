#!/usr/bin/env bash
# Копия загрузчиков этапа 2 для ячеек B1/D1 (не трогаем отслеживаемые файлы этапа 2):
#   ~/workspace/theocracy/work/3-cross-check/b/stages/2-resources/out/loaders (+ npm ci)
# Структура каталогов повторяет репозиторий, чтобы относительные пути загрузчиков (0-oracle/out/…) работали.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STAGES="$(cd "$HERE/../../.." && pwd)"
WB="${THEO_ROOT:-$HOME/workspace/theocracy}/work/3-cross-check/b"
mkdir -p "$WB/stages/2-resources/out"
rm -rf "$WB/stages/2-resources/out/loaders"
cp -r "$STAGES/2-resources/out/loaders" "$WB/stages/2-resources/out/"
for s in 0-oracle 1-code-map; do ln -sfn "$STAGES/$s" "$WB/stages/$s"; done
for f in level2.json level2.md inventory.json resources-report.tsv marks.json; do
  ln -sfn "$STAGES/2-resources/out/$f" "$WB/stages/2-resources/out/$f"; done
(cd "$WB/stages/2-resources/out/loaders" && npm ci --silent)
echo "загрузчики: $WB/stages/2-resources/out/loaders"
