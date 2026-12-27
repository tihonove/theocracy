# Этап 105, замечание 70 — как запустить и посмотреть

Дев-сервер из worktree этапа:

    cd port && npx vite --port 5580 --strictPort

- Классика: http://localhost:5580/play.html?classic&mute, веб: http://localhost:5580/play.html?web&mute.
- «открыть .tsg» под кадром — сохранение, где есть наместник (Governor), например `~/workspace/theocracy/work/human-saves/save02.tsg`
  → Load → слот 1 → Realm.
- Клавиша `i` (или кнопка Info вверху) → щелчок по городу своей провинции с наместником (в save02 — Halls of Freedom и ещё
  15 провинций). Слева под кнопкой наместника — ползунки работ: взять бегунок левой кнопкой и вести; числа Slaves / Workers
  меняются сразу. Правая кнопка по ползунку — замок (бегунок полупрозрачный, не берётся), ещё раз — снять.
- То же окно открывается кнопкой у имени провинции в Transportation Panel (два щелчка по своему отряду).

Тесты:

    cd port
    npx vitest run tests/feedback-105-70.test.ts tests/feedback-105-70-oracle.test.ts
    E2E_PORT=5580 npx playwright test -c playwright.sl105.config.ts   # 4 прогона, ~1 мин

`feedback-105-70-oracle.test.ts` без записи эталона пропускается. Запись (блокировку берёт сама, ~10 мин без очереди):

    python3 -I stages/105-sliders-commander/src/oracle70.py run
    python3 -I stages/105-sliders-commander/src/oracle70.py manifest   # → out/manifest-70.sha256

Кадры, `steps.json`, сохранения — `~/workspace/theocracy/work/105-sliders-commander/oracle70/`; снимки браузера до правки —
`repro-before/`, после — `e2e/` там же.
