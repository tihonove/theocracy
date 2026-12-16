# Как запустить сервер облачных сохранений (этап 65)

<!-- Раздел «Локальный запуск» пишет реализатор сервиса. -->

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
