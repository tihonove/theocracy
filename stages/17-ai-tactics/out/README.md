# Этап 17 — тактический ИИ боя в провинции. Критерии → чем проверяется

Запуск и адреса — [how-to-run.md](how-to-run.md); разбор `cBattleAI` — [notes-battleai.md](notes-battleai.md); формулы → порт →
тест — [formulas.md](formulas.md); сценарии против эталона — [scenarios.md](scenarios.md); трасса ГСЧ с адресами (rndshim) —
[notes-rnd-shim.md](notes-rnd-shim.md); ГСЧ подготовки карты при входе — [notes-enter-rng.md](notes-enter-rng.md); допущения —
[assumptions.md](assumptions.md); записи эталона — `~/workspace/theocracy/work/17-ai-tactics/` (капитуляция `surrender/`,
шим `rnd/`, бой `battle/`, патруль `patrol/`, захват `capture/`) под манифестом
[manifest-scenarios.sha256](manifest-scenarios.sha256), сжатые срезы — [records/](records/). Все команды — из `port/`.
Модуль — `port/src/ai/tactics/` (за `AiModule.provinceFrame`); файлы этапа в чужих модулях: `port/src/combat/patrol.ts`
и точечные правки боя (`battle.ts`, `orders.ts`, `frame.ts`, `move.ts`, `live.ts`), состояния `states/built/ai-tactics.ts`.

## Последний полный прогон
- `npm run check` (валидатор, заход 2, 2026-11-15, коммит `25f0fcf`): **197 файлов, 3940 из 3940**, 2285 с; покрытие строк
  по каждому файлу этапа — как в списке ниже (все ≥ 94 %).
- `npm run check` (валидатор, заход 1, 2026-11-15, коммит `543dec0`, после слияния `main` с этапом 12): **196 файлов,
  3930 из 3930**; покрытие строк: всё 98,34 %, `src/ai/tactics` 96,22 % (порог 90 %). Тот же итог у менеджера этапа.
- После него (правки по заходу 1): добавлены только тесты `ai-tactics-teams.test.ts` (9) и тест запрета миссией в
  `ai-tactics-play.test.ts`; `src/` не менялся. Точечно одними тестами этапа (`npx vitest run tests/ai-tactics- --coverage
  --coverage.include='src/ai/tactics/**' --coverage.include='src/combat/patrol.ts'
  --coverage.include='src/combat/tactics-ops.ts'`): 15 файлов, 212 из 212; строки по файлам — `clusters` 97,5 %,
  `index` 100 %, `init` 96,68 %, `marks` 100 %, `priests` 100 %, `process` 99,32 %, `state` 100 %, `teams` 100 %,
  `combat/patrol.ts` 97,1 %, `combat/tactics-ops.ts` 94,57 %.

## Критерии
| № | Критерий | Чем доказан | Как проверить |
|---|---|---|---|
| 1 | Автомат `cBattleAI` разобран и реализован; у формул тесты | Разбор — [notes-battleai.md](notes-battleai.md) (Init, 13 состояний `Process`, структуры, строй, жрецы, захват, все вызовы ГСЧ). Код — `port/src/ai/tactics/` (`init`, `clusters`, `teams`, `process`, `marks`, `priests`). [formulas.md](formulas.md): Т1–Т29 — формула → адрес → функция порта → тест → статус; сторож `tests/ai-tactics-formulas-doc.test.ts`. Сверка с эталоном по вызывающим ГСЧ: `Process` B1 кадры 1…1067, B2 1…1072, B3 1…631 — целиком; нападающий ИИ K1 — Init 435, клетки 406 из 406, Process по циклам до кадра 1716, три захвата зданий — те же люди и здания. **Защита убежищ и патрули групп — мёртвый код оригинала** (установщики 0x805b950 / 0x805bd40 не вызываются, §9) — не реализованы, в assumptions; уход рабочих и рабов — в убежище (Star Pyramid) при Init. Патруль человека (mode 8) и K34 — [scenarios.md](scenarios.md) «Патруль»: P1 960 кадров, P2 935, P3 413 — **0 расхождений** | `npx vitest run tests/ai-tactics-*.test.ts`; сверка — `tests/ai-tactics-process-oracle.test.ts tests/ai-tactics-attack-oracle.test.ts tests/ai-tactics-clusters-oracle.test.ts --silent=false` (нужен `~/workspace/theocracy/work/`) |
| 2 | Вход в провинцию ИИ побитово с `enter-*` | [scenarios.md](scenarios.md) «Вход в провинцию», `tests/ai-tactics-enter-oracle.test.ts` (15 тестов): enter-31-escape (кадр 3) — списки отрядов и одиночек, Comm1 №550/724/750, призраки повышенных, 20 рабочих в Star Pyramid побитово, каста/опыт/сытость 181 из 181, **клетки 181 из 181**, ГСЧ Init 193 (= шиму B3); enter-31-emulate (кадр 5) — то же, клетки 169 из 181; enter-32-escape (кадр 611) — клетки 120 из 128, ГСЧ 136. Расхождения клеток объяснены: снимок позже Init, члены отрядов уже идут к местам в строю. Люди игрока из точки входа — 24 из 24. ГСЧ вида до Init (панель 2, подготовка карты 1682 / 1333, радар) порт не тратит — тест ставит ГСЧ записи ([notes-rnd-shim.md](notes-rnd-shim.md), [notes-enter-rng.md](notes-enter-rng.md), assumptions) | `npx vitest run tests/ai-tactics-enter-oracle.test.ts tests/ai-tactics-rnd.test.ts tests/ai-tactics-enter-rng.test.ts --silent=false` |
| 3 | Капитуляция: ≥ 4 сценариев против эталона, включая п. 6 `ai.md` | [scenarios.md](scenarios.md) «Капитуляция»: **6 сценариев** С-1…С-6 (10 на 1 — сдача ✅ п. 6; 1 на 10 — нет ✅ п. 6; R = 9 — нет; герой: R = 10 — нет, R = 20 — сдача; испанцы — нет при R = 10, 21) + С27 этапа 8 (сдача игрока); кадры проверок, R, кадр и сторона сдачи — порт = эталону, разница 0; период `trunc(20 + 31·Rnd)` — ГСЧ записи. Находка: при гибели всех своих «Player surrenders.» не бывает | `npx vitest run tests/ai-tactics-surrender.test.ts --silent=false` |
| 4 | Лаборатория «бой против ИИ», ≥ 5 состояний, на заглушках | Вид `combat` этапа 8 с `modules=combat=original,ai=original` (экономика, магия, Realm, миссии — `stub`); **6 состояний** `states/built/ai-tactics.ts`: `ai-small`, `ai-medium`, `ai-full`, `ai-raid`, `ai-surrender`, `ai-patrol` (адреса — [how-to-run.md](how-to-run.md) §1). `tests/ai-tactics-lab.test.ts`: каждое — открывается, модули — как сказано, кадр не пуст, после входа боевой ИИ (Axocopan), Comm1 с отрядом, за 300 тактов ИИ сближается с игроком или бой; `ai-surrender` — событие `surrender`. e2e `tests/e2e/ai-tactics-lab.spec.ts` (7 из 7) | `PORT=5192 npm run dev` → `http://localhost:5192/?view=combat&modules=combat=original,ai=original&state=built/ai-small&cmd=enterProvince:province=31&play=1&speed=4`; `npx vitest run tests/ai-tactics-lab.test.ts` |
| 5 | ГСЧ +4 при выходе (Е1 этапа 10) объяснён | ✅ [notes-rnd-shim.md](notes-rnd-shim.md) «Находка 1»: запись шимом `rnd/e1-emulate`, `rnd/e1-escape` — 4 вызова `cMan::ctorNew` ← `cMitemObj` ← `cProvince::vslot52` внутри `Province_BattleTurn`: гибнет герой игрока №768 с 2 предметами, каждый — `cMitemObj` (2 Rnd конструктора); 4 = 2 × 2. Тест `tests/ai-tactics-rnd.test.ts` «Е1» | `npx vitest run tests/ai-tactics-rnd.test.ts` |
| 6 | Констант баланса нет; `check` зелёный; покрытие ≥ 90 % | Сторож `tests/balance-constants.test.ts` (модуль `ai-tactics` — слой sim в `src/modules.ts`; K34 — `params.MIN_WALK_STAMINA_PERCENT`); порог покрытия 90 % строк на `src/ai/tactics` — `vitest.config.ts` по `MODULES`. Итог полного прогона — раздел «Последний полный прогон» | `npm run check` |
| 7 | `assumptions.md` полон; `how-to-run.md` | [assumptions.md](assumptions.md): таблицы «Тактический ИИ» и «Капитуляция, вход, патруль, лаборатория», блок «❓ в коде» (сторож `tests/assumptions.test.ts`, `npm run gen:assumptions`); [how-to-run.md](how-to-run.md) | `npx vitest run tests/assumptions.test.ts` |

## Записи эталона этапа
| что | где | срез | тест |
|---|---|---|---|
| капитуляция С-1…С-6 | `work/17-ai-tactics/surrender/` | `records/surrender.json` | `ai-tactics-surrender.test.ts` |
| шим ГСЧ: check, Е1 ×2 | `work/17-ai-tactics/rnd/` | `records/rnd-e1.json` | `ai-tactics-rnd.test.ts` |
| бой с ИИ B1–B3 (армия 20/60/158) | `work/17-ai-tactics/battle/` | `records/rnd-battle.json` | `ai-tactics-rnd.test.ts` (вход); `ai-tactics-process-oracle.test.ts`, `ai-tactics-clusters-oracle.test.ts` |
| патруль P1–P3 | `work/17-ai-tactics/patrol/` | `records/patrol.json` | `ai-tactics-patrol.test.ts` |
| захват зданий отрядом ИИ K1 | `work/17-ai-tactics/capture/K1` | `records/capture-ai.json` | `ai-tactics-attack-oracle.test.ts` |
