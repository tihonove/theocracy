# Публичные документы на английском

`README.md`, форма отчёта об ошибке и `.github/workflows` — на английском. Русский README целиком лежит в `docs/game-notes.ru.md`.
Менеджеру спринта осталось поставить описание и темы на GitHub и подтвердить правку `CLAUDE.md`.

## GitHub: описание и темы
| Поле | Значение |
|---|---|
| Description | `Unofficial browser port of Theocracy (2000), a real-time strategy game. Bring your own copy of the game.` |
| Website | `https://theocracy.tihonove.dev/` (уже стоит) |
| Topics | `theocracy`, `rts`, `strategy-game`, `game-port`, `browser-game`, `retro-gaming`, `reverse-engineering`, `typescript`, `canvas` |

Сейчас описание русское, тем нет. Одной командой:
```
gh repo edit tihonove/theocracy --description "Unofficial browser port of Theocracy (2000), a real-time strategy game. Bring your own copy of the game." \
  --homepage https://theocracy.tihonove.dev/ --add-topic theocracy,rts,strategy-game,game-port,browser-game,retro-gaming,reverse-engineering,typescript,canvas
```
`reverse-engineering` прямо говорит, как сделан порт. Не хочется привлекать к этому внимание — тему не ставить.

## Правка CLAUDE.md — на подтверждение
Без неё агенты по ссылке попадут в английский README, где сведений об оригинале нет.
```diff
--- a/CLAUDE.md
+++ b/CLAUDE.md
@@ -12,3 +12,3 @@
 ИИ — заменяемый модуль: оригинальное поведение — одна реализация, позже будет ИИ, который живёт своими провинциями и ресурсами.
-Что известно об игре и как запускается оригинал — `README.md`.
+Что известно об игре и как запускается оригинал — `docs/game-notes.ru.md`. `README.md` — страница проекта для посетителей, по-английски.
 
@@ -28,3 +28,4 @@
 CLAUDE.md            ← эти правила
-README.md            ← что знаем об игре
+README.md            ← страница проекта для посетителей (по-английски, британское написание)
+docs/game-notes.ru.md ← что знаем об игре, как запускается оригинал
 sprints/sprint-N.md  ← состав спринта: этапы, зависимости, ворота
```

## До публикации стоит решить
- **`docs/game-notes.ru.md` говорит, что образ диска взят из торрента** (таблица «Что где лежит»), и называет папки на машине человека. Это
  было и в прежнем README, текст перенесён без изменений. По умолчанию — оставить; убрать слово можно одной правкой, но в истории git оно останется.
- **Обложка игры** лежит в репозитории и на сайте. README говорит, что права на неё у правообладателей; вопрос о замене — в `release-checklist.md`.

## Версия сайта
Игрок её нигде не видит: ни в лаунчере, ни на `play.html`; `/healthz` отвечает только `{"status":"ok"}`, и это сервер облака, а не сайт.
Форма просит адрес и дату с временем: по ним выложенный коммит находится в прогонах `cloudflare.yml`. Удобнее показывать коммит внизу лаунчера —
это правка `port/`, здесь не делалась.

## Workflow
- Имена workflow, задач, `id` и файлов прежние. Переведены комментарии, имена шагов, описание параметра `action` и сообщения `echo` внутри `run`.
- Структуры YAML до и после сверены программно: кроме этих строк, различий нет.
- `server.yml` изменён, поэтому первый push в `main` соберёт новый образ сервера. Живой сервер не изменится: его тег — в `deploy/kustomization.yaml`.

## Что осталось на русском
| Где | Предложение |
|---|---|
| `CLAUDE.md`, `stages/`, `sprints/`, `docs/game-notes.ru.md` | оставить: рабочие документы, README об этом предупреждает |
| `port/src/magic/README.md` | оставить: памятка разработчику |
| `description` в `port/package.json` и `server/package.json` | перевести при ближайшей правке этих папок |
| комментарии кода, `deploy/*.yaml`, `.gitignore`; вывод `check-deploy.sh` и скриптов `port/scripts/` в журналах CI | оставить |
| комментарий в `port/src/platform/wise.ts` («корневой README.md, «Инсталлятор»») | поправить на `docs/game-notes.ru.md` при ближайшей правке `port/` |

Других README и публичных документов верхнего уровня нет: в `server/`, `deploy/` и `port/` их не было.
