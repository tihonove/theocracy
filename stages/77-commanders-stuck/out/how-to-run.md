# Этап 77 — как запустить и посмотреть

Всё из корня репозитория; сохранения человека — `~/workspace/theocracy/work/human-saves/` (в git не лежат; без них тесты
на `save07` пропускаются).

## Глазами (страница игры)
```
cd port && npx vite --port 5300
```
`http://localhost:5300/play.html`
- **Замечание 47, случай у входа.** «свой .tsg в слот» ← `save07.tsg` → Load → слот → Realm → правый щелчок по городу 35
  (под атакой, войско у входа 1). Подождать пару секунд, щёлкнуть командира в гуще войска, правый щелчок на землю:
  командир шагает через несколько кадров, отряд идёт за ним. Приказ сразу после входа — командир стоит дольше (у оригинала
  114 кадров), но в охрану не уходит и идёт.
- **Выгрузка сохранения.** Под строкой «свой .tsg в слот» — «скачать сохранение из слота»: выбрать слот, «скачать .tsg» —
  файл `saveNN.tsg` (слот 1 — `save00.tsg`). Пустой слот — «слот N пуст».

## Тесты этапа
```
cd port
npx vitest run tests/commanders-77*.test.ts tests/combat-appear-forest.test.ts tests/save-download.test.ts --maxWorkers=2
E2E_PORT=5301 npx playwright test -c playwright.c77.config.ts --workers=1   # one / early / box, строи F9–F12, повышенный F10, по врагу, по зданию, палатка
E2E_PORT=5303 npx playwright test -c playwright.dl77.config.ts              # сохранить → скачать → байты = слот
```
- `commanders-77-oracle.test.ts` — порт против записей эталона (save07, пр. 35): клетки всех 176 людей игрока по кадрам в
  прогонах one, early, box, ord144; первый шаг командира 760; цены шага 18 против записи at137-1.
- `commanders-77-castes.test.ts` — всадники, тревога, палатка, строи 0…3 (собранные `built/c77-alarm`, `c77-riders`, `c77-tent`).
- `commanders-77.test.ts`, `commanders-77-fight.test.ts`, `combat-appear-forest.test.ts` — юнит-тесты правок, состояние
  каталога `built/c77-entry`, детерминизм и сохранение.

## Глазами: собранные состояния
Лаборатория `http://localhost:5300/?view=play&state=built/c77-alarm` (и `c77-riders`, `c77-tent`) → «сохранить» → .tsg → на
`/play.html` «свой .tsg в слот» → Load → вход в 25 (у c77-tent — сначала отряд → правый по 25 → Tent → Pause).

## Набор перед сдачей (урок этапа)
```
cd port
npx tsc --noEmit
npx vitest run tests/late-missions.test.ts tests/playthrough tests/sound --maxWorkers=2
npx vitest run tests/commanders-77*.test.ts tests/combat*.test.ts --maxWorkers=2
npm run check:ci -- --maxWorkers=2
npx vitest run tests/*-lab.test.ts tests/lab-catalog.test.ts tests/perf72-states.test.ts --maxWorkers=2
```
Полный: `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock sh -c "cd port && npm run check -- --maxWorkers=2"`.

## Пробы в Node (`stages/77-commanders-stuck/src/`, запуск с `--import ./stages/77-commanders-stuck/src/alias.ts`)
- `scene-35.ts one|early|box` (`ORDER=N` — кадр приказа) — сцена против дайджеста эталона; `cmp-all.ts` — все люди по кадрам.
- `watch.ts <сохранение> <пров.> rand|<кадр:действие,…> [кадров] [сид]` — сторож «командир с приказом стоит»; пачка — `watch-all.sh`.
- `probe-castes.ts`, `castes-saves.ts` — те же приказы для героев, жрецов, погонщиков, всадников (`probe-castes.ts ~/workspace/theocracy/work/77-commanders-stuck/c77-riders 25`).
- `probe-77b.ts alarm|forms|tent|tenthuman|riders|march|save` — перебор захода 2 (тревога, строи, палатка, всадники); `march` пишет `work/77-commanders-stuck/c77-riders.tsg`.
- `cmp-look.ts`, `trace-bw.ts` — цены осмотра и трасса ожидания/обхода против записи.

## Записи эталона
Скрипты `oracle77.py`, `oracle77b.py`, `olib77.py`, дайджест `digest77.py`; только через блокировку
`~/workspace/theocracy/stages/0-oracle/out/lock`. Полные записи — `~/workspace/theocracy/work/77-commanders-stuck/oracle/`
(манифест — `out/manifest-oracle.sha256`), выжимки — `out/oracle/*.json`, `port/tests/data/commanders-77*.json`.

## Документы
`research.md` (причины, звенья, бой, сверки), `research-oracle.md` (записи), `research-browser.md` (путь человека, таблица
«кадр приказа → шаг»), `assumptions.md`, `differences.md`, `perf.md`.
