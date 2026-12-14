#!/usr/bin/env bash
# Этап 62, замечание 30: снимки для глаза (веб-режим, 1920×1080 и 2560×1080: меню, заставка, Realm, Save, Load, брифинг М1;
# вырезки стыка ×4 и пары «до | после»; мера стыка seam-*.json) — в $THEO_WORK/62-feedback-12/<after|before>/.
#   src/shots-30.sh after   — по текущему коду (port/ этого worktree);
#   src/shots-30.sh before  — по коду до этапа (коммит BASE): временный worktree в work/62-feedback-12/before-tree, туда
#                             копируется спек снимков; после — worktree удаляется.
# Порт e2e: E2E_PORT (по умолчанию 5188). Снимки — не в git; манифест — out/shots-30.sha256 (src/shots-30.sh manifest).
set -euo pipefail
HERE=$(cd "$(dirname "$0")/../../.." && pwd)            # корень worktree
WORK=${THEO_WORK:-$HOME/workspace/theocracy/work}/62-feedback-12
BASE=a19e191d                                           # «Этап 62: начат» — код до правок замечания 30
PORT=${E2E_PORT:-5188}
SPEC=tests/e2e/feedback-62-30-shots-game.spec.ts
case "${1:-after}" in
  after)
    cd "$HERE/port" && SHOTS62=after E2E_PORT=$PORT npx playwright test "$SPEC" --project=dev --workers=1 ;;
  before)
    T="$WORK/before-tree"; rm -rf "$T"; git -C "$HERE" worktree add --detach "$T" "$BASE"
    ln -s "$HERE/port/node_modules" "$T/port/node_modules"; cp "$HERE/port/$SPEC" "$T/port/$SPEC"
    (cd "$T/port" && SHOTS62=before E2E_PORT=$PORT npx playwright test "$SPEC" --project=dev --workers=1) || true
    git -C "$HERE" worktree remove --force "$T" ;;
  manifest)
    cd "$WORK" && find before after -type f \( -name '*.png' -o -name '*.json' \) | sort | xargs sha256sum \
      > "$HERE/stages/62-feedback-12/out/shots-30.sha256"; sha256sum seam-node.json >> "$HERE/stages/62-feedback-12/out/shots-30.sha256" ;;
  *) echo "использование: $0 after|before|manifest" >&2; exit 2 ;;
esac
