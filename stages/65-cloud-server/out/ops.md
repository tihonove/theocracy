# Эксплуатация сервера облачных сохранений (этап 65)

Адрес: **https://theocracy.tihonove.dev**. Кластер k3s платформы tihonove.dev, Flux, namespace `theocracy`.
Руководство платформы: https://github.com/tihonove/tihonove.dev-apps/blob/main/GUIDE.md

## Что нужно от человека
1. **Сделать пакет GHCR публичным** — после первой сборки образа (шаг 2 ниже):
   https://github.com/users/tihonove/packages/container/theocracy/settings → Change visibility → Public.
   Без этого кластер не скачает образ (ImagePullBackOff).
2. **Принять PR** в `tihonove/tihonove.dev-apps` с одним файлом `apps/theocracy.yaml` (шаг 5).
3. **Проверить Google OAuth** (Google Cloud Console → APIs & Services → Credentials → OAuth Client ID
   `936100227183-g33j548j8s2ler5pv3m0fcarfuch5hmm.apps.googleusercontent.com`): в «Authorized JavaScript origins» должны быть
   `https://tihonove.github.io` и адреса разработки (`http://localhost:5180`, при желании `http://localhost` и порты
   дев-серверов этапов). Нужно клиенту (этап 67): кнопка Google Identity Services работает только на этих адресах.
   Серверу эта настройка не нужна — он проверяет только `aud` = Client ID.

Больше ничего: секретов нет (токены сервера непрозрачные, в базе — их хэши; ключ подписи не нужен), доступ к кластеру не нужен.

## Что где лежит
| Что | Где |
|---|---|
| Код сервиса | `server/` (Node 26, без зависимостей в рантайме; запуск `node src/main.ts`, сборки нет) |
| Образ | `ghcr.io/tihonove/theocracy:<8 знаков SHA>`, linux/amd64 + linux/arm64; собирает workflow `server` (`.github/workflows/server.yml`) из `main` |
| Манифесты | `deploy/` (kustomize): Deployment `web` (1 реплика, Recreate), Service `web` (80→8080), Ingress `web` (`theocracy.tihonove.dev`), PVC `data` |
| Какой образ запущен | `deploy/kustomization.yaml`, `images[0].newTag` |
| Регистрация в кластере | `apps/theocracy.yaml` в `tihonove/tihonove.dev-apps`; готовый файл — `out/registration/theocracy.yaml` |
| База | SQLite `/data/theocracy.db` (+ `-wal`, `-shm`) на PVC `data` (`local-path`, 5Gi): каталог на диске одной ноды, под к ней привязан |
| Логи | stdout контейнера: `kubectl logs deploy/web` (нужен kubeconfig namespace — у владельца платформы). Почта, имя, картинка из токена Google в логи не пишутся |
| Настройки | переменные окружения в `deploy/deployment.yaml`: `DB_PATH`, `TRUSTED_PROXY_HOPS=1` (один прокси — ingress), `CORS_ORIGINS`, `MAX_TOTAL_BYTES` (3 ГиБ); остальное — значения по умолчанию в `server/src/config.ts` |
| Проверка манифестов | `stages/65-cloud-server/src/check-deploy.sh` (локально и в CI) |

Образ: `public.ecr.aws/docker/library/node:26-alpine` (официальный node, зеркало ECR — сборка не ходит в Docker Hub; рядом с тегом `<sha8>` в GHCR лежат его части `<sha8>-amd64` и `<sha8>-arm64`), пользователь UID/GID 1000 (`node`), корень только для чтения, пишет только в `/data` и `/tmp` (emptyDir).

## Резервных копий нет
`local-path` — данные на диске ноды, платформа их не копирует. Сломалась нода или диск — сохранения в облаке пропали.
**Удаление PVC из `deploy/` или удаление проекта (PR, убирающий `apps/theocracy.yaml`) стирает базу безвозвратно.**
Поэтому облако — копия; главное хранилище — локальное в браузере (IndexedDB). Так и написано в `out/api.md`.
Если понадобится копия вручную — попросить у владельца платформы kubeconfig и снять файл:
`kubectl exec deploy/web -- node -e "new (require('node:sqlite').DatabaseSync)('/data/theocracy.db').exec(\"VACUUM INTO '/tmp/b.db'\")"`,
затем `kubectl cp <под>:/tmp/b.db ./theocracy-backup.db` (проверено не было — ❓).

## Первая выкладка — по шагам
Порядок важен: Flux применяет `deploy/` сразу после принятия PR и ждёт готовности пода 3 минуты. Если к этому моменту
в `deploy/kustomization.yaml` заглушка `PENDING` или образ ещё приватный — под в ImagePullBackOff, Kustomization во Flux
красная до исправления (вреда нет, но и сервиса нет). Поэтому сначала образ и тег, потом регистрация.

| # | Кто | Что |
|---|---|---|
| 1 | менеджер спринта | Слить ветку этапа в `main` и запушить. Workflow `server`: `check` → `manifests` → `image` (образ собирается, потому что изменился `server/**`) |
| 2 | менеджер спринта | Дождаться зелёного `image`. В Summary запуска — тег `<sha8>` и готовая команда. Образ: `ghcr.io/tihonove/theocracy:<sha8>` |
| 3 | **человек** | Сделать пакет публичным: https://github.com/users/tihonove/packages/container/theocracy/settings → Change visibility → Public |
| 4 | менеджер спринта | Проверить без логина: `docker manifest inspect ghcr.io/tihonove/theocracy:<sha8>` — две платформы, linux/amd64 и linux/arm64 (без docker: взять анонимный токен `curl -s "https://ghcr.io/token?scope=repository:tihonove/theocracy:pull"` и запросить с ним `GET https://ghcr.io/v2/tihonove/theocracy/manifests/<sha8>` с `Accept: application/vnd.oci.image.index.v1+json` — ответ 200 значит, что пакет публичный; сам токен выдаётся и для приватного). Затем `cd deploy && kustomize edit set image app=ghcr.io/tihonove/theocracy:<sha8>` (или руками `newTag: <sha8>`), `REQUIRE_TAG=1 stages/65-cloud-server/src/check-deploy.sh`, коммит в `main`, push. Этот коммит образ **не пересобирает** (меняет только `deploy/`) |
| 5 | менеджер спринта | PR в `tihonove/tihonove.dev-apps` с одним файлом `apps/theocracy.yaml` = `out/registration/theocracy.yaml` (без других изменений) |
| 6 | **человек** | Принять PR |
| 7 | менеджер спринта | Через пару минут — проверка «жив ли» (ниже) |

### Как получен файл регистрации
В клоне `tihonove/tihonove.dev-apps` (шаблон `templates/app.yaml`, sha blob `20fdfe734bd68a577a135838ad8b47ef67361e30`):
```bash
sed -e 's/APP/theocracy/g' \
    -e 's#REPO_URL#https://github.com/tihonove/theocracy#' \
    -e 's/BRANCH/main/' \
    -e 's#PATH_IN_REPO#./deploy#' \
    templates/app.yaml > apps/theocracy.yaml
```
Проверка, что отличий от шаблона, кроме подстановок, нет:
```bash
diff <(sed -e 's/APP/theocracy/g' -e 's#REPO_URL#https://github.com/tihonove/theocracy#' \
           -e 's/BRANCH/main/' -e 's#PATH_IN_REPO#./deploy#' templates/app.yaml) \
     <путь к theocracy>/stages/65-cloud-server/out/registration/theocracy.yaml && echo одинаковые
diff <(sed 's/ttm/theocracy/g' apps/ttm.yaml) <путь>/stages/65-cloud-server/out/registration/theocracy.yaml && echo как у ttm
```
Обе проверки дают «одинаковые»/«как у ttm» (сделано 2026-12-16). `diff templates/app.yaml theocracy.yaml` показывает
только строки с `APP`→`theocracy`, `REPO_URL`, `BRANCH`→`main`, `PATH_IN_REPO`→`./deploy`.
Имя `theocracy` свободно (2026-12-16 в `apps/`: `mijn-feed`, `root`, `tg-mcp`, `ttm`) — перед PR проверить ещё раз.

## Как проверить, что сервис жив
```bash
curl -si https://theocracy.tihonove.dev/healthz                       # 200
curl -si -X OPTIONS https://theocracy.tihonove.dev/v1/me \
  -H 'Origin: https://tihonove.github.io' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization'                    # 2xx, Access-Control-Allow-Origin: https://tihonove.github.io
curl -si -X OPTIONS https://theocracy.tihonove.dev/v1/me \
  -H 'Origin: https://evil.example' -H 'Access-Control-Request-Method: GET'   # без Access-Control-Allow-Origin
curl -si https://theocracy.tihonove.dev/v1/me                          # 401 без токена
docker manifest inspect ghcr.io/tihonove/theocracy:<sha8>              # linux/amd64 и linux/arm64
```
Точные адреса, коды и заголовки — `out/api.md`.

## Обновление
1. Изменения `server/` слиты в `main` → workflow `server` собирает `ghcr.io/tihonove/theocracy:<sha8>` нового коммита.
2. `cd deploy && kustomize edit set image app=ghcr.io/tihonove/theocracy:<sha8>`, коммит в `main`, push — это деплой.
   Flux подхватит за ~1 минуту. Стратегия Recreate: старый под останавливается (SIGTERM, до 30 с на закрытие базы), потом
   стартует новый — несколько секунд сервис недоступен; клиент должен это переживать (повтор позже).
Публичность пакета повторно делать не нужно — она на весь пакет.

## Откат
`git revert <коммит с тегом>` → push в `main`. Старый образ остаётся в GHCR (теги неизменяемые, `latest` нет).
Схема базы при откате: если новая версия меняла схему — откат кода не откатывает базу; смотреть, совместима ли.

## Если под не поднимается
Без доступа к кластеру причины не видно. Что сделать самим:
- `check-deploy.sh` зелёный? Тег в `kustomization.yaml` настоящий (не `PENDING`) и такой образ есть в GHCR?
- Пакет публичный? (`docker manifest inspect` без логина.)
- Локально образ запускается? `docker run --rm -p 8080:8080 ghcr.io/tihonove/theocracy:<sha8>` → `curl localhost:8080/healthz`.

Что просить у владельца платформы: состояние Kustomization `app-theocracy` во `flux-system` (`flux get kustomizations`),
`kubectl -n theocracy get pods,events`, `kubectl -n theocracy logs deploy/web` — или kubeconfig с правами только в
namespace `theocracy` (руководство, «Отладка»). Возможные причины: ImagePullBackOff (приватный пакет или нет тега),
CrashLoopBackOff (неверная переменная окружения — сервис падает при старте с текстом ошибки в логе; нет прав на `/data`),
Pending (PVC не создан, квота).
Сломанные манифесты Flux не применяет целиком — работает предыдущая версия; исправить коммитом.

## Удаление проекта
PR в `tihonove/tihonove.dev-apps`, удаляющий `apps/theocracy.yaml`. Flux удалит namespace целиком **вместе с базой**.
Перед этим предупредить игроков (клиент этапа 67 должен пережить пропажу сервера: локальные сохранения остаются).

## Что не проверено (на 2026-12-16)
- Сборка образа: на машине разработки нет docker/podman/buildah — Dockerfile проверит только workflow после слияния.
- Работа в кластере (права на каталог `local-path` под UID 1000, readOnlyRootFilesystem, пробы) — только после выкладки.
  local-path в k3s создаёт каталог тома с правами 0777, поэтому запись под UID 1000 ожидается ❓.
- Workflow проверен `actionlint` 1.7.12 (без shellcheck); запуск на GitHub — после push.
