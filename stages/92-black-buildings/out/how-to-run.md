# Этап 92 — как запустить и что посмотреть

Замечание 59: в Lizard Harbour (провинция 41) при входе отрядом «пара зданий — чёрные квадраты». Разбор — `research.md`,
отличия веб-режима — `differences.md`, допущения — `assumptions.md`.

## Игра
`cd port && npx vite --port 5450` (дев-сервер на порту этапа), затем:
- `http://localhost:5450/play.html?web` — веб-режим: Load → сохранение человека (`~/workspace/theocracy/work/human-saves/`,
  например `save01.tsg` — вход к 41) → правый щелчок по Lizard Harbour на карте Realm. У точки входа 1–2 (клетка (88,64))
  и у (80,16) нет чёрных ромбов: тайл 0 нарисован тайлом соседа. Постройки, сменившие стадию при входе, — с картинкой.
- `http://localhost:5450/play.html?classic` — классика: те же две клетки — чёрные ромбы, как у оригинала (кадры эталона
  `work/92-black-buildings/oracle/p41-*.png`).

## Лаборатория (классика)
- `http://localhost:5450/?view=province&state=init&prov=41&x=8128&y=1650` — провинция 41 стартового состояния, клетка (88,64) в середине окна.
- `http://localhost:5450/?view=province&state=init&prov=37` и `&prov=38` — другие провинции с тайлом 0 (37 (8,52), 38 (71,88)).

## Тесты (`cd port`)
- `npx vitest run tests/feedback-92-59.test.ts` — часть 1: картинки стадий, сменившихся при входе, догружаются.
- `npx vitest run tests/feedback-92-59-blank.test.ts` — тайл 0: перебор карт, правило соседа, классика = эталон, веб без ромба.
- `npx vitest run tests/ruin-92.test.ts` — «разрушить» по оригиналу (16 типов не трогаются), сверка с lose-spain этапа 28 ✅.
- `npx vitest run tests/feedback-92-59-bbar.test.ts` — развалины Barrackb3: классика попиксельно = эталон, веб — фон прозрачный.
- Перебор (критерий 3; в `check:sim:all`, файлы — в SLOW `tests/sim-set.ts`):
  - `npx vitest run tests/sweep-92.test.ts` (~75 с) — все состояния каталога: картинки найдены и грузятся; синтетика
    «тип × стадия × племя 0…10 × ближний/дальний × светлая/тёмная × классика/веб»;
  - `npx vitest run tests/sweep-92-classic.test.ts` и `tests/sweep-92-web.test.ts` (~6 мин каждый) — 44 провинции ×
    (вид хозяина + вход с каждой точки) через AppSession, камера на каждую постройку и на клетки тайла 0.

## Эталон (под блокировкой, только для пересъёмки)
- `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/92-black-buildings/src/oracle92.py tile0`
  (`bbar3`, `ruins`) — кадры в `work/92-black-buildings/oracle*/`; старты — `src/mk-ruins.ts` (см. шапку файла).
