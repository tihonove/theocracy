# Этап 102 — как посмотреть лаунчер (черновик захода 1)

## Запустить
- Файлы с сервера (состояние «готово»): `cd port && npx vite --port 5550` → <http://localhost:5550/> (лаборатория — `/?lab`).
- Принеси свои (нет файлов, импорт, ошибки): `cd port && VITE_GAME_FILES=user npx vite --port 5551` → <http://localhost:5551/>;
  показ состояний без настоящего импорта — `?demo=checking|need-files|importing|importing-expand|error-not-game|error-incomplete|error-quota|error-storage`;
  язык — `?lang=en` или переключатель.
- Сайт как на Pages: `cd port && npm run build:pages && npm run preview:pages` → <http://localhost:5188/theocracy/>.

## Снимки — `~/workspace/theocracy/work/102-launcher/` (не в git)
Пересоздать: `node stages/102-launcher/src/shots.ts` (поднимает дев-серверы 5550/5551 сам; `--reuse` — уже подняты).
Имена `<состояние>-<wide|phone>-<ru|en>.png` (широкий 1440×900, телефон 390×844):
checking, need-files, importing, importing-expand, error-not-game, error-incomplete, error-quota, error-storage, ready,
ready-continue (свой .tsg в слот 1), sections-open (все разделы раскрыты, страница целиком), need-files-sections (то же, режим user);
по-английски — need-files, ready-continue.

## Проверки
- Юнит: `cd port && npx vitest run tests/launcher-state.test.ts` (автомат, адреса, словарь ru/en).
- e2e: `cd port && E2E_PORT=5552 npx playwright test -c playwright.launcher102.config.ts` (проекты server и user).
- Pages: `cd port && E2E_PORT=5556 npx playwright test -c playwright.pages58.config.ts`.
