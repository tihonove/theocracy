# Публичные документы на английском

`README.md`, форма отчёта об ошибке и `.github/workflows` — на английском. README описывает порт, каким он есть в `main` сейчас.
Сведения об оригинале и эталоне из прежнего русского README — в `docs/game-notes.ru.md`, устаревшее там поправлено. Описание и темы GitHub поставлены, `CLAUDE.md` поправлен
менеджером спринта 2026-12-28 (темы — без `reverse-engineering`).

## GitHub: описание и темы
| Поле | Значение |
|---|---|
| Description | `Unofficial browser port of Theocracy (2000), a real-time strategy game. Bring your own copy of the game.` |
| Website | `https://theocracy.tihonove.dev/` (уже стоит) |
| Topics | `theocracy`, `rts`, `strategy-game`, `game-port`, `browser-game`, `retro-gaming`, `reverse-engineering`, `typescript`, `canvas` |

Поставлено менеджером спринта 2026-12-28 (описание и темы, без `reverse-engineering`). Команда, которой это делается:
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

Отдельно, по желанию, строка о технологиях: Node 25 там неверен, см. «Версия Node».
```diff
-- TypeScript (строгий), Vite, Node 25; Vitest — юнит и сценарии, Playwright — браузер. Зависимостей в рантайме нет.
+- TypeScript (строгий), Vite, Node 26; Vitest — юнит и сценарии, Playwright — браузер. Зависимостей в рантайме нет.
```

## До публикации стоит решить
- **Происхождение образа диска** в `docs/game-notes.ru.md` названо нейтрально («образ CD2») — поправлено 2026-12-28 по слову
  менеджера спринта (решено без человека); в истории git прежняя формулировка остаётся. Папки на машине человека названы по-прежнему.
- **Обложка игры** лежит в репозитории и на сайте. README говорит, что права на неё у правообладателей; вопрос о замене — в `release-checklist.md`.

## Команды из README — запуском
2026-12-28, чистый `git clone` этой ветки (`3e2535de`) вне репозитория, Node 26.12.1. Порты заданы через `PORT` (5590, 5591) вместо 5173 и 4173.
| Команда | Итог |
|---|---|
| `git clone https://github.com/…` | клонировали локально; адрес на GitHub отвечает (`git ls-remote`) |
| `npm ci` | прошла |
| `npm run dev:user` | сервер поднялся; `/`, `/play.html`, `/game-manifest.json` — 200 |
| `npm run build:user` | собралась за секунды; предупреждение Vite о большом файле — не ошибка |
| `npx vite preview --outDir dist-user` | `/`, `/play.html`, `/privacy.html` — 200 |
| `npm run check:ci` | прошла целиком: 1208 тестов, 154 пропущены, 74 с; среди них тесты, читающие workflow |
| `npm run check` | только старт: типы прошли, vitest запустился, через 25 с остановлена |

Страницы открывали через `curl`; импорт игры в браузере на этом клоне не проверяли.

## Версия Node
Верно — **26**, так и в README. `CLAUDE.md` говорит 25.
| Где | Что |
|---|---|
| `.github/workflows/*.yml`, `server/Dockerfile` | 26 |
| `server/package.json` | `engines`: `>=26` |
| `port/package.json`, `.nvmrc` | не задано, файла нет |
| vitest 5.1.0 (зависимость порта) | `^22.12 \|\| ^24 \|\| >=26` — **25 не поддерживает** |
| vite 8.3.8 | `^20.19 \|\| >=22.12` |

По этим числам порт, возможно, идёт и на 22 или 24, но не проверяли, поэтому README называет одну версию.

## README: чем подтверждено каждое утверждение
Пути `text.ts` и `web-mode.ts` — от `port/src/app/launcher/` и `port/src/app/`; `checklist` — `release-checklist.md` рядом.
| Утверждение | Чем подтверждено |
|---|---|
| Сайт — `theocracy.tihonove.dev` | отвечает 200; `port/package.json:12`; `cloudflare.md` |
| Лаунчер — первая страница: файлы, сохранения, настройки | `port/vite.config.ts:32` (`index.html`), `text.ts:14–24, 55, 57` |
| Prophecy, 12 миссий | `port/src/missions/handler.ts:14–15` |
| Испанцы, победа и поражение | `port/src/missions/spain.ts:1`; `stages/12-missions/out/how-to-run.md:19` |
| Работают Prophecy, Tutorials, Load, Intro, Help, Credits; остальное в веб-режиме серое | `web-mode.ts:284`; `session.ts:271` |
| Chronicles, сценариев и сети не будет | `CLAUDE.md:8` |
| Tutorials — семь роликов с субтитрами, без роликов не идут | `port/src/view/tutorial/select.ts:30`; `stages/97-tutorial/out/differences.md` |
| Сохранения `.tsg`: скачать, добавить, все одним zip | `port/src/core/save/index.ts:1`; `text.ts:95, 96, 105` |
| Папка, zip, образ `.iso` / `.mdf`+`.mds` / `.bin`+`.cue` | `text.ts:18–22`; `port/src/platform/import-any.ts:70` |
| Файлы остаются в браузере, на сервер не уходят | `text.ts:24`; `port/privacy.html:38` |
| Музыка и ролики необязательны; ролики перекодирует браузер, если умеет | `text.ts:75, 82`; `port/src/platform/video/transcode.ts:2` |
| Копия из Steam подходит, указать папку установки | `steam.md:3`, `steam-report.md` |
| Копия с CD подходит, GOG не проверяли | `checklist:45, 49` |
| Тексты игры английские | `port/src/view/resources.ts:22` |
| Сайт только на английском | `text.ts:1–2`; `english-only.md`; тест на кириллицу в сборках прошёл в `check:ci` |
| Chromium — партия, Firefox — только страницы и выбор файлов, Safari не пробовали | `checklist:33–35` |
| Нужны мышь и клавиатура, телефоны не подходят | `checklist:36` |
| Веб-режим по умолчанию: во всё окно, плавно, Alt+Enter | `web-mode.ts:8, 42`; `text.ts:113, 121`; `page-keys.ts:18` |
| Веб-режим исправляет огрехи картинки | `web-mode.ts:20–27, 42` (чёрные клетки карты, фон развалин) |
| Веб-режим: союзник, отдающий провинции, войну не объявляет | `web-mode.ts:43`; `stages/107-alliance-random/out/differences.md`; `CLAUDE.md`, «Модификации для веба» |
| Классика — 800×600, как оригинал | `web-mode.ts:36, 40`; `text.ts:115` |
| Облако необязательно, вход через Google | `text.ts:110` |
| Без входа данные не собираются; нет аналитики, рекламы, cookie | `port/privacy.html:32–33` |
| Команды и Node | таблицы выше |
| Для полного `check` нужны копия игры и записи оригинала | `port/scripts/check-ci.ts:3, 18` (что прячется от CI) |
| Зависимостей в рантайме нет | `port/package.json`: только `devDependencies` |
| Папки репозитория | `git ls-files` |
| Правила и числа — из оригинала, сверены с Linux-версией | `CLAUDE.md`, «Цель», «Тесты»; `stages/0-oracle/out/README.md` |
| Не связан с авторами; права на название и обложку; лицензии нет | `text.ts`, `about.text`; `checklist:80–90` |

## Что поправлено в docs/game-notes.ru.md
- **Начало:** что это за файл и где страница проекта; порт — сделанный и открытый, а не будущий; ссылки на подробные документы этапов.
- **Где что лежит:** нет `wise_raw/`; `re/` и `oracle/` — какие есть; добавлен `work/`; скрипты — по нынешним путям в `stages/0-oracle/`.
- **Запуск:** `play.sh`, `run.sh` и `oracle-shot` удалены ещё в ноябре — вместо них `out/run`, `out/check`, живой сеанс. Как достать старый `play.sh` из git — сказано.
- **Время:** загадка «почему верно при 12 Гц» решена этапом 1, вписан ответ.
- **Как победили запуск:** оставлено то, что верно для нынешнего эталона (chroot на x86-64); про ноутбук — одна строка и ссылка.
- **Ошибки:** в `gmon.out` нет числа вызовов; таблица шрифта начинается с 0x0C, пиксели не упакованы; клавиши открытия консоли нет; ответы она пишет не в журнал.
- **Меню, сохранения, вопросы:** дополнены; решённое убрано, добавлено про Steam и русификацию.
- **Убрано:** «План» (выполнен), «Как поиграть в браузере» (это README) и пакеты ноутбука (есть в `src/env/README-podman.md`).

Команды эталона не запускались: он общий и под блокировкой. Проверено, что скрипты на месте, а ключи описаны в `stages/0-oracle/out/README.md`.
Прежний текст целиком — в git, `548b01ee:README.md`.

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
