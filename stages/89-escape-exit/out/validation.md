# Этап 89 — вердикт валидатора

Дерево `7730bb1e` (от проверенного менеджером `15a3b2eb` отличается только `STAGE.md`), свежий контекст, 2026-12-22.

## Критерий 1. Таблица окон — ✅ выполнен

- **Код оригинала**, сверено самостоятельно по декомпиляту (`ghidra-out/theocracy.real/decomp.c`), больше 20 строк таблицы — все сошлись:
  - Transportation Panel FUN_08196c70: `piVar20 = piVar9 + 0xc2`, `piVar9[0xf1] = 1` (Escape); Notify 0x82d4a80 — `+0x4c = 1`.
  - Caravan Command Panel FUN_081ab710: `piVar8 + 0x10e`, `piVar8[0x13d] = 1` (Escape); Notify 0x82d8d00 — сообщение 5 закрывает без команды.
  - Storage 0x82d86a0 — p / Escape / Return с записью шести лимитов; Settings 0x816a930 — o / Escape / Return.
  - Diplomacy 0x815d750 — d, Close `+0xcb4 = 1`; кнопки диалогов (0x8161…) — Return / Escape.
  - Message History 0x82d3650 — l / Escape / Return; cUnitReq 0x82d9480 — Escape.
  - Province Info 0x807b7e0 — цикл: Return / i / Escape; TeamHandler 0x8180230 — Escape / t.
  - Пауза 0x82d0460 — BackSpace / Return; Character Info 0x80cb050 — пробел, Close — Escape.
  - Итоги боя 0x80fef90, цели миссии 0x8211080 — Escape / Return.
  - cVOMissionInfo 0x82110e0 — Ok Return; Back — Escape, только если Back есть.
  - cVOExit, cVOProvExit, cConfirmVO — Return / Escape; список слотов 0x819ea00 — Cancel Escape; титры 0x82d1ed0 — Escape / пробел.
  - Окно имени 0x819d6e0 — клавиш у Ok и Cancel не ставится.
  - `cVObject::ProcessTree`: сначала сам объект, потом дети, модальный ребёнок останавливает только соседей — объяснение
    «клавиша нижнего окна работает» верно. ~cPricesPanel (0x82d8590) снимает запирание времени.
- **Пропусков нет.** Прошёл по `RealmPanelsState`, `realmPanelStack`, `WindowsState`, `PanelsState`, `ShellState`, `app/missions`, титрам,
  `gameOver` и всем кнопкам exit/close/cancel/ok в `view/`: каждое окно есть в таблице (35 строк — сосчитал).
- **Эталон.** `sha256sum -c` манифеста: 135 из 135. Кадры `human/`: `trade` и `cmd` — окна открыты, `trade-escape` и `cmd-escape` — чистая
  карта, окна выхода нет; ход в `run.json` — щелчки и клавиши, как описано.
- **История.** `git log -S`: кнопки появились в f2ebbd56 / 4274ca04 и 0505ddcf, `hotkey` впервые — 5e748ba5. «Не работало никогда» верно.

Замечания (документ, на вердикт не влияют):
1. Столбец «Было»: у Diplomacy, SureBox и JewelBox «да — клавиши не менялись», а по `stages/69-hotkeys/out/hotkeys.md` §5 Escape
   и клавиши диалогов там починил этап 69. Нужно «с этапа 69».
2. «Каждая строка проверена в обоих режимах» — неточно: строк «Боковые панели» и «Ролики» в тестах этапа нет. Боковые панели я
   сверил только по коду порта: у их кнопок закрытия `hotkey` нет.

## Критерий 2. Починка — ✅ выполнен

- Дифф `52650295..HEAD -- port/src` — 6 файлов в `app/` и `view/panels/`; симуляция и ядро не тронуты.
- Окна каравана: `hotkey: KEY_ESCAPE` у самих кнопок — путь щелчка. Тест сравнивает клавишу и кнопку: список команд, байты
  `saveGame`, число запираний времени — равны. Storage поверх Province Info идёт через те же `closeStorage` / `closeInfo` и `info-ok`.
- **Сам в браузере**: своя проверка (не спека этапа), Chromium, порт 5422, `/play.html`, классика и веб, ошибок страницы 0.
  Одинаково в обоих режимах:
  - сведения о караване → Escape → Realm; переход каравана → Enter (ничего) → Escape → Realm; снимок — чистая карта;
  - Settings, Diplomacy, окно выхода → Escape; провинция: Province Info, Settings, TeamHandler → Escape;
  - пауза: Escape — ничего, Enter — закрыта.
- **Полный экран и захват.** `differences.md` соответствует `app/pointer-lock.ts`: настоящий keydown идёт игре, иначе одно нажатие
  после окна 300 мс; первый щелчок возвращает захват и игре не идёт. «Решено без человека» записано там и в журнале. Оба пути
  проходят в e2e; что сам Esc браузера автотестом не нажать, честно названо в `assumptions.md`.

## Критерий 3. Тесты — ✅ выполнен

- `vitest run tests/escape-89*.test.ts tests/hotkeys-69-*.test.ts tests/e2e-configs.test.ts --maxWorkers=2`: 11 файлов, 185 тестов, пропусков нет
  (записи эталона на месте, сверка кадров и окон шла).
- `escape-89-all.test.ts` — меню и 29 окон × 10 клавиш × 2 режима, `escape-89.test.ts` — ещё 6 окон каравана × 8 клавиш × 2 режима. Покрыты
  все окна таблицы, кроме названных в замечании 2; ролики — `video61-cues.test.ts` этапа 61.
- `E2E_PORT=5421 … playwright.fb89.config.ts`: 9 из 9 (2,0 мин), включая сохранение человека и оба пути полного экрана.
- `playwright.fb89.config.ts` — последний в списке `e2e-configs.test.ts`; во «Входящих» этапа 69 — две записи от 2026-12-22.
- Правки чужих тестов (`feedback-60-27`, `feedback-86-b`, `info-still-86`) меняют только способ закрыть окно, проверки не ослаблены.

## Критерий 4. Проверки — ✅ выполнен

- Сам: `tsc --noEmit` — чисто; `check:ci -- --maxWorkers=2` — 108 файлов, 993 прошли, 150 пропущены.
- По логам менеджера, сам не перезапускал: `check.log` — 574 файла (1 пропущен), 11540 тестов (4 пропущены), упавших нет, покрытие строк 99,06 %; `simall.log` — 57 файлов, 5613 тестов;
  `e2e.log` — 308 прошли, 6 пропущены; `e2e89.log` — 9 из 9. `check:sim` не гонял: его файлы входят в полный check.
- `git diff 15a3b2eb HEAD --stat` — только `STAGE.md`. Файлов игры и записей в git нет.

## Общий критерий: `out/assumptions.md` — ✅

Открытое ❓ одно (удержание Escape), 📖 и непроверенное перечислены.

## Итог: 4 из 4

Править желательно, но не обязательно: замечания 1 и 2 в `out/research.md`.
