# Этап 44 — мутации

Каждая правка поведения в `port/src` (и метрики арены) ловится тестом: правку портили временным скриптом (в git не кладётся;
файл возвращался на место), запускали указанный тест (`npx vitest run <тест> --maxWorkers=2`), после возврата — зелёный.
Для страницы — e2e `tests/e2e/ai2-game.spec.ts` (дев-сервер на 5192) проходит на правке.

## Кусок А (2026-12-01)

| № | Мутация | Где | Что упало |
|---|---|---|---|
| 1 | `think` своего племени не отдаёт `ai2Materialize` | `src/ai2/index.ts` | `materialize.test.ts` — think, «в такте: первые сутки», «ест и рождает» |
| 2 | вход игрока в провинцию своего племени без материализации | `src/ai2/index.ts` `provinceEnter` | `seam.test.ts` — вход в 22 |
| 3 | материализация без шага 0 (`aiEmpireStep`) | `src/ai2/materialize.ts` | `materialize.test.ts` — падение (OOM: `SpawnArmy` из мусорных армий `0xAAAAAAAA` init.dat) |
| 4 | не обнулять `armyRemainder` | `materialize.ts` | `materialize.test.ts` — «команда… сохранение партии оригинала» (сначала была зелёной: на `init.dat` остатки после шага 0 и так 0 — тест добавлен) |
| 5 | материализовать и запертые миссией провинции | `materialize.ts` | `materialize.test.ts` — «ровно функции оригинала» |
| 6 | признак «материализовано» без `armyRemainder` | `materialize.ts` `isMaterialized` | `materialize.test.ts` — признак из мира |
| 7 | `ai2Materialize` исполняется для чужого племени | `src/ai2/index.ts` `command` | `materialize.test.ts` — «команда: чужому» |
| 8 | `link` реестра пустой (экономика своих провинций не идёт) | `src/registry.ts` | `materialize.test.ts` — сборка, «ест и рождает» |
| 9 | `ownRuns` без запертых миссией | `src/registry.ts` | `materialize.test.ts` — `runs` при ai=own |
| 10 | `link` меняет экономику и при `ai=original` | `src/registry.ts` | `materialize.test.ts` — «ai=original — экономика оригинала как была» |
| 11 | `resolveModules` не зовёт `link` | `src/core/seams.ts` | `materialize.test.ts` — сборка, «ест и рождает» |
| 12 | свободные места без вычета назначенных | `src/ai2/observe.ts` | `observe.test.ts` — assignWorkers |
| 13 | едоки и у провинции чужого владельца | `observe.ts` | `observe.test.ts` — «чужое племя» |
| 14 | ученики школы — как работники | `observe.ts` | `observe.test.ts` — школа |
| 15 | казарма — цепочка «школа» | `src/registry.ts` `chainOf` | `observe.test.ts` — знание правил |
| 16 | `WriteIo.u16` — прежний `this.dv.setUint16(this.room(2), …)` | `src/core/save/io.ts` | `save-io-grow.test.ts` — u16 на границе 1 МиБ |
| 17 | опция «набор страницы» не добавляется | `src/app/ai-choice.ts` | `ai-choice.test.ts` |
| 18 | предупреждение о неизвестном `?ai=` не выводится | `ai-choice.ts` | `ai-choice.test.ts` |
| 19 | `Math.random()` в файле `src/ai2` | `src/ai2/province.ts` | `guards.test.ts` — детерминизм |
| 20 | С-1 без условия «склады полны» | `scripts/arena-lib.ts` `countCapped` | `arena.test.ts` — С-1 |
| 21 | голодные смерти и рождения не считаются | `scripts/arena-lib.ts` | `arena.test.ts` — метрики хозяйства |

Не мутация, а сверка: `node scripts/arena.ts --years 10 --ai original --seeds 42,7,1001,2024,31337` — побайтно равен
`stages/43-ai2-design/out/arena-baseline.json` (`original`, без `wallMs`): при `ai=original` поведение не изменилось.
