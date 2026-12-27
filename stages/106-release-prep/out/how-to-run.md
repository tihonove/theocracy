# Что запустить и посмотреть

## Cloudflare
Аккаунт не нужен, наружу ничего не уходит. Из `port/`:
```
npm run build:cloudflare                                   # сборка в корень домена → dist-cloudflare/
WRANGLER_SEND_METRICS=false npx wrangler@4.177.0 dev --port 5592   # тот же движок, что у Cloudflare: http://localhost:5592/
curl -I http://localhost:5592/play.html                    # 200, Cache-Control: no-cache, no-transform
npx wrangler@4.177.0 deploy --dry-run                      # проверить настройки, ничего не выкладывая
```
Тесты:
```
npx vitest run tests/cloudflare-106.test.ts                                              # настройки выключены, Pages не задеты
E2E_PORT=5590 npx playwright test -c playwright.cf106.config.ts                          # сайт в корне домена + перенос сохранений
CF_URL=http://localhost:5592/ npx playwright test -c playwright.cf106.config.ts --project 'root-*'   # то же против wrangler dev
E2E_PORT=5593 npx playwright test -c playwright.pages58.config.ts                        # сайт под /theocracy/, как сейчас
```
Плашка «сайт переехал» глазами:
`VITE_GAME_FILES=user VITE_PAGES=1 VITE_BASE=/theocracy/ VITE_MOVED_TO=https://prophecy.tihonove.dev/ npx vite build --outDir dist-moved`,
затем `node scripts/pages-preview.ts --port 5591 --dir dist-moved --base /theocracy/`. Без данных страница сразу уйдёт на новый адрес (он
пока не работает) — сначала положите сохранение в слот на обычной сборке на том же порту.

Что делать человеку — `cloudflare.md`; чего не хватает для раздачи — `release-checklist.md`.
