# Этап 10 — формулы: документ → оригинал → порт → тест (критерий 1)

Все пункты документов `stages/4-balance/out/balance/{caravans,trade,diplomacy,autobattle}.md` и времени Realm
(`stages/1-code-map/out/game/time.md` §3–4). Пути порта — от `port/`. Тест — файл и «фрагмент названия теста».
Статус: ✅ сверено в эталоне / 📖 по коду оригинала, в эталоне ещё не сверено (сверка — следующий шаг этапа, записи
`work/10-realm/`) / ❓ предположение ([assumptions.md](assumptions.md)) / **вне** — не Realm (с причиной).

## Время Realm (time.md §3–4) — ядро (этап 5), здесь проверено с модулем Realm

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| V1 | сутки = прошло_мс / мс_на_сутки, ≤ 10 за кадр; остаток теряется | `Realm_AdvanceTime` 0x81f97e0 | `src/core/step.ts`: `realmFrame`; `src/core/time.ts`: `daysForFrame` | `tests/realm-commands.test.ts` «в провинции таймер заперт» | ✅ эталон этапа 1 (10 суток за 10 с) |
| V2 | в провинции таймер заперт — отряды и дата стоят | `FUN_081fa470` → `FUN_081f93f0` | `src/core/step.ts`: `applyCommand` (`enterProvince`) | `tests/realm-commands.test.ts` «в провинции таймер заперт» | ✅ (этап 1, п. 7) |
| V3 | шкала 1…100: мс_на_сутки = 1000/шкала | `cVOTime::Notify` 0x81af5a0 | `src/core/time.ts`: `msPerDayForScale` | `tests/realm-commands.test.ts` «в провинции таймер заперт» | 📖 |
| V4 | порядок: кормёжка отрядов за N суток, затем N раз [миссии, ИИ, Realm_DailyTick, дата +1] | `Realm_AdvanceTime`, `Realm_DailyTick` 0x81f94a0 | `src/core/step.ts`; `src/realm/daily.ts`: `unitsAdvance`, `realmDay` | `tests/realm-move.test.ts` «поход» | 📖 |

## caravans.md — маршрут, скорость, нападения

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| R1 | маршрут — Беллман–Форд по городам и дорогам, длина дороги = её точки (§2) | `Realm_RouteDays` 0x81f9d30 | `src/realm/route.ts`: `routeDays` | `tests/realm-move.test.ts` «сутки = Σ точек дорог» | 📖 |
| R2 | проходимы свои/союзные; цель режима 1 — всегда; нейтралы (7) — нет; режим 2 — всё (§2) | `Realm_RouteDays`, `cTribe::IsSelfOrAllied` 0x815a220 | `src/realm/route.ts`: `routeDays`; `src/realm/diplomacy.ts`: `isSelfOrAllied` | `tests/realm-move.test.ts` «союзник проходим» | 📖 |
| R3 | скорость 1 точка/сутки (+0x3f = 1 у нового отряда) (§3) | `FUN_0812aaa0`, `Road_MoveUnits` 0x8129870 | `src/realm/model.ts`: `newUnit`; `src/realm/units.ts`: `moveRoad` | `tests/realm-move.test.ts` «1 точка в сутки» | 📖 |
| R4 | конец дороги → город; чужой не союзный — команды → cUCMDEnter (§3) | `Town_UnitArrives` 0x8128b00 | `src/realm/units.ts`: `moveRoad`, `arrive` | `tests/realm-move.test.ts` «чужой город на пути» | 📖 |
| R5 | время в пути = точек − 1 + сутки на выход из каждого города | `cCross::vslot2` 0x8128890 до дорог в сутках | `src/realm/daily.ts`: `realmDay` | `tests/realm-move.test.ts` «42 точки → 42 суток» | 📖 |
| R6 | середина дороги отрядом игрока — провинция отряда меняется и становится видимой (§3) | `Road_SetUnitPos` 0x8129720, `FUN_0812c1a0` | `src/realm/units.ts`: `setPos`, `setProvince` | `tests/realm-move.test.ts` «поход» | 📖 |
| R7 | еда в пути за N суток; все умерли — сообщение 0xf и cUCMDDie, снять с дорог (§3) | `RealmUnit_FeedDays` 0x812bcb0, `FUN_08129830` | `src/realm/units.ts`: `feedDays`; `src/realm/daily.ts`: `unitsAdvance` | `tests/realm-move.test.ts` «пустой желудок» | 📖 |
| R8 | встреч на дороге нет; вход в чужую провинцию — война знакомому (§4) | `cUCMDEnter::vslot2` 0x812a660 | `src/realm/enter.ts`: `enterCmd` | `tests/realm-move.test.ts` «объявляет войну знакомому» | 📖 |
| R9 | курса обмена нет (§1) | — | — (нет кода) | — | 📖 |

## trade.md — груз и еда каравана

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| C1 | человек в отряд: едок по диете, вместимость += LAMA_LOAD у ламы, груз человека → склад отряда | `FUN_0812d900`, `cMan_Lama::Capacity` 0x8240cf0 | `src/realm/units.ts`: `countIn`; `src/realm/castes.ts`: `capacityOf`, `dietOf` | `tests/realm-move.test.ts` «погонщик + 10 лам» | 📖 |
| C2 | склад отряда: положить ≤ свободного; клапан при перегрузе | `FUN_080b8200`, `FUN_080b8150`, `FUN_080b8240` | `src/realm/model.ts`: `storePut`, `storeFree`, `storeTake` | `tests/realm-move.test.ts` «склад: положить не больше свободного» | 📖 |
| C3 | кормёжка человека: < 250 − max(C, M) — ест (склад отряда, иначе склады провинции), «оба» — мясо, если кукурузы ≤ мяса; сытость −N; 0 — HP −STARVINGHPPERDAY·N | `RealmUnit_FeedMan` 0x812b410 | `src/realm/units.ts`: `feedMan` | `tests/realm-move.test.ts` «хочет есть» | 📖 |
| C4 | еда в дорогу `(d/C + 1)·едоки`, d = маршрут B→A ×2 (оба флага — ×1); «оба» мясом `n·C/M`, остаток — в счёт кукурузы; пайки в слоте 6 | `UCMDTrade_LoadFood` 0x812c7c0 | `src/realm/trade.ts`: `caravanDays`, `loadFood` | `tests/realm-move.test.ts` «еда в дорогу» | 📖 |
| C5 | выгрузка в провинции игрока — всё, кроме пайков | `FUN_0812c6e0` | `src/realm/trade.ts`: `unload` | `tests/realm-move.test.ts` «cUCMDTrade» | 📖 |
| C6 | погрузка отмеченного по 1, пока запас провинции выше Storage Limit (+0x40f4c) | `UCMDTrade_LoadFood`, `cProvince::vslot75` 0x81d39b0 | `src/realm/trade.ts`: `loadCargo` | `tests/realm-move.test.ts` «cUCMDTrade» | 📖 |
| C7 | маршрут каравана Trade(A), Trade(B), Last | `cTradeVOTharm2` (деструктор) | `src/realm/commands.ts`: `realmCommand` (`caravanTrade`) | `tests/realm-move.test.ts` «команда caravanTrade» | 📖 |
| C8 | окно отряда: запас еды в сутках | `cUnitMenu::Paint` 0x8194c20 | **вне**: вид этапа 14 (`src/view/panels/realm/trade.ts`) | — | — |

## diplomacy.md

| № | формула (§) | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| D1 | шкала 0…5 и предикаты (§1) | `cTribe::Is*` 0x815a1e0…0x815a590 | `src/realm/diplomacy.ts`: `isAtWar` … `isSameSide` | `tests/realm-diplomacy.test.ts` «шкала 0…5» | 📖 (Neutral ✅ этап 4) |
| D2 | знакомство соседей → 3 (§1) | `Tribe_Init` 0x815a6e0, `FUN_081fc350` | `src/realm/daily.ts`: `mapRefresh`; `src/realm/diplomacy.ts`: `meet` | `tests/realm-move.test.ts` «владельцы соседних провинций знакомятся» | 📖 ❓ когда |
| D3 | без согласия: война → 1, разрыв союза 5→3, торговли 4→3, закрыть границы 3→2; дата смены, если не союз (§2) | `cTribe::DeclareWar` 0x815ac70, `Tribe_*`, `Tribe_Modification` 0x8159e60 | `src/realm/diplomacy.ts`: `noConsent` | `tests/realm-diplomacy.test.ts` «Declare War у обоих» | 📖 |
| D4 | мир: `J ≥ P·цена_мира`; союз: `J ≥ P·цена_союза`; Yaxuna ← Huatepec — всегда (§2) | `cEmpireAI::AcceptPeace` 0x8052a80, `AcceptAlliance` 0x8052a20 | `src/realm/diplomacy.ts`: `aiAccepts`, `offer` | `tests/realm-diplomacy.test.ts` «Request Peace у Axocopan», «Offer Alliance Huatepec» | 📖 |
| D5 | цены — tribe%d.dsc (§2, таблица) | `cEmpireAI` 0x805062b | `src/app/realm-world.ts`: `tribeDescrFrom`; `src/realm/diplomacy.ts`: `DSC_PEACE` | `tests/realm-diplomacy.test.ts` «мир/союз за провинцию» | 📖 |
| D6 | торговый договор, открыть границы, помощь — ИИ всегда отказывает; Axocopan — сразу (§2) | `Tribe_OfferTradeTreaty` 0x815a9c0 и др. | `src/realm/diplomacy.ts`: `offer` | `tests/realm-diplomacy.test.ts` «ИИ всегда отказывает» | 📖 |
| D7 | ответ другой стороны — окно cDipTextBox | `cVODiplomacy::Notify` 0x815d870 | `src/app/realm-world.ts`: `realmPanelsOnEvents`, `offerAnswerKey` | `tests/realm-app.test.ts` «ответ в Diplomacy по событию» | 📖 |
| D8 | захват: победитель (< 6) берёт `казна/провинций` побеждённого (§4) | `Province_ChangeOwner` 0x81d6570 | `src/realm/province.ts`: `changeOwner` | `tests/realm-diplomacy.test.ts` «Province_ChangeOwner» | 📖 |
| D9 | союз ≥ ALLIED_JOIN_YEARS·365 и кратно 7 → случайная провинция союзника игроку (§5) | `Realm_DailyTick` 0x81f94a0, `Province_Annex` 0x81d69a0 | `src/realm/daily.ts`: `allyAnnex`, `annex` | `tests/realm-diplomacy.test.ts` «союз ≥ ALLIED_JOIN_YEARS» | 📖 |
| D10 | ИИ сам объявляет войну (§3) | `EmpireAI_CalculateDiplomacy` 0x8052ae0 | **вне**: этап 11 (ИИ); исполнитель — команда `diplomacy` (`src/realm/commands.ts`) | — | — |

## autobattle.md — вариант A (Prophecy)

| № | формула | оригинал | порт | тест | статус |
|---|---|---|---|---|---|
| A1 | стороны: бойцы (vslot2) игрока / всех прочих кроме 9; порядок — члены, лидер, одиночки | `Province_BattleTurn` 0x81ea290 | `src/realm/autobattle.ts`: `sides`; `src/realm/castes.ts`: `isFighter` | `tests/realm-autobattle.test.ts` «бойцы — vslot2» | 📖 |
| A2 | сила: ATT; жрец игрока за ману 120/300 (списание min(мана, 20/40)); жрец врага — без маны | то же | `src/realm/autobattle.ts`: `battleTurn` | `tests/realm-autobattle.test.ts` «жрецы игрока» | 📖 |
| A3 | пул `Σатака·(100 − средн. DEF врага)/100·p/100` (0 при средн. ≥ 101); враг ×ENEMY_PERCENT | то же | `src/realm/autobattle.ts`: `battleTurn` | `tests/realm-autobattle.test.ts` «пулы: … 280 и 280» | 📖 |
| A4 | удар `пул < rnd(1…200) ? пул : rnd(1…200)` (два Rnd), не больше HP; пул без знака | то же (objdump) | `src/realm/autobattle.ts`: `strike` | `tests/realm-autobattle.test.ts` «удар = пул < rnd» | 📖 |
| A5 | Emulate: ходы до исчезновения стороны; победа — люди 0…8 и провинция игроку; поражение — сильнейшему (нет — 7) | `Province_EmulatedBattle` 0x81eb450, `Province_StrongestEnemyTribe` 0x81eafa0 | `src/realm/autobattle.ts`: `emulatedBattle`, `strongestEnemy` | `tests/realm-autobattle.test.ts` «Emulate» | 📖 |
| A6 | одиночные ягуары гибнут | `FUN_081eaf10` | `src/realm/autobattle.ts`: `killLoneJaguars` | `tests/realm-autobattle.test.ts` «Emulate» | 📖 |
| A7 | Escape: один ход (кроме «только разведчики»), отряд к случайному соседнему городу игрока, провинция врагу | `Province_EmulatedEscape` 0x81eb0f0 | `src/realm/autobattle.ts`: `emulatedEscape` | `tests/realm-autobattle.test.ts` «Escape» | 📖 |
| A8 | вход отряда Realm в провинцию ИИ: армия = армия-число + живые бойцы верхнего уровня; > 1 — решает ИИ числом | `UCMDEnter_Enter` 0x81fa910 | `src/realm/enter.ts`: `enterAi` (шов `aiUnitEnters`) | `tests/realm-autobattle.test.ts` «UCMDEnter_Enter» | 📖 |
| A9 | вариант B (`cProvince::BattleEmulation`, сценарии) | 0x81e90b0 | **вне**: не Prophecy (assumptions) | — | — |
