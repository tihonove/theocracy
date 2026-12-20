# Этап 81 — что запустить и посмотреть

## Посмотреть глазами (путь человека)
1. `cd port && npm run dev` → лаборатория `/?view=play&state=built/hk69-battle` → «сохранить .tsg».
2. `/play.html` (веб-режим) или `/play.html?classic`: «открыть .tsg» → Load → слот 1 → Realm → правый щелчок по своей
   провинции (25, Halls of Freedom). Через несколько секунд свой мечник получает удар — **кнопка боя мигает на нижней полосе
   справа** (классика — (610, 578); веб — там же от правого края кадра). Щелчок по ней или клавиша `w` — камера к месту боя;
   курсор над ней — в полосе строка `battle_button`.
3. Полный экран (Alt+Enter в провинции) — включает и захват курсора: курсор игры доводится до кнопки на нижней полосе справа,
   щелчок — камера к бою (так же, как без захвата).

## Тесты
- `cd port && npx vitest run tests/battle-button-81.test.ts` — место в кадре (классика; веб 800/1066/1422/1440), регион щелчка,
  щелчок, подсказка, «тот же ввод — то же состояние»; виртуальный курсор захвата доходит до кнопки (кадры 800…1440, масштаб 0,75…2,4). `SHOTS81=<каталог>` — заодно PNG кадров.
- `cd port && npx vitest run tests/battle-oracle-81.test.ts` — сверка с записью эталона (место до пикселя = картинка порта,
  мигание 3 из 5, счётчик 100 / −1 за кадр, w и щелчок). Сжатая запись — `port/tests/data/oracle-81-battle.json` (в git); кадры эталона (`work/81-feedback-18/oracle/`,
  манифест `out/manifest-oracle.sha256`) — нет на диске → проверки по кадрам пропускаются.
- `cd port && npx vitest run tests/hotkeys-69-keys2.test.ts tests/hotkeys-69-web.test.ts` — тесты этапа 69 с новым местом.
- e2e (свой дев-сервер, порт 5340): `cd port && E2E_PORT=5340 npx playwright test -c playwright.fb81.config.ts`
  (5 прогонов: классика, веб 800/1066/1422, полный экран 1280×720 — щелчок под захватом курсора; `SHOTS81=<каталог>` — снимки страниц; снято в `~/workspace/theocracy/work/81-feedback-18/after-browser/`).

## Записи эталона (пересоздать)
```
ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/81-feedback-18/src/oracle81.py run battle
ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/81-feedback-18/src/oracle81.py run freeze
ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/81-feedback-18/src/oracle81.py run keys
python3 -I stages/81-feedback-18/src/oracle81.py digest   # → port/tests/data/oracle-81-battle.json, out/manifest-oracle.sha256
```
Снимки «до» / «после» (рендер сессии в Node) — `~/workspace/theocracy/work/81-feedback-18/{before,after}/`.
