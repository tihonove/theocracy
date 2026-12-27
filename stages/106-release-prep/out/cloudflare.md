# Переезд сайта на Cloudflare — план и действия человека

Сейчас: https://tihonove.github.io/theocracy/ (GitHub Pages, `pages.yml`). Предлагаю: **https://prophecy.tihonove.dev/** на Cloudflare.
В репозитории всё подготовлено и **выключено**. Документация Cloudflare, Google и GitHub прочитана в сети 2026-12-27 — ссылки у утверждений.
Метки: ✅ проверено, 📖 по документации, ❓ не проверено.

## Что сделать человеку (≈ 15 минут)
0. **Решить адрес.** По умолчанию `prophecy.tihonove.dev`. Менять потом дорого: сохранения игроков привязаны к адресу (см. ниже).
   Другой адрес — скажите до шага 5, агент поправит его в `port/wrangler.jsonc` и `port/package.json`.
1. **Войти в Cloudflare** — https://dash.cloudflare.com, в тот аккаунт, где уже лежит домен `tihonove.dev` (его серверы имён — Cloudflare ✅).
   Новый аккаунт и платный тариф не нужны.
2. **Скопировать Account ID**: Workers & Pages → блок Account Details → Account ID
   ([где найти](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)).
3. **Создать токен**: https://dash.cloudflare.com/?to=/:account/api-tokens → Create Token → в Permission policies, список Custom →
   **Edit Cloudflare Workers** ([шаги](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)). Имя —
   `theocracy github actions`; аккаунт — только свой; зона — только `tihonove.dev`; срок — 1 год. Скопировать сразу: показывают один раз.
4. **Положить в GitHub**: https://github.com/tihonove/theocracy/settings/secrets/actions → New repository secret, дважды:
   | Имя | Значение |
   |---|---|
   | `CLOUDFLARE_API_TOKEN` | токен из шага 3 |
   | `CLOUDFLARE_ACCOUNT_ID` | Account ID из шага 2 |
5. **Google**: https://console.cloud.google.com/auth/clients → клиент `936100227183-…` → Authorized JavaScript origins → Add URI →
   `https://prophecy.tihonove.dev` (без пути и без «/» в конце) → Save. Старые адреса **не удалять**.
6. **Google, раз уж там**: https://console.cloud.google.com/auth/audience — посмотреть Publishing status и сказать нам, что там
   (зачем — `release-checklist.md`, п. 4).
7. **Сказать «готово»** менеджеру спринта. Дальше — агент (раздел «День переезда»).
8. После выкладки — **войти своим аккаунтом Google** на новом адресе и проверить, что слоты пришли: живой вход автотесты не проверяют.

Токен в чат не присылать и в файлы не класть — только в секреты GitHub.

## День переезда (агент, после шага 7)
1. Сервер облака: в `deploy/deployment.yaml` дописать `https://prophecy.tihonove.dev` в `CORS_ORIGINS` → коммит в `main` → Flux применит
   сам. Образ пересобирать не нужно; сервис перезапустится, на несколько секунд недоступен. Проверка — `curl` из «Сервер облака».
2. Первая выкладка: `gh workflow run cloudflare.yml --ref main` (или Actions → cloudflare → Run workflow). Создаёт Worker
   `theocracy-web`, запись DNS и сертификат для домена ([Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)).
3. Проверка живого сайта: `cd port && CF_URL=https://prophecy.tihonove.dev/ npx playwright test -c playwright.cf106.config.ts --project 'root-*'`;
   `curl -I` — заголовки как в таблице ниже, `Set-Cookie` нет, в HTML нет `beacon.min.js`. Шаг 8 человека.
4. Автовыкладка: `gh variable set CLOUDFLARE_DEPLOY --body on` — с этого момента push в `main` выкладывает оба сайта.
5. Старый адрес: в `.github/workflows/pages.yml`, шаг `build:pages`, рядом с `VITE_BASE` — `VITE_MOVED_TO: https://prophecy.tihonove.dev/`
   (и строка в `port/tests/cloudflare-106.test.ts`, которая сейчас этого не допускает). Именно последним: сначала новый сайт проверен.
6. Ссылки: `README.md` («Как поиграть в браузере»), `sprints/sprint-N.md`, поле Website репозитория на GitHub.

## Способ: Workers со статикой, выкладка из GitHub Actions
- **Workers, а не Pages.** Документация Pages сама отправляет новые статические сайты на Workers: «For new static sites and full-stack
  applications, start with Cloudflare Workers» ([Pages](https://developers.cloudflare.com/pages/)) 📖. Цена та же: запросы к статике
  бесплатны и без ограничения ([биллинг](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)) 📖.
- **И по делу:** по умолчанию Cloudflare пересылает `play.html` на `/play`
  ([Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/),
  [Workers](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/)) 📖. У Workers это
  отключается (`html_handling: "none"`), и адреса остаются как сейчас ✅.
- **GitHub Actions, а не привязка репозитория.** Наша проверка `check:ci` стоит перед выкладкой, как у Pages; Cloudflare не получает
  доступа к репозиторию; рядом с `pages.yml` всё видно в одном месте.
- wrangler зафиксирован: 4.177.0, через `cloudflare/wrangler-action@v4`. Cloudflare с недавних пор советует для новых проектов свою
  новую программу `cf`; в официальном примере для Actions — wrangler, поэтому взят он.

## Пределы против нашей сборки
Сборка `npm run build:cloudflare`, 2026-12-27 ✅:
| | У нас | Бесплатный тариф 📖 |
|---|---|---|
| Файлов | 17 | [20 000](https://developers.cloudflare.com/workers/platform/limits/#static-assets) |
| Самый большой файл | 1,2 МБ (`assets/native-*.js`) | 25 МиБ |
| Вся сборка | 2,3 МБ | отдельного предела в таблице нет |
| Запросы к статике | — | [без ограничения, бесплатно](https://developers.cloudflare.com/workers/platform/pricing/) |
| Правил `_headers` / `_redirects` | 3 / 1 | 100 / 2100 |

Файлы игры сайт не раздаёт, поэтому пределы не жмут. Для сравнения: у GitHub Pages мягкий предел
[100 ГБ трафика в месяц](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) — это примерно 40 тысяч
полных загрузок сборки. Особенность Workers: на запрос куска файла (`Range`) статика отвечает файлом целиком 📖; нам не мешает — видео на
сайте нет, ролики играют из хранилища браузера.

## Смена адреса и сохранения игроков
**Браузер хранит данные отдельно для каждого адреса.** Сохранения, копия игры, музыка, ролики и настройки со старого адреса на новом не
видны, и автоматически их не перенести.

**Решено — как игрок переносит партии:**
- **С облаком** — войти через Google на новом адресе, слоты придут сами.
- **Без облака** — на старом адресе «Скачать все сохранения (.zip)», на новом: лаунчер → «Сохранения» → «Положить свой .tsg или .zip».
  Скачивание архива было, **приём архива добавлен этим этапом**: занятые слоты не затираются, повтор ничего не удваивает.
- **Копию игры надо принести ещё раз** (образ, папка, zip); ролики перекодируются заново. Обойти это не стали: перекладывать сотни
  мегабайт между двумя сайтами сложнее и ненадёжнее, чем выбрать файл второй раз.

**Решено — что показывает старый адрес** (`VITE_MOVED_TO`, сейчас выключено; `port/src/app/moved.ts`, `moved-page.ts`):
- нет ни сохранений, ни копии игры → сразу новый адрес, та же страница с теми же параметрами;
- что-то есть или хранилище не прочиталось → старый сайт работает как прежде, сверху плашка: что произошло, «Скачать все сохранения
  (.zip)», «Открыть новый адрес». Ничего не удаляется.

## Перенаправление со старого адреса
Настроить ответ 301 на GitHub Pages нельзя: сайт отдаёт только файлы. Свой домен в настройках Pages дал бы пересылку, но всех сразу — и
игроки потеряли бы доступ к сохранениям на `github.io`, поэтому **не используем**.
**Решено:** пересылает скрипт плашки, только тех, у кого данных нет, — с дня переезда. Безусловной пересылки (`meta refresh`) не ставим
вовсе: старый сайт ничего не стоит, а игрок может вернуться и через год. Пересмотреть можно через 6 месяцев.

## Вход Google
- Нужен новый адрес в Authorized JavaScript origins — шаг 5 человека. Без него Google отвечает
  [`origin_mismatch`](https://support.google.com/cloud/answer/15549257) 📖. Redirect URI не нужны. Изменения доходят через несколько минут.
- Клиент (Client ID) тот же, поэтому аккаунт в облаке тот же и слоты общие для обоих адресов.
- Код менять не нужно ✅: Client ID и адрес сервера от адреса сайта не зависят.

## Сервер облачных сохранений
- Адрес прежний — `https://theocracy.tihonove.dev`, на платформе человека (k3s, Flux следит за `deploy/` в `main`). Поэтому сам сайт это
  имя занять не может.
- Пускает только `https://tihonove.github.io` и localhost (`CORS_ORIGINS`). Нужно **добавить** новый адрес, старый оставить. Заранее не
  сделано: коммит в `deploy/` — это сразу выкладка на живой сервер.
- `.github/workflows/server.yml` собирает образ только при правке `server/`; правка `deploy/` образ не трогает.
- Проверка: `curl -si -X OPTIONS https://theocracy.tihonove.dev/v1/me -H 'Origin: https://prophecy.tihonove.dev' -H
  'Access-Control-Request-Method: GET'` → в ответе `Access-Control-Allow-Origin: https://prophecy.tihonove.dev`.

## privacy.html
Сборка для Cloudflare сама подставляет новый адрес и хостинг Cloudflare вместо GitHub Pages (en и ru), старый сайт сохраняет прежний
текст ✅ (`port/src/platform/node/site-plugin.ts`; изменится исходный текст так, что подставить некуда, — сборка упадёт, а не промолчит).
Страница обещает, что аналитики и cookie нет. Чтобы это осталось правдой:
- **Web Analytics** Cloudflare может вставлять свой скрипт в страницы сам. Заголовок `no-transform` этому мешает
  ([документация](https://developers.cloudflare.com/web-analytics/get-started/) говорит о `public, no-transform` 📖; у нас
  `no-cache, no-transform` ❓) — проверяется в день переезда, шаг 3. В панели Web Analytics для этого адреса не включать.
- **Bot Fight Mode** ставит cookie [`__cf_bm`](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/cloudflare-cookies/)
  📖 — для зоны не включать; если уже включён ❓, выключить или дописать в политику.

## Ссылки
- **Лаунчер и страница игры** своих ссылок на `github.io` не содержат: всё относительное, внешняя ссылка — репозиторий ✅. Менять нечего.
- **README** — одна строка, в день переезда. Раньше нельзя: адрес ещё не работает.

## Заголовки и кэш
`port/cloudflare/_headers` и `_redirects`; попадают только в сборку для Cloudflare. Проверено `wrangler dev` ✅:
| Что | `Cache-Control` | Почему |
|---|---|---|
| `/`, `*.html` | `no-cache, no-transform` | выкладка видна сразу; Cloudflare не правит страницу |
| `assets/*`, `*.json` | `public, max-age=0, must-revalidate` + ETag — по умолчанию у Cloudflare | повторный заход — короткие ответы «не изменилось» |

- **`immutable` для `assets/` не ставим**, хотя имена с хешем. Правило ложится и на ответ 404 ✅, а во время выкладки новая страница
  несколько секунд может попадать на старую версию, где нового файла нет
  ([version skew](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/) 📖). Браузер запомнил бы 404 на год, и
  у игрока сайт сломался бы.
- **COOP/COEP не нужны**: `SharedArrayBuffer` порт не использует, ролики перекодирует обычный Worker через WebCodecs ✅. Строгий COOP к тому же
  [мешает окну входа Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) 📖.
- Service worker нет ✅ — старой версии сайта «застрять» негде.
- Корень `/` отдаёт `index.html` правилом в `_redirects`: при `html_handling: "none"` сам он не находится 📖.

## Домен
| Вариант | За | Против |
|---|---|---|
| **`prophecy.tihonove.dev`** (по умолчанию) | домен уже есть и уже на Cloudflare; бесплатно; владельца домена можно подтвердить в Google | в адресе нет слова Theocracy |
| `theocracy-web.<имя>.workers.dev` | работает без домена | Cloudflare [не советует](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) его для постоянного сайта; домен чужой |
| отдельный домен | запоминается, не связан с человеком | платно; и чужая торговая марка в имени — лишний риск |

`*.tihonove.dev` сейчас целиком ведёт на платформу человека; запись для `prophecy` точнее и должна победить ❓ (проверится первой
выкладкой). Имя среди проектов платформы свободно ✅. Имя адреса попадёт в публичные журналы сертификатов 📖.
Адрес `workers.dev` выключен в настройках, чтобы игроки не завели партии в двух местах.

## Откат
- **Плохая выкладка на новом адресе:** панель → Workers & Pages → `theocracy-web` → Deployments → прежняя версия → Rollback
  ([хранятся 100 последних](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/) 📖); или
  `git revert` и push.
- **Остановить выкладку:** `gh variable delete CLOUDFLARE_DEPLOY`. Сайт останется как был.
- **Вернуться на GitHub Pages:** убрать `VITE_MOVED_TO` из `pages.yml` и запушить — плашка и пересылка исчезнут, старый сайт всё это время
  собирался из того же кода. Новый адрес не гасить, пока игроки не заберут оттуда сохранения тем же архивом.
- **Отозвать доступ:** удалить токен в Cloudflare и секреты в GitHub.

## Что уже лежит в репозитории
| Файл | Что делает | Почему безопасно |
|---|---|---|
| `.github/workflows/cloudflare.yml` | проверка → сборка → `wrangler deploy` | без переменной `CLOUDFLARE_DEPLOY=on` push даёт пропущенную задачу; ручной запуск без секретов — сборка и предупреждение, без выкладки |
| `port/wrangler.jsonc` | имя, каталог, домен | сам ничего не выкладывает |
| `port/cloudflare/_headers`, `_redirects` | заголовки, корень | в сборку Pages не попадают |
| `npm run build:cloudflare` | сборка в корень домена → `port/dist-cloudflare/` | отдельная команда и каталог |
| `VITE_MOVED_TO` | плашка старого адреса | без переменной кода плашки в сборке нет |
| `port/tests/cloudflare-106.test.ts` | сторож всего этого, в `check:ci` | `pages.yml` этап не менял |

## Локальная проверка без аккаунта
`wrangler dev` поднимает сайт тем же движком, с теми же `_headers` и `_redirects`; вход в Cloudflare не просит ✅
([документация](https://developers.cloudflare.com/workers/local-development/)). Команды — `how-to-run.md`, раздел «Cloudflare».

## Вопросы человеку
1. **Адрес сайта.** По умолчанию — `prophecy.tihonove.dev`.
2. **Оставлять ли выкладку GitHub Pages после переезда.** По умолчанию — да, бессрочно, с плашкой: там лежат сохранения игроков.
