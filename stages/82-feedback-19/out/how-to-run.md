# Этап 82 — как запустить и посмотреть

Дев-сервер из worktree этапа (порт 5350):

    cd port && npx vite --port 5350 --strictPort

- Классика: http://localhost:5350/play.html?classic — Prophecy → Ok → Escape (Realm). Клавиша b — бегунок шкалы времени (верх,
  правее Pause) у левого края. Щелчок по дорожке справа или слева от бегунка — ничего. Взять бегунок за любой край и вести —
  он идёт ступенями значений и не прыгает серединой под курсор; указатель можно увести ниже полосы — бегунок всё равно тянется.
- Веб: http://localhost:5350/play.html?web (широкое окно) — то же.

Тесты:

    cd port
    npx vitest run tests/feedback-82-51.test.ts tests/feedback-82-51-oracle.test.ts tests/realm-view.test.ts \
      tests/input-province.test.ts tests/feedback-60-26.test.ts --maxWorkers=2
    E2E_PORT=5351 npx playwright test -c playwright.fb82.config.ts   # классика и веб, ~30 с

`feedback-82-51-oracle.test.ts` пропускается без записи эталона. Запись (под блокировкой эталона, ~10 мин без очереди):

    ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/82-feedback-19/src/oracle51.py run
    python3 -I stages/82-feedback-19/src/oracle51.py manifest   # → out/manifest-51.sha256

Кадры — `~/workspace/theocracy/work/82-feedback-19/oracle51/*.png` (разбор — `out/research.md`).
