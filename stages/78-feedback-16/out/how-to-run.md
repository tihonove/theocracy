# Этап 78 — как запустить и посмотреть

## Замечание 48 (ползунок строителей)


- Игра: `/play.html` (веб-режим) или `/play.html?classic`. Новая партия → щелчок по дворцу → Governor → `i` → кнопка
  наместника (слева, над ползунками) → Escape → `b` → любая постройка → щелчок по карте → `i`: в окне работ слева сразу
  есть ползунок строителей (8-я строка сверху, значок строителя). До правки — только после выхода из провинции и входа.
- Тесты: `cd port && npx vitest run tests/feedback-78-48.test.ts`;
  e2e: `E2E_PORT=5310 npx playwright test -c playwright.fb78g.config.ts` (классика и веб-режим).
- Эталон: `ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/78-feedback-16/src/oracle48.py --tag <метка>` → кадры
  `work/78-feedback-16/oracle48/<метка>/` (`gov-on`, `built`, `info-after-build`, `info-reopen`).

## Замечание 49 (прокрутка списков Province Info)


Прокрутка списков построек (слева) и людей (справа) в Province Info.

- **Игра:** `cd port && npx vite --port 5313` → `http://localhost:5313/play.html` (веб-режим) или `…/play.html?classic`.
  Своё позднее сохранение (или «Открыть .tsg» под игрой) → Load → провинция с большим числом построек (у человека — 25 или 22
  в save02) → клавиша **i** (или кнопка Info верхней полосы). Бегунок списка (узкая полоска справа от значков) — нажать и
  тянуть вниз: список едет. В веб-режиме — ещё колесо мыши над значками (ряд за щелчок). В классике колесо, щелчок по
  дорожке и клавиши ничего не делают (как в оригинале).
- **Без своего сохранения:** лаборатория `http://localhost:5313/?view=play&state=built/fb78-info-scroll&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`
  → «сохранить .tsg» → на `/play.html` «Открыть .tsg» → Load → правый щелчок по 25 (Halls of Freedom) → i.
- **Лаборатория, кадр прокрученного списка:** `/?view=panel-info&state=built/fb78-info-scroll&iscroll=60,20,20,12`
  (значение и бегунок списка построек, затем людей).
- **Тесты:** `cd port && npx vitest run tests/feedback-78-49.test.ts`; e2e — `E2E_PORT=5313 npx playwright test -c playwright.fb78s.config.ts`
  (классика и веб; сохранение человека save02 — если есть в `~/workspace/theocracy/work/human-saves/`).
- **Эталон:** `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/78-feedback-16/src/oracle49.py run`
  → кадры `~/workspace/theocracy/work/78-feedback-16/oracle49/`.
