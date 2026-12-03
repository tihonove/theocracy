# Этап 51 — записи для «Входящих» чужих этапов

Собрано из разборов кусков (`part-*.md`, разделы «Для Входящих», «Находки», «Правки»). Внесены строками в раздел «Входящие»
`stages/<этап>/STAGE.md` (2026-12-02). Пометки: ✅ эталон, 📖 код, ❓ предположение.

## 5-core
- 2026-12-02, от этапа 51 (кусок Р, `stages/51-verify-tails-2/out/part-r-frame.md`): **ядро** — `core/seams.ts` шов `MissionsModule.keepsBattle?/allDone?` (MissionList_AnyKeepsBattle 0x820f1a0, FUN_0820f240); `core/step.ts hostilesAtEntry` (экспорт) — ИЛИ keepsBattle и провинция 0x2b с нерешённой миссией — «враг» (FUN_081d7e40) ✅ b-m8, b-m7; `registry.ts` — бою подставлены `keepsBattle/allDone` модуля миссий. Коммиты 87a25d2a, 2d339ca6. Ветка 0x2b — только 📖.
- 2026-12-02, от этапа 51 (кусок Т, `stages/51-verify-tails-2/out/part-t-fog.md`): **живой туман** — `core/fog.ts` `LiveFog` (`Province.fogLive`, не в .tsg), `liveFogNew`, `fogOps.move` (дельта FUN_08075140 / снятие и постановка FUN_08075620), `fogSync` (порядок кадра cManList::Do; пропуск кадра или смена построек/сетки/игрока — пересчёт); швы `CombatModule.fogFrame`, `SimContext.buildingMask`, `EconomyModule.buildingMask`; `core/step.ts` — `fogFrame` после магии, до миссий. Коммиты 5f2688bd, 15fba171. ✅ t-fogwalk* кадр в кадр. Новые ❓ в `core/fog.ts` (порядок клеток в списке; Nature1 после людей) и `core/seams.ts` (maskFromFlags) — для `npm run gen:assumptions`.
- 2026-12-02, от этапа 51 (кусок Я, `stages/51-verify-tails-2/out/part-ya-jaguars.md`): `core/fog.ts fogNow` — единый источник Man_IsVisibleToPlayer для симуляции (живой туман прошлого кадра, догнанный на копии до мест кадра; сверенный в этом кадре — как есть). Коммит a8e76024.
- 2026-12-02, от этапа 51 (кусок Э, `stages/51-verify-tails-2/out/part-e-emulate.md`): шов `BattleOps.transferTribeMen?(from, to, chain)` в `core/seams.ts` — Province_TransferTribe открытой провинции. Коммит ad4fcecf.
- 2026-12-03, от этапа 51 (доводка, `stages/51-verify-tails-2/out/part-fix-e2e.md`): после Emulate / Escape открытая провинция покидается по флагу выхода `+0x40aad` (Province_EmulatedBattle 0x81eb450, Province_EmulatedEscape 0x81eb0f0 📖; журнал эталона e-win / e-lose ✅): шов `BattleOps.endFlag`, `combat/battle.ts battleEndFlag / battleLeaveEarly`, `combat/frame.ts`, `realm/autobattle.ts`. Коммит 4d4a32c9.

## 6-shell
- 2026-12-02, от этапа 51 (кусок Т): `app/hover-help.ts` — подсказка и charinfo берут человека под курсором с видимостью (`manAtNear`, Man_IsVisibleToPlayer ≠ 2; было `manAt` — показывали людей в тумане) ✅ t-hover 36 точек; коммит a0a38c08. `app/magic-view.ts ufoSprites`, `app/lab-views.ts`, `app/session.ts` — видимость жреца для Stars2/Sun2 (41214186); `view/province/fog.ts`, `screen.ts` — вид берёт живой туман симуляции при совпавшем ключе, `fogKey` перенесён в `core/fog.ts` (5f2688bd).
- 2026-12-02, от этапа 51 (кусок К, `stages/51-verify-tails-2/out/part-k-frames.md`): `app/wall-view.ts` (новый) — обрушение стены М11 (walldestruct.sp0, сложение), `app/magic-view.ts` — в `ufoSprites` после лодки (d17d60f1); `view/province/buildings.ts` — `Ghost.stage`, `ghostFiles(type, stage)`; `app/session.ts`, `app/tent-lab.ts` передают стадию (0c076761) ✅ кадры эталона Store1/Farm1.

## 7-economy
- 2026-12-02, от этапа 51 (кусок Т): `economy/index.ts` — шов `buildingMask(type)` (FOOTPRINTS +0x5c) для живого тумана, М3 и ягуара. Коммит 5f2688bd.
- 2026-12-02, от этапа 51 (кусок Р): шапка `core/placemen.ts` («кто пишет байт типа матрицы людей — не найдено») — ответ: FUN_08149310 копирует байт [0] клетки карты (с флагом края 0x80) под каждую клетку людей, рамка 2 клеток — 0xe 📖 (cProvince.c 7450); модель `cellTools` верна ✅ b-m8, b-m7. Шапку можно поправить.

## 8-combat
- 2026-12-02, от этапа 51 (кусок Р): `combat/battle.ts battleFrame` — флаг боя в кадре ИЛИ-т MissionList_AnyKeepsBattle и 0x2b с нерешённой миссией (FUN_081d7e40(this, 0)); `combat/index.ts` — `MissionGate.keepsBattle/allDone`. Бой в провинциях миссий начинается с кадра входа, кончается через 50 кадров после исхода. Коммит 2d339ca6.
- 2026-12-02, от этапа 51 (кусок Т): `combat/fog.ts` (новый) — `fogFrame` (шов живого тумана), `fogInput` (радиус как Man_UpdateVision), регистрация в `combat/index.ts`. Коммит 5f2688bd.
- 2026-12-02, от этапа 51 (кусок Я): `combat/move.ts tryStep` зовёт `setInForest` — шаг в лес ставит hideTime := 1 в том же шаге (cProvince::vslot34 0x81d20c0) ✅ ya-m2 (91baad2e); `combat/jaguar.ts jaguarUnseen` — живой туман (`fogNow`), `combat/frame.ts moveCtx.buildingMask` (a8e76024).
- 2026-12-02, от этапа 51 (кусок Э): `combat/tactics-ops.ts` — реализация шва `BattleOps.transferTribeMen` (`capture.ts transferTribe(c, from, to, chain)`): Emulate изнутри — не-бойцы побеждённого рабы, лама — лама ✅ e-win, e-lose. Коммит ad4fcecf. Этап 17 — то же.
- 2026-12-02, от этапа 51 (кусок К): `app/combat-view.ts` — `walldestruct.sp0` в `combatFiles`. Коммит d17d60f1.
- 2026-12-03, от этапа 51 (доводка, `stages/51-verify-tails-2/out/part-fix-e2e.md`): после Emulate / Escape открытая провинция покидается по флагу выхода `+0x40aad` (Province_EmulatedBattle 0x81eb450, Province_EmulatedEscape 0x81eb0f0 📖; журнал эталона e-win / e-lose ✅): шов `BattleOps.endFlag`, `combat/battle.ts battleEndFlag / battleLeaveEarly`, `combat/frame.ts`, `realm/autobattle.ts`. Коммит 4d4a32c9.

## 9-magic
- 2026-12-02, от этапа 51 (кусок Т, `stages/51-verify-tails-2/out/part-t-fog.md`): `magic/spells/betray.ts nodesInit/Fly/Step`, `nature4.ts`, `soul6.ts` — узлы по жертвам (SelectVictim, фаза 2 — деление C на 21 − кадр, фаза 3 — шаг кадра), рисуются только видимые жертвы (Nature4: ещё не в постройке, кадр ≠ −1) ✅ t-nature4-fog 673 кадра, t-soul6-fog 181; коммит 2d0da1aa. Stars2/Sun2 не рисуются при Man_IsVisibleToPlayer(жрец) ≠ 0 ✅ (41214186, `app/magic-view.ts`). ❓ узел при исчезнувшей жертве стоит (`betray.ts:51`).

## 10-realm
- 2026-12-02, от этапа 51 (кусок Э, `stages/51-verify-tails-2/out/part-e-emulate.md`): `realm/province.ts transferTribeFlag` — открытая провинция (Emulate жмут изнутри) → шов боя `BattleOps.transferTribeMen` с флагом (понижение «до упора»); нет шва — как было. `realm/autobattle.ts` — только комментарий. Автобой с флагом 1 📖 → ✅ e-win, e-lose. Коммит ad4fcecf. Escape и третьи племена при поражении — 📖.
- 2026-12-03, от этапа 51 (доводка, `stages/51-verify-tails-2/out/part-fix-e2e.md`): после Emulate / Escape открытая провинция покидается по флагу выхода `+0x40aad` (Province_EmulatedBattle 0x81eb450, Province_EmulatedEscape 0x81eb0f0 📖; журнал эталона e-win / e-lose ✅): шов `BattleOps.endFlag`, `combat/battle.ts battleEndFlag / battleLeaveEarly`, `combat/frame.ts`, `realm/autobattle.ts`. Коммит 4d4a32c9.

## 12-missions
- 2026-12-02, от этапа 51 (кусок Р): `missions/index.ts` — `keepsBattle` (MissionList_AnyKeepsBattle, слот 15) и `allDone` (FUN_0820f240) для ядра и боя, только Prophecy. FUN_081d7e40 теперь спрашивает миссии: М3, М4, М5, М7, М8, М11 до исхода — вход без рамки края мира, бой с кадра входа ✅ b-m8, b-m7. Коммит 87a25d2a. Комментарий `view/panels/province/hostiles.ts` («списка миссий… нет ❓ — не считаются») устарел.
- 2026-12-02, от этапа 51 (кусок К): `missions/descr/m11.ts` — cWallDestruct живёт всю анимацию: `Province.wallUfo {x, y, counter}`, `WALL_UFO_AT` (0xecf, 0xb21), `WALL_UFO_FRAMES` (32, файл), тайлы на счётчике 10, событие `wallUfoCreated`, `wallUfoLeave` при выходе; `handler.ts` — убрано `MissionsLive.wallUfo`; `events.ts`, `index.ts`. ✅ k-wall. Коммит feb26318.
- 2026-12-02, от этапа 51 (кусок Я): `missions/descr/m03.ts m3Unseen` — Finish М3 читает живой туман (`fogNow`, маска — шов экономики), а не счёт с нуля. Коммит 93349b09; `verify-41g-m3` зелёный.

## 14-panels
- 2026-12-02, от этапа 51 (кусок К): `app/panels/input.ts ghostStage` — призрак с кнопки стройки — стадия 2 (cProvince vslot10 0x81d0960: `+0xa8 := 2`), лагерь — 0 ✅ 8 кадров эталона. Коммит 0c076761.
- 2026-12-02, от этапа 51 (кусок Р): комментарий `view/panels/province/hostiles.ts:19` («списка миссий провинции в сохранении ядра нет ❓ — не считаются») устарел: ядро спрашивает модуль миссий (`MissionsModule.keepsBattle/allDone`, этап 51). Строку ❓ стоит пересмотреть.
- 2026-12-03, от этапа 51 (доводка, `stages/51-verify-tails-2/out/part-fix-e2e.md`): после Emulate / Escape открытая провинция покидается по флагу выхода `+0x40aad` (Province_EmulatedBattle 0x81eb450, Province_EmulatedEscape 0x81eb0f0 📖; журнал эталона e-win / e-lose ✅): шов `BattleOps.endFlag`, `combat/battle.ts battleEndFlag / battleLeaveEarly`, `combat/frame.ts`, `realm/autobattle.ts`. Коммит 4d4a32c9.

## 17-ai-tactics
- 2026-12-02, от этапа 51 (кусок Т, находка ❓): тактический ИИ порта уводит стоящих чужих мечников (племя 3, провинция 25) к лагерю за секунды; у эталона консольные отряды в сценах t-hover и t-nature4-fog стояли сотни кадров. Не сверено (e2e `verify-51t-hover-game` — с заглушкой ИИ).
- 2026-12-02, от этапа 51 (кусок Э): подмостки e-win — у порта люди есть при входе, ИИ племени 1 повышает лучшего мечника в Comm1 (cAITeam::Refresh), у эталона люди созданы консолью после построения команд. Сверка по номерам — с ИИ-заглушкой. `combat/tactics-ops.ts` — новый шов `transferTribeMen` (ad4fcecf).

## 21-sound
- 2026-12-02, от этапа 51 (кусок К): `sound/index.ts` — звук стены 0x1c («walldest.wav») на событии `wallUfoCreated` (конструктор cWallDestruct, кадр создания), на `wallDestroyed` — только при `animated = false` (М12 Start); `states/built/sound.ts` и снимок `sound-lab/sound-battle.html`. Коммит feb26318. Громкость по месту каждый кадр (FUN_081a30e0) не моделируется ❓.
- 2026-12-02, от этапа 51 (кусок Р): после правки «бой спрашивает миссии» покраснел `tests/sound/dragon.test.ts` (2 теста) — дорабатывает этап 51, см. `stages/51-verify-tails-2/out/part-r-frame.md`, «Доработка: звук дракона».

## 24-ui-tails
- 2026-12-02, от этапа 51 (кусок К): призрак неквадратной постройки (Store1/Farm1) «в руке» — картинка стадии 2, не 0 (кнопка стройки `+0xa8 := 2`); `tent-lab` передаёт стадию, лагерь — 0. ✅ кадры `k_ghost.py` (копия `tent_frames.py` этапа 24). Коммит 0c076761.

## 25-animations
- 2026-12-02, от этапа 51 (кусок К): cWallDestruct (ufoList) теперь рисуется: `app/wall-view.ts`, vslot3 — PutAnimBitmapAdd_I, кадр = счётчик +0x10, 32 кадра; в `ufoSprites` после лодки, до снарядов ❓ (у оригинала — в хвост ufoList). ✅ k-wall. Коммиты feb26318, d17d60f1.

## 33-feedback-3
- 2026-12-02, от этапа 51 (кусок Т): человек под курсором (+0x40e44, FUN_081dd510 / FUN_081dd990): выбор и приказы — так и было ✅ t-hover; подсказка и charinfo показывали людей в тумане — исправлено (`app/hover-help.ts`, a0a38c08).

## 39-province-enter
- 2026-12-02, от этапа 51 (кусок Р, `stages/51-verify-tails-2/out/part-r-frame.md`): запись этапа 41 про «рамку края мира и тип клетки людей» **закрыта**: тип cManDiamond = байт карты (FUN_08149310), порт был верен; рамка решалась неверно — FUN_081d7e40 ИЛИ-т миссии (keepsBattle, 0x2b), исправлено в `core/step.ts hostilesAtEntry` (87a25d2a) ✅ b-m8 60 из 60, b-m7 92 из 92. Шапку `core/placemen.ts` можно поправить.

## 41-verify-tails
- 2026-12-02, от этапа 51: `part-b-missions.md` — выводы «тип cManDiamond рамки не несёт ❓» и «(51,134) у порта занята» неверны (кусок Р: рамку решают миссии в FUN_081d7e40; герой М8 в (51,134) ✅). В `b41-missions` сняты `entryKnown` b-m8, ГСЧ-числа обновлены с причиной.
- 2026-12-02, от этапа 51: `part-d-wall.md`, допущение 5 «открытая провинция — без понижения ❓» опровергнуто эталоном (кусок Э, e-win/e-lose); `tests/verify-41m-realm.test.ts` M100 «открытая: флаг 1 — без понижения» верно теперь только без шва боя (тест зелёный, не трогали).
- 2026-12-02, от этапа 51: `part-g-fog.md` — гистерезис засветки ❓ → ✅ (кусок Т, t-fogwalk*); М3 и ягуар читают живой туман, не `countFog` (кусок Я). `part-v-refs-magic.md` — FollowMaster «в отряде» ✅ ya-m2; анимация обрушения и призрак — ✅ (кусок К).

## 42-battle-exact-2
- 2026-12-02, от этапа 51 (остаток, `stages/51-verify-tails-2/out/scenarios.md`, «Остаток» 1, 3, 9): ГСЧ визита после правки рамки — b-m8 124488 (эталон 124762), b-m7 102107 (102163), b-m11w 95206 (95298), b-m4 107492 (107474); b-m8 — 8 копейщиков к кадру 17 двигаются раньше эталона, номер героя №620 / №644; b-m7 — 63 патрульных (Man_PlaceOnMap, 2 Rnd); отряд хозяина ягуаров у ИИ (FollowMaster в бою) не снят; Comm1 при входе в подмостках e-win.
