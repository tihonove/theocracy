# Как запустить сервер облачных сохранений (этап 65)

## Локальный запуск и проверка
Нужен Node 26 (сервис без сборки: `node src/main.ts`, Node сам снимает типы). Рантайм без зависимостей; dev-зависимости
(`typescript`, `@types/node`) — только для проверки.
```sh
cd server
npm ci
npm run check        # tsc + все тесты (node:test) + покрытие строк src/ ≥ 90 % (порог в package.json, иначе код ≠ 0)
npm test             # только тесты
```
Запуск с подставным «Google» (вход без настоящего Google; подробно — `api.md` §10):
```sh
node scripts/dev-idp.ts &                                   # 127.0.0.1:5193 — /certs и /token?sub=<id>
GOOGLE_JWKS_URL=http://127.0.0.1:5193/certs PORT=5192 DB_PATH=./data/dev.db node src/main.ts
curl -s http://localhost:5192/healthz                       # {"status":"ok"}
```
Дальше — примеры `api.md` §9. Остановка — Ctrl+C / SIGTERM (сервер дожидается запросов и закрывает базу).

Настройки — переменные окружения (`server/src/config.ts`), всё со значениями по умолчанию:
| Переменная | По умолчанию | Что |
|---|---|---|
| `PORT` / `HOST` | `8080` / `0.0.0.0` | где слушать |
| `DB_PATH` | `./data/theocracy.db` | файл SQLite (каталог создаётся; `:memory:` — в памяти) |
| `GOOGLE_CLIENT_ID` | `936100227183-g33j…apps.googleusercontent.com` | ожидаемый `aud` ID-токена |
| `GOOGLE_JWKS_URL` | `https://www.googleapis.com/oauth2/v3/certs` | ключи Google; подменять только локально |
| `CORS_ORIGINS` | `https://tihonove.github.io,http://localhost:*,http://127.0.0.1:*` | разрешённые Origin; `:*` — любой порт |
| `TRUSTED_PROXY_HOPS` | `0` | доверенных прокси перед сервисом; IP клиента — N-й с конца адрес `X-Forwarded-For` |
| `CLOUDFLARE_RANGES` | список в `server/src/config.ts` | от этих адресов IP клиента берётся из `CF-Connecting-IP` (этап 106); `none` — никогда |
| `MAX_TOTAL_BYTES` | `4294967296` (4 ГиБ) | общий потолок суммы сохранений (сверх — 507) |
| `RATE_IP_*`, `RATE_LOGIN_*`, `RATE_ACCOUNT_*` | см. `api.md` §6 | частота: `_BURST` (всплеск), `_PER_MIN` (пополнение в минуту) |

Здоровье: `GET /healthz` → 200 (без авторизации и частоты). Лог — строки в stdout: время, метод, путь, код, длительность
(без IP, токенов, меток и содержимого).

## Выкладка и откат
Подробно — `out/ops.md`. Коротко:
- **Проверить манифесты:** `stages/65-cloud-server/src/check-deploy.sh` (kustomize: `kubectl kustomize`, `kustomize build`
  или бинарник в `~/workspace/theocracy/work/65-cloud-server/bin/`). Перед регистрацией — `REQUIRE_TAG=1 …` (заглушка
  `PENDING` — ошибка).
- **Образ:** собирает workflow `server` из `main` при изменении `server/**` или самого workflow →
  `ghcr.io/tihonove/theocracy:<8 знаков SHA>` (amd64+arm64); тег и команда — в Summary запуска. Пересобрать — `workflow_dispatch`.
- **Выкатить:** `cd deploy && kustomize edit set image app=ghcr.io/tihonove/theocracy:<sha8>` → коммит в `main` → push.
  Flux применит за ~1 минуту. Коммит только с тегом образ не пересобирает.
- **Откатить:** `git revert <коммит с тегом>` → push.
- **Первая выкладка** (порядок важен): слить в `main` → образ → человек делает пакет GHCR публичным → тег коммитом в `main`
  → PR `apps/theocracy.yaml` (= `out/registration/theocracy.yaml`) в `tihonove/tihonove.dev-apps` → человек принимает.
- **Жив ли:** `curl -si https://theocracy.tihonove.dev/healthz` → 200; `curl -si https://theocracy.tihonove.dev/v1/me` → 401.
