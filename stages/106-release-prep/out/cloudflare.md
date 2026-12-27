# Переезд сайта на https://theocracy.tihonove.dev

Сайт и сервер облачных сохранений — **на одном адресе**: страницы отдаёт Cloudflare, пути сервера (`/v1/*`, `/healthz`) уходят на
прежний сервер. Сервер никуда не переезжает. В репозитории всё готово и **выключено**.
Документация прочитана в сети 2026-12-27, ссылки у утверждений. Метки: ✅ проверено, 📖 по документации, ❓ не проверено.

## Что сделать человеку (≈ 15 минут)
> **Важно: домен через Cloudflare пока не идёт.** Cloudflare держит только DNS. Адрес `theocracy.tihonove.dev` ведёт прямо на ваш
> сервер (204.168.129.65), сертификат — Let's Encrypt `*.tihonove.dev`, заголовков `server: cloudflare` и `cf-ray` нет ✅. Включают это шаги 1 и 2.

1. **Режим шифрования.** https://dash.cloudflare.com → `tihonove.dev` → SSL/TLS → Overview → **Full (strict)**. Сделать до шага 2: в режиме
   Flexible сервер уйдёт в бесконечную пересылку. Остальных ваших сайтов это не коснётся, пока они идут мимо Cloudflare.
2. **Запись DNS.** `tihonove.dev` → DNS → Records → Add record: Type `A`, Name `theocracy`, IPv4 `204.168.129.65`, Proxy status **Proxied**
   (оранжевое облако). Если запись `theocracy` уже есть — только включить облако. Запись `*` не трогать.
   Проверка минут через пять: https://theocracy.tihonove.dev/healthz показывает `{"status":"ok"}`.
3. **Account ID**: Workers & Pages → Account Details → скопировать
   ([где найти](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)).
4. **Токен**: https://dash.cloudflare.com/?to=/:account/api-tokens → Create Token → шаблон **Edit Cloudflare Workers**; добавить к нему право
   Zone → Zone → Read; аккаунт — свой, зона — только `tihonove.dev`. Токен показывают один раз.
5. **Секреты GitHub**: https://github.com/tihonove/theocracy/settings/secrets/actions → New repository secret, дважды:
   `CLOUDFLARE_API_TOKEN` — токен, `CLOUDFLARE_ACCOUNT_ID` — Account ID. В чат токен не присылать.
6. **Google**: https://console.cloud.google.com/auth/clients → клиент `936100227183-…` → Authorized JavaScript origins → Add URI →
   `https://theocracy.tihonove.dev` (без «/» в конце) → Save. Старый адрес не удалять. Если новый там уже есть — ничего не делать.
7. **Сказать «готово».** Дальше агент выложит сайт и позовёт проверить.
8. **После выкладки:** открыть новый адрес, войти через Google, проверить слоты. На старом сайте — «Скачать все сохранения (.zip)», на новом —
   «Сохранения» → «Положить свой .tsg или .zip». Копию игры выбрать заново. Сказать «перенёс» — после этого старый адрес начнёт пересылать.

## День переезда (агент)
**После «готово»:**
1. Проверить шаги 1 и 2: `curl -sI https://theocracy.tihonove.dev/healthz` — есть `server: cloudflare` и `cf-ray`, код 200.
2. В `deploy/deployment.yaml` дописать адрес сайта: `CORS_ORIGINS` = `https://theocracy.tihonove.dev,https://tihonove.github.io,http://localhost:*,http://127.0.0.1:*`.
   Коммит в `main`; Flux применит сам, облако недоступно несколько секунд. Проверка:
   `curl -s -o /dev/null -w '%{http_code}' -H 'Origin: https://theocracy.tihonove.dev' https://theocracy.tihonove.dev/v1/me` → 401 (сейчас 403 ✅).
3. Выложить: `gh workflow run cloudflare.yml --ref main`.
4. Проверить: `cd port && CF_URL=https://theocracy.tihonove.dev/ npx playwright test -c playwright.cf106.config.ts --project 'root-*'`;
   `/healthz` и `/v1/me` отвечает сервер; старый сайт входит в облако; в HTML нет `beacon.min.js`, в ответах нет `Set-Cookie`.
5. `gh variable set CLOUDFLARE_DEPLOY --body on` — дальше сайт выкладывается сам при push в `main`. Позвать человека на шаг 8.

**После «перенёс»:**
6. Старый адрес: в `.github/workflows/pages.yml`, шаг `build:pages`, рядом с `VITE_BASE` — `VITE_MOVED_TO: https://theocracy.tihonove.dev/`
   (и строка в `port/tests/cloudflare-106.test.ts`, которая это пока запрещает).
7. Адрес сайта в `README.md` и в поле Website репозитория.

## Как разведены пути
| Путь | Кто отвечает |
|---|---|
| `/`, `play.html`, `privacy.html`, `assets/*`, `*.json` | Cloudflare, файлы сборки |
| `/v1/*`, `/healthz` | прежний сервер |
| всё остальное | прежний сервер; он отвечает 404 |

Пути не пересекаются — за этим следит тест. Локально разводка проверена настоящим сервером: вход, слот с одного браузера на другой.

**Решено: Worker на маршруте `theocracy.tihonove.dev/*` сам пересылает пути сервера** — одна строка кода, `port/cloudflare/worker.ts`.
`fetch()` из Worker на маршруте уходит на сервер из записи DNS ([Routes](https://developers.cloudflare.com/workers/configuration/routing/routes/)) 📖.
- **Почему не отдельный маршрут `/v1/*` без Worker:** так можно, более точный маршрут побеждает 📖. Но wrangler такие маршруты не создаёт —
  их пришлось бы заводить руками в панели, и локально это не проверить.
- **Почему не Custom Domain:** он забирает запись DNS себе ([документация](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)) 📖,
  и до сервера стало бы не добраться.
- **Цена:** файлы сайта бесплатны и без ограничения, запросы облака считаются — [100 000 в день](https://developers.cloudflare.com/workers/platform/pricing/)
  бесплатно 📖.

## Что это меняет
- **Клиент игры** — ничего. Адрес облака `https://theocracy.tihonove.dev` совпал с адресом сайта, для браузера это уже «свой» сервер. Для
  старого сайта адрес тот же.
- **CORS.** Браузеру он на новом сайте не нужен, но сервер сам отвергает незнакомый `Origin`, даже свой ✅. Отсюда шаг 2 агента.
- **Частота запросов — слабое место.** Сервер ограничивает по IP: 5 входов в минуту. После шага 2 человека он, скорее всего, увидит IP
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

## Откат
- **Плохая выкладка:** панель → Workers & Pages → `theocracy-web` → Deployments → прежняя версия → Rollback.
- **Убрать сайт с адреса:** там же, Settings → Domains & Routes → удалить маршрут. Адрес снова целиком у сервера, облако работает.
  И `gh variable delete CLOUDFLARE_DEPLOY`, иначе следующий push вернёт маршрут.
- **Убрать Cloudflare совсем:** в DNS переключить запись `theocracy` на DNS only.
- **Старый адрес:** убрать `VITE_MOVED_TO` из `pages.yml` — старый сайт снова работает, данные в браузере целы.

## Почему оно выключено
`cloudflare.yml` на push выкладывает только при переменной `CLOUDFLARE_DEPLOY=on`, а без секретов — никогда; пропуск не красный. `pages.yml` и
`deploy/` не менялись. Сторож — `port/tests/cloudflare-106.test.ts`. Локальный запуск — `how-to-run.md`, «Cloudflare».

## Вопрос человеку
**Старый адрес на GitHub Pages:** оставить пересылку навсегда? По умолчанию — да, она ничего не стоит.
