# Этап 64 — откуда каждое утверждение privacy.html

Правил игры этап не трогает; ❓ в коде нет (`npm run gen:assumptions` этот документ не меняет). Метки: 📖 по коду (проверено
чтением и тестом `port/tests/privacy-page.test.ts`), 📄 по документу (план, внешняя документация), ❓ предположение / решение
без источника. Страница — `port/privacy.html` (английский текст `#en`, русский `#ru` — те же утверждения).

## «Сейчас»
| Утверждение страницы | Откуда |
|---|---|
| Сайт — сборка «принеси свои файлы», файлов игры на сайте нет | 📖 `port/package.json` (`build:pages`: `VITE_GAME_FILES=user`), `.github/workflows/pages.yml:3`; тест `tests/pages-build.test.ts` (нет файлов игры по sha256/размеру/имени) |
| Неофициальный фанатский порт, с авторами не связан | 📄 как во вводном блоке сайта `port/src/app/intro.ts:19-20` (этап 58) |
| Нет учётных записей, аналитики, рекламы, слежки | 📖 в браузерном коде нет строковых адресов других сайтов, кроме ссылки на репозиторий (`src/platform/site.ts:3`), нет `sendBeacon`/`WebSocket`/`EventSource`/`XMLHttpRequest` — тест `privacy-page.test.ts` («не обращается к другим сайтам»); e2e: запросы только к своему серверу (`tests/e2e/pages-site.spec.ts`, `privacy64-game.spec.ts`) |
| Сайт не ставит cookie | 📖 `document.cookie` / `cookieStore` в `port/src` нет — тест `privacy-page.test.ts`. Ставит ли cookie сам хостинг GitHub Pages — не проверялось ❓ (на странице сказано «сайт не ставит», про хостинг — отдельный раздел) |
| Запросы — только свои страницы, скрипты и `game-manifest.json`, `music-manifest.json` | 📖 `src/platform/open.ts:63` (манифест игры, режим user), `src/app/music-page.ts:38,117`, `src/lab/boot.ts:299` (манифест музыки); воркер перекодирования роликов — свой скрипт `src/platform/video/worker-transcoder.ts:27`, в режиме user читает файл, а не сеть (`transcode-worker.ts:15`, `q.file`) |
| Файлы читаются в браузере, сверяются со списком sha256, на сервер не отправляются | 📖 `src/lab/boot.ts` (экран загрузки, File API), `src/platform/open.ts`; e2e `pages-site.spec.ts` (все запросы — под подпутём, после загрузки папки) |
| IndexedDB `theocracy-game-files` — файлы игры | 📖 `src/platform/idb.ts:15` (имя по умолчанию `idbStore`), `src/lab/boot.ts:315` |
| IndexedDB `theocracy-music` — музыка (из образа или своих звуковых файлов) | 📖 `src/platform/music-idb.ts:16`; выбор WAV/FLAC/OGG или образа — `src/app/music-page.ts:3,66` |
| IndexedDB `theocracy-video` — ролики, перекодированные в браузере | 📖 `src/platform/video/idb.ts:36`; перекодирование — `src/platform/video/open.ts:24`, этап 61 |
| IndexedDB `theocracy-sets` — запись о наборах (вид, имя источника, число файлов, размер, дата) | 📖 `src/platform/sets-idb.ts:21`; поля записи — `src/platform/sets.ts` (`SetRecord`: kind, source{kind,name}, files, bytes, match, date) |
| IndexedDB `theocracy-saves` — сохранения | 📖 `src/app/main.ts:53` |
| localStorage `theocracy.scale`, `theocracy.realmfill` — две настройки вида | 📖 `src/app/web-mode.ts:135,186`; запись — `src/app/main.ts:109-110,123-124` (только веб-режим) |
| Других хранилищ на сайте нет | 📖 тест `privacy-page.test.ts`: имена баз из кода = список страницы + `theocracy-server-copy`; `idb.open` — только в 5 файлах платформы; `localStorage.` — только `src/app/main.ts`; `sessionStorage` — только лаборатория (`src/lab/main.ts`, на сайт не публикуется). `theocracy-server-copy` (`src/platform/cache.ts:14`) — копия режима «файлы с сервера» (`src/lab/boot.ts:307-309`), на сайте (режим user) не открывается — на странице не названа |
| Может попросить постоянное хранилище | 📖 `src/lab/boot.ts:318` (`navigator.storage.persist`) |
| Кнопки «забыть файлы», «забыть музыку», «забыть ролики» удаляют файлы игры, музыку, ролики | 📖 `src/lab/boot.ts:247-259,267` (`forgetGame` → `sets.remove(GAME_SET_ID)`), `src/app/music-page.ts:66,83-85`, `src/lab/boot.ts:139-142,172` (ролики); удаление набора = файлы + запись — `src/platform/sets.ts:81-86` |
| Сохранения и настройки — только очисткой данных сайта | 📖 кнопки удаления `theocracy-saves` и ключей localStorage в коде нет (grep `theocracy-saves` — только `src/app/main.ts:53`) |
| `tihonove.github.io` общий для всех Pages-сайтов владельца | 📄 `stages/58-pages/out/assumptions.md`, п. 8 |

## Хостинг
| Утверждение | Откуда |
|---|---|
| Хостинг — GitHub Pages | 📄 `stages/58-pages/out/how-to-run.md`, `.github/workflows/pages.yml` |
| GitHub получает IP и технические данные запроса, может хранить журналы для безопасности | 📄 docs.github.com, «About GitHub Pages», раздел «Data collection»: «the visitor's IP address is logged and stored for security purposes» (проверено 2026-12-16). «Тип браузера, запрошенный адрес» — обычный состав журнала веб-сервера ❓ (GitHub его не перечисляет) |
| Ссылка на GitHub General Privacy Statement | 📄 https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement — открывается (2026-12-16) |
| У авторов порта доступа к журналам нет | ❓ так устроен GitHub Pages (владелец сайта журналов посещений не получает); не проверялось в настройках репозитория |

## Облачные сохранения (на странице помечено «ещё не включено»)
| Утверждение | Откуда |
|---|---|
| Функции ещё нет | 📖 в `port/src` нет входа и запросов к `tihonove.dev` (тест «не обращается к другим сайтам») |
| Необязательные; локальное хранилище — главное | 📄 `sprints/sprint-6.md`, «Итог» («локальное хранилище остаётся главным»); `stages/64-privacy/STAGE.md`, журнал |
| Вход через Google | 📄 `sprints/sprint-6.md`, «Итог»; `sprints/sprint-7.md`, «Предложенные этапы» (OAuth Client ID получен) |
| Сервер `tihonove.dev` хранит только идентификатор аккаунта Google и файлы сохранений | 📄 `sprints/sprint-6.md` «Итог» (сервер `tihonove.dev`, слоты как в игре, ≤ 2 МБ); «только идентификатор» — `STAGE.md`, журнал 2026-12-16 (решено менеджером спринта) |
| В браузере — токен входа сервера, чтобы вход не слетал | 📄 `sprints/sprint-6.md` («токен Google → свой токен сервера, без cookie»), `sprints/sprint-7.md` (токен долгий, год, продлевается). Где именно в браузере он будет лежать — не определено планом ❓ (на странице — «в браузере», без имени хранилища) |
| Только чтобы вернуть сохранения владельцу; третьим лицам не передаётся; не для рекламы | 📄 `STAGE.md`, критерий 2 (цель хранения); «не продаётся, не для рекламы» — ❓ решение этапа, следует из цели и отсутствия рекламы |
| Сервер может хранить минимальные технические записи для ограничения частоты | 📄 «CRUD с ограничением частоты» — `sprints/sprint-6.md`, `sprints/sprint-7.md`; что именно хранится для ограничения — планом не определено ❓, поэтому «may» / «может» |
| Выйти и удалить облачные сохранения — в игре (в будущем) | ❓ планом не описано; критерий 2 требует сказать «как выйти и как удалить» — сформулировано как будущее («можно будет») |
| Отозвать доступ в аккаунте Google (myaccount.google.com/permissions) | 📄 стандартная страница доступов аккаунта Google ❓ (адрес не открывался этапом) |
| Удаление по запросу через issue | 📄 `STAGE.md`, журнал 2026-12-16 (контакт — issues) |

## Прочее
| Утверждение | Откуда |
|---|---|
| Контакт — issues `github.com/tihonove/theocracy/issues`; имени и почты нет | 📄 `STAGE.md`; тест `privacy-page.test.ts` (нет адреса почты; нет имени и почты из `git config` и автора первого коммита) |
| Дата редакции 2026-12-16 | 📄 дата этапа |
| История страницы открыта в репозитории | 📖 репозиторий публичный (`sprints/sprint-6.md`) |
| Два языка: английский сверху, русский ниже | 📄 `STAGE.md`, критерий 2 |
