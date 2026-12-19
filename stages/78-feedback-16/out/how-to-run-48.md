# Как посмотреть — замечание 48 (фрагмент для out/how-to-run.md)

- Игра: `/play.html` (веб-режим) или `/play.html?classic`. Новая партия → щелчок по дворцу → Governor → `i` → кнопка
  наместника (слева, над ползунками) → Escape → `b` → любая постройка → щелчок по карте → `i`: в окне работ слева сразу
  есть ползунок строителей (8-я строка сверху, значок строителя). До правки — только после выхода из провинции и входа.
- Тесты: `cd port && npx vitest run tests/feedback-78-48.test.ts`;
  e2e: `E2E_PORT=5310 npx playwright test -c playwright.fb78g.config.ts` (классика и веб-режим).
- Эталон: `ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/78-feedback-16/src/oracle48.py --tag <метка>` → кадры
  `work/78-feedback-16/oracle48/<метка>/` (`gov-on`, `built`, `info-after-build`, `info-reopen`).
