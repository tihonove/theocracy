#!/usr/bin/env bash
# Этап 63, замечание 31: снимки ролика в классическом режиме (/play.html?classic; 480×360 и 608×300; окна 1000×800 и 700×700)
# и место кадра/ролика (*.json) — в $THEO_WORK/63-feedback-13/<after|before>/.
#   src/shots-31.sh after    — по текущему коду (port/ этого worktree);
#   src/shots-31.sh before   — по коду до правки (коммит BASE): временный worktree в work/63-feedback-13/before-tree, туда
#                              копируются конфиг и спек снимков; после — worktree удаляется;
#   src/shots-31.sh manifest — out/shots-31.sha256.
# Порт дев-сервера: E2E_PORT (по умолчанию 5188). Снимки — не в git.
set -euo pipefail
HERE=$(cd "$(dirname "$0")/../../.." && pwd)            # корень worktree
WORK=${THEO_WORK:-$HOME/workspace/theocracy/work}/63-feedback-13
BASE=1a9f1d1b                                           # «этап 63-feedback-13 заведён» — код до правки
PORT=${E2E_PORT:-5188}
CFG=playwright.fb63.config.ts
SPEC=tests/e2e/feedback-63-31-shots-game.spec.ts
case "${1:-after}" in
  after)
    cd "$HERE/port" && SHOTS63=after E2E_PORT=$PORT npx playwright test -c "$CFG" "$SPEC" ;;
  before)
    T="$WORK/before-tree"; rm -rf "$T"; git -C "$HERE" worktree add --detach "$T" "$BASE"
    ln -s "$HERE/port/node_modules" "$T/port/node_modules"; cp "$HERE/port/$SPEC" "$T/port/$SPEC"; cp "$HERE/port/$CFG" "$T/port/$CFG"
    (cd "$T/port" && SHOTS63=before E2E_PORT=$PORT npx playwright test -c "$CFG" "$SPEC") || true
    git -C "$HERE" worktree remove --force "$T" ;;
  manifest)
    cd "$WORK" && find before after -type f \( -name '*.png' -o -name '*.json' \) | sort | xargs sha256sum \
      > "$HERE/stages/63-feedback-13/out/shots-31.sha256" ;;
  *) echo "использование: $0 after|before|manifest" >&2; exit 2 ;;
esac
