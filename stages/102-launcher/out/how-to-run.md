# Этап 102 — как посмотреть и проверить лаунчер

## Запустить
- Файлы с сервера (состояние «готово»): `cd port && npx vite --port 5550` → <http://localhost:5550/> (лаборатория — `/?lab`, игра —
  `/play.html`, «Продолжить» — `/play.html?load=N`).
- Принеси свои (нет файлов, импорт, ошибки): `cd port && VITE_GAME_FILES=user npx vite --port 5551` → <http://localhost:5551/>.
  Показ состояний без настоящего импорта (только дев-сервер): главный блок —
  `?demo=checking|need-files|importing|importing-expand|error-not-game|error-incomplete|error-quota|error-storage`; раздел «Файлы игры» —
  `?demo=videos-none|videos-noenc|videos-copying|videos-transcoding|videos-ready|videos-errors|music-have`. Язык — `?lang=en` или
  переключатель RU/EN.
- Сайт как на Pages: `cd port && npm run build:pages && npm run preview:pages` → <http://localhost:5188/theocracy/>.
- Сборка «принеси свои»: `cd port && npm run build:user && npx vite preview --outDir dist-user --port 5552` → <http://localhost:5552/>.

Допущений о правилах игры этап не вносит (`out/assumptions.md` — только решения о платформе).

## Снимки — `~/workspace/theocracy/work/102-launcher/` (не в git)
Пересоздать (≈ 6 мин): `node stages/102-launcher/src/shots.ts` из корня worktree (поднимает дев-серверы 5550/5551 сам; `--reuse` — уже
подняты; `--no-cloud` — без e2e-снимков облака, полного экрана и квоты, порты 5552–5556). Скрипт падает при горизонтальной прокрутке
на любом снимке и при ошибке в консоли / необработанной ошибке страницы; проверяет `prefers-reduced-motion` (печать в консоль).
Все снимки — с `prefers-reduced-motion: reduce` (анимации стоят: снимки повторяемы).

**До / после.** `before/` — до замечаний 66–68; `after-66-68/` — после них, со своим нарисованным жрецом (до замечания 69); в самой
папке — сейчас, с обложкой. Имена везде те же. Снимки — только здесь, в git и на сайт не идут.

Замечание 69 смотреть: `need-files-wide-ru.png` (без копии игры), `ready-wide-ru.png` (с копией), `need-files-phone-ru.png`,
`ready-phone-ru.png`, `need-files-2560x1440-ru.png`; было — `after-66-68/need-files-wide-ru.png`, `after-66-68/own-ready-phone-ru.png`.

| Что смотреть | До | После |
|---|---|---|
| Лаунчер с копией игры | `before/ready-continue-wide-ru.png`, `…-phone-ru.png` | `ready-continue-wide-ru.png`, `ready-continue-phone-ru.png` |
| Лаунчер без копии (камень и рамка свои) | `before/need-files-wide-ru.png`, `…-phone-ru.png` | `need-files-wide-ru.png`, `need-files-phone-ru.png` |
| Камень и рамка двух видов | — | `ready-wide-ru.png` (родные) и `own-ready-wide-ru.png` (свои); `sections-open-…` и `own-sections-open-…` |
| Страница игры, веб | `before/play-web-wide-ru.png`, `…-phone-ru.png` | `play-web-wide-ru.png`, `play-web-phone-ru.png`; подсказки раскрыты — `play-web-open-…` |
| Страница игры, классика | `before/play-classic-wide-ru.png`, `…-phone-ru.png` | `play-classic-wide-ru.png`, `play-classic-phone-ru.png` |
| Страница игры без файлов | `before/play-user-nofiles-wide-ru.png`, `…-phone-ru.png` | `play-user-nofiles-wide-ru.png`, `…-phone-ru.png` |

Имена `<состояние>-<размер>-<язык>.png`; размеры: `wide` 1440×900, `phone` 390×844, `768x1024`, `1024x768`, `1920x1080`, `2560x1440`, `1440x600`.

| Состояние | Что видно | Снимки |
|---|---|---|
| `checking` | «Проверяю хранилище…» | wide, phone · ru |
| `need-files` | нет файлов: «Принести файлы игры», плитки образ/папка/zip | wide, phone · ru, en; 768x1024, 1024x768, 1920x1080, 2560x1440, 1440x600 · ru |
| `importing` | импорт: фриз 42 %, шаг «Сверяю файлы игры», N из M | wide, phone · ru |
| `importing-expand` | раскрытие образа (ход без доли — волна) | wide, phone · ru |
| `error-not-game`, `error-incomplete`, `error-quota`, `error-storage` | ошибки импорта и хранилища, «Принести ещё раз» | wide, phone · ru |
| `ready` | «Играть» без сохранений | wide, phone · ru |
| `ready-continue` | «Играть» + «Продолжить» (свой .tsg в слот 1) | wide, phone · ru, en; 5 промежуточных · ru |
| `sections-open` | все четыре раздела раскрыты, страница целиком (файлы с сервера, слот, облако не вошёл) | wide, phone · ru, en; 5 промежуточных · ru |
| `need-files-sections` | то же в режиме «принеси свои» без файлов | wide, phone · ru |
| `files-videos-none / -noenc / -copying / -transcoding / -ready / -errors` | раздел «Файлы игры»: ролики нет / браузер не умеет / копирование / перекодирование / готово / с ошибками | wide, phone · ru |
| `files-music-have` | раздел «Файлы игры»: музыка — все 7 дорожек | wide, phone · ru, en |
| `saves-broken` | «Сохранения»: база не открылась (красная строка) | wide, phone · ru, en |
| `play-save-failed-classic-wide / -web-wide / -web-phone / -web-1024x768` | страница игры: полоса «Сохранение в слот 3 НЕ записано … места» | ru |
| `play-saves-broken-web-wide` | страница игры: «Сохранения НЕ сохраняются в этом браузере» | ru |
| `play-save-failed-fullscreen-wide` | полоса в полном экране (захват курсора снят) — e2e | ru |
| `play-save-failed-real-quota-wide` | полоса при настоящей квоте (CDP) — e2e | ru |
| `cloud-signed-out-wide` | облако: не вошёл (ни одного запроса) — e2e | ru, en |
| `cloud-signed-in-wide`, `cloud-syncing-wide`, `cloud-error-wide`, `cloud-backup-wide` | вошёл / синхронизация / сервер недоступен / резервная копия — e2e | ru |
| `cloud-conflict` | конфликт слота: «Оставить мою» / «Взять из облака» — e2e | wide · ru, en; phone · en |
| `image-importing-wide`, `image-ready-files-wide` | живой импорт образа диска: ход; готово — музыка 7 из 7, ролики (e2e `LAUNCHER102_IMAGE=1`) | ru |

## Проверки (что запускать и что ждать)
- Типы: `cd port && npx tsc` — без ошибок.
- Юнит этапа (без файлов игры, входят в `check:ci`): `cd port && npx vitest run tests/launcher-state.test.ts
  tests/launcher-blocks.test.ts tests/launcher-art.test.ts tests/launcher-assets.test.ts tests/launcher-native.test.ts tests/save-alert.test.ts tests/wide-pointer-lock.test.ts` — зелёные.
  С файлами игры: `npx vitest run tests/launcher-save-name.test.ts tests/save-chain-64.test.ts tests/menu-exit-102.test.ts` — зелёные.
- CI-набор: `cd port && npm run check:ci -- --maxWorkers=2` — зелёный.
- e2e лаунчера: `cd port && E2E_PORT=5552 npx playwright test -c playwright.launcher102.config.ts` (порты 5552–5556; проекты server,
  user, user-phone, cloud; нужна папка игры `~/workspace/theocracy/raw/installed`) — все зелёные, «образ диска» пропущен.
  Образ диска через лаунчер (долгий, под блокировкой эталона):
  `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock sh -c "cd port && LAUNCHER102_IMAGE=1 E2E_PORT=5552 npx playwright test -c playwright.launcher102.config.ts --project user -g 'образ диска'"`
  (нужны `raw/images/THEOCRACY_DISC2.mdf` и `.mds`).
  Итог 2026-12-27: 1 из 1, тест 15,5 с (весь прогон 21 с, без ожидания блокировки); музыка 7 из 7. До этого падал: дев-сервер
  не отдавал `/music-manifest.json` (`differences.md`). Тот же тест на сборке `dist-user` (preview на порту 5553 + `E2E_REUSE=1`) —
  1 из 1, 13,2 с.
- Сохранения переживают выкладку (замечание 64): `cd port && E2E_PORT=5554 npx playwright test -c playwright.deploy64.config.ts` —
  2 из 2 (собирает старую сборку `dd4a6d84` и новую; долгий).
- Облако страницы игры: `cd port && E2E_PORT=5552 npx playwright test -c playwright.cloud67.config.ts` — 10 из 10.
- Pages, три браузера: `cd port && E2E_PORT=5556 npx playwright test -c playwright.pages58.config.ts` — зелёный.
- Сборки: `cd port && npm run build:user && npm run build:pages` — проходят.
- Заход с замечаниями 66–68 (2026-12-26), точечно: `E2E_PORT=5551 npx playwright test '/(smoke|flow|windows|lab|landing-game|music-game|privacy64-game|save-download-77-game|game|feedback-60-28-game|file-cache56-game|video61-game|escape-89-game|keys-layout-game|tutorial-97-game)\.spec' --project=dev`
  — 56 тестов; `playwright.wide53.config.ts '/wide-(layout|fullscreen|realm)'` — 13; `playwright.scale55.config.ts` — 18.
- Старые e2e, задетые корнем-лаунчером, страницей игры и сборками (заход 3, точечно; проект dev общего конфига — свой дев-сервер
  `VITE_PLAY_MODE=classic`, один воркер): `smoke`, `game`, `flow`, `privacy64-game`, `save-download-77-game`, `file-cache56-game` (10 из 10);
  `lab` (7 из 7, вся лаборатория через `/?lab`), `landing-game`, `music-game` (5 из 5); `video61-game`, `tutorial-97-game` (15 из 15);
  `launcher-102-game` в режиме проекта dev (свои тесты проектов server/user/cloud — пропуск). Проекты `build-server` и `build-user`
  общего конфига (`build-server`, `build-user`, `music-user`, `build-user-image59`, `build-user-video61` — сборки и лаборатория в
  сборке через `/?view=…`): `E2E_PORT=5552 npx playwright test -c playwright.config.ts --project build-server --project build-user`.
  Корень Pages с параметрами игры (`./?classic` — `image59-perf`/`build-user-video61` при `IMAGE59_PAGES`/`VIDEO61_PAGES`) — та же
  пересылка, что проверяют `pages-site` и `deploy64-saves`.

## Если пропали сохранения (замечание 64)
Сохранения живут в браузере, в IndexedDB `theocracy-saves` своего сайта (адрес сайта, не вкладки): выкладка новой сборки их не трогает
(проверено e2e `deploy64-saves.spec.ts`: старая сборка → сохранения → три выкладки → всё на месте).
- **Не очищайте данные сайта** («Очистить историю / cookies и данные сайтов» для tihonove.github.io) — это и есть ваши сохранения.
- **Скачать все сохранения:** лаунчер → «Сохранения» → «Скачать все сохранения (.zip)»; или на странице игры (`play.html`) под кадром —
  «все сохранения (.zip)». Работает без файлов игры и при ошибке загрузки игры. В архиве — `saveNN.tsg` (слоты 1–10) и
  `cloud-backup/saveNN.tsg` (копии, заменённые версией из облака). Вернуть слот — «Положить свой .tsg» на лаунчере.
- **Если игра пишет «Сохранение … НЕ записано»** (красная полоса поверх кадра; в полном экране мышь освобождается сама):
  - причина «места» — нажмите «Скачать текущую партию (.tsg)» (партия из памяти вкладки, мимо хранилища), удалите ролики/музыку
    («Файлы игры» лаунчера или «забыть ролики» под кадром) и сохраните ещё раз;
  - «партию не удалось записать (ошибка формата: …)» — это ошибка игры, не браузера: файлом партию тоже не отдать (кнопка так и
    скажет), прежние слоты целы — скачайте «все сохранения (.zip)» и сообщите текст причины;
  - вкладку с партией не закрывайте, пока не скачали.
- **Запасной путь — DevTools:** F12 → Application (Приложение) → Storage → IndexedDB → `theocracy-saves` → `files`: ключи `save/save00.tsg`
  … `save/save09.tsg` (слоты 1–10). Скачать значение из DevTools нельзя, но можно в консоли:
  ```js
  const db = await new Promise(r => { const q = indexedDB.open('theocracy-saves'); q.onsuccess = () => r(q.result); });
  const s = db.transaction('files').objectStore('files');
  for (const k of await new Promise(r => { const q = s.getAllKeys(); q.onsuccess = () => r(q.result); })) {
    const v = await new Promise(r => { const q = db.transaction('files').objectStore('files').get(k); q.onsuccess = () => r(q.result); });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([v])); a.download = k.replace(/\//g, '_'); a.click();
  }
  ```
- Сохранения, «сделанные» в старой сборке после первого отказа записи (до починки ошибка не показывалась, и все следующие сохранения
  вкладки молча не выполнялись), не записаны нигде — их не вернуть; записанные до отказа — на месте.

## Вход через Google (замечания 72, 73)
- Посмотреть: лаунчер — шапка справа (на телефоне — строка под шапкой); `play.html` — полоса под кадром.
- Проверить живьём (нужен человек с аккаунтом Google), на сайте: «Войти через Google» → сразу окно Google → аккаунт → в шапке почта и
  «сохранения в облаке»; «Играть» → под кадром то же; «Выйти».
- Тесты: `playwright.cloud67.config.ts` (10), `playwright.launcher102.config.ts --project cloud` (3),
  `npx vitest run tests/launcher-account.test.ts tests/platform/cloud-privacy.test.ts`.
- Снимки (снимает `shots.ts`, в той же папке): `account-out`, `account-in`, `account-error` — лаунчер; `play-account-out`,
  `play-account-in`, `play-account-error` — `play.html`; все — wide, phone · ru; `account-out` ещё en.

## Иконка полного экрана (замечание 74)
- Посмотреть: `cd port && npx vite --port 5550` → <http://localhost:5550/play.html> (веб) и <http://localhost:5550/play.html?classic>.
  Иконка — в правом нижнем углу кадра; наведите мышь, щёлкните. В полном экране доведите курсор до того же угла и щёлкните — выход.
- Снимки — `~/workspace/theocracy/work/102-launcher/after-74/`:

| | Обычный | Под мышью | Полный экран | Полный экран, курсор на иконке |
|---|---|---|---|---|
| Веб, широкий | `web-wide.png` | `web-wide-hover.png` | `web-wide-fullscreen.png` | `web-wide-fullscreen-hover.png` |
| Веб, телефон | `web-phone.png` | `web-phone-hover.png` | `web-phone-fullscreen.png` | — |
| Классика, широкий | `classic-wide.png` | `classic-wide-hover.png` | `classic-wide-fullscreen.png` | `classic-wide-fullscreen-hover.png` |
| Классика, телефон | `classic-phone.png` | `classic-phone-hover.png` | `classic-phone-fullscreen.png` | — |

  В игре, 1920×1080: `web-1920x1080-province.png`, `web-1920x1080-realm.png`.
- Переснять: `cd port && LAUNCHER102_SHOTS=~/workspace/theocracy/work/102-launcher/after-74 npx playwright test -c
  playwright.launcher102.config.ts --project server -g "иконка полного"` — 7 тестов (два из них — ролики, без снимков).
- Юнит: `npx vitest run tests/launcher-fs-icon.test.ts` (без файлов игры, в `check:ci`).
- Старые e2e, где есть полный экран или страница игры (2026-12-27): `scale55` 18, `fb81` 5, `c105` 3, `fb89` 9, `fb90` 7, `sl105` 4,
  `cloud67` 10, проект dev точечно 36 — все зелёные. `wide53` — 22 из 23: упал `wide-matrix` 1920×1080, шаг 9 (за 0,5 с у края камера
  прошла 47 пикс. вместо 50). Отдельно он проходит, но не всегда: 3 из 4. Машина была занята другими этапами; скорость камеры
  в этом шаге с иконкой 122–404 пикс./с, без неё (`d2d3f075`) 107–388, по 6 прогонов. Порог теста — около 100. На `d2d3f075` сам тест
  не падал (2 из 2).
