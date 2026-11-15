# Этап 17 — тактический ИИ боя в провинции. Критерии → чем проверяется

Запуск и адреса — [how-to-run.md](how-to-run.md); разбор `cBattleAI` — [notes-battleai.md](notes-battleai.md); формулы → порт →
тест — [formulas.md](formulas.md); сценарии против эталона — [scenarios.md](scenarios.md); трасса ГСЧ с адресами (rndshim) —
[notes-rnd-shim.md](notes-rnd-shim.md); ГСЧ подготовки карты при входе — [notes-enter-rng.md](notes-enter-rng.md); допущения —
[assumptions.md](assumptions.md); записи эталона — `~/workspace/theocracy/work/17-ai-tactics/` (капитуляция `surrender/`,
шим `rnd/`, бой `battle/`, патруль `patrol/`, захват `capture/`) под манифестом
[manifest-scenarios.sha256](manifest-scenarios.sha256), сжатые срезы — [records/](records/). Все команды — из `port/`.
Модуль — `port/src/ai/tactics/` (за `AiModule.provinceFrame`); файлы этапа в чужих модулях: `port/src/combat/patrol.ts`
и точечные правки боя (`battle.ts`, `orders.ts`, `frame.ts`, `move.ts`, `live.ts`), состояния `states/built/ai-tactics.ts`.

## Критерии
| № | Критерий | Чем доказан | Как проверить |
|---|---|---|---|
| 1 | Автомат `cBattleAI` разобран и реализован; у формул тесты | ✍ (дописывает менеджер) — [notes-battleai.md](notes-battleai.md), [formulas.md](formulas.md); патруль человека (mode 8) и K34 — [scenarios.md](scenarios.md) «Патруль»: P1 960 кадров, P2 935, P3 413 — **0 расхождений**; повторный вход — K34 (ST 9600) и точка пути = эталону | `npx vitest run tests/ai-tactics-*.test.ts`; патруль — `npx vitest run tests/ai-tactics-patrol.test.ts --silent=false` |
| 2 | Вход в провинцию ИИ побитово с `enter-*` | ✍ — [scenarios.md](scenarios.md) «Вход в провинцию»; ГСЧ входа по вызывающим (кадр 0): SpawnArmy, подготовка карты 19 + птицы + 970 (= 1682), Init 1/1/2/2 (B1–B3: 28/72/193), радар 102704, панель 2 — [notes-rnd-shim.md](notes-rnd-shim.md) «Находка 3», `tests/ai-tactics-rnd.test.ts`, `tests/ai-tactics-enter-rng.test.ts` | `npx vitest run tests/ai-tactics-enter-oracle.test.ts tests/ai-tactics-rnd.test.ts tests/ai-tactics-enter-rng.test.ts` |
| 3 | Капитуляция: ≥ 4 сценариев против эталона, включая п. 6 `ai.md` | [scenarios.md](scenarios.md) «Капитуляция»: **6 сценариев** С-1…С-6 (10 на 1 — сдача ✅ п. 6; 1 на 10 — нет ✅ п. 6; R = 9 — нет; герой: R = 10 — нет, R = 20 — сдача; испанцы — нет при R = 10, 21) + С27 этапа 8 (сдача игрока); кадры проверок, R, кадр и сторона сдачи — порт = эталону, разница 0; период `trunc(20 + 31·Rnd)` — ГСЧ записи. Находка: при гибели всех своих «Player surrenders.» не бывает | `npx vitest run tests/ai-tactics-surrender.test.ts --silent=false` |
| 4 | Лаборатория «бой против ИИ», ≥ 5 состояний, на заглушках | Вид `combat` этапа 8 с `modules=combat=original,ai=original` (экономика, магия, Realm, миссии — `stub`); **6 состояний** `states/built/ai-tactics.ts`: `ai-small`, `ai-medium`, `ai-full`, `ai-raid`, `ai-surrender`, `ai-patrol` (адреса — [how-to-run.md](how-to-run.md) §1). `tests/ai-tactics-lab.test.ts`: каждое — открывается, модули — как сказано, кадр не пуст, после входа боевой ИИ (Axocopan), Comm1 с отрядом, за 300 тактов ИИ сближается с игроком или бой; `ai-surrender` — событие `surrender`. e2e `tests/e2e/ai-tactics-lab.spec.ts` (7 из 7) | `PORT=5192 npm run dev` → `http://localhost:5192/?view=combat&modules=combat=original,ai=original&state=built/ai-small&cmd=enterProvince:province=31&play=1&speed=4`; `npx vitest run tests/ai-tactics-lab.test.ts` |
| 5 | ГСЧ +4 при выходе (Е1 этапа 10) объяснён | ✅ [notes-rnd-shim.md](notes-rnd-shim.md) «Находка 1»: запись шимом `rnd/e1-emulate`, `rnd/e1-escape` — 4 вызова `cMan::ctorNew` ← `cMitemObj` ← `cProvince::vslot52` внутри `Province_BattleTurn`: гибнет герой игрока №768 с 2 предметами, каждый — `cMitemObj` (2 Rnd конструктора); 4 = 2 × 2. Тест `tests/ai-tactics-rnd.test.ts` «Е1» | `npx vitest run tests/ai-tactics-rnd.test.ts` |
| 6 | Констант баланса нет; `check` зелёный; покрытие ≥ 90 % | ✍ — сторож `tests/balance-constants.test.ts`; K34 — через `params.MIN_WALK_STAMINA_PERCENT` | `npm run check` |
| 7 | `assumptions.md` полон; `how-to-run.md` | ✍ — [assumptions.md](assumptions.md); [how-to-run.md](how-to-run.md) | `npx vitest run tests/assumptions.test.ts` |

## Записи эталона этапа
| что | где | срез | тест |
|---|---|---|---|
| капитуляция С-1…С-6 | `work/17-ai-tactics/surrender/` | `records/surrender.json` | `ai-tactics-surrender.test.ts` |
| шим ГСЧ: check, Е1 ×2 | `work/17-ai-tactics/rnd/` | `records/rnd-e1.json` | `ai-tactics-rnd.test.ts` |
| бой с ИИ B1–B3 (армия 20/60/158) | `work/17-ai-tactics/battle/` | `records/rnd-battle.json` | `ai-tactics-rnd.test.ts` (вход); `Process` — второй реализатор |
| патруль P1–P3 | `work/17-ai-tactics/patrol/` | `records/patrol.json` | `ai-tactics-patrol.test.ts` |
| захват зданий отрядом ИИ K1 | `work/17-ai-tactics/capture/K1` | `records/capture-ai.json` | сверка — второй реализатор (состояние 12 `Process`) |
