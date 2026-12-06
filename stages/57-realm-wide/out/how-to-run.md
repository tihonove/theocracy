# Этап 57 — как посмотреть широкий Realm

1. После слияния: http://localhost:5180/play.html (дев-сервер `main`; свой — `cd port && npx vite --port <порт>`).
   Окно шире 4:3, например 1920×1080.
2. Prophecy → Ok → Escape. Откроется экран Realm во всю ширину:
   - кнопки и дата — слева;
   - казна и кувшины — справа;
   - по бокам — камень.
3. Выключить можно двумя способами:
   - список под кадром «Realm: картинка с чёрными полями» (выбор запоминается);
   - адрес `http://localhost:5180/play.html?realmfill=black` (не запоминается).

   Вернуть: тот же список, пункт «Realm: во всю ширину», или адрес `?realmfill=wide`.
4. Классика `?classic` и лаборатория не меняются.

Проверки (из `port/`):
- юнит: `npx vitest run --maxWorkers=2 tests/wide-realm-`;
- e2e:
  ```
  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock sh -c "cd port && E2E_PORT=5192 npx playwright test -c playwright.wide53.config.ts"
  ```
  Спек этапа — `tests/e2e/wide-realm.spec.ts`. Снимки — `work/57-realm-wide/e2e/`, манифест — `out/e2e-manifest.json`;
- замер: `PERF_TAG=final npx playwright test -c playwright.perf57.config.ts` (порт 5193), итоги — `out/perf.md`.
