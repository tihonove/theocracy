# Этап 41 — вердикт валидатора (заход 1)

Дата: 2026-12-02. Дерево: `a1ede1a2051c843a1696cf3af4a2824cc58de076` (ветка `stage/41-verify-tails`, `main` влит).
Валидатор не видел рассуждений реализаторов; всё ниже — свои прогоны. Логи — `~/workspace/theocracy/work/41-verify-tails/`:
`check-val1.log` (полный check), `e2e-val1.log`, `mut-val1.{json,log}` и `mut-val1b.{json,log}` (мутации), `val-rerec/` (пересъёмка).

## Что запускал
- **Полный check** под блокировкой эталона, `--maxWorkers=2`: `tsc` чист; **387 файлов, 7610 тестов зелёные**, 1 файл / 2 теста пропущены;
  строки **98,87 %** (все файлы); новые и правленые модули симуляции: `jaguar.ts` 100, `mapedit.ts` 100, `core/fog.ts` 100,
  `m03.ts` 100, `m11.ts` 98,4, `autobattle.ts` 98,7, `realm/province.ts` 96,9, `grid.ts`/`battle.ts`/`capture.ts` 100 % строк. EXIT 0.
- **e2e** (`E2E_PORT=5192 --project=dev --workers=1`): `landing-game`, `win-game`, `camp-game`, 12 × `feedback-*-game`,
  5 × `verify-41*-game` — **35 passed (14,6 мин)**.
- **Манифесты**: `sha256sum -c` по `out/manifest-part-{a,b,d,g}.sha256` (от `~/workspace/theocracy`) и `-part-v` (от `work/`) — все файлы совпали.
- **Пересъёмка эталона**: сцена `d-wall` снята заново скриптом этапа (`src/d_oracle.py`, обёртка — свой каталог
  `work/41-verify-tails/val-rerec/`, записи этапа не тронуты) под блокировкой этапа 0, срез тем же `slice_scene`. Против
  `out/records-d/d-wall.json`: карта «до» — побитово; «после» и «после прохода» — тип клетки [0] и тайл [2..3] всех клеток, тип
  клеток людей, барьер маршрута — совпали (новые тайлы (0x28,0x5f)=0x6c, (0x28,0x60)=0x19e, (0x29,0x61)=0x65); различается только
  байт [4] части клеток (тест его не сравнивает) и номера кадров/ГСЧ (живой эталон зависит от времени); пути 17 и 16 клеток — клетка в клетку.
- **Мутации** (кр. 3): 32 свои мутации (V01–V32) по 20 файлам `port/src`, многие — не из `out/mutations.md`; см. таблицу ниже.
  После каждой — `git checkout -- <файл>`; в конце `git diff -- port/src` пуст, `git status` чист.

## Вердикты

| кр. | вердикт | как проверял / доказательства |
|---|---|---|
| 1 | ✅ | `out/part-{a,b,d,g,v}-*.md`: по каждому пункту «Свои» — таблицы звеньев «у оригинала / в порте / вывод» с адресами функций, сверка сценой и итог («исправлено / так и было / нельзя сверить — почему»); сводка — `scenarios.md` «Критерии 9–17: итог». |
| 2 | ✅ | `tests/balance-constants.test.ts` (сторож: каждое число в модулях симуляции — `params.*` или пометка «число:») зелёный в полном check; просмотр diff: новые числа (`WALL_DOWN`, `NEIGHBOURS`, `WILD`, `C_NATURE_PRIEST`, `VOID_POS`…) — с пометками и адресом источника; `JAGUARMAXDISTANCE` — из `params`. |
| 3 | ❌ | Сценариев против эталона 26 (≥ 10); тесты сравнивают порт с записью эталона (`b41-missions`: `run.daily` vs запись, люди/герои/предметы vs `inside1` эталона; `verify-41a-annex` — vs `annexed.tsg`; `verify-41d-wall` — vs память эталона), каждое `known` объяснено в `scenarios.md`/`part-*.md` (ГСЧ визита, рамка края мира — «Входящие» этапа 39 есть). **Но мутации: 2 неэквивалентные выжили** (V28, V27 — ниже). Итог 32: 25 красных, 5 эквивалентны (обоснование ниже), 2 выжили. |
| 4 | ✅ | 24 состояния (`port/states/battles/{a41,b41,d41,g41,v41}-*.json`, `built/g41-*`), адреса — `how-to-run.md`; лабораторные тесты `b41-lab`, `verify-41d-lab`, `verify-41g-lab`, `verify-41v-lab`, лаборатория в `verify-41a-annex` — зелёные в полном check. |
| 5 | ✅ | Полный check EXIT 0, 7610 тестов, строки 98,87 %, модули этапа ≥ 96 %. |
| 6 | ⚠️ | `out/assumptions.md` подробный; вычёркивания в `sprints/sprint-4.md` (этап 35 п. 4–6, этап 36 п. 3, 5, 6) — со ссылками на этап. Не перечислены ❓/📖 из кода diff: `missions/body.ts giveItem` «без модуля боя — ненадетым ❓»; `realm/autobattle.ts killLoneJaguars` «Man_Die 📖» (одиночные ягуары — эталоном не сверено); `combat/battle.ts:173` «у оригинала сюда не доходит ❓»; `combat/frame.ts:419` «вход +0x20c не трогает 📖». Мелко, но критерий требует полноты. |
| 7 | ✅ | 5 спек `verify-41*-game` идут через `/play.html`: `page.mouse.move/down/up`, рамки мышью, `keyboard.press` (Backspace, Space, PageDown, End, F2), Load сохранения через кнопку игры; `evaluate` — чтение состояния и прогрев модулей; подмостки (hp жреца, враг-жрец, мечники у пути вора) — правкой `.tsg` до Load, помечены в спеках, дальше игра вводом. Шаги человеку — `how-to-run.md` по критериям. Все 13 тестов зелёные. |
| 8 | ✅ | В полном check зелёные `combat-rng-exact`, `play-chain`, `magic-exact`, `tests/sound/*`, кадровые, `feedback-3*`; e2e `landing-game`, `win-game`, `camp-game`, `feedback-*-game` — 35/35. |
| 9 | ✅ | `verify-41a-annex` (a-annex vs `annexed.tsg`, a-m9 vs снимок входа) зелёный; записи по манифесту; мутации V01, V02, V29, V32 (выход из постройки, снятие с работы) — красные. |
| 10 | ✅ | `missions-records-province` «консольное `win`»: подмостки консоли зовут `combat/capture.ts transferTribe` порта, сравнение людей и списков с памятью эталона С12/С13; V24 (ветка командира `cloneAsCaste`) — красная. |
| 11 | ✅ | `b41-missions` (b-m2/4/7/8/10/11w, бегство из 25 по `lose-spain`) и `verify-41d-wall` зелёные, сверяют с записями эталона; b-m8 `entryKnown/menKnown` объяснены (рамка края мира, запись во «Входящих» этапа 39 есть); пересъёмка `d-wall` совпала (см. выше); V13–V16, V20, V30 — красные. |
| 12 | ✅ | `verify-41v-magic` (jag-follow/wild/far/dark, panel кадр в кадр), `verify-41v-jaguar`, `verify-41v-records` зелёные; V07, V09, V10, V11, V25, V31 — красные. |
| 13 | ✅ | `verify-41v-magic` squad-sun4, ai-priest, neutral-sun5, twice-nature2, twice-moon2 — зелёные против записей `v41-magic`. |
| 14 | ✅ | `verify-41g-fog` (7 снимков, все клетки), `verify-41g-m3` (34/4), `verify-41g-m11`, `missions-province` М3 — зелёные; V21, V22 — красные. |
| 15 | ✅ | `verify-41g-rclick-grid` (429/429, 304/304 против `records-g/rclick.json`) и `verify-41g-rclick` «не шлёт 0x2a» — зелёные. |
| 16 | ✅ | `verify-41a` «16а» (w/h у 58 типов) и «16б» (шов боя при смене владельца чужой провинции), `feedback-39a` (палатки в конце) — зелёные. |
| 17 | ✅ | `work/29-feedback-2/` — каталога `human/` нет; `sprints/bugs.md` стр. 19 (замечание 12) — новых шагов/`.tsg` нет; вопрос в «Вопросах человеку» `sprint-5.md` без ответа — разбирать нечего, так и записано. |

**Итог: 15 из 17 ✅** (кр. 3 ❌, кр. 6 ⚠️).

## Мутации валидатора (V01–V32)
Красные (25): V01 `province.ts:80` +0x100 := 0; V02 `:91` раб без +0xb1; V03 `:170` `closed = true`; V05 `battle.ts:171` без «испанцы
не сдаются»; V06 `:174` `<` → `<=`; V07 `jaguar.ts:54` только destX; V09 `grid.ts:146` `k = j + 1`; V10 `frame.ts:198` FollowMaster только
племени 0; V11 `cast.ts:73` хозяин null; V12 `mapedit.ts:33` без `(y & 1)`; V13 `placemen.ts:69` DIRS всегда чётной строки; V14 `m11.ts:16`
4 соседа; V15 `m11.ts:61` без проверки провинции; V16 `m11.ts:47` тайл 0x66; V18 `magic-orders.ts:24` каста 22; V19 `magic-exact-lab.ts:50`
кадр f + 1; V20 `body.ts:185` награды без модуля боя; V21 `m03.ts:35` без боя/карты «все видимы» (убита `missions-province`); V22
`core/fog.ts:229` без `!own`; V24 `capture.ts` ветка командира только с подчинёнными; V25 `refs.ts:48`; V29 `province.ts:80` +0xf8 := 0;
V30 `mapedit.ts:24` чужие правки не сбрасываются; V31 `jaguar.ts:64` призрак-хозяин не обнуляет `master`; V32 `province.ts` одиночка не
выходит из постройки.

Эквивалентны (5): V04 `autobattle.ts:72` без сверки номера провинции — автобой Realm зовётся только кнопками окна выхода открытой
провинции (`commands-battle.ts`), провинция всегда открытая; V08 `jaguar.ts:72` `keepSquad` true — дикий ягуар всегда одиночка
(`leaderOf` = null, `removeFromTeam` ничего не делает); V17 `m12.ts:16` `return true` при правке — единственная правка клетки (0x28,0x60)
пишет 0x19e; V23 `core/fog.ts:244` без `(p.y & 1)` — крайний столбец карты в рамке края мира, построек там нет; V26 `scene.ts` ключ кэша без
тайла — правки детерминированы (`WALL_DOWN`), тот же (x, y, тип) — тот же тайл.

**Выжили, неэквивалентны (2):**
- **V28** `port/src/combat/index.ts:15`: `surrender: () => gate.surrender(s, p)` → `surrender: () => true`. Гонял: `verify-41m-gate`, затем
  80 файлов (`verify-41*`, `b41-*`, `late-*`, `realm-*`, `missions-*`, `combat-capture*`, `combat-fight`, `ai-tactics-surrender`, `feedback-39*`) —
  зелёные. Это откат правки 60ed88c0 для слота 14: в М3 (`m03.ts surrender: () => false`) игрок без бойцов при живых не-бойцах у порта
  с мутацией сдаётся (`surrenderLoser`: `p[3] = 0 && allow.surrender()`), без неё — нет. Тест проводки (`verify-41m-gate`) проверяет только
  М1, где слот 14 = true.
- **V27** `port/src/core/step.ts:65`: `mapEditsOf(s, p)` → `s.mapEdits?.cells ?? []` (правки открытой провинции накладываются на карту любой
  провинции). Гонял тот же широкий набор — зелёные. Шов `SimContext.terrain` запрашивают и для других провинций (`ai/toy.ts:67` — карта
  провинции ИИ); с мутацией её карта получает клетки стены М11 во время визита в 2. Влияние на игру малое, но фильтр по провинции —
  поведение правки eb205531 без теста (M58 из `mutations.md` проверяет только «без правок вообще»).

## Обязательные исправления
1. **Кр. 3:** тест на проводку слота 14 с запретом сдачи — например, `verify-41m-gate` для провинции 28 с активной М3 (`surrender()` = false,
   `autoBattle()` = false) и/или кадр боя, где у игрока нет бойцов, а сдачи нет; V28 должна краснеть.
2. **Кр. 3:** тест «правки карты открытой провинции не попадают на карту другой провинции через `SimContext.terrain`» (`core/step.ts`); V27
   должна краснеть.
3. **Кр. 6:** дописать в `out/assumptions.md` четыре пометки из кода: `giveItem` без модуля боя — ненадетым ❓; `killLoneJaguars` через Man_Die 📖
   (не сверено); `battle.ts:173` «сюда не доходит» ❓; `combat/frame.ts` «вход +0x20c не трогает» 📖.

## Необязательные замечания
- `scenarios.md`, сцена 6 (b-m4): в `known` теста есть `units.2: undefined ≠ [0,5,-1,-1,0]` (пустой отряд нападения, Р-М4 этапа 28) — в сводке
  не упомянуто (объяснено только в `part-b-missions.md`).
- `missions/descr/m12.ts wallOpen`: ветка по правкам дублирует ветку по карте (карта шва уже с правками) — можно упростить.
- `realm/autobattle.ts dieIn`: сверка номера провинции сейчас недостижима иначе, чем из окна выхода — стоит пометить в комментарии.

---

# Заход 2 (узкий: критерии 3 и 6)

Дата: 2026-12-02. Дерево: `86ade4dbfc6c51b94b68afe024a59e98898dbfb3` (ветка `stage/41-verify-tails`).
Логи — `~/workspace/theocracy/work/41-verify-tails/`: `mut-val2.{json,log}`, `mut-val2b.json` (W28 повтор), `muts.json` (список),
`mut-val2.py` (прогонщик: замена строки → `npx vitest run <набор> --maxWorkers=2` → `git checkout -- <файл>`).

## Законность узкого захода
- `git diff --stat a1ede1a2 HEAD -- port/src` — **пусто**: код порта после полного check и e2e захода 1 не менялся.
- `git log --oneline HEAD..main` — **пусто**: `main` влит, нового в `main` нет.
- `git diff --stat a1ede1a2 HEAD`: только `port/tests/verify-41m-gate.test.ts`, `port/tests/verify-41m.test.ts` (новые тесты),
  `STAGE.md`, `out/{assumptions,mutations,scenarios,validation}.md`. Вердикты захода 1 по кр. 1, 2, 4, 5, 7–17 остаются в силе.

## Критерий 3 — ✅
**Мутации захода 1, которые выжили:**
- **V28** (`combat/index.ts:15` `surrender: () => gate.surrender(s, p)` → `() => true`) — **красная**: `verify-41m-gate` «провинция 28
  (М3 активна): autoBattle — нет, surrender — нет». Тест не подогнан под строку: через реестр (`REGISTRY.combat.original()`) и настоящий
  обработчик миссий (флаг ACTIVE у М3) проверяет, что до `combatFrame` доходит `allow.surrender() = false`. Второй тест (без М3 — `true`)
  не даёт заменить ответ на постоянный `false`.
- **V27** (`core/step.ts:65` `mapEditsOf(s, p)` → `s.mapEdits?.cells ?? []`) — **красная**: `verify-41m` «V27: визит в 2 со стеной:
  terrain(2) — с правкой, terrain(7) — файл без правок». Тест идёт через настоящий `stepInPlace` и шов `SimContext.terrain`, сверяет
  тайл и тип клетки пролома у своей и чужой провинции — проверка поведения.
- Новые тесты захода: `verify-41m-gate`, `verify-41m`, `verify-41m-realm`, `verify-41m-view` — 4 файла, 37 тестов, зелёные без мутаций;
  `npx tsc --noEmit -p .` — чисто.

**Свои новые мутации W01–W42** (42 штуки, 23 файла `port/src`, ни одна не повторяет V01–V32). Базовый набор каждого прогона —
`tests/verify-41*` + `tests/b41-*` (22 файла), плюс тесты по месту (`hover-help`, `windows-cursors`, `magic-exact-lab`,
`magic-exact`, `missions-province`, `missions-records-province`, `realm-autobattle` и т. п.). После каждой — `git checkout`; в конце
`git diff -- port/src` пуст, `git status` чист.

| № | файл | мутация | итог | чем убита |
|---|---|---|---|---|
| W01 | app/hover-help.ts:137 | `sceneMap(…, s.mapEdits)` → без правок | 🔴 | verify-41m M01, M02 |
| W02 | app/panels/cursors.ts:91 | курсор — карта без правок | 🔴 | verify-41m M03 |
| W03 | app/session.ts:836 | hoverHelp без `mapEdits` | 🔴 | verify-41m M02 |
| W04 | app/magic-orders.ts:28 | `afterOrder` всегда 0 | 🔴 | verify-41m M10/M11, verify-41v-spellsel |
| W05 | app/magic-exact-lab.ts:52 | поздние записи — тоже до сверки (`!k.late` снято) | 🔴 | verify-41v-lab jag-dark, jag-far |
| W06 | app/magic-exact-lab.ts:77 | наблюдатель поздних записей не ставится | 🔴 | verify-41v-lab jag-dark, jag-far |
| W07 | combat/cast.ts:61 | `hide` → (0, 0) | 🔴 | verify-41m M22 |
| W08 | combat/cast.ts:76 | шов `giveItem` удалён | 🔴 | b41-missions b-m2, b-m10 |
| W09 | combat/frame.ts:418 | вход стирает хозяина ягуара | 🔴 | verify-41v-jaguar «вход хозяина не стирает» |
| W10 | combat/grid.ts:145 | обход — как массив (без проверки «ушёл») | 🔴 | verify-41v-jaguar, verify-41v-lab jag-wild |
| W11 | combat/jaguar.ts:51 | `<=` → `<` JAGUARMAXDISTANCE | 🔴 | verify-41v-jaguar, b41 b-m2 |
| W12 | combat/jaguar.ts:64 | «умирает (doing 2)» не считается смертью хозяина | 🔴 | verify-41v-jaguar |
| W13 | combat/jaguar.ts:74 | Man_Die без условия «стоит» | 🔴 | verify-41m M42 |
| W14 | combat/jaguar.ts:72 | дикий в постройке не выходит | 🔴 | verify-41m M40 |
| W15 | core/mapedit.ts:39 | правка не пишет байт [0] | 🔴 | verify-41d-wall d-wall, d-load |
| W16 | core/runner.ts:40 | звуку — карта без правок | 🔴 | verify-41m M57 |
| W17 | core/step.ts:149 | вход не снимает правки | 🔴 | verify-41d-units |
| W18 | core/step.ts:208 | выход не снимает правки | 🔴 | verify-41d-units |
| W19 | missions/descr/m03.ts:131 | засада М3 не читается (`hide` → 0) | 🔴 | verify-41g-m3 (против эталона) |
| W20 | missions/descr/m11.ts:187 | без условия «люди игрока в тайле» | 🔴 | verify-41g-m11, verify-41d-units |
| W21 | missions/descr/m11.ts:62 | cWallDestruct срабатывает на счётчике 9 | 🔴 | b41-missions b-m11w, «кадр F + 11» |
| W22 | missions/index.ts:303 | выход не снимает cWallDestruct | 🔴 | verify-41m M79 |
| W23 | missions/index.ts:296 | шаг cWallDestruct не зовётся | 🔴 | b41 b-m11w, missions-province М11 |
| W24 | realm/autobattle.ts:338 | смерть в автобое — всегда призрак | 🔴 | b41-missions «предметы героя на земле» (lose-spain) |
| W25 | realm/autobattle.ts:386 | `[...l.singles]` → `l.singles` | ≡ | эквивалентна (ниже) |
| W26 | realm/autobattle.ts:416 | `CHAIN = false` | 🔴 | verify-41d-units, verify-41m-realm M88 |
| W27 | realm/province.ts:470 | снятие с работы не уменьшает `assignedMen` | 🔴 | verify-41a кр. 9, verify-41m-realm M99 |
| W28 | realm/province.ts:171 | `chain && closed` → `chain` | 🔴 | verify-41m-realm M100 |
| W29 | realm/province.ts:458 | `menInside` не уменьшается | 🔴 | verify-41a-annex (против эталона), verify-41a |
| W30 | sound/index.ts:313 | ключ кэша карты звука без правок | 🔴 | verify-41m M80 |
| W31 | view/province/scene.ts:623 | земля рисуется без правок | 🔴 | verify-41m-view M105, M108 |
| W32 | view/province/screen.ts:653 | `screenFromState` без правок | 🔴 | verify-41d-wall «кадр», verify-41m M03 |
| W33 | view/province/screen.ts:691 | кэш тумана без сверки карты | 🔴 | verify-41m-view M109/M110 |
| W34 | view/province/screen.ts:662 | радар без правок | 🔴 | verify-41m-view M107 |
| W35 | combat/battle.ts:215 | «миссия без авторасчёта — сдачи нет» снято | 🔴 | b41-missions b-m8, b-m11w |
| W36 | combat/battle.ts:212 | враг без бойцов сдаётся без спроса миссий | 🔴 | b41-missions «капитуляция спрашивает миссии» |
| W37 | registry.ts:19 | `originalCombat()` без ворот миссий | 🔴 | b41-missions b-m8, b-m11w, verify-41m-gate |
| W38 | combat/index.ts:15 | `autoBattle: () => true` | 🔴 | b41-missions b-m8, b-m11w, verify-41m-gate |
| W39 | lab/magic-exact.ts:44 | `applyPoke` ничего не пишет | 🔴 | verify-41v-lab jag-dark, jag-far |
| W40 | core/fog.ts:101 | `fogOnMap` без «не в постройке» | 🔴 | verify-41g-fog walk-0, walk-2 (против эталона) |
| W41 | magic/spells/nature6.ts:54 | `setMaster` не зовётся | 🔴 | magic-exact nature6, verify-41v-lab |
| W42 | combat/capture.ts:236 | ветка «командир — призрак на своём месте» снята | 🔴 | missions-records-province `win` С12, verify-41a-annex a-m9 |

Итог: **41 красная, 1 эквивалентная, 0 выживших**.

**W25 — эквивалентна.** Цикл `killLoneJaguars` идёт по живому списку `l.singles` вместо копии. Список меняется во время
обхода, только если смерть убирает человека из одиночек. `SpellBody.die` → `combat/squad.ts kill` → `manDie` (`fight.ts:542`) его
оттуда не убирает. `leaveSquad` для одиночки ничего не делает: `removeFromTeam` возвращается, если командира нет. `dropItems` кладёт
cMitemObj в список племени 9 — это не ягуар (каста 5), а в цикле он пропускается по касте. Без модуля боя смерть — `doing := 10`,
списки не трогает. Первый прогон дал код 1: 22 из 23 файлов, 147 из 152 тестов, но ни одного упавшего теста. Это сбой воркера под
нагрузкой: повтор того же набора с мутацией прошёл зелёным (23 файла, 152 теста).

## Критерий 6 — ✅
- **Пометки ❓ и 📖 в добавленных строках** `git diff main...HEAD -- port/src`: 46 строк. Каждая сверена с `out/assumptions.md`.
  Все либо перечислены там, либо описывают состояние «до этапа», которое закрыто в «Снято этим этапом» (М3 «3·обзор», М11 «±1» и
  «тайл открыт», туман в симуляции). Четыре пункта из вердикта 1 теперь есть: `giveItem` без модуля боя — ненадетым ❓;
  `killLoneJaguars` через Man_Die 📖 (не сверено); `battle.ts:173` «сюда не доходит» ❓ (со ссылкой на M15); `combat/frame.ts`
  «вход +0x20c не трогает» 📖. Добавлена и ветка капитуляции «сдачи нет» (М3) 📖 — с тестом проводки.
- **Допущения из part-файлов** («Допущения», ❓, «не сверено» в `part-{a,b,d,g,v}-*.md`) все есть в `assumptions.md`: Governor_Run,
  поля после CloneAsCaste, подмостки, кадр приказа f0 / f0 + 1, joinRings, М8 в рамке, Р-ГСЧ, постройка на проломе, байт [5], радар,
  анимация обрушения, длина walldestruct, флаг 1 в открытой провинции, гистерезис засветки, маска следа, счётчик людей М11,
  читатели Man_IsVisibleToPlayer, spellNo после Load, FollowMaster в отряде, дикий в постройке, сеть, SOUL6. «+0x7c после Finish»
  (`part-b`) закрыт в `part-d-wall.md` сценой d-load (✅ «так и было») — не допущение.
- **`sprints/sprint-4.md`**: вычеркнуты этап 35 п. 4, 5, 6 и этап 36 п. 3, 5, 6. У каждого есть «Закрыто этапом 41-verify-tails»,
  критерий и ссылка на `part-*.md`. Это совпадает с содержимым этапа (кр. 9, 10, 15, 16а, 16б). П. 1 этапа 35 (ГСЧ после Finish М11)
  не вычеркнут — этап его и не закрывал.

## Итог захода 2
**17 из 17 ✅.** Критерии 3 и 6 — по этому заходу, остальные — по заходу 1 (`port/src` с тех пор не менялся).

## Обязательные исправления
Нет.

## Необязательные замечания
- `assumptions.md`: порядок выхода из постройки при TransferTribe(…, 0) в закрытой провинции («командиру — после перевода, одиночке —
  до»; у подчинённых постройка остаётся, `realm/province.ts` vslot45 📖) входит в общий пункт о `leaveBuildingClosed`. Отдельной строки
  нет — можно уточнить.
- Тест M83 (`verify-41m-realm`) проверяет одного ягуара, и заглушка `die` его не убирает из списка. Двух подряд одиночных ягуаров
  с настоящим `manDie` нет ни в одном тесте; сейчас W25 эквивалентна, но регрессия «смерть убирает из списка» поймана не будет.
- `verify-41v-lab` пропускается без `work/41-verify-tails/v` (W05, W06, W39 убиты только им). В `npm run check` без рабочих файлов
  проводка поздних записей лаборатории не проверяется.
