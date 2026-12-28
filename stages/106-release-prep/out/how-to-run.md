# Что запустить и посмотреть

## Сайт только на английском
```
npm run build:cloudflare -- --outDir dist-cf106 && npx vite preview --outDir dist-cf106 --port 5590    # из port/, затем http://localhost:5590/?lang=ru
npx vitest run tests/build.test.ts tests/pages-build.test.ts tests/cloudflare-106.test.ts              # кириллицы нет ни в одной сборке
E2E_PORT=5590 npx playwright test -c playwright.launcher102.config.ts -g "только на английском"        # русский браузер, ?lang=ru, сохранённый «ru»
```
Лаборатория — на дев-сервере (`/?lab`) или в сборке с `VITE_LAB=1`; в обычных сборках её теперь нет. Тексты и что с чего
переведено — `english-only.md`.

## Публичные документы
```
git grep -nP '[А-Яа-яЁё]' -- README.md .github      # пусто
cd port && npm ci && npm run dev:user               # путь из README: http://localhost:5173/, файлы игры приносит игрок
```
Форма отчёта об ошибке — https://github.com/tihonove/theocracy/issues/new/choose, видна после слияния в `main`. Описание и темы GitHub,
правка `CLAUDE.md`, что осталось на русском — `public-docs.md`.

## Cloudflare
Локально: аккаунт не нужен, наружу ничего не уходит. Из `port/`:
```
npx vitest run tests/cloudflare-106.test.ts                          # условия выкладки, Pages не задеты, пути не пересекаются
E2E_PORT=5590 npx playwright test -c playwright.cf106.config.ts      # сайт на wrangler dev, облако через него, пересылка, архив
E2E_PORT=5593 npx playwright test -c playwright.pages58.config.ts    # сайт под /theocracy/, как сейчас
npm run build:cloudflare && npx wrangler@4.177.0 deploy --dry-run    # проверить настройки, ничего не выкладывая
```
Глазами — тот же движок, что у Cloudflare, http://localhost:5590/, с сервером облака на этой машине:
```
(cd ../server && PORT=5592 HOST=127.0.0.1 DB_PATH=:memory: node src/main.ts) &
VITE_CLOUD_API=http://localhost:5590 npm run build:cloudflare -- --outDir dist-cf106
WRANGLER_SEND_METRICS=false npx wrangler@4.177.0 dev --port 5590 --assets dist-cf106 --host localhost:5592 --upstream-protocol http
```
Без `--host` пути `/v1/*` ушли бы на живой сервер.

Живой сайт https://theocracy.tihonove.dev/ (только чтение, без входа Google; было 19 прошли, 5 пропущены):
```
CF_URL=https://theocracy.tihonove.dev/ npx playwright test -c playwright.cf106.config.ts --project 'root-*'
```

Что сделано и что осталось — `cloudflare.md`; чего не хватает для раздачи — `release-checklist.md`.

## Steam
Из корня репозитория (нужно `cd port && npm ci`):
```
node stages/106-release-prep/src/check-steam.ts                     # копия в ~/steam-game → out/steam-report.md, с партией в браузере
node stages/106-release-prep/src/check-steam.ts <путь> --no-e2e --out /tmp/r.md   # другая папка / zip / список, без браузера
node stages/106-release-prep/src/selfcheck.ts                       # проверить сам скрипт: 11 копий, четыре с браузером
```
Браузерная часть идёт на порту 5594 (`E2E_PORT` — другой) и сама встаёт в очередь за блокировкой эталона: если рядом полный check, ждать до часа.
Тесты, из `port/`:
```
npx vitest run tests/steam-check-106.test.ts      # скрипт на мини-копии, без файлов игры (есть в check:ci)
npx vitest run tests/required-106.test.ts         # обязательные файлы Prophecy; список пересоздать — npm run gen:required
STEAM106_COPY=<путь> npx playwright test -c playwright.steam106.config.ts      # только партия в браузере
```
Копия из Steam: итог — `steam-report.md`, инструкция — `steam.md`. Выжимка над чертой в отчёте при повторном прогоне остаётся.
Снимки экранов — `STEAM106_SHOTS=<каталог вне репозитория>` перед командой (это картинки игры, в git их не класть).

## Сервер облака
```
cd server && npm ci && npm run check      # типы, тесты, покрытие; пределы за Cloudflare — test/units.test.ts и test/security.test.ts
```
Выкладка на живой сервер — `cloudflare.md`, «Предел частоты по игроку».
