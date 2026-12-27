# API облачных сохранений Theocracy (v1)

> **Резервных копий базы на платформе нет.** Облако — это *копия* сохранений, а не единственное место.
> Главное хранилище — локальное в браузере (IndexedDB порта). Клиент никогда не удаляет локальное сохранение
> только потому, что его нет в облаке, и не считает облако источником правды при сбое сервера.

Контракт для этапа 67 (клиент в порте). Писать клиента можно без чтения `server/`.
Числа ниже — значения по умолчанию (`server/src/config.ts`); актуальные лимиты сервер отдаёт в `GET /v1/slots` и `GET /v1/me`.

## Содержание
1. [Адреса](#1-адреса) · 2. [Вход и токен](#2-вход-и-токен) · 3. [Общие правила](#3-общие-правила) ·
4. [Методы](#4-методы) · 5. [Ошибки](#5-ошибки) · 6. [Лимиты и частота](#6-лимиты-и-частота) · 7. [CORS](#7-cors) ·
8. [Версии и синхронизация слота](#8-версии-и-синхронизация-слота) · 9. [Примеры](#9-примеры) · 10. [Локальная разработка](#10-локальная-разработка)

## 1. Адреса
| Где | Базовый адрес |
|---|---|
| Бой | `https://theocracy.tihonove.dev` |
| Локально | `http://localhost:5192` (см. §10) |

Все методы API — под префиксом `/v1`. Проверка здоровья — `GET /healthz` (без префикса).

## 2. Вход и токен
1. Клиент получает **Google ID-токен** через Google Identity Services (GIS) с Client ID
   `936100227183-g33j548j8s2ler5pv3m0fcarfuch5hmm.apps.googleusercontent.com` (не секрет):
   ```html
   <script src="https://accounts.google.com/gsi/client" async></script>
   ```
   ```js
   google.accounts.id.initialize({
     client_id: '936100227183-g33j548j8s2ler5pv3m0fcarfuch5hmm.apps.googleusercontent.com',
     callback: (resp) => signIn(resp.credential), // resp.credential — ID-токен (JWT)
   });
   google.accounts.id.renderButton(buttonElement, { type: 'standard' });
   ```
   Нужен именно **ID-токен** (`credential`), не access token OAuth. Сервер проверяет подпись по ключам Google,
   `aud` = этот Client ID, `iss` ∈ {`accounts.google.com`, `https://accounts.google.com`}, срок `exp` (допуск часов 60 с).
   ID-токен Google живёт ~1 час — его меняют на свой токен сразу.
2. `POST /v1/auth/google` с `{"credential": "<ID-токен>"}` → **токен сервера** (43 знака base64url).
3. Дальше каждый запрос: `Authorization: Bearer <токен сервера>`. Cookie не используются.

**Долгий вход держит токен сервера, а не Google.** Токен живёт **365 дней** и продлевается до «сейчас + 365 дней» при
каждом успешном запросе (скользящий срок; в базу продление пишется не чаще раза в минуту). Клиент хранит токен локально
(например, в IndexedDB или `localStorage`) и не просит войти снова, пока сервер не ответил `401`.
Повторный вход нужен только после выхода, отзыва, удаления аккаунта, вытеснения (§6) или года без обращений.

Что хранит сервер: идентификатор аккаунта Google (`sub`), хэш SHA-256 токена сервера и сами сохранения. Почту, имя,
картинку из ID-токена сервер не читает, не хранит и не пишет в лог. Наружу отдаётся **свой** идентификатор
пользователя (`user.id`, 16 знаков base64url), а не `sub` Google.

## 3. Общие правила
- Ответы с телом — JSON (`Content-Type: application/json; charset=utf-8`), кроме чтения слота (сырые байты).
- Времена — строки ISO 8601 в UTC (`2026-12-16T20:51:15.640Z`).
- Все ответы несут `Cache-Control: no-store`.
- Номер слота — целое **0…9** (как `save/save00.tsg` … `save/save09.tsg` в игре; `SAVE_SLOTS = 10`). Пустой слот — нет записи.
- Тело сохранения — **сырые байты** файла `.tsg` (`Content-Type: application/octet-stream`); сервер содержимое не разбирает.
- **Метка** слота (имя позиции, которое видит игрок) — заголовок `X-Save-Label`, значение — `encodeURIComponent(метка)`
  (percent-encoded UTF-8; без кодирования браузер не даст поставить не-ASCII в заголовок). В JSON-ответах метка — обычная
  строка (раскодированная) или `null`. Метка принадлежит версии: запись без `X-Save-Label` оставляет слот без метки.
- **Версия** слота — непрозрачная строка (12 знаков `[A-Za-z0-9_-]`), новая при каждой записи; в заголовках — как ETag
  в кавычках: `ETag: "AzifraIRNjVb"`. Сравнивать только на равенство.

## 4. Методы
Обозначения: 🔒 — нужен `Authorization: Bearer <токен>`. Ошибки любого метода могут включать общие из §5
(`401`, `403 origin_not_allowed`, `429`, `500`).

### `GET /healthz`
Без авторизации, без ограничения частоты, без проверки Origin. `200 {"status":"ok"}`; база недоступна — `503 unavailable`.

### `POST /v1/auth/google` — вход
- Тело (JSON, ≤ 8 КБ): `{"credential": "<Google ID-токен>"}`.
- `200`:
  ```json
  {"token":"NoWJuxZ9i_rO4_H4jwkAuNh81JZKtpXAMcfxxR2SQpA","tokenType":"Bearer",
   "expiresAt":"2027-12-16T20:51:15.524Z",
   "user":{"id":"NEfzV4KVUIAKOjkQ","createdAt":"2026-12-16T20:51:15.524Z"},"newUser":true}
  ```
  `newUser: true` — аккаунт создан этим входом. Каждый вход выдаёт **новый** токен (старые токены того же аккаунта
  продолжают жить, см. потолок сессий в §6).
- Ошибки: `400 bad_request` (не JSON, нет/пустое/длиннее 4096 знаков поле `credential`), `413 payload_too_large`,
  `401 invalid_google_token` (подпись, `aud`, `iss`, срок, формат — причина наружу не раскрывается),
  `503 google_unavailable` + `Retry-After: 30` (не удалось получить ключи Google), `429 rate_limited` (вход — строже, §6).

### `POST /v1/auth/logout` 🔒 — выход
Отзывает **текущий** токен (другие устройства остаются в системе). `204` без тела. Повторно тем же токеном — `401 invalid_token`.

### `GET /v1/me` 🔒 — кто я
`200`:
```json
{"user":{"id":"NEfzV4KVUIAKOjkQ","createdAt":"2026-12-16T20:51:15.524Z"},
 "session":{"createdAt":"2026-12-16T20:51:15.524Z","expiresAt":"2027-12-16T20:51:15.524Z"},
 "usage":{"slots":0,"bytes":0},
 "limits":{"slotCount":10,"maxSlotBytes":2097152,"maxLabelBytes":256}}
```
Удобен как «проверка токена» при старте клиента (и продлевает его).

### `DELETE /v1/me` 🔒 — удалить аккаунт
Удаляет аккаунт, **все** его токены (на всех устройствах) и **все** слоты. Необратимо; подтверждение — забота клиента.
`204`. После этого любой старый токен — `401`. Повторный вход тем же Google создаёт новый пустой аккаунт с новым `user.id`.

### `GET /v1/slots` 🔒 — список слотов
`200` — только непустые слоты, по возрастанию номера:
```json
{"slots":[{"slot":0,"size":1000,"version":"AzifraIRNjVb","label":"Миссия 3","updatedAt":"2026-12-16T20:51:15.640Z"}],
 "limits":{"slotCount":10,"maxSlotBytes":2097152,"maxLabelBytes":256}}
```

### `GET /v1/slots/{n}` 🔒 — прочитать слот (`HEAD` — то же без тела)
- Необязательно: `If-None-Match: "<версия>"` — если версия совпала, `304` без тела.
- `200`, тело — байты сохранения. Заголовки:
  | Заголовок | Значение |
  |---|---|
  | `Content-Type` | `application/octet-stream` |
  | `ETag` | `"<версия>"` |
  | `X-Save-Label` | метка, percent-encoded (заголовка нет, если метки нет) |
  | `X-Save-Updated-At` | время записи, ISO 8601 |
  | `Last-Modified` | то же, формат HTTP (точность — секунда) |
- Ошибки: `400 bad_slot` (номер не 0…9; `01`, `-1`, `10` — тоже), `404 slot_not_found` (слот пуст).

### `PUT /v1/slots/{n}` 🔒 — записать слот
- Тело: байты сохранения, **1 … 2 097 152 байт** (2 МБ). `Content-Type: application/octet-stream` (не проверяется).
- **Условие обязательно** — ровно одно из:
  | Заголовок | Смысл | Если не выполнено |
  |---|---|---|
  | `If-Match: "<версия>"` | перезаписать, только если в облаке всё ещё эта версия (можно список: `"a", "b"`) | `412` |
  | `If-None-Match: *` | только создать: слот должен быть пуст | `412` |
  | `If-Match: *` | **принудительно**: записать в любом случае (создать или перезаписать) | — |

  Внимание: `If-Match: *` здесь — «записать в любом случае», в отличие от RFC 9110 (там — «только если существует»).
  Слабые ETag (`W/"…"`) не совпадают ни с чем.
- Необязательно: `X-Save-Label: <encodeURIComponent(метка)>` — до 256 байт UTF-8 после раскодирования, без управляющих символов.
- `201` (слот создан, есть `Location: /v1/slots/{n}`) или `200` (перезаписан). Тело — метаданные новой версии, `ETag` — новая версия:
  ```json
  {"slot":0,"size":1000,"version":"AzifraIRNjVb","label":"Миссия 3","updatedAt":"2026-12-16T20:51:15.640Z"}
  ```
- Ошибки:
  | Код | `error.code` | Когда |
  |---|---|---|
  | 400 | `bad_slot` | номер не 0…9 |
  | 400 | `bad_precondition` | кривой `If-Match`/`If-None-Match`; оба сразу; `If-None-Match` не `*` |
  | 400 | `bad_label` | метка не percent-encoded UTF-8, длиннее предела или с управляющими символами |
  | 400 | `empty_body` | тело пустое |
  | 400 | `bad_request` | кривой `Content-Length` |
  | 412 | `version_mismatch` | условие не выполнено; в теле — текущие метаданные слота: `{"error":{…},"slot":{…}}` или `"slot":null`, если слот пуст |
  | 413 | `payload_too_large` | тело > 2 МБ. При `Content-Length` > лимита — отказ **до чтения тела**; при `Transfer-Encoding: chunked` — обрыв на лету. Соединение закрывается |
  | 428 | `precondition_required` | нет ни `If-Match`, ни `If-None-Match` |
  | 507 | `storage_full` | общий потолок хранилища сервера исчерпан (§6) — не ошибка клиента; локальное сохранение остаётся |

  Порядок проверок: авторизация → номер → размер по `Content-Length` → условие → метка → чтение тела → версия/потолок.

### `DELETE /v1/slots/{n}` 🔒 — очистить слот
- Необязательно: `If-Match: "<версия>"` — удалить, только если версия та же (рекомендуется). Без заголовка или с `*` — удалить в любом случае.
- `204`. Ошибки: `400 bad_slot`, `400 bad_precondition`, `404 slot_not_found`, `412 version_mismatch` (с `slot` в теле).
- Номер удалённого слота при следующей записи получает новую версию; старая версия к нему уже не подходит.

## 5. Ошибки
Любая ошибка — JSON одного вида; внутренности (стек, SQL, пути) наружу не выходят:
```json
{"error":{"code":"version_mismatch","message":"Slot version differs from the expected one"}}
```
Клиент ветвится по `error.code` (стабильные) и HTTP-коду; `message` — для разработчика, по-английски, может меняться.
Некоторые ошибки несут доп. поля рядом с `error` (`slot` у 412, `retryAfter` у 429).

| HTTP | `error.code` | Где | Что делать клиенту |
|---|---|---|---|
| 400 | `bad_request` | вход, кривой `Content-Length` | ошибка клиента |
| 400 | `bad_slot` | `/v1/slots/{n}` | номер 0…9 |
| 400 | `bad_precondition` | PUT/GET/DELETE слота | исправить заголовок условия |
| 400 | `bad_label` | PUT слота | кодировать `encodeURIComponent`, ≤ 256 байт |
| 400 | `empty_body` | PUT слота | не слать пустые сохранения |
| 401 | `unauthorized` | все 🔒 | нет `Authorization` — войти |
| 401 | `invalid_token` | все 🔒 | токен неверен, истёк, отозван или вытеснен — забыть токен, предложить войти; локальные сохранения не трогать |
| 401 | `invalid_google_token` | вход | ID-токен не подошёл — повторить вход через Google |
| 403 | `origin_not_allowed` | всё, кроме `/healthz` | страница не с разрешённого адреса (§7) |
| 404 | `not_found` | неизвестный путь | — |
| 404 | `slot_not_found` | GET/HEAD/DELETE слота | слот пуст |
| 405 | `method_not_allowed` | любой путь | метод не тот; есть заголовок `Allow` |
| 412 | `version_mismatch` | PUT/DELETE слота | в облаке другая версия — см. §8 |
| 413 | `payload_too_large` | PUT слота, вход | сохранение > 2 МБ / тело входа > 8 КБ |
| 428 | `precondition_required` | PUT слота | добавить условие |
| 429 | `rate_limited` | всё под `/v1` | подождать `Retry-After` секунд |
| 500 | `internal` | любой | повторить позже |
| 503 | `google_unavailable` | вход | подождать `Retry-After` (30 с) |
| 503 | `unavailable` | `/healthz` | база недоступна |
| 507 | `storage_full` | PUT слота | облако переполнено — оставить сохранение локально, сообщить игроку |

У `401` есть заголовок `WWW-Authenticate: Bearer` (у `invalid_token` — `Bearer error="invalid_token"`).
Сеть/таймаут/5xx — сервер недоступен: игра продолжает работать с локальными сохранениями.

## 6. Лимиты и частота
| Что | Предел |
|---|---|
| Слотов на аккаунт | 10 (номера 0…9) |
| Размер сохранения | 1 … 2 097 152 байт (2 МБ) |
| Метка | ≤ 256 байт UTF-8 после раскодирования; сырой заголовок ≤ 1024 знаков |
| Тело JSON (вход) | ≤ 8192 байт; `credential` ≤ 4096 знаков |
| Срок токена сервера | 365 дней, скользящий |
| Живых токенов на аккаунт | 20; 21-й вход вытесняет токен, которым дольше всех не пользовались (его владелец получит `401 invalid_token`) |
| Общий потолок хранилища | по умолчанию 4 ГиБ (настройка `MAX_TOTAL_BYTES`; в кластере — 3 ГиБ); сверх — `507 storage_full` |
| Таймауты сервера | заголовки — 15 с, весь запрос — 120 с, простой keep-alive — 5 с |

**Частота** — «ведро с жетонами»: можно сразу «всплеск» запросов, дальше — пополнение с постоянной скоростью.
| Счётчик | Ключ | Всплеск | Пополнение |
|---|---|---|---|
| Все запросы `/v1/*` | IP клиента | 120 | 120 в минуту (2 в секунду) |
| Вход `POST /v1/auth/google` (сверх общего) | IP клиента | 10 | 5 в минуту |
| Запросы с токеном | аккаунт (все его токены вместе) | 60 | 60 в минуту |

IP клиента за Cloudflare — из `CF-Connecting-IP`, для IPv6 — его сеть /64 (этап 106).
Превышение — `429 rate_limited`, заголовок `Retry-After: <секунды>` и то же число в теле (`"retryAfter": 12`).
`/healthz` и предзапросы `OPTIONS` не считаются. Синхронизация 10 слотов (список + до 10 чтений/записей) укладывается
во всплеск с большим запасом; клиенту не нужно слать запросы чаще, чем игрок сохраняет.

## 7. CORS
- Разрешённые `Origin` (настройка `CORS_ORIGINS`): `https://tihonove.github.io`, `http://localhost:<любой порт>`,
  `http://127.0.0.1:<любой порт>`.
- Разрешённый `Origin` отражается в `Access-Control-Allow-Origin`; всегда `Vary: Origin`. `Access-Control-Allow-Credentials`
  не ставится — cookie нет, в `fetch` **не** указывать `credentials: 'include'`.
- Запрос с `Origin` не из списка — `403 origin_not_allowed`. Запрос без `Origin` (curl, сервер) — работает.
- Предзапрос `OPTIONS` (без авторизации) → `204`:
  `Access-Control-Allow-Methods: GET, HEAD, PUT, POST, DELETE, OPTIONS`,
  `Access-Control-Allow-Headers: Authorization, Content-Type, If-Match, If-None-Match, X-Save-Label`,
  `Access-Control-Max-Age: 7200`.
- Доступны JS (`Access-Control-Expose-Headers`): `ETag, Last-Modified, Retry-After, X-Save-Label, X-Save-Updated-At, WWW-Authenticate`.
- CORS-заголовки есть и у ответов с ошибками (кроме 403 за чужой Origin), так что клиент читает `error.code`.

## 8. Версии и синхронизация слота
Цель — **никогда не перезаписать молча более новое сохранение** (другое устройство могло записать слот после нас).

Клиент хранит для каждого локального слота `n`:
- `baseVersion` — версия облака, с которой локальная копия последний раз совпадала (после успешных PUT или GET), или `null`;
- `dirty` — локальная копия менялась после этого.

**Отправка (игрок сохранил в слот `n`):**
1. `baseVersion` есть → `PUT` с `If-Match: "<baseVersion>"`; нет → `PUT` с `If-None-Match: *`.
2. `200/201` → `baseVersion = ETag ответа`, `dirty = false`.
3. `412 version_mismatch` → **конфликт**: в облаке другая версия (`slot` в теле: время, размер, метка) или слот пуст
   (`slot: null` — его удалили на другом устройстве). Ничего не перезаписывать молча: показать игроку обе версии
   (время и метку) и спросить — «оставить мою» (тогда `PUT` с `If-Match: "<slot.version>"` из тела 412, или `If-None-Match: *`,
   если `slot: null`) или «взять из облака» (`GET`, заменить локальную).
4. `507`, `5xx`, сеть → оставить `dirty = true`, повторить позже. Локальное сохранение уже есть — игрок ничего не теряет.

**Получение (старт игры, вход, экран загрузки):**
1. `GET /v1/slots`.
2. Для каждого слота облака: версия = `baseVersion` → ничего не делать. Иначе: локальная копия не `dirty` → скачать
   (`GET /v1/slots/{n}`, затем `baseVersion = ETag`); `dirty` → конфликт (как выше).
3. Слот есть локально с `baseVersion`, но его нет в облаке → удалён на другом устройстве: не удалять локальный молча
   (облако — копия), предложить отправить заново (`If-None-Match: *`) или удалить у себя.
4. Слот есть только локально (`baseVersion = null`) → отправить с `If-None-Match: *`.

**Удаление слота:** `DELETE` с `If-Match: "<baseVersion>"`; `412` — слот в облаке изменился, спросить игрока.

`If-Match: *` (принудительно) — только по явному выбору игрока («перезаписать облако моей версией»).
Время (`updatedAt`) — время сервера; для показа игроку годится, для решения «что новее» — только как подсказка.

## 9. Примеры
### curl (проверено на локальном сервере, §10)
```sh
B=http://localhost:5192
# вход (CRED — Google ID-токен; локально — от подставного «Google», §10)
TOKEN=$(curl -s -X POST $B/v1/auth/google -H 'Content-Type: application/json' \
  -d "{\"credential\":\"$CRED\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s $B/v1/me -H "Authorization: Bearer $TOKEN"
# создать слот 0 с меткой «Миссия 3»
curl -si -X PUT $B/v1/slots/0 -H "Authorization: Bearer $TOKEN" -H 'If-None-Match: *' \
  -H 'X-Save-Label: %D0%9C%D0%B8%D1%81%D1%81%D0%B8%D1%8F%203' \
  -H 'Content-Type: application/octet-stream' --data-binary @save00.tsg      # → 201, ETag: "AzifraIRNjVb"
curl -s $B/v1/slots -H "Authorization: Bearer $TOKEN"                       # список
curl -s -D - -o back.tsg $B/v1/slots/0 -H "Authorization: Bearer $TOKEN"    # байты + ETag + X-Save-Label
curl -si -X PUT $B/v1/slots/0 -H "Authorization: Bearer $TOKEN" -H 'If-Match: "stale"' \
  --data-binary @save00.tsg                                                 # → 412 version_mismatch + текущий slot
curl -si -X DELETE $B/v1/slots/0 -H "Authorization: Bearer $TOKEN" -H 'If-Match: "AzifraIRNjVb"'   # → 204
curl -si -X POST $B/v1/auth/logout -H "Authorization: Bearer $TOKEN"        # → 204
curl -s https://theocracy.tihonove.dev/healthz                              # → {"status":"ok"}
```

### fetch (браузер)
```js
const API = 'https://theocracy.tihonove.dev';
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function signIn(googleCredential) {
  const r = await fetch(`${API}/v1/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential: googleCredential }),
  });
  if (!r.ok) throw await apiError(r);
  return r.json(); // { token, expiresAt, user, newUser } — token сохранить локально
}

async function apiError(r) {
  const body = await r.json().catch(() => null);
  return Object.assign(new Error(body?.error?.message ?? `HTTP ${r.status}`), {
    status: r.status, code: body?.error?.code, slot: body?.slot, retryAfter: Number(r.headers.get('Retry-After')) || undefined,
  });
}

async function listSlots(token) {
  const r = await fetch(`${API}/v1/slots`, { headers: auth(token) });
  if (!r.ok) throw await apiError(r);
  return (await r.json()).slots; // [{ slot, size, version, label, updatedAt }]
}

async function readSlot(token, n) {
  const r = await fetch(`${API}/v1/slots/${n}`, { headers: auth(token) });
  if (r.status === 404) return null;
  if (!r.ok) throw await apiError(r);
  const label = r.headers.get('X-Save-Label');
  return {
    bytes: new Uint8Array(await r.arrayBuffer()),
    version: r.headers.get('ETag').slice(1, -1),
    label: label === null ? null : decodeURIComponent(label),
    updatedAt: r.headers.get('X-Save-Updated-At'),
  };
}

// baseVersion: string | null; force — только по явному выбору игрока
async function writeSlot(token, n, bytes, label, baseVersion, force = false) {
  const headers = { ...auth(token), 'Content-Type': 'application/octet-stream' };
  if (force) headers['If-Match'] = '*';
  else if (baseVersion) headers['If-Match'] = `"${baseVersion}"`;
  else headers['If-None-Match'] = '*';
  if (label) headers['X-Save-Label'] = encodeURIComponent(label);
  const r = await fetch(`${API}/v1/slots/${n}`, { method: 'PUT', headers, body: bytes });
  if (!r.ok) throw await apiError(r); // code === 'version_mismatch' → конфликт, err.slot — что в облаке
  return r.json(); // { slot, size, version, label, updatedAt } — version станет новым baseVersion
}

async function deleteSlot(token, n, baseVersion) {
  const r = await fetch(`${API}/v1/slots/${n}`, {
    method: 'DELETE', headers: { ...auth(token), ...(baseVersion ? { 'If-Match': `"${baseVersion}"` } : {}) },
  });
  if (!r.ok && r.status !== 404) throw await apiError(r);
}

const signOut = (token) => fetch(`${API}/v1/auth/logout`, { method: 'POST', headers: auth(token) });
const deleteAccount = (token) => fetch(`${API}/v1/me`, { method: 'DELETE', headers: auth(token) });
```

## 10. Локальная разработка
Без настоящего Google: подставной «Google» (`server/scripts/dev-idp.ts`) создаёт свой ключ RSA, отдаёт JWKS и выдаёт
тестовые ID-токены с нашим Client ID. Сервис принимает их, **только** если запущен с `GOOGLE_JWKS_URL`, указывающим
на этот скрипт; в бою переменная не задана (ключи — у Google), и такие токены отвергаются (`401 invalid_google_token`).
```sh
cd server && npm ci
node scripts/dev-idp.ts &                                    # 127.0.0.1:5193: /certs, /token?sub=<id>
GOOGLE_JWKS_URL=http://127.0.0.1:5193/certs PORT=5192 DB_PATH=./data/dev.db node src/main.ts &
CRED=$(curl -s 'http://127.0.0.1:5193/token?sub=dev-user-1' | node -pe 'JSON.parse(require("fs").readFileSync(0)).credential')
# дальше — примеры §9 с B=http://localhost:5192
```
В браузере порта (`http://localhost:<порт>`) вместо GIS можно взять `credential` из `/token?sub=…` того же скрипта
(ответ разрешён для любого Origin). Разные `sub` — разные аккаунты.
