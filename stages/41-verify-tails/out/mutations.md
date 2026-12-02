# Этап 41 — аудит мутаций (критерий 3: «на каждую правку — регрессионный тест, краснеющий при её откате»)

Независимый аудит всех правок этапа в `port/src` (`git diff main...HEAD -- port/src`, 36 файлов). Каждое поведенческое
изменение — мутация: откат к прежнему поведению или поломка существенной строки; прогон точечных тестов
(`npx vitest run <файлы> --maxWorkers=2 --bail=1`), затем возврат файла. Таблицы мутаций part-файлов не использовались —
каждая мутация проверена заново. Скрипт мутаций — во временном каталоге (литеральная замена строки, прогон, восстановление,
проверка `git status` файла до и после).

**Итог: 122 мутации.** 78 убиты прежними тестами, 37 выжили и убиты новыми тестами, 7 эквивалентны (обоснование — в таблице).
Выживших без теста или обоснования нет. Настоящих багов не найдено (два места ❓ отмечены ниже). После аудита
`git diff -- port/src` пуст, `npx tsc --noEmit -p .` чист.

Новые тесты (все зелёные без мутаций, 34 теста, ~5 с):
- `port/tests/verify-41m.test.ts` — ягуар (дикий: GoToWork, постройка, status, круги Nature1), обход cManList::Do, SpellBody.hide,
  правки карты в подсказке / курсоре / AppSession.hoverHelp, vslot31 жреца Природы (кнопка и правая кнопка), editMap /
  patchMapArrays, карта звука (runner), ключ кэша фона (звук), m3Unseen (Nature1, маска следа), М11 (свой в постройке),
  cWallDestruct (чужая провинция, выход);
- `port/tests/verify-41m-gate.test.ts` — проводка капитуляции реестр → модуль боя → кадр боя (слоты 13/14 миссий; кадр боя
  подменён `vi.mock`, свой файл);
- `port/tests/verify-41m-realm.test.ts` — TransferTribe в закрытой провинции (командир в постройке, +0xf8, раб +0xb1, флаг 1 только
  в закрытой), Emulate-поражение с понижением, FUN_081eaf10 через Man_Die;
- `port/tests/verify-41m-view.test.ts` — вид с правками карты: кэш sceneMap, земля ближнего вида, ProvinceScreen → земля, радар,
  туман (лес под своим), флажок «в лесу».

Коммиты правок: `eb205531` (стена М11 — правки карты), `638c4158` (8 соседей ключа), `c825185b` (М11 — люди игрока в тайле),
`771697f7` (cWallDestruct в ufoList), `d911a606` (М3 — туман ядра), `3c6b11fc` (туман → ядро), `6459d6b0` (ягуар FollowMaster),
`0d787e34` (обход cManList::Do), `60ed88c0` (капитуляция и миссии), `32d84f35` (автобой — Man_Die), `fb22ce85` (автобой — флаг 1),
`46f39e3f` (TransferTribe в закрытой), `77cf8d10` (Man_CloneAsCaste командира), `a72496e5` (награды надеваются), `1ece1bb2` /
`cc8f6d21` (pokes лаборатории), `0e577c0c` (vslot31 жреца Природы), `9b0dd662` (BUILDING_GFX w/h).

Итог: **убита** — краснеет прежний тест; **убита новым** — прежние тесты зелёные, краснеет новый (`41m` = `verify-41m.test.ts`,
`41m-gate`, `41m-realm`, `41m-view`); **эквивалентна** — поведение недостижимо или дублируется (почему).

| № | файл:строка | правка (коммит) | мутация | краснеет | итог |
|---|---|---|---|---|---|
| M01 | app/hover-help.ts:137 | подсказка карты читает карту с правками (eb205531) | `sceneMap(res, s.province)` без правок | 41m «M01 mapHelp» | убита новым |
| M02 | app/session.ts:836 | hoverHelp передаёт `mapEdits` (eb205531) | убрать `mapEdits: sc.mapEdits` | 41m «M02 AppSession.hoverHelp» | убита новым |
| M03 | app/panels/cursors.ts:91 | курсор по карте с правками (eb205531) | `sceneMap(res, sc.province)` | 41m «M03 provincePointerOf» (no → move2) | убита новым |
| M04 | app/magic-exact-lab.ts:38 | pokes до снимка кадра (1ece1bb2) | убрать применение pokes | verify-41v-lab v41/jag-wild | убита |
| M05 | app/magic-exact-lab.ts:65 | наблюдатель late-pokes после сверки (cc8f6d21) | не подключать | verify-41v-lab v41/jag-dark | убита |
| M06 | app/magic-exact-lab.ts:50 | late — в кадр `f` | кадр `f − 1` | verify-41v-lab v41/jag-dark | убита |
| M07 | app/magic-exact-lab.ts:38 | ранние pokes — только `!late` | убрать `!k.late` | verify-41v-lab v41/jag-dark | убита |
| M08 | lab/magic-exact.ts:44 | applyPoke: hp := значение | пустое тело | verify-41v-lab v41/jag-dark | убита |
| M09 | app/magic-orders.ts:28 | afterOrder: жрец Природы −1 (0e577c0c) | всегда 0 | verify-41v-spellsel | убита |
| M10 | app/magic-orders.ts:55 | spellButton: vslot31 через afterOrder | `sel.set(…, 0)` | 41m «M10 / M11 magic-nature» (Ring of Love) | убита новым |
| M11 | app/magic-orders.ts:99 | spellOrderAt: vslot31 через afterOrder | `sel.set(…, 0)` | 41m «M10 / M11 magic-nature» (Winged Eye по земле) | убита новым |
| M12 | combat/battle.ts:169 | враг без бойцов сдаётся, если слот 13 разрешает (60ed88c0) | без `allow.autoBattle()` | b41-missions «капитуляция… у врага нет бойцов» | убита |
| M13 | combat/battle.ts:170 | игрок без бойцов сдаётся, если слот 14 разрешает | без `allow.surrender()` | b41-missions «…у игрока нет бойцов» | убита |
| M14 | combat/battle.ts:172 | миссия без авторасчёта — сдачи по перевесу нет | убрать строку | b41-missions b-m11w (жрец Teotitlan не сдался) | убита |
| M15 | combat/battle.ts:173 | `e[3]=0 ∨ p[3]=0` → null (❓ в коде) | убрать строку | — | эквивалентна: `e[3]=0` сюда не доходит (строка 169 при `!allow ∨ autoBattle`, иначе строка 172); `p[3]=0` доходит только при autoBattle = да и surrender = нет — такой миссии нет (`descr/*.ts`: autoBattle=false у М1–М5, М7, М8, М10, М11; surrender=false — только М3, где и autoBattle=false) |
| M16 | combat/battle.ts:155 | surrenderFrame передаёт `hooks.allow` | без allow | b41-missions b-m11w | убита |
| M17 | combat/index.ts:16 | provinceFrame передаёт allow кадру боя | `combatFrame(s, p, ctx, {})` | b41-missions b-m11w; 41m-gate | убита |
| M18 | registry.ts:19 | реестр подставляет gate миссий | `originalCombat()` | b41-missions b-m11w; 41m-gate | убита |
| M19 | combat/index.ts:15 | surrender → gate.surrender | → gate.autoBattle | 41m-gate «провинция 19 (М1)» | убита новым |
| M20 | registry.ts:19 | surrender: allowSurrender | allowAutoBattle | 41m-gate «провинция 19 (М1)» | убита новым |
| M21 | combat/capture.ts:82 | призрак командира остаётся в списке командиров (77cf8d10) | убрать ветку `led` | missions-records-province enter-19-win | убита |
| M22 | combat/cast.ts:61 | SpellBody.hide — живые hideTime/revealTime (d911a606) | всегда (0, 0) | 41m «M22 SpellBody.hide» | убита новым |
| M23 | combat/cast.ts:73 | SpellBody.setMaster (6459d6b0) | пустое | verify-41v-magic v41-jag-follow | убита |
| M24 | combat/cast.ts:76 | SpellBody.giveItem → takeItem (a72496e5) | убрать | b41-missions b-m2 | убита |
| M25 | combat/frame.ts:198 | vslot52 ягуара — jaguarFollow | убрать вызов | verify-41v-magic v41-jag-follow | убита |
| M26 | combat/frame.ts:420 | вход не стирает хозяина | не восстанавливать | verify-41v-jaguar «вход… не стирает» | убита |
| M27 | combat/grid.ts:130 | обход как cManList::Do (0d787e34) | обычный for-of | verify-41v-jaguar «обход людей кадра» | убита |
| M28 | combat/grid.ts:143 | `next === undefined` → конец | убрать | — | эквивалентна: `indexOf(undefined)` = −1 (в списках людей нет undefined) — тот же выход строкой 145 |
| M29 | combat/grid.ts:145 | следующий тоже ушёл — конец обхода | убрать | 41m «M29 обход… ушли и текущий, и следующий» (без строки — пустой узел) | убита новым ❓ |
| M30 | combat/refs.ts:48 | хозяин ягуара держит ссылку | убрать | verify-41v-jaguar «держит номер» | убита |
| M31 | combat/jaguar.ts:52 | `≤ JAGUARMAXDISTANCE` — не идти | `<` | verify-41v-jaguar «хозяин жив и дальше» | убита |
| M32 | combat/jaguar.ts:54 | уже идёт к цели — не перезаписывать | убрать | verify-41v-jaguar «хозяин жив…» | убита |
| M33 | combat/jaguar.ts:61 | в отряде — к командиру | убрать ветку | b41-missions b-m2 | убита |
| M34 | combat/jaguar.ts:60 | командир-каста — не ищет командира | `c.leaderOf(m)` всегда | — | эквивалентна: jaguarFollow зовётся только для касты 2 (frame.ts:198), IS_LEADER_CASTE[2] = false |
| M35 | combat/jaguar.ts:64 | хозяин-призрак — отпустить | убрать | verify-41v-jaguar «мёртв / умирает / призрак» | убита |
| M36 | combat/jaguar.ts:65 | хозяин hp ≤ 0 — дикий | без `cur[0] > 0` | verify-41v-jaguar «мёртв…» | убита |
| M37 | combat/jaguar.ts:65 | хозяин умирает — дикий | без `doing ≠ 2` | verify-41v-jaguar «…умирает…» | убита |
| M38 | combat/jaguar.ts:72 | Man_SetTribe(8) | убрать | verify-41v-magic v41-jag-wild | убита |
| M39 | combat/jaguar.ts:72 | Man_GoToWork после SetTribe | без goToWork | 41m «M39» (status 0xd → Man_Die в том же кадре) | убита новым |
| M40 | combat/jaguar.ts:73 | в постройке — «выйти» (флаг 1) | убрать | 41m «M40» | убита новым |
| M41 | combat/jaguar.ts:74 | mode ≠ 7 — «охранять здесь» | всегда | verify-41v-magic v41-jag-wild | убита |
| M42 | combat/jaguar.ts:75 | status ≠ 0xd — без смерти | убрать | 41m «M42» | убита новым |
| M43 | combat/jaguar.ts:76 | не видим — Man_Die | убрать | verify-41v-jaguar «дикий… не видит» | убита |
| M44 | combat/jaguar.ts:76 | только невидимый | `kill` всегда | verify-41v-jaguar «мёртв…» (свой рядом видит) | убита |
| M45 | combat/jaguar.ts:48 | приказ «идти» с флагом 0 | флаг 1 | verify-41v-jaguar «хозяин жив…» | убита |
| M46 | combat/jaguar.ts:42 | туман ядра с кругами Nature1 | без eyes | 41m «M46» | убита новым |
| M47 | combat/jaguar.ts:71 | дикий — ссылка 0 | убрать | verify-41v-jaguar «мёртв…» | убита |
| M48 | core/mapedit.ts:24 | правки другой провинции — сброс (eb205531) | копить чужие | 41m «M48» | убита новым |
| M49 | core/mapedit.ts:25 | та же клетка — поверх | дублировать | 41m «M49» | убита новым |
| M50 | core/mapedit.ts:31 | mapEditsOf — только своей провинции | любой | verify-41d-wall «screenFromState несёт правки» | убита |
| M51 | core/mapedit.ts:43 | вне сетки — пропуск | убрать | 41m «M51» | убита новым |
| M52 | core/mapedit.ts:45 | байт [0] := type | не писать | late-missions m11 | убита |
| M53 | core/mapedit.ts:46 | тайл := tile | не писать | verify-41d-wall «карта до/после = памяти эталона» | убита |
| M54 | core/mapedit.ts:35 | индекс `W·y + x + (y >> 1)` | без `(y >> 1)` | verify-41d-wall «карта…» | убита |
| M55 | core/mapedit.ts:54 | withMapEdits накладывает правки | `return t` | verify-41d-wall «карта…» | убита |
| M56 | core/placemen.ts:69 | manStep по чётности строки (638c4158) | всегда чётная | verify-41d-units «соседи нечётной строки» | убита |
| M57 | core/runner.ts:40 | карта звука с правками (eb205531) | без withMapEdits | 41m «M57» | убита новым |
| M58 | core/step.ts:65 | SimContext.terrain с правками | без withMapEdits | late-missions m12 | убита |
| M59 | core/step.ts:149 | вход снимает правки | не снимать | verify-41d-units «М12 +0x3c = 0» | убита |
| M60 | core/step.ts:208 | выход снимает правки | не снимать | verify-41d-units «М12 +0x3c = 1… выход» | убита |
| M61 | magic/spells/nature6.ts:54 | хозяин ягуара := жрец (6459d6b0) | не звать setMaster | verify-41v-magic v41-jag-follow | убита |
| M62 | magic/spells/nature6.ts:54 | жрец-призрак → 0 | передать `c` как есть | — | эквивалентна: `c = casterOf(sp, w)` уже null для призрака (magic/base.ts:78–81), а ягуар создаётся только при `c` ≠ null |
| M63 | missions/body.ts:172 | giveItem через тело боя (a72496e5) | убрать | b41-missions b-m2 | убита |
| M64 | missions/body.ts:185 | placeHero отдаёт тело | без body | b41-missions b-m2 | убита |
| M65 | missions/descr/m03.ts:39 | засада hideTime/revealTime (d911a606) | всегда (0, 0) | verify-41g-m3 | убита |
| M66 | missions/descr/m03.ts:38 | круги Nature1 в тумане М3 | без eyes | 41m «M66» | убита новым |
| M67 | missions/descr/m03.ts:35 | нет тела / карты — все «невидимы» | все видимы | missions-body «вор убит — успех…» | убита |
| M68 | missions/descr/m03.ts:37 | маска следа по флагам карты | пустая маска | 41m «M68» (кольцо вокруг следа FUN_081b6310) | убита новым |
| M69 | missions/descr/m03.ts:38 | обзор постройки FOG_BUILDING_VISION | 0 | verify-41g-m3 | убита |
| M70 | missions/descr/m11.ts:29 | в тайле должны быть люди игрока (c825185b) | убрать условие | verify-41d-units «(118, 296)… не соседи» | убита |
| M71 | missions/descr/m11.ts:29 | …именно племени игрока | любые | verify-41d-units (там же) | убита |
| M72 | missions/descr/m11.ts:29 | …на карте (Appear) | без fogOnMap | 41m «M72» (свой в постройке) | убита новым |
| M73 | missions/descr/m11.ts:47 | WALL_DOWN — 3 клетки (eb205531) | без третьей | verify-41d-wall «карта…» | убита |
| M74 | missions/descr/m11.ts:15 | счётчик cWallDestruct 10 (771697f7) | 9 | b41-missions b-m11w | убита |
| M75 | missions/descr/m11.ts:61 | шаг ufoList — только своей провинции | любой | 41m «M75» | убита новым |
| M76 | missions/descr/m11.ts:99 | Check создаёт объект, а не рушит сразу | wallDown сразу | b41-missions b-m11w | убита |
| M77 | missions/descr/m12.ts:16 | wallOpen — по правкам карты (eb205531) | убрать строку | missions-province «стена… через 10…» | убита |
| M78 | missions/index.ts:47 | шаг ufoList в кадре провинции (771697f7) | убрать | missions-province «стена…» | убита |
| M79 | missions/index.ts:53 | выход освобождает объект | не освобождать | 41m «M79» | убита новым |
| M80 | sound/index.ts:313 | ключ кэша фона учитывает правки (eb205531) | без правок | 41m «M80» | убита новым |
| M81 | realm/autobattle.ts:66 | смерть — Man_Die тела боя (32d84f35) | всегда призрак | late-missions | убита |
| M82 | realm/autobattle.ts:72 | только в открытой провинции | всегда тело | b41-missions «ход Province_BattleTurn» | убита |
| M83 | realm/autobattle.ts:152 | ягуары FUN_081eaf10 — тоже Man_Die | `die = null` | 41m-realm «M83» | убита новым |
| M84 | realm/autobattle.ts:153 | копия списка одиночек | без копии | — | эквивалентна: Man_Die одиночки список одиночек не меняет (removeFromTeam одиночки — выход сразу, combat/squad.ts:45–50); предметы падают в список племени 9 (каста 5 — не ягуар) |
| M85 | realm/autobattle.ts:212 | CHAIN = true (fb22ce85) | false | late-missions | убита |
| M86 | realm/autobattle.ts:193 | победа: TransferTribe(…, 1) | флаг 0 | verify-41d-units «победа игрока… рабами» | убита |
| M87 | realm/autobattle.ts:194 | победа: ChangeOwner(…, 1) | флаг 0 | — | эквивалентна: строка 193 уже перевела племена 0…8 к игроку, ChangeOwner обходит 0…7 (CHANGE_OWNER_TRIBES) — переводить нечего; в открытой провинции transferTribeFlag без понижения, changeOwnerMen тоже видит пустые племена |
| M88 | realm/autobattle.ts:198 | поражение: TransferTribe/ChangeOwner(…, 1) | флаг 0 | 41m-realm «M88» (погонщики игрока → рабы врага) | убита новым |
| M89 | realm/autobattle.ts:253 | Escape: флаг 1 | флаг 0 | late-spain / late-missions | убита |
| M90 | realm/province.ts:111 | TransferTribe(0): командир выходит из постройки (46f39e3f) | убрать | 41m-realm «M90 / M96» | убита новым |
| M91 | realm/province.ts:114 | одиночка выходит из постройки | убрать | verify-41a-annex «сутки до присоединения» | убита |
| M92 | realm/province.ts:79 | постройка выпускает человека (слот) | не убирать из workers | verify-41a-annex | убита |
| M93 | realm/province.ts:79 | menInside − 1 | не уменьшать | verify-41a-annex | убита |
| M94 | realm/province.ts:80 | причина 2, +0x100 — постройка | не ставить | verify-41a-annex | убита |
| M95 | realm/province.ts:80 | место (−1, −1) | не ставить | verify-41a «одиночка в постройке выходит» | убита |
| M96 | realm/province.ts:80 | +0xf8 без подклетки | не маскировать | 41m-realm «M90 / M96» | убита новым |
| M97 | realm/province.ts:98 | vslot45 → снять с работы | не снимать | verify-41a «одиночка…» | убита |
| M98 | realm/province.ts:89 | assignedMen − 1 | не уменьшать | verify-41a «одиночка…» | убита |
| M99 | realm/province.ts:91 | раб: +0xb1 := 0xff | убрать | 41m-realm «M99» | убита новым |
| M100 | realm/province.ts:171 | понижение с флагом — только в закрытой (fb22ce85) | и в открытой | 41m-realm «M100» | убита новым |
| M101 | realm/province.ts:189 | цепочка: командир выходит из постройки | убрать | 41m-realm «M101» | убита новым |
| M102 | realm/province.ts:195 | цепочка: одиночка выходит из постройки | убрать | verify-41a «с флагом 1…» | убита |
| M103 | view/province/scene.ts:76 | sceneMap накладывает правки (eb205531) | `return pm` | verify-41d-wall «кадр: земля вокруг стены» | убита |
| M104 | view/province/scene.ts:79 | кэш по содержимому правок | ключ `''` | 41m-view «M104» | убита новым |
| M105 | view/province/scene.ts:106 | paintProvince с правками | без правок | 41m-view «M105» | убита новым |
| M106 | view/province/screen.ts:105 | screenFromState несёт правки | убрать | verify-41d-wall «screenFromState несёт правки» | убита |
| M107 | view/province/screen.ts:113 | радар с правками | без правок | 41m-view «M107» | убита новым |
| M108 | view/province/screen.ts:122 | paintProvinceScreen → paintProvince с правками | без правок | 41m-view «M108» | убита новым |
| M109 | view/province/screen.ts:149 | кэш видимости сверяет карту | без сверки | 41m-view «M109 / M110» | убита новым |
| M110 | view/province/screen.ts:148 | туман по карте с правками | без правок | 41m-view «M109 / M110» | убита новым |
| M111 | view/province/screen.ts:161 | «в лесу» по карте с правками | без правок | 41m-view «M111» | убита новым |
| M112 | view/province/tables.gen.ts:15 | BUILDING_GFX w/h как у следа (9b0dd662) | Farm1 — w/h наоборот | verify-41a «w/h таблицы вида = w/h следа» | убита |
| M113 | core/fog.ts:245 | maskFromFlags — по флагу 0x40 (3c6b11fc) | весь прямоугольник | verify-41g-m3 | убита |
| M114 | core/fog.ts:29 | FOG_BUILDING_VISION = 11 | 10 | verify-41g-m3 | убита |
| M115 | core/fog.ts:101 | fogOnMap: призрак не на карте (перенос) | без призрака | province-fog «чужие, в постройке и призраки не видят» | убита |
| M116 | core/fog.ts:206 | круги Nature1 (перенос) | убрать | verify-41g-lab «круг Nature1 (eyes)» | убита |
| M117 | core/fog.ts:232 | fogOn: в тумане — 2 (перенос, параметр) | всегда 1 | feedback-fog «враг, клетка в тумане» | убита |
| M118 | view/province/fog.ts:76 | радиус по клетке под человеком (лес) — обёртка вида | клетка 0 | province-fog «(10) в лесу свои…» | убита |
| M119 | view/province/fog.ts:89 | fogKey: только люди на карте (перенос onMap → fogOnMap) | все свои | — | эквивалентна: это ключ кэша видимости — лишние люди в ключе дают только лишний пересчёт, результат computeVisibility тот же |
| M120 | view/province/fog.ts:112 | manSight вида — FOG_ENABLED | false | feedback-fog «враг, клетка в тумане» | убита |
| M121 | missions/descr/m11.ts:31 | клетки ключа — центр + 8 по направлениям (638c4158) | прежнее «±1 по x и y» | verify-41d-units «соседи нечётной строки» | убита |
| M122 | missions/descr/m11.ts:50 | wallDown пишет карту (eb205531) | не писать | verify-41d-units «М12 +0x3c = 1» | убита |

### Заход 2: мутации валидатора, выжившие в заходе 1, и соседние строки тех же проводок
Проверено вручную (`sed` строки → прогон файла теста → `git checkout -- <файл>`); в конце `git diff -- port/src` пуст.

| № | файл:строка | правка (коммит) | мутация | краснеет | итог |
|---|---|---|---|---|---|
| V28 | combat/index.ts:15 | surrender → слот 14 миссий (60ed88c0) | `surrender: () => true` | 41m-gate «провинция 28 (М3 активна)» | убита новым |
| V28a | combat/index.ts:15 | то же | `surrender: () => false` | 41m-gate «провинция 25», «провинция 19», «28 без М3» | убита |
| V28b | combat/index.ts:15 | то же | `gate.surrender(s, 19)` (не та провинция) | 41m-gate «провинция 28 (М3 активна)» | убита новым |
| V28c | combat/index.ts:15 | autoBattle → слот 13 (60ed88c0) | `autoBattle: () => true` | 41m-gate «провинция 19», «28 (М3 активна)» | убита |
| V28d | combat/index.ts:15 | то же | `autoBattle: () => false` | 41m-gate «провинция 25», «28 без М3» | убита |
| V28e | combat/index.ts:15 | то же | `autoBattle: () => gate.surrender(s, p)` | 41m-gate «провинция 19» | убита |
| V28f | combat/index.ts:15 | то же | `gate.autoBattle(s, 19)` | 41m-gate «провинция 25», «28 без М3» | убита |
| V27 | core/step.ts:65 | terrain: правки только своей провинции (eb205531) | `mapEditsOf(s, p)` → `s.mapEdits?.cells ?? []` | 41m «V27: шов SimContext.terrain» | убита новым |
| V27a | core/step.ts:65 | то же | `mapEditsOf(s, 2)` | 41m «V27» | убита новым |
| V27b | core/step.ts:65 | SimContext.terrain с правками (= M58) | без `withMapEdits` | 41m «V27» (и late-missions m12) | убита |
| V27c | core/step.ts:149 | вход снимает правки (= M59) | не снимать | verify-41d-units | убита |
| V27d | core/step.ts:208 | выход снимает правки (= M60) | не снимать | verify-41d-units | убита |

Новые тесты захода 2: `verify-41m-gate.test.ts` — «провинция 28 (М3 активна)» (слоты 13 и 14 = нет; М3 `descr/m03.ts`,
cMission_Scroll) и «провинция 28 без активной М3» (оба да); `verify-41m.test.ts` — «V27: шов SimContext.terrain…» (такт
`stepInPlace` в открытой провинции 2 со стеной М11: `ctx.terrain(2)` — с правкой, `ctx.terrain(7)` — файл без правок).

Не мутировались (не поведение): типы и объявления (`core/seams.ts`, `missions/handler.ts`, `declare module`), экспорт
(`core/index.ts`, `MAN_TO_CELL` в `placemen.ts`), комментарии. Перенос счёта тумана `view/province/fog.ts` → `core/fog.ts`
(3c6b11fc) — построчно тот же код (сравнено diff'ом: отличия — параметры `mask` / `buildingVision` / `radius` / `fogOn` вместо
таблиц вида); защищён M113–M120 и прежними тестами тумана (province-fog, feedback-fog, verify-41g-fog, verify-41g-lab).

## ❓ на заметку (не баги)
- **M29**: если во время обработки человека из списка ушёл и следующий узел, порт заканчивает обход списка. У оригинала
  cManList::Do держит указатель следующего узла — куда он ведёт после переноса, не разобрано. В игре так не бывает (ягуар
  переводит в племя 8 только себя); тест фиксирует только «пустых узлов нет».
- **M15**: строка `e[3]=0 ∨ p[3]=0 → null` в `surrenderLoser` сейчас недостижима (см. таблицу) — защита на случай миссии
  «авторасчёт да, сдача нет».
