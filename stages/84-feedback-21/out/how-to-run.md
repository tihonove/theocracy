# Этап 84 — как запустить и посмотреть (замечание 55)

Дев-сервер из worktree этапа (порт 5370):

    cd port && npx vite --port 5370 --strictPort

- **Игра, классика:** http://localhost:5370/play.html?classic — Prophecy → Ok (провинция 25). Пробел — открыть боковую
  панель. Курсор на любого человека — вокруг него тонкая синяя прямоугольная рамка, вверху правой панели — его блок (имя,
  портрет, полосы XP/HP/ST/ATT/DEF). Щёлкнуть по командиру (выделить) и навести на другого — блок наведённого сверху, под
  ним блок выделенного; навести на самого выделенного — два одинаковых блока. Курсор на храм — вверху панели шапка храма,
  рамки нет. Увести курсор на нижнюю полосу или панель — рамки и блока нет. F2 — дальний вид: рамка 4×4.
- **Игра, веб-режим:** http://localhost:5370/play.html (по умолчанию веб, окно любой ширины) — то же; прокрутите камеру
  (стрелки / край окна) и смените размер окна — рамка остаётся на человеке.
- **Враг и курсор-меч:** лаборатория http://localhost:5370/?view=play&state=built/fb84-foe → «сохранить .tsg» →
  /play.html → «открыть .tsg» → Load → слот 1 → правый щелчок по 25; щёлкнуть по своему мечнику, навести на врага выше —
  рамка на враге, курсор-меч, блок врага над блоком своего.

**Лаборатория** — вид `hover` (кадр с курсором, рамкой и блоком; строка: кто под курсором):

    http://localhost:5370/?view=hover&state=built/fb84-start&panel=1&at=112,184           # разведчик (как кадр A2 эталона)
    http://localhost:5370/?view=hover&state=built/fb84-start&panel=1&at=520,150           # храм — шапка постройки (A5)
    http://localhost:5370/?view=hover&state=built/fb84-sel&panel=1&selmen=f8&at=291,290   # выделенный сам под курсором (A10)
    http://localhost:5370/?view=hover&state=built/fb84-foe-sel&panel=1&selmen=f8&at=288,115   # враг, курсор-меч
    http://localhost:5370/?view=hover&state=built/fb84-wide&panel=1&fw=1280&at=1011,290   # широкий кадр
    http://localhost:5370/?view=hover&state=built/fb84-edge-right&panel=1&at=631,290      # рамка срезана окном карты

Адрес: `at=x,y` — курсор, `selmen=f8` — выделение состояния, `fw=W` — широкий кадр, `drag=1` — тянут рамку выделения
(рамки нет), `v=1` — дальний вид. Состояния `built/fb84-*` (11) — `port/states/built/feedback-84.ts`.

Тесты:

    cd port
    npx vitest run tests/feedback-84-hover-rect.test.ts tests/feedback-84-hover-app.test.ts \
      tests/feedback-84-55-oracle.test.ts tests/feedback-84-hover-lab.test.ts --maxWorkers=2
    E2E_PORT=5370 npx playwright test -c playwright.fb84.config.ts   # классика и веб

`feedback-84-55-oracle.test.ts` пропускается без записи эталона (`~/workspace/theocracy/work/84-feedback-21/oracle55`,
хеши — `out/manifest-55.sha256`; запись — `stages/84-feedback-21/src/oracle55.py`, под блокировкой эталона). Кадры
лаборатории для глаз — `~/workspace/theocracy/work/84-feedback-21/lab/*.png` (пишет `feedback-84-hover-lab.test.ts`).
