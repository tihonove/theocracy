# Этап 36 — вердикт валидатора №1

Свежий контекст, 2026-11-29. Ветка `stage/36-feedback-6`, коммит `67e47ece`, база `065645bb`. Жирное валидатора —
`~/workspace/theocracy/work/36-feedback-6/check-validator-1.log`, `…/validator/e2e.log`.

| # | Критерий | Вердикт |
|---|---|---|
| 1 | Воспроизведение, сверка с эталоном, вердикт по строкам 15 и 16 | ✅ |
| 2 | Нет констант в коде | ✅ |
| 3 | Регрессионный тест на каждую правку (мутации) | ❌ (3 узкие дыры) |
| 4 | Состояния воспроизведения в каталоге и лаборатории | ✅ |
| 5 | `npm run check` зелёный, покрытие ≥ 90 % | ✅ |
| 6 | `assumptions.md` полон, итоги в `bugs.md` | ✅ |
| 7 | E2E вводом на `/play.html`, инструкция в `how-to-run.md` | ✅ |
| 8 | Не сломаны обязательные наборы | ✅ (замечание) |

## 1. Воспроизведение, эталон, вердикт — ✅
- Манифесты: `manifest-oracle-a.sha256` (28 строк) и `manifest-oracle-b.sha256` (47) — `sha256sum -c` из `~/workspace/theocracy`: всё OK.
  `b34-march-esc` (манифест этапа 34) — OK. Пересъёмка этапа 7 `manifest-port-saves.sha256` — из `work/`: обычные файлы OK,
  `Q/R.tsg` «тело с 0x40» (`tail -c +65`) — 8 из 8 OK. `place-s3-built/R.tsg` (эталон, по нему сверяется расстановка) в diff
  манифеста не менялся.
- `out/records/oracle-bld.json` совпадает по содержимому с `work/36-feedback-6/a/oracle-bld/result.json` (в манифесте), снят
  чтением памяти оригинала (`oracle_bld.py`: `+0x40e74`, `+0x40e44`). Кадры `placed.png` (пустая панель людей справа) и
  `site-2.png` (Lumberyard «Under Construction») смотрел глазами — как написано.
- Тесты сравнивают с эталоном, а не с собой: `feedback-36a` читает запись и сверяет сетки 433/304 точки (`compare(port, REC…)`),
  ход «стройка → раб → стройка»; `feedback-36b` читает `save00.tsg` эталона `b34-march-esc`, `b36-*` и `R.tsg` этапа 7, сверяет
  клетку и подклетку каждого. (Сверка с записью пропускается, если записи нет — записи есть, check прошёл с ними.)
- Звенья «у оригинала / в порте / вывод»: `feedback.md` (15а–15ж + правая кнопка), `feedback-b.md` (5 звеньев). Выборочно сверил
  с `readable/theocracy.real/cProvince.c` FUN_081e0510: событие 1 — `FUN_0813bde0(this+0x102cd,&local_6c)`, своя → `FUN_080bb1c0`,
  vslot 0x50, `FUN_081e0460(this,0x2a)` безусловно (при каждом щелчке); не своя/нет — только vslot 0x50 (выбор постройки не
  трогается); событие 2 — та же `local_6c` и `FUN_0813bde0`; case 5 → `0x2c`. Совпадает.

## 2. Константы — ✅
`balance-constants.test.ts` зелёный в полном check; `states/built/feedback-36{a,b}.ts` добавлены в `SPRINT4_FILES`. В diff
`port/src` новых чисел баланса нет (только `uv.x >= 0`, `?? true`).

## 3. Регрессионные тесты — ❌
Мутации — на месте, по одной, `git checkout -- src` после каждой (`git status` в конце чист). Скрипт —
scratchpad `mut/mut.py`, `mut/run.sh`.

| Мутация | Где | Тесты | Итог |
|---|---|---|---|
| C1 нет проверки непроходимой клетки | combat-orders `groupTargets` | 36b | 4 красных |
| C2 `moveOrders` без `c.terrain` | combat-orders | 36b | 3 |
| C3 правая: снова `buildingAt` (пиксель) | combat-orders `ordersAt` | 36a + combat-lab | 2 |
| C4 без защиты `uv ≥ 0` | combat-orders `ordersAt` | 36a + combat-lab | 1 (combat-lab «щелчок за картой») |
| C5 правая: клетка со сдвигом | combat-orders `ordersAt` | 36a + combat-lab | 2 |
| S1 сессия без `terrain` | session `orderCtx` | 36b | 3 |
| S2 `provinceTerrain(…, false)` — рамка края игнорируется | session `orderCtx` | 36b; затем 28 файлов с AppSession и правой кнопкой (362 теста) | **выжила** |
| S2b `edgeFramed ?? false` (только умолчание) | session | 36b + 34b | выжила — эквивалентна (в провинции `edgeFramed` всегда задан, step.ts) |
| S3 без `sidePlaced` в `placeMessage` | session | 36a + economy-panels-play | 3 |
| H1 `bChanged` вместо `bldClick` | shell | 36a | 1 |
| H2 0x2a никогда | shell | 36a | 1 |
| P1 `bldClick` не ставится | province-input | 36a | 3 |
| P2 мимо — выбор снимается | province-input | 36a | 2 |
| P3 ближний вид — постройка не ищется | province-input | 36a | 5 |
| P4 `nearClickCell` со сдвигом | province-input | 36a | 3 |
| P5 `farClickCell` без `toNear` | province-input | 36a — выжила; far-select | 1 (far-select) |
| P6 своя/чужая не проверяется | province-input | 36a; 25 файлов с `selectedBuilding` (807 тестов) | **выжила** — условие было до этапа |
| L1 нет `placeMan` людям с местом | placemen | 36b + placemen + 35b-place | 14 |
| L2 все «стоят заранее» (как было) | placemen | то же | 18 |
| L3 человек в постройке занимает клетку | placemen | то же | 1 |
| L4 подчинённые не «стоят» | placemen | то же | 1 |
| L5 работники не «стоят» | placemen | то же | 1 |
| L6 `skip` не учитывается при сборе `later` | placemen | то же; ещё 14 файлов (бои, миссии, сохранения, 199 тестов) | **выжила** |
| L7 `placeMan` и работникам/подчинённым | placemen | то же | 3 |
| L8 `placeMan` и людям в постройках | placemen | то же | 2 |
| L9 «работник» — место работы в любой провинции | placemen `working` | то же + 14 файлов | **выжила** |
| D1 старый `sideBuilding` | side.ts | 36a | 1 |
| D2 `sidePlaced` всегда → люди | side.ts | 36a | 1 |
| D3 `sideBuilding` не открывает панель | side.ts | 36a | 1 |

Выжившие:
- **S2 — настоящая дыра (узкая).** `session.ts:259` — `provinceTerrain(…, edgeFramed ?? true)`: передача рамки края в групповой
  приказ ничем не проверена. Если рамку не учитывать, щелчок у края мира в обычной провинции шлёт людей в клетки рамки вместо
  клетки щелчка — ни один тест не краснеет.
- **L6 — настоящая дыра (узкая).** `placemen.ts:281` `if (!l || skip?.(tribe)) return;` — что подчинённые и работники племени,
  которое ставит cBattleAI::Init, не занимают клеток. Тест «племя, пропущенное…» берёт одиночку без работы, а его `later` не касается.
- **L9 — настоящая дыра (узкая).** `placemen.ts:278` `bldIdx.has(m.workBuilding)` — «место работы именно в этой провинции».
  Тест «работник…» ставит место работы в этой же провинции, поэтому без проверки провинции результат тот же.
- P6 — строка не этого этапа: проверка `bd.tribe === playerTribe` была и в базе (`065645bb`), этап лишь переписал строку. Но
  название теста 36a «щелчок мимо постройки (и по чужой)…» обещает больше, чем проверяет: чужой постройки там нет.
- P5 — убита тестом `far-select` (в 36a щелчок левой больше не идёт через `farClickCell`).

Что нужно: три коротких юнита — `groupTargets`/`orderCtx` с клеткой рамки края (framed и без рамки); `placeVoidMen` со `skip`
и подчинённым/работником пропущенного племени в клетке одиночки; работник с местом работы в другой провинции.

## 4. Состояния — ✅
`fb36-site`, `fb36-site-half`, `fb36-sites`, `fb36-stacked`, `fb36-stacked-pair` — в `BUILT_STATES` (`states/built/index.ts`).
`lab-catalog` (`it.each(BUILT_STATES)` — собрать, сохранить, загрузить) зелёный в check. 36a/36b открывают каждое через
`openSession(parseAddress('view=play&state=built/…'))` и рисуют кадр; адрес строки 16 с `cmd=enterProvince` выведен в лог check.
Адреса из `how-to-run.md` совпадают с адресами в тестах.

## 5. Check — ✅
`ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock sh -c "cd port && npm run check"`, один раз, `EXIT=0`, 2273 с:
tsc чист; **335 файлов прошли, 1 пропущен; 6846 тестов прошли, 2 пропущены**. Покрытие All files: строки **98,73 %**
(операторы 96,11, ветви 88,01, функции 96,93). Изменённые модули: combat-orders 100 % строк, placemen 99,52, session 99,44,
shell 99,21, side.ts 100.

## 6. Допущения и bugs.md — ✅
Каждое ❓/📖 в добавленных строках diff `port/src port/states` (14 мест) отражено в `out/assumptions.md`: групповой приказ
по `provinceTerrain` 📖, правая кнопка по клетке следа 📖, `sideBuilding` при bldsel 📖, `sidePlaced` правой кнопкой 📖,
подчинённые и работники «стоят заранее» ❓, пропущенные племена 📖, стадия стройки / готовая постройка ❓. Метки 📖 у 0x2a и
`nearClickCell` закрыты эталоном (сетки, site-2). Снятые ❓ этапов 6, 7, 8 — убраны и из их `assumptions.md`; сводка этапа 30
пересобрана (`playthrough-assumptions` зелёный). В `sprints/bugs.md` у строк 15 и 16 — итог «этап 36: баг порта, исправлен»,
с причиной и ссылками.

## 7. E2E вводом — ✅
`E2E_PORT=5188 npx playwright test …feedback-36a-game… …feedback-36b-game… landing-game win-game camp-game --project=dev
--workers=1` — **7 из 7** (4,8 мин). Спеки прочитал: ввод — `page.mouse` (move/down/up, рамка — move со steps) и
`page.keyboard.press('F2'/'Escape')` по координатам холста; `window.theo` только читается. Утверждения по сути замечаний:
36a — после постановки `child = 'men'`, щелчок по стройке → `sel = стройка, child = 'bld'`, раб → стройка снова `bld`,
20 точек следа, мимо — выбор остаётся, F2; правая кнопка по углу следа → `workBuilding` = стройка. 36b — после выхода
41 в (117, 227), после входа `stacked = []` и 41 разная клетка; вариант (450, 470) — 11 в клетке щелчка. `how-to-run.md`:
шаги для человека понятны (клавиши, точки, что видно, что так и в оригинале).

## 8. Не сломано — ✅ (замечание)
`combat-rng-exact`, `magic-exact*`, `playthrough/p2-chain` (play-chain), `tests/sound/*`, кадровые тесты — в зелёном полном check;
e2e `landing-game`, `win-game`, `camp-game` — зелёные (п. 7). Изменения старых тестов и снимков — все в сторону эталона или с причиной:
`feedback-34b` 30 → 41 из 41; `placemen` — 17 сдвинутых сверяются с R эталона; `team-oracle`/`team-fight-oracle` `fixBarrierMen`
[55, 56, 762] → [] (проверка осталась строже); `sound dragon-1` — строка в строку без поблажки; `late-missions` m10 58829 → 58808
(эталон 58635); `RESIDUAL` кадров 974…3181 → 0…290; `feedback-hit` (враг по x ≥ 120), `35b-place B12` (счётчик с людьми с местом),
`combat-lab move-enter-building` (точка в клетке следа), `economy-panels-play` (сетку закрывает 0x2c), снимки `combat-lab` —
всё объяснено в `feedback.md` / `feedback-b.md`.
- Замечание: снимок `anim-lab/frames.json` (`anim-far-25`, `anim-swarm-25`) изменён, а объяснение есть только в журнале `STAGE.md`,
  в `out/` его нет. По сути объяснение то же, что у `combat-lab` (люди при входе встают по очереди), — нужна строка в `feedback-b.md`.
- 1 пропущенный файл в check — не из этого этапа (новые файлы 36a/36b пропусков не содержат).
