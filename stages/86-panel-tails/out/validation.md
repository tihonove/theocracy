# Этап 86 — валидация

Дата: 2026-12-21. HEAD: 1e412b4e (ветка `stage/86-panel-tails`, `main` fc6b7825 влит). Валидатор — свежий контекст.

**Итог: 5 из 5 ✅.** Мутационное тестирование не проводилось (решение человека).

## Быстрые проверки (без блокировки)
- `npx tsc` — 0 ошибок.
- `npm run check:ci -- --maxWorkers=2` — 108 файлов, 987 passed / 150 skipped.
- `npx vitest run tests/panel-tails-86a.test.ts tests/feedback-86-b.test.ts` — 2 файла, 14 passed.
- Манифесты: `sha256sum -c out/manifest-a.sha256` (из `~/workspace/theocracy`) — 15/15 OK; `out/oracle-b.sha256`
  (из `work/86-panel-tails`) — 19/19 OK.

## Прогоны под блокировкой (`ORACLE_LOCK_TIMEOUT=10800 …/0-oracle/out/lock sh -c "cd port && …"`, по одному)
- `E2E_PORT=5392 npx playwright test -c playwright.fb86a.config.ts` — **4 passed** (1.2m).
- `E2E_PORT=5392 npx playwright test -c playwright.pp76.config.ts pyramid-priest-76-game --repeat-each=10` — **20 passed** (9.6m).
- `E2E_PORT=5392 npx playwright test -c playwright.fb78g.config.ts` — **2 passed** (24.8s).
- `npm run check:sim` — **473 файла (472 passed, 1 skipped), 5336 passed / 4 skipped**.
- `npm run check:sim:all` — **57 файлов, 5595 passed**.
- Остальные — ниже.

## Критерий 1. А — как у оригинала — ✅
- Декомпилят (сам): `_other/08070000-0807ffff.c` `FUN_0807b7e0` (стр. 2694…): цикл `cScreen::BeginRefresh` (стр. ~3957) …
  `cVObject::RefreshTree` … `cScreen::EndRefresh` (стр. ~4206), свой экран `cIntuition::ActivateScreen`; в диапазоне
  2687–4400 нет ни `FUN_081da420` (`cProvince::Do`), ни `FUN_081a3a70`. Вызовы `FUN_081da420` во всём декомпиляте — ровно два:
  `cProvince.c:10541` (окно построений) и `_other/080b0000-080bffff.c:3144` (цикл провинции) — совпадает с `research-a.md` §1.
- Эталон: `work/86-panel-tails/oracle-a/info-hold10/points.json` (sha256 по манифесту — OK): pf 156 → 156, rnd 81 910 → 81 910
  за 10,2 с под окном; до окна +91 кадр за 3 с, после закрытия +91 за 3 с. Кадр `info-held.png` — открытый Province Info
  (Halls of Freedom). Выжимка `port/tests/data/fb86a-oracle.json` совпадает с записью.
- Таблица окон (`research-a.md` §3): 9 строк, оригинал / порт до / после, пометки 📖/✅/❓; звук и музыка под окном — 📖 с
  причиной (§1, `assumptions.md`). Province Info из Realm — ✅ ссылкой на этап 14.

## Критерий 2. А — починка — ✅
- Правка `port/src/app/session.ts` (`infoStill`, `stepGame(still ? 0 : dtUs)`, камера стоит, `sound.tick(dtUs)`, музыка `null`)
  — только оболочка; `port/src/core` и модули симуляции этапом не тронуты (`git diff 20bc9cca 239a5b59 -- port/src/` — `app/session.ts`, `app/sound.ts`).
- Тесты `tests/panel-tails-86a.test.ts` (классика и веб): Δкадров = 0, ГСЧ и состояние (JSON + .tsg) неизменны под окном 10 с +
  рваные такты; «окно 10 с» ≡ «окно на один такт» после закрытия (тот же ввод — то же состояние); Storage Limit под окном
  исполняется; .tsg под окном не меняется, чтение-запись байт в байт; музыка null. Прогнал — зелёные.
- Замер: `work/86-panel-tails/measure-a-save0{1,2}-p16-{classic,web}.json` (сам открыл save01 classic: Info tickMs 18,88 → 1,81,
  renders 36 → 0, отклик медиана 81,6 → 12,2 мс), браузер — `e2e-a-*.json` и e2e `info-still-86-game` (4 passed у меня).
- Другие окна: таблица §3, расхождений того же рода нет; e2e `governor-78-48-game` переведён на ожидание условия (2 passed).

## Критерий 3. Б — звук — ✅
- Декомпилят (сам): `cRealmMenu.c:2440–2446` — `SetSoundSrv` только у +0x554/+0x644/+0x734/+0x824 (exit/storage/info/save),
  у +0x914 (Diplomacy) и +0xa04 (Settings) нет; `cVOBldPalace.c:217` — единственный `SetSoundSrv`, объект +0x620 (Upgrade,
  стр. 108), Governor +0x530 без сервера; `cVOBldPyramid.c:328,356` — SetSoundSrv при подключении (Ceremony/Sacrifice со звуком);
  в `FUN_0807b7e0` `SetSoundSrv` нет (Exit/Limit Province Info тихие).
- Эталон `work/86-panel-tails/runs/b86-sound-1/sound.log` (манифест OK): Governor — одна строка `play srv=1 governor.wav`
  (ms 6171), button1 srv 0 нет; Settings/флажки/радио/Diplomacy/Limit/Exit — строк нет; контроль Ok, Close, Info, Storage —
  `play srv=0 button1`. Таблица `research-b.md` §1 покрывает строки ❓ и «Кандидаты вне таблицы» `research-54.md` этапа 83.
- Порт: `sound.ts` `SILENT_BUTTONS`; тест `tests/feedback-86-b.test.ts` (список + путь эталона щелчками) — зелёный.
- Этап 83: запись во «Входящие» `stages/83-feedback-20/STAGE.md` (что снимается из `assumptions.md`), чужой `out/` не правлен.

## Критерий 4. В — шаткий e2e — ✅
- `pyramid-priest-76-game.spec.ts` (ea5c6540): `untilFrames(3/2)` + `expect` → `expect.poll` выделения, `slid`, `expect.poll`
  назначения; проверка не ослаблена (то же условие `[1, idx]`).
- Журнал `STAGE.md` и `research-v.md`: 20 из 20. Сам прогнал `--repeat-each=10` — 20 passed (10 классика + 10 веб).

## Критерий 5. Проверки — ✅
Всё на HEAD 1e412b4e (`origin/main` fc6b7825 — предок HEAD; от слияния 27f105b5 до HEAD меняются только документы этапа).
- `tsc` — 0 ошибок; `check:ci` — 987 passed.
- Под блокировкой: `check:sim` — 5336 passed; `check:sim:all` — 5595 passed (на слитом дереве — у этапа их не было, теперь есть).
- `npm run check -- --maxWorkers=2` (под блокировкой, 16:40–18:16) — rc 0: **566 файлов passed (1 skipped), 11 383 passed / 4 skipped**;
  покрытие `All files` — строки **99,05 %**, операторы 96,73 % (порог 90 % строк — выполнен).
- Свои e2e: fb86a 4/4, pp76 ×10 20/20, fb78g 2/2. Общий e2e `E2E_PORT=5392 npx playwright test` — **297 passed, 6 skipped, 0 failed** (33,7 мин).
- Документы: `research*.md`, `assumptions.md`, `differences.md`, `how-to-run.md`, манифесты — на месте.

## Замечания (на вердикт не влияют)
1. Замеры `work/86-panel-tails/measure-a-*.json`, `e2e-a-*.json` и `b-sound-1.out` не внесены в манифесты (`manifest-a.sha256`
   покрывает только `oracle-a/info-hold10`) — по правилу «в `out/` манифест того, что не в git» стоит добавить.
2. Замер на большой провинции — только save01/02 (save06/07 не вошли, причина названа в `research-a.md` §4). Критерий
   перечисляет их через «/», одного-двух сохранений достаточно.
3. ❓ первый кадр провинции после закрытия окна — через остаток прежнего (≤ 83 мс) — названо в `assumptions.md` и `differences.md`.
4. Письмо, Trade, TeamHandler (Б) — только 📖; критерий требует ✅ лишь для Governor и одной кнопки Realm — выполнено.
5. Окна миссий в таблице А — ❓ со ссылкой на этап 12; цикл не разбирался.
