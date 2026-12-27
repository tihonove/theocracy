# Переезд сайта на https://theocracy.tihonove.dev

Сайт и сервер облачных сохранений — **на одном адресе**: страницы отдаёт Cloudflare, пути сервера (`/v1/*`, `/healthz`) идут мимо сайта на
прежний сервер. Сервер никуда не переезжает. Push в `main` сам ничего не выкладывает.
Документация прочитана в сети 2026-12-27, ссылки у утверждений. Метки: ✅ проверено, 📖 по документации, ❓ не проверено.

## Что сделать человеку
Сделано ✅: токен и секреты GitHub, origin в Google, первая выкладка (run 52148885928). Сервер облака работает как раньше.

> **Осталось два шага в https://dash.cloudflare.com → `tihonove.dev`.** Cloudflare пока держит только DNS: адрес ведёт прямо на ваш сервер
> 204.168.129.65, сертификат — Let's Encrypt, заголовков `server: cloudflare` и `cf-ray` нет ✅. Поэтому выложенный сайт ещё не виден.

1. **SSL/TLS → Overview → Full (strict).** Обязательно до шага 2: в режиме Flexible сервер уйдёт в бесконечную пересылку.
   **Режим действует на всю зону.** Сначала откройте DNS → Records и посмотрите колонку Proxy status:
   - оранжевых облаков нет (`tihonove.dev`, `www`, `ttm`, `tg-mcp`, `mijn-feed` идут мимо Cloudflare ✅) — ничего не изменится, смело включайте;
   - есть оранжевые, и они ведут на 204.168.129.65 — тоже безопасно: там годный сертификат на все `*.tihonove.dev`;
   - есть оранжевые на другие серверы — без годного сертификата они сломаются (ошибка 526). Тогда режим зоны не менять, а задать только для
     нашего адреса: Rules → Configuration Rules → Create rule → Hostname equals `theocracy.tihonove.dev` → SSL → **Strict**
     ([есть на бесплатном тарифе](https://developers.cloudflare.com/rules/configuration-rules/), до 10 правил 📖).
2. **DNS → Records → Add record** — это и есть включение сайта: Type `A`, Name `theocracy`, IPv4 `204.168.129.65`, Proxy status **Proxied**
   (оранжевое облако) → Save. Отдельной записи `theocracy` сейчас нет, адрес работает через общую `*` ✅ (как узнали — ниже). Запись `*` не трогать.
   Проверка минут через пять: `/` — лаунчер игры, `/healthz` — `{"status":"ok"}`. Не так — переключить запись на DNS only и написать нам.
3. **Перенести сохранения:** на старом сайте «Скачать все сохранения (.zip)», на новом — «Сохранения» → «Положить свой .tsg или .zip». Копию
   игры выбрать заново.
4. **Войти через Google** на новом адресе и проверить слоты. Ждёт одной строки на сервере, её добавляет агент (ниже).

*Как узнали про DNS:* имя `x.theocracy.tihonove.dev` тоже отвечает адресом сервера. Будь у `theocracy` своя запись, общая `*` под ней
[не действовала бы](https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/) 📖.

## Вход на новом адресе: что будет с сервером
Коммит в `deploy/deployment.yaml` добавляет `https://theocracy.tihonove.dev` в `CORS_ORIGINS`, прежние адреса остаются. После push в `main`:
1. **Flux** на платформе проверяет репозиторий раз в минуту и сам применит новый `Deployment`. Образ прежний, его никто не пересобирает:
   `server.yml` прогонит проверки, сборку пропустит — `server/` не менялся.
2. **Сервер перезапустится, облако недоступно несколько секунд** (по плану до минуты): копия одна, стратегия Recreate — старый под закрывает
   базу, потом стартует новый. Игра в это время работает, облако повторит само.
3. **Слоты и входы сохранятся:** они в базе на отдельном диске (PVC `data`), он перезапуск переживает. Обнулятся только счётчики частоты.

Проверить через 1–3 минуты (от шагов человека не зависит):
```
curl -si -H 'Origin: https://theocracy.tihonove.dev' https://theocracy.tihonove.dev/v1/me | grep -iE '^HTTP|allow-origin'
   # до: 403;  после: 401 и access-control-allow-origin: https://theocracy.tihonove.dev
curl -si -X OPTIONS -H 'Origin: https://theocracy.tihonove.dev' -H 'Access-Control-Request-Method: PUT' https://theocracy.tihonove.dev/v1/slots/0 | head -1
   # до: 403;  после: 204
curl -s -o /dev/null -w '%{http_code}\n' -H 'Origin: https://tihonove.github.io' https://theocracy.tihonove.dev/v1/me      # 401, старый сайт пускают
```
Откат — `git revert <коммит>` и push: такой же перезапуск.

## Первая выкладка: точный порядок и проверка (менеджер спринта)
Сделаны пункты 1 и 2 (2026-12-27, run 52148885928): Worker залит, маршруты сервера созданы. Дальше — с пункта 3.

**1. Влить и запушить.** Запустится workflow `cloudflare`, задача `deploy` будет пропущена: переменной `CLOUDFLARE_DEPLOY` нет.

**2. Выложить** (≈ 5 минут; на живой сервер не влияет, пока человек не включил облако в DNS):
```
gh workflow run cloudflare.yml --ref main
sleep 5; gh run watch $(gh run list -w cloudflare.yml -e workflow_dispatch -L1 --json databaseId -q '.[0].databaseId') --exit-status
```
В журнале — `…/v1/* → сервер, мимо Worker` и `…/healthz* → сервер, мимо Worker` до выкладки и с пометкой «уже было» после.
Упало на этом шаге — ничего не выложено.

**3. Позвать человека** на шаги 1 и 2. Включение видно по `cf-ray` в `curl -sI https://theocracy.tihonove.dev/healthz`.

**4. Сразу проверить сервер** — ответы те же, что до выкладки:
```
for p in /healthz /v1/me /v1/slots /v1/slots/0 /v1/auth/google /v1/auth/logout; do
  curl -s -w ' %{http_code}\n' https://theocracy.tihonove.dev$p; done
curl -s -o /dev/null -w '%{http_code}\n' -H 'Origin: https://tihonove.github.io' https://theocracy.tihonove.dev/v1/me
```
| Путь | До выкладки ✅ |
|---|---|
| `/healthz` | 200 `{"status":"ok"}` |
| `/v1/me`, `/v1/slots`, `/v1/slots/0` | 401, `unauthorized` |
| `/v1/auth/google`, `/v1/auth/logout` (GET) | 405, `method_not_allowed` |
| `/v1/me` с Origin `https://tihonove.github.io` | 401 (не 403) |

Код 301–308 или 5xx вместо этого — откат. Ещё лучше — открыть старый сайт со входом и нажать «Синхронизировать».

**5. Проверить сайт:**
```
curl -sI https://theocracy.tihonove.dev/play.html      # 200, cache-control: no-cache, no-transform; нет Set-Cookie
curl -s https://theocracy.tihonove.dev/ | grep -c beacon.min.js      # 0
cd port && CF_URL=https://theocracy.tihonove.dev/ npx playwright test -c playwright.cf106.config.ts --project 'root-*'
```
**6. Автовыкладка:** `gh variable set CLOUDFLARE_DEPLOY --body on` — дальше сайт выкладывается при каждом push в `main`.

### Откат одной командой
```
gh workflow run cloudflare.yml --ref main -f action=off
```
Снимает маршрут сайта; через минуту весь адрес снова у сервера, как сейчас. Если включена автовыкладка — ещё `gh variable delete CLOUDFLARE_DEPLOY`.
Беда не в сайте, а в самом проксировании (пересылки по кругу, 52x) — это лечит только человек: облако записи `theocracy` в DNS → DNS only.

## Потом
- **Старый адрес** (после шага 3 человека): в `pages.yml`, шаг `build:pages`, рядом с `VITE_BASE` — `VITE_MOVED_TO: https://theocracy.tihonove.dev/` и
  строка в `port/tests/cloudflare-106.test.ts`, которая это пока запрещает. Старый сайт станет сразу пересылать на новый.
- Адрес в `README.md` и в поле Website репозитория.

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
  ([Routes](https://developers.cloudflare.com/workers/configuration/routing/routes/)) 📖.
- Маршруты сервера ставит `port/cloudflare/routes.ts` до выкладки. Если их вдруг не окажется, те же пути перешлёт Worker — проверено локально
  настоящим сервером ✅.
- **`wrangler deploy` не трогает ни DNS, ни ingress**: в `wrangler.jsonc` обычный маршрут. Custom Domain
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
**Старый адрес на GitHub Pages:** оставить пересылку навсегда? По умолчанию — да, она ничего не стоит.
