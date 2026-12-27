# Переезд сайта на https://theocracy.tihonove.dev

Сайт и сервер облачных сохранений — **на одном адресе**: страницы отдаёт Cloudflare, пути сервера (`/v1/*`, `/healthz`) идут мимо сайта на
прежний сервер. Сервер никуда не переезжает. Push в `main` сам ничего не выкладывает.
Документация прочитана в сети 2026-12-27, ссылки у утверждений. Метки: ✅ проверено, 📖 по документации, ❓ не проверено.

## Что сделать человеку
Сделано: Account ID, токен и оба секрета GitHub ✅.

> **Осталось главное: домен через Cloudflare пока не идёт.** Cloudflare держит только DNS. `theocracy.tihonove.dev` ведёт прямо на ваш сервер
> (204.168.129.65), сертификат — Let's Encrypt `*.tihonove.dev`, заголовков `server: cloudflare` и `cf-ray` нет ✅ (2026-12-27, 17:40 UTC).
> Пока это так, выложенный сайт никто не увидит. Включают его шаги 1 и 2 — **после** того, как менеджер спринта скажет «выложено».

1. **Режим шифрования.** https://dash.cloudflare.com → `tihonove.dev` → SSL/TLS → Overview → **Full (strict)**. Обязательно до шага 2: в режиме
   Flexible сервер уйдёт в бесконечную пересылку, и облако перестанет работать.
2. **Запись DNS — это и есть включение сайта.** `tihonove.dev` → DNS → Records → Add record: Type `A`, Name `theocracy`, IPv4 `204.168.129.65`,
   Proxy status **Proxied** (оранжевое облако). Запись `theocracy` уже есть — только включить облако. Запись `*` не трогать.
   Проверка минут через пять: `/` — лаунчер игры, `/healthz` — `{"status":"ok"}`. Не так — выключить облако (DNS only) и написать нам.
3. **Перенести сохранения:** на старом сайте «Скачать все сохранения (.zip)», на новом — «Сохранения» → «Положить свой .tsg или .zip». Копию
   игры выбрать заново.

**Отложено — вход Google на новом адресе.** До этого шага игра и сохранения в браузере работают, облако — только на старом сайте.
https://console.cloud.google.com/auth/clients → клиент `936100227183-…` → Authorized JavaScript origins → Add URI →
`https://theocracy.tihonove.dev` (без «/» в конце) → Save, старый адрес не удалять. Потом сказать нам: нужна ещё строка на сервере (ниже).

## Первая выкладка: точный порядок и проверка (менеджер спринта)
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
- **Вход Google** (после шага человека): в `deploy/deployment.yaml` в начало `CORS_ORIGINS` дописать `https://theocracy.tihonove.dev,`. Адрес один, но
  сервер сам отвергает незнакомый `Origin`, даже свой: сейчас 403 ✅. Коммит в `main` — живая выкладка, облако недоступно несколько секунд.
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
- **Прав токена хватает** 📖: в шаблоне Edit Cloudflare Workers есть
  [Workers Routes Write и Workers Scripts Write](https://developers.cloudflare.com/fundamentals/api/reference/template/), их принимают и маршруты, и
  [список зон](https://developers.cloudflare.com/api/resources/zones/methods/list/). Нужно, чтобы в токене была выбрана зона `tihonove.dev`.

## Что это меняет
- **Клиент игры** — ничего. Адрес облака `https://theocracy.tihonove.dev` совпал с адресом сайта, для браузера это уже «свой» сервер. Для
  старого сайта адрес тот же.
- **Частота запросов — слабое место.** Сервер ограничивает по IP: 5 входов в минуту. За Cloudflare он, скорее всего, увидит IP
  Cloudflare вместо игрока ❓, и предел станет общим для многих. Пока игроков нет — терпимо; исправить до раздачи
  (`release-checklist.md`, п. 5).
- **Сертификаты.** Для посетителей — Cloudflare, он покрывает `*.tihonove.dev` ([Universal SSL](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/)) 📖.
  Отдельной обработки `/.well-known/acme-challenge/` не нужно.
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
