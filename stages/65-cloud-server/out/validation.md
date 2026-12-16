# Валидация этапа 65-cloud-server

Дата: 2026-12-16. Коммит: `33b5f1b9` (начато на `06e2b316`; критерий 4 перечитан по `33b5f1b9`, остальное в нём не менялось).
Валидатор — свежий контекст; мутационное тестирование не проводилось (решение человека).

| # | Критерий | Вердикт | Как проверял (кратко) |
|---|---|---|---|
| 1 | Сервис | ✅ | чтение `server/src`; живой сервис на :5196 + подставной Google на :5197, клиент написан только по `api.md` — все проверки совпали; осмотр базы SQLite |
| 2 | Защита | ✅ | живьём: 429 входа/аккаунта, 413 сырым сокетом до тела, CORS свой/чужой/похожие Origin, preflight; чтение кода; поиск секретов в диффе ветки |
| 3 | Тесты | ✅ | `npm ci && npm run check` сам: 83/83, покрытие строк 99,07 %; порог 100 → exit 1; CI-задача `check` зелёная на GitHub |
| 4 | Образ и манифесты | ✅ | kustomize 5.8.3 build, `check-deploy.sh` (exit 0; с `REQUIRE_TAG=1` → exit 1), сверка с GUIDE и шаблонами, actionlint 1.7.12 чисто, `pages.yml`/`port/` без изменений; прогон `server` на GitHub по `1ef1865a` — все задачи зелёные, индекс linux/amd64+linux/arm64 |
| 5 | Регистрация | ✅ | `diff` файла с шаблоном после `sed`-подстановок — идентичны; имя свободно; `ops.md` — действия человека и проверка; живой адрес отдаёт 404 (не выкачено) — непроверено, не блокирует |
| 6 | api.md и документы | ✅ | клиент по `api.md` без чтения `server/src` — расхождений не найдено; `ops.md`, `how-to-run.md`, `assumptions.md` на месте; мутации не проводились |

**6 из 6 выполнено.**

## Критерий 1. Сервис — ✅
- Node 26, рантайм без зависимостей: импорты в `server/src/*` — только `node:http`, `node:sqlite`, `node:crypto`, `node:fs`,
  `node:path`, `node:net`(тип); в `package.json` только `devDependencies` (typescript, @types/node). `tsconfig.json`: `strict`,
  `noUncheckedIndexedAccess`; `npm run typecheck` (tsc) — чисто.
- Вход: `google.ts:139-164` — RS256, ключ по `kid` из JWKS (`JwksCache`: кэш по `max-age`, перезапрос неизвестного kid не
  чаще 60 с), подпись `crypto.verify`, `iss` ∈ {accounts.google.com, https://…}, `aud` = Client ID, `exp` (допуск 60 с),
  возвращает только `sub`. Свой токен — `randomBytes(32)` base64url (`app.ts:317`), в базу — `sha256` (`app.ts:319`).
  Проверил базу после прогона: в `tokens` колонка `hash` 32 байта; сырого токена нет, sha256 совпадает; в `users` —
  только `id, google_sub, created_at`.
- Срок год, скользящий: `expiresAt` ответа ≈ 365,0 сут; продление — `app.ts:278-282` (не чаще раза в минуту); тест
  `auth.test.ts:155`.
- Выход / «кто я» / удаление аккаунта: живьём — logout 204, повтор 401 invalid_token, второй токен жив; `DELETE /v1/me` 204,
  старый токен 401, повторный вход — `newUser: true` и пустой список (каскад `ON DELETE CASCADE`, `store.ts:57,65`).
- Слоты: 0…9 (`SAVE_SLOTS = 10` в `port/src/view/saveload/saveload.ts:31` — совпадает с `config.ts` `slotCount: 10`);
  список с `slot,size,version,label,updatedAt`; чтение (байты, ETag, X-Save-Label, 304, HEAD); запись ≤ 2 097 152 байт
  (ровно 2 МиБ — 201, +1 — 413); удаление; 412 при неверном `If-Match`/повторном `If-None-Match: *`, 428 без условия.
- Почта/имя/картинка: `verifyGoogleIdToken` читает только `iss,aud,exp,iat,nbf,sub`; лог запросов — время, метод, путь, код,
  длительность (`app.ts:522`); отказ входа пишет только причину («подпись неверна»). Проверил лог живого сервера: нет
  sub, токенов, меток, IP. Тест `security.test.ts:227` кладёт email/name/picture в токен и проверяет лог и базу.

## Критерий 2. Защита — ✅
- Частота (ведро жетонов, `ratelimit.ts`): по IP на весь `/v1` (`app.ts:453`), вход — отдельно и строже (`app.ts:289`),
  по аккаунту токена (`app.ts:277`). Живьём: вход с `RATE_LOGIN_BURST=3` → `[200,200,429,…]` (третий вход уже упёрся, т.к.
  в этом прогоне был ещё один запрос раньше), `Retry-After: 60`, `retryAfter: 60` в теле; 70 запросов `/v1/me` одним
  аккаунтом → 59×200, 11×429 (всплеск 60); `/healthz` не ограничен.
  «По токену» реализовано как «по аккаунту токена» — строже буквы критерия, записано в `assumptions.md`.
- Размер: `Content-Length` > лимита → 413 **до чтения тела** (`app.ts:200-207`, `putSlot` вызывает `declaredLength` до
  разбора условий). Живьём сырым сокетом: `Content-Length: 50000000` без тела → `413` + `Connection: close` через 16 мс.
  chunked — обрыв на лету (тест `slots.test.ts:272`). Тело входа ≤ 8 КБ. Число слотов ограничено номерами 0…9 (живьём
  `10`, `01`, `-1`, `a` → 400 bad_slot). Плюс общий потолок хранилища (507).
- CORS: `CORS_ORIGINS` по умолчанию `https://tihonove.github.io,http://localhost:*,http://127.0.0.1:*` (`config.ts`).
  Живьём: разрешённый Origin отражается, `Vary: Origin`, без `Allow-Credentials`, CORS есть и на 401; чужой и похожие
  (`https://tihonove.github.io.evil.com`, `http://localhost.evil.com`) → 403 без ACAO; preflight 204 с методами/заголовками/
  Max-Age 7200. Шаблон `:*` — якорный regexp (`app.ts:68-71`).
- Ошибки: единый JSON `{"error":{code,message}}`; 500 — общий текст, стек только в лог (`app.ts:534-535`, тест
  `security.test.ts:187`).
- Секреты: см. ниже (поиск по диффу ветки) — не найдено; ключ подписи не нужен (токены непрозрачные).

## Критерий 3. Тесты — ✅
- `cd server && npm ci && npm run check` (сам): tsc чисто; `node --test` — **83 теста, 0 провалов**; покрытие строк
  `src/` **99,07 %** (app 98,26, store 99,32, остальное 100; `main.ts` исключён — 9 строк, запускается тестом отдельным
  процессом, `account.test.ts:135`). `--test-coverage-include-all` — непокрытые файлы тоже считаются.
- Порог реально валит: тот же запуск с `--test-coverage-lines=100` → exit 1, «99.07% line coverage does not meet threshold».
  (Замечание: `--test-coverage-lines=99.5` дал exit 0 — Node, видимо, берёт целую часть; на пороге 90 это не влияет.)
- Покрыто тестами (по именам и чтению): вход верный / чужой aud / чужой iss / просрочен / битая подпись / чужой ключ /
  alg none, HS256 (`auth.test.ts:72`, `google.test.ts:50,70`), JWKS-кэш, продление и истечение, отзыв, потолок сессий,
  CRUD слотов и версии, лимиты (2 МиБ, 413 до тела, chunked, 507), частота (IP, вход, аккаунт, X-Forwarded-For), CORS,
  удаление аккаунта, перезапуск с файлом базы (`account.test.ts:80`), приватность лога и базы. База — `:memory:` или
  временный файл; ключи Google — подставные (`test/helpers.ts`).
- CI: см. критерий 4 (задача `check` в `server.yml`).

## Критерий 4. Образ и манифесты — ✅ (по файлам коммита `33b5f1b9`)
- `server/Dockerfile`: `FROM public.ecr.aws/docker/library/node:26-alpine` (не Docker Hub), в образ — только
  `package.json` и `src/` (`.dockerignore`), `USER 1000:1000`, `CMD ["node","src/main.ts"]` exec-формой, `/data` под базу.
  Локально docker нет — собрать не мог; **зато сборка прошла на GitHub**: прогон `server` 49903412706 по `1ef1865a`
  (= main с `33b5f1b9`): check ✅, manifests ✅, plan ✅, image-arch amd64 ✅ (ubuntu-24.04), image-arch arm64 ✅
  (ubuntu-24.04-arm), image ✅; в логе `imagetools inspect`: `ghcr.io/tihonove/theocracy:1ef1865a` — manifest list,
  Platform linux/amd64 и linux/arm64. Анонимно (без логина) `GET /v2/tihonove/theocracy/manifests/1ef1865a` → 200.
  Предыдущий прогон по `b214f337` падал в задаче image — это старая версия workflow (QEMU/Docker Hub).
- `.github/workflows/server.yml`: `permissions: contents: read` глобально, `packages: write` только в задачах образа;
  образ только из `main` (push/dispatch) и только после зелёных `check` и `manifests`; тег `${GITHUB_SHA::8}` —
  неизменяемый, `latest` нет; сборка образа пропускается, если в push не менялись `server/**` и workflow (чтобы
  коммит с тегом не порождал новый образ) — логика `plan` корректна по чтению. actionlint 1.7.12 — без замечаний.
  Секреты — только `GITHUB_TOKEN` через `env` и `--password-stdin`.
- `deploy/` (kustomize build 5.8.3): Service `web` 80→8080, PVC `data` (`local-path`, RWO, 5Gi), Deployment `web`
  (1 реплика, Recreate, `readinessProbe` `/healthz`, `resources` requests 50m/128Mi, limit 512Mi — в квоте), Ingress
  `web` на `theocracy.tihonove.dev` с `tls.hosts` без `secretName`. Нет `namespace:` и кластерных объектов. Совпадает
  с `templates/project/deploy/` по структуре (добавлены PVC, env, пробы, securityContext).
- `check-deploy.sh`: exit 0 с предупреждением о `PENDING`; `REQUIRE_TAG=1` → exit 1 «тег — заглушка PENDING».
- Заглушка `newTag: PENDING`: описана в `kustomization.yaml`, `ops.md` («Первая выкладка», шаг 4 — тег коммитом **до**
  PR регистрации, шаг 5 — PR). Порядок выкладки не ломает: пока проект не зарегистрирован, Flux `deploy/` не читает.
  Теперь настоящий тег существует (`1ef1865a`) — его осталось проставить.
- `pages`: `git diff main -- .github/workflows/pages.yml port/` пусто; прогоны `pages` по `b214f337` и `1ef1865a` — success.

## Критерий 5. Регистрация — ✅ (живой сервис не проверен — не выкачен)
- `out/registration/theocracy.yaml` побайтно равен `templates/app.yaml` после `sed` из GUIDE §5
  (`APP→theocracy`, `REPO_URL→https://github.com/tihonove/theocracy`, `BRANCH→main`, `PATH_IN_REPO→./deploy`): `diff` пуст.
- Имя `theocracy` свободно (`apps/`: README.md, mijn-feed, root, tg-mcp, ttm); репо `tihonove/theocracy` публичный.
- `out/ops.md`: действия человека — сделать пакет GHCR публичным, принять PR (+ проверить Authorized JS origins в Google
  Console — для клиента), пошаговый порядок, проверка «жив ли» (healthz, preflight свой/чужой, 401 без токена).
- `curl https://theocracy.tihonove.dev/healthz` → 404 `404 page not found` (ответ ingress платформы — проект не
  зарегистрирован). **Не выкачено — дымовая проверка живого адреса не проводилась** (по критерию не блокирует).
- Сам PR создаёт менеджер спринта — по критерию это допустимо.

## Критерий 6. api.md и документы — ✅
- Написал клиента (`/tmp/.../validator/client.mjs`) только по `api.md` §2–§10 и прогнал на живом сервисе: ~60 проверок
  (вход, 400/401/413 входа, /me, 401 с `WWW-Authenticate`, CRUD, 201+Location+ETag, 304, HEAD, 412 с `slot` в теле,
  428, слабый ETag, список ETag, `If-Match: *`, 400 bad_precondition/bad_label/empty_body/bad_slot, ровно 2 МиБ / +1,
  DELETE 412/204/404, 404/405+Allow, CORS, preflight, logout, изоляция аккаунтов; затем перезапуск процесса — токен и
  слоты на месте; DELETE /v1/me; частота). Всё совпало с документом.
- Есть `ops.md`, `how-to-run.md`, `assumptions.md` (с ❓ про непроверенное вживую). Мутационное тестирование не проводилось.

## Замечания, обязательные для ✅
Нет.

## Некритичные замечания
1. `api.md` §10: порт подставного Google жёстко 5193; переменная `DEV_IDP_PORT` и параметр `/token?ttl=` (удобен для
   проверки просроченного токена) описаны только в шапке `server/scripts/dev-idp.ts`. Стоит добавить строку в §10.
2. `ops.md`, шаг 4: «анонимный токен от `ghcr.io/token` — значит, пакет публичный» — признак ненадёжный; надёжнее
   анонимный `GET /v2/tihonove/theocracy/manifests/<tag>` → 200 (так проверял я).
3. `ops.md`/`deploy/kustomization.yaml`: образ `1ef1865a` уже собран и анонимно доступен — шаги 2–4 «Первой выкладки»
   можно продолжать (проставить тег, `REQUIRE_TAG=1 check-deploy.sh`, PR).
4. Порог покрытия Node, похоже, берёт целую часть (`--test-coverage-lines=99.5` при 99,07 % дал exit 0); на пороге 90
   не влияет.
5. «Частота по токену» реализована как «по аккаунту» (строже); записано в `assumptions.md`.
6. Таймаут запроса 120 с — 2 МБ на очень медленной сети не успеют (в `assumptions.md` отмечено).

**Итог: 6 из 6 выполнено.**
