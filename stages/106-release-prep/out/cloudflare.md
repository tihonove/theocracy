# Сайт на https://theocracy.tihonove.dev

**Переезд сделан 2026-12-27.** Сайт и сервер облачных сохранений — на одном адресе: страницы отдаёт Cloudflare, пути сервера (`/v1/*`,
`/healthz`) идут мимо сайта на прежний сервер. **Каждый push в `main` сам выкладывает сайт.**
Метки: ✅ проверено, 📖 по документации (прочитана в сети 2026-12-27), ❓ не проверено.

## Что сделано ✅
| Что | Как |
|---|---|
| Токен и секреты GitHub, origin в Google | человек |
| Проксирование через Cloudflare: запись `A theocracy` Proxied, SSL strict | человек, через Tofu |
| Сервер пускает новый адрес (`CORS_ORIGINS`) | коммит `f0a188bf`; перезапуск — около 15 секунд недоступности |
| Первая выкладка / текущий `main` | run 52148885928 / run 52175183577 |
| Автовыкладка: переменная `CLOUDFLARE_DEPLOY=on` | первый push с ней — run 52175360069, успешно |
| Вход Google и слоты на новом адресе | человек вошёл, сохранения подтянулись |
| e2e живого сайта | 19 прошли, 5 пропущены, 0 упали |
| Сервер за Cloudflare | `/healthz` 200, `/v1/me` 401, `/v1/auth/google` (GET) 405 — как до переезда |
| Вставок Cloudflare нет | аналитики и `Set-Cookie` нет |

Пропуски e2e: партия с файлами игры идёт только в Chromium; «404 вне подпути» в корне домена не имеет смысла.

## Что осталось
1. **Старый адрес** https://tihonove.github.io/theocracy/ — пересылка на новый. Готова отдельным коммитом, **ждёт слова человека**: после неё
   сохранения, лежащие только в браузере на старом адресе, через сайт уже не достать. Сначала скачать их там: «Скачать все сохранения
   (.zip)». Откат — убрать `VITE_MOVED_TO` из `pages.yml`: данные из браузера не стираются.
2. **Предел входов за Cloudflare** — до раздачи посторонним, `release-checklist.md`, п. 5.
3. **Отчёты о сбоях сети (NEL).** Cloudflare добавляет заголовки `nel` и `report-to` ✅: браузер при сбое связи может отправить отчёт на
   `b.nel.cloudflare.com`. Это не аналитика, но чужой адрес, которого `privacy.html` не называет. По умолчанию — выключить в панели:
   Network → Network Error Logging Monitoring ([документация](https://developers.cloudflare.com/network-error-logging/)). Действие человека.
4. Поле Website репозитория на GitHub — пустое, вписать новый адрес.

## Проверить живой сайт
Из `port/`, только чтение, без входа Google:
```
CF_URL=https://theocracy.tihonove.dev/ npx playwright test -c playwright.cf106.config.ts --project 'root-*'
for p in healthz v1/me v1/slots v1/auth/google; do curl -s -o /dev/null -w "$p %{http_code}\n" https://theocracy.tihonove.dev/$p; done   # 200 401 401 405
```
Выложить руками, не дожидаясь push: `gh workflow run cloudflare.yml --ref main`.

## Откат одной командой
```
gh workflow run cloudflare.yml --ref main -f action=off
```
Снимает маршрут сайта: весь адрес снова у сервера, облако работает ❓ (не запускался). Перед этим — `gh variable delete CLOUDFLARE_DEPLOY`, иначе
следующий push вернёт сайт. Плохая выкладка, а не сам сайт, — `git revert` и push.
Беда не в сайте, а в самом проксировании (пересылки по кругу, 52x) — это лечит только человек: запись `theocracy` → DNS only (в Tofu, иначе он вернёт как было).

## Как разведены пути
| Путь | Маршрут Cloudflare | Кто отвечает |
|---|---|---|
| `/v1/*` | без Worker | прежний сервер, мимо Worker |
| `/healthz*` | без Worker | прежний сервер, мимо Worker |
| `/`, `play.html`, `privacy.html`, `assets/*`, `*.json` | `/*` → `theocracy-web` | файлы сайта |
| остальное | `/*` → `theocracy-web` | Worker пересылает серверу; тот отвечает 404, как сейчас |

- **Других путей у сервера нет** ✅: по коду `server/src/app.ts` это `/healthz`, `/v1/auth/google`, `/v1/auth/logout`, `/v1/me`, `/v1/slots`, `/v1/slots/<n>`.
  Тест сверяет список с кодом и с файлами сайта — не пересекаются.
- Более точный маршрут побеждает, маршрут без Worker обходит его совсем
  ([Routes](https://developers.cloudflare.com/workers/configuration/routing/routes/)) 📖; снаружи не отличить, отвечает сервер верно ✅.
- Маршруты сервера ставит `port/cloudflare/routes.ts` до выкладки. Если их вдруг не окажется, те же пути перешлёт Worker — проверено локально
  настоящим сервером ✅.
- **`wrangler deploy` не трогает ни DNS, ни ingress** ✅: в `wrangler.jsonc` обычный маршрут. Custom Domain
  [забрал бы запись DNS](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) 📖 — не используем.
- **Прав токена хватает** ✅ (первая выкладка): в шаблоне Edit Cloudflare Workers есть
  [Workers Routes Write и Workers Scripts Write](https://developers.cloudflare.com/fundamentals/api/reference/template/), их принимают и маршруты, и
  [список зон](https://developers.cloudflare.com/api/resources/zones/methods/list/).

## Что это меняет
- **Клиент игры** — ничего. Адрес облака `https://theocracy.tihonove.dev` совпал с адресом сайта, для браузера это уже «свой» сервер. Для
  старого сайта адрес тот же.
- **Частота запросов — слабое место.** Сервер ограничивает по IP: 5 входов в минуту. За Cloudflare он, скорее всего, увидит IP
  Cloudflare вместо игрока ❓, и предел станет общим для многих. Пока игроков нет — терпимо; исправить до раздачи
  (`release-checklist.md`, п. 5).
- **Сертификаты.** Для посетителей — Cloudflare, он покрывает `*.tihonove.dev` ([Universal SSL](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/)) 📖.
  Между Cloudflare и сервером — нынешний Let's Encrypt `*.tihonove.dev`, годен до 2027-03-10 ✅. Общий сертификат выпускают только через
  DNS ([DNS-01](https://letsencrypt.org/docs/challenge-types/)) 📖, поэтому проксирование его продлению не мешает; продлевает платформа.
- **`privacy.html`** — сборка сама подставляет новый адрес и Cloudflare. Web Analytics и Bot Fight Mode для зоны не включать: страница
  обещает, что аналитики и cookie нет.
- **Лаунчер** ссылок на старый адрес не содержит ✅.

## Заголовки и кэш
Страницы — `no-cache, no-transform`: выкладка видна сразу, Cloudflare не правит HTML. `assets/*` — как у Cloudflare по умолчанию: проверка по
ETag. `immutable` не ставим: `wrangler dev` показал, что правило из `_headers` ложится и на ответ 404. COOP/COEP не нужны, а окну входа Google
[строгий COOP мешает](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) 📖.

## Почему Workers и пределы
Для новых статических сайтов Cloudflare [советует Workers, а не Pages](https://developers.cloudflare.com/pages/) 📖; там же можно
[оставить адреса `play.html`](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/) без пересылки ✅.
| | У нас ✅ | [Бесплатный тариф](https://developers.cloudflare.com/workers/platform/limits/#static-assets) 📖 |
|---|---|---|
| Файлов | 17 | 20 000 |
| Самый большой | 1,2 МБ | 25 МиБ |
| Вся сборка | 2,3 МБ | отдельного предела в таблице нет |

Запросы к файлам сайта бесплатны и без ограничения, запросы облака идут мимо Worker и в предел не входят 📖.

## Вопрос человеку
**Включать ли пересылку со старого адреса?** По умолчанию — да, как только сохранения со старого адреса скачаны. Дальше оставить навсегда.
