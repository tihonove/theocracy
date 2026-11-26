# Этап 24 — сценарии против эталона

## Кусок А — окно еды Province Info, Days left оружейной

| Что | Кадры эталона | Тест | Результат |
|---|---|---|---|
| Полосы еды Province Info (люди; люди + ламы; v = 0 — две точки; v ∈ (0, 1) красная; строки без едоков скрыты) | 79 кадров Info этапа 7 (`work/7-economy/scenarios/e7-*/info-*.png`: 20 сценариев, v от 0 до 0,75, e7-lama — с ламами) и этапа 14 (`panels-new`, `panels-s3-built`, `panels-s6-year` — info, info-button) | `tests/economy-panels-frames.test.ts` (маска `FOOD_LINES` снята; маски — только бегущая строка и курсор) | ✅ все 100 % (остаток 0) |
| Длина полосы и точки нулевой ширины | те же кадры: 8 значений v → длина | `tests/economy-food-window.test.ts` (таблица VERIFIED) | ✅ |
| Зелёная полоса (люди и ламы, v = 1,081 → 49 пикс.) и потолок 0x5c (v = 10,81) | `work/24-ui-tails/food/f24-green`, `f24-cap` — `info.png` и `t1.tsg` (эталон с selap CORNSTRENGTH 600 / 6000 грузит e7-lama/t1; `stages/24-ui-tails/src/food_oracle.py`, манифест `out/manifest-food.sha256`) | `tests/food-window-frames.test.ts` | ✅ окно еды и весь экран 100 % (маски — бегущая строка, курсор) |
| Ягуары | не снято: консоль `man jaguar 0 N` начинает бой в провинции, Escape в Realm не проходит (f24-jag: `meta.json` error, `game.log`) | — | ❌ нет кадра — строка ягуаров только по коду (assumptions.md) |
| Days left оружейной: 180 (wb-cycle), «----» без дерева (wb-nowood), «----» при нехватке рабов (wb-short) | `work/23-mechanics/wonderbow/wb-*/panel.png` (этап 23) | `tests/armoury-daysleft-frames.test.ts` | ✅ поле Days left 100 % (504 пикс.) во всех трёх; wb-short — вся панель 100 %. Остаток панели вне поля (wb-cycle 1192, wb-nowood 1172 пикс.) — счётчик MIB «кто внутри» и кнопка человека внутри: у эталона «3(5)» / «10(10)», у порта «0(5)» / «0(10)» (ниже) |

**Days left — почему остаток вне поля.** Причина не в виде и не в тесте: в сохранениях (t5 / t3) рабочие оружейной 921 снаружи
(`menInside` 0, `workers` пуст), у эталона после Load и входа в провинцию они входят в постройку до снимка (кадр снят через
несколько секунд игры: вход, переходы вида, щелчки). Порт из того же сохранения (PLAY_MODULES, `enterProvince` 25, 600 кадров
провинции) рабочих внутрь не заводит вовсе — стоят у постройки. Это расхождение симуляции (вход работника в постройку / вторые
проходы расстановки при входе FUN_081ca040 — то же, что нашёл этап 25 на e7-govjobs), записано во «Входящие» этапов 7 и 23 с
данными; тест держит остаток числом. Состояние для сверки всей панели «по кадрам после входа» порт сейчас дать не может.

Расхождений в окне еды нет. Итого состояний с кадром: 81 Info без маски (e7-*, panels-*, f24-*): v = 0, 0 < v < 1, v ≥ 1, потолок, с ламами и без; ягуары — нет.

## Кусок Б — предупреждения cWarningMsg, подтверждение «понизить» (критерии 3, 4, 7)

**Главное (📖 по коду, ✅ памятью эталона):** cWarningMsg — не окно, а сообщение (cMsg, тип 4) в нижней полосе сообщений
провинции cVOProvMsgBar (DAT_084c9134; у Realm — своя DAT_084c9130). Конструктор 0x818c210 = cMsg(текст, срок, шрифт): у всех
`warning_*` срок 1000, шрифт DAT_085bfbc0 = `data/fonts/small_red.mft`; FUN_0818d720 кладёт в конец коллекции и делает
текущим; Process 0x40 (каждый кадр провинции) — часы DAT_08646880 += 10, истёкшее убирается, текущим становится предыдущее;
Paint 0x818e4f0 — строка с x = ширина gomb.raw + 0x96 + 5, y + 2, окно 0x1e0 − ширина gomb, длинная — «маятником» после 0x14
кадров. Порт: `port/src/app/msgbar.ts` (модель, Paint), `view/province/msgbar.ts` (текст), `app/warnings.ts` (условия),
`app/session.ts` (кадр, события, команды). Подсказка под курсором (+0x78) в той же полосе — кусок В.

| Что | Чем | Тест | Результат |
|---|---|---|---|
| Полоса с сообщением: место, шрифт small_red, текст .sdb, прокрутка «маятником» | 21 кадр `stages/24-ui-tails/src/msgbar_frames.py` (новая партия, провинция 25; `work/24-ui-tails/msgbar/`, манифест `out/manifest-msgbar-frames.sha256`): provmsg_1…4 по 4 кадра в разное время показа (+0x84 = 0…131), отказ места лагеря `warning_bldplace_nonpassable`, `warning_bldplace_obstruct`, после истечения — снова подсказка (`place-019`, `place-021`: provmsg_4, provmsg_5), пустая полоса (`start`) | `tests/msgbar-frames.test.ts` | ✅ вся нижняя полоса (0, 0x240, 800×24) — 100 % на всех 21 кадрах; +0x84 — из промежутка меток памяти до/после снимка (сдвиги 31, 67, 124, 38, 74, 131… — длинные строки едут) |
| Часы +10 за кадр провинции, сроки 1000 / 6000, моменты подсказок 300/900/1500/2100/2700, шрифт красный | метки памяти тех же кадров (`index.json`: часы, срок, шрифт +0x18 каждого сообщения, счётчик DAT_0865a664) | `tests/msgbar-frames.test.ts` «метки памяти» | ✅ часы = 10·кадр (±1 кадр чтения на ходу); сроки = часы поста + 6000 (provmsg), +1000 (warning); все сообщения — small_red |
| Истечение и «текущее −1» | `place-018 → place-019` (предупреждение истекло через 100 кадров — снова provmsg_4), `place-020` (три сообщения, текущее 2) | `tests/msgbar.test.ts`, `tests/msgbar-lab.test.ts` | ✅ |
| Окно «понизить» (cConfirmVO BLDTEXT_DemoteConfirm / …2) | сделано этапом 16 (кусок В1): кадры `v1-new/demote-win`, `demote2-win`, после No — без окна | `tests/panels-v1-frames.test.ts` | ✅ 2 окна × 100 % (этап 16, `scenarios.md` § В1); Yes → команда `menOrder demote`, No — ничего (`app/panels/input.ts`, `windows.ts`). Лаборатория: `?view=win-exit-prov&confirm=demote|demote2` — непрозрачные точки окна вида (30 414 из 30 856; в углах и по краю рамки видна карта, она у эталона живёт) = кадрам `demote-win`, `demote2-win` 100 % (`tests/windows-lab.test.ts`) |

Все вызовы cWarningMsg в коде оригинала (скрипт поиска — по декомпиляту `work/1-code-map/decomp/theocracy.real`: вызов
конструктора и cLocaleEntry строки перед ним):

| Где (адрес) | Когда | Строка (english.sdb) | Порт | Сверено |
|---|---|---|---|---|
| FUN_081c7540 из начала cProvince::Do 0x81da420 | кампания (scenarioId 0), провинция 0x19, нет чужих (+0x40e7c); счётчик DAT_0865a664 = 300 / 900 / 1500 / 2100 / 2700 / 3300 / 4500, флаг подсказки ещё стоит; на 10000 — снова 0 | `provmsg_1`…`provmsg_6` (срок 6000; provmsg_5 второй раз 12000, provmsg_6 — 24000) | сделано: `tutorStep`, флаги — `tutorDone` (назначение на ферму/ранчо/рыбаков 0x81d4140, на лесопилку/каменоломню, Province Info 0x807b7e0, постройка/лагерь 0x81e0510, выход в Realm 0x80bb590) | ✅ кадры provmsg_1…5; флаги 📖 |
| FUN_081d86d0 из cBuilding::AssignMan 0x81b5ca0 / UnassignMan 0x81b5fc0 (realMode +0x400fb, наместник не раздаёт +0x40f49) | не жрец (vslot42 ≠ 6, 7); не чаще раза в 100 кадров; обход раз в 100 кадров: живой наместник владельца + дворец (2 — улучшен); работник; не школа и не оружейная — 1; школа (не звериная) при Education Centre — 2 | `warning_governor1` / `warning_governor2` | сделано: `governorWarning` по изменениям назначений за кадр (`workChanges`) | ✅ governor1: кадры `warn/governor` (a4-s6 + консоль `man governor 0 1`, Lumberyard, «−» раба) — полоса 100 %; до действия и после «−» пустой касты — пусто; governor2 📖 |
| FUN_081b92d0 IncEducationCount | «+» рабов пирамиды при числе = назначенным рабам, realMode | `warning_noslaveedu` | сделано: экономика шлёт событие `warning` (команда `educationCount`) | ✅ кадры `warn/noslave` (пустая High Moon Pyramid, «▲» Educate) — полоса 100 % |
| FUN_081e0510 (case 5, постановка) | код места DAT_0865a120 1…8 | `warning_bldplace_*` (8 строк) | сделано: событие `buildRefused` (этап 20) → полоса | ✅ nonpassable, obstruct |
| cMan.c 0x80a9e60 / 0x80aa030 / 0x80aa230 | заклинание, маны не хватает, у игрока | `warning_castmana` | сделано: событие `warning` модуля магии/боя | 📖 |
| 0x80a0c60 (подбор), 0x80a8120, 0x80a81f0 | предмет: животное / не военный / нет места / не тот класс / уже такой | `warning_animalmitem`, `_harmlessmitem`, `_nomitemplace`, `_notallowedmitem`, `_mitemonetype` | сделано: событие `itemWarning` (этап 8) | 📖 |
| FUN_081c4f40 (GROUP, труба 0x29) | не все выделенные вступили, у игрока | `warning_group_manypeople` («Group Limit: 120») | сделано: событие `warning` боя «cSelectedMen::Group: не все вступили» → ключ | 📖 (племя ❓) |
| FUN_081c0d60 (выделенные «в постройку», труба из FUN_081de5d0) | мест +0xaa < внутри + посланных, у игрока | `warning_manytobld` | сделано: `tooManyToBuilding` при команде `manToBuilding` | 📖 |
| cVOBldMIB::Notify 0x80e1f70 («+» касты) | нет живого свободного человека касты не внутри постройки | `warning_noman2assign` | сделано: `noManToAssign` при команде `assignMen` | 📖 |
| FUN_0807b7e0 (Province Info) | провинция не игрока (gameInfo +0x50 = 0) | `warning_noprovinfo` | в провинции — сделано (окна и «догона» нет, `foreignInfo`); из Realm — в полосу Realm: окно и так не открывается, текста нет — полосу Realm порт не рисует (вид этапа 6) | 📖 |
| cProvince::Do 0x81da420 (капитуляция) | у игрока нет бойцов | `warning_playersurrenders` | сделано: событие `surrender` (from = игрок) | 📖 |
| FUN_081de5d0 труба 0xe (выбор по касте; клавиши FUN_081e1aa0) | никого не выбрано, у игрока | `warning_nomantype` | **не сделано**: выбора людей клавишами (FUN_081e1aa0) в порте нет — это ввод провинции, не полоса; предупреждать нечего | — |
| cBigMap 0x81a9500 / 0x81ab710 (Realm, полоса Realm) | у провинции +0x400fa ≠ 0 | `warning_scnprotection` | не делается: +0x400fa пишут только сценарии S3–S7, в Prophecy 0 (этап 7, `assumptions.md` п. 8) — недостижимо | — |
| cBld_Tent 0x827b0f0 | сценарий 6 | `warning_scen6` | не делается: только сценарий | — |
| cMissionHandler_S3 0x822cd20 | сценарий 3 | `scenario_3_mission00_msg` | не делается: только сценарий | — |

Кадры наместника и «нет рабов» — `stages/24-ui-tails/src/warn_frames.py` (сценарии out/run, без памяти; манифест
`out/manifest-warn-frames.sha256`), тест `tests/warn-frames.test.ts`: вся нижняя полоса 100 % на 7 кадрах (2 noslave, 2 governor1,
3 без сообщения); строки короче окна — «маятника» нет, +0x84 не влияет.

NoJewel (`HTLE_GT_Bld_CeremonyB_NoJewel`) — не cWarningMsg, а подсказка кнопки Ceremony (cVOBldPyramid::vslot6 0x80f0660,
GetHelpText) в той же полосе: условие и ключ уже есть (`app/magic-values.ts` `ceremonyHelpKey`, тест
`tests/panels-special.test.ts`), рисовать подсказки полосы — кусок В.

## Кусок Д — выезд боковой панели (критерий 9)

Разбор по коду 📖 (`port/src/app/side-slide.ts`): панель cVOSidePanel (cVOProvince +0x4d8) и окно карты cVOProvinceMap
(+0x12210) едут вместе, каждый своим vslot2 на сообщение кадра 0x40 (0x080fd1e0, 0x080bfff0): сдвиг +0x11d32 / прибавка к
ширине окна +0x7e, ±15 за кадр, путь 160 (ширина панели +0x11d2e = 0xa0; 800 − 0x280), остановка — кадром позже последнего
шага; окно после шага зовёт прокрутку FUN_081e76e0 (камера в границах нового окна). Звук только у панели: событие 15
(slider3, 100/100) — PlayLoop, если не звучит (FUN_081a3110), и второй PlayLoop в первом кадре; Stop (FUN_081a30b0) по
приезде. Переключение FUN_080bf160 (пробел/sp 0xc0, build 0xb8 при скрытой, щелчок по своей постройке FUN_080bf1b0) —
направление ^= 1, едет с текущего места. Мгновенно: FUN_080bf130 / FUN_080bf100 — вход в провинцию (FUN_080bb590, если
панель видна) и кнопка вида FUN_080befe0 (сообщение 0x2d; вид 0/1 и видна — на место, вид 2 — уехала).

| Что | Чем | Тест | Результат |
|---|---|---|---|
| С11 `build-1` этапа 21, кадры провинции 104–115: сервер игры | запись `stages/21-sound/out/records/build-1.sound.log` | `tests/sound/scenarios.test.ts` «build-1» | ✅ строка в строку: loop slider3 ch 4 и ch 5 (was=4) на pf 104, громкость фона (siksag2/erdo/wind1) на 105, 107, 109, 111, 112, 115 — по ширине окна, Stop ch 5 на 115 |
| С11: окно карты по кадрам (ev=cam) | та же запись | там же | ✅ 785, 770 … 650, 640 на pf 105–115 (11 кадров), камера (340, 192) не сдвинулась |
| С11 целиком | там же | там же | ✅ сервер игры 128/128 строка в строку (итог кусков Д, Е, Е2, Г; белый список С11 пуст): кусок Д дал 20/128 (было 9), остальное — приказ в дальнем виде с pf 377 (Е, Е2) и cannot в кадре нажатия (Г) |
| Кадры посреди выезда | `stages/24-ui-tails/src/slide_frames.py` (новая партия, провинция 25, пробел ×6, пакеты по 6 кадров; манифест `out/manifest-slide-frames.sha256`) | `tests/side-slide-frames.test.ts` | ✅ полоса панели (640 + сдвиг … 800, 30 … 576) с украшением d2 — 100 % при допустимом по коду сдвиге: промежуточные 25, 45, 55, 70, 75, 100, 120, 150 (8 фаз, оба направления); в покое (0 и 160) — 100 %, метки памяти: окно = 640 + сдвиг, +0x7e = +0x11d32 |
| Кадры панелей в покое | `tests/panels-*frames*`, `combat-panels-frames`, `economy-panels-*`, `lab-frame-views` | — | ✅ без изменений, снимки не перезаписаны (кроме `__snapshots__/sound-lab/sound-ui.html`: подпись события `sidePanel:on/off` → `sidePanel:ensure/stop` — новый тип UiSound; журнал звука тот же) |

Не сверено с эталоном (📖): разворот посреди выезда, мгновенные переходы по 0x2d, ввод (кнопки панели) во время выезда.

## Кусок Е — приказы и выделение в дальнем виде, `manSelect` (критерии 10, 11)

Разбор по коду 📖: рамка дальнего вида FUN_081de1f0 (обход матрицы людей по сетке 6×4, рамки людей FUN_080992d0, 4×4 вокруг
точки дальнего вида), человек под курсором FUN_081dd990, набор SelectedMen — tPtrSet (Add FUN_081c03f0 в первую пустую ячейку,
Remove FUN_081c0570 — дыра, Clear FUN_081c0840), отклики FUN_081c1c30 — по ячейкам, правый щелчок FUN_081e0510 (событие 2;
виды 0 и 1 одинаково, точка дальнего вида переводится в ближний), «труба» 0x1a → FUN_081c0d60 (каждому выделенному
cProvince::vslot60 — AssignMan, затем Man_CmdToBuilding). Новых записей эталона не снималось: хватило записей этапа 21.

| Что | Чем | Тест | Результат |
|---|---|---|---|
| С7 `order-1`: порядок откликов на приказ отряду | запись `stages/21-sound/out/records/order-1.sound.log` | `tests/sound/scenarios.test.ts` «order-1» | ✅ 41/41 строка в строку (сэмпл, L/R, канал). Причина расхождения была в порте: приказ брал выделенных в порядке списков провинции (`menOnMap`), а не в порядке выделения; гипотезы этапа 21 (положения людей, дыры) не подтвердились |
| С11 `build-1`: рамка в дальнем виде (pf 301–325) и приказ правой кнопкой в дальнем виде (pf 376) | запись `build-1` | «build-1» | ✅ 56 строк `parancs` (56 выделенных рабов: 56 откликов, из них 35 — переигрывание AO с vol, `was` ≠ −1) и вытеснение фона/складов на pf 377–381 — строка в строку; цель — стройка 629 (manToBuilding). «41 отклик» в критерии — число этапа 21 из order-1; в build-1 их 56 |
| С11 целиком (сервер игры) | там же | там же | ✅ 128/128 (после кусков Е2 и Г; белый список пуст) |
| `manSelect` из ввода | — | `tests/far-select.test.ts` «ввод: выделение → manSelect» | рамка в дальнем виде → одна команда с выделенными; бит 0x80 у них после такта; та же рамка — без команды; щелчок мимо — `manSelect []`; Escape — `manSelect []` до `leaveProvince` |
| Жрец в охране (0x80a4a38) в игре | новая партия, провинция 25, жрец Sun и оглушённый враг | `tests/far-select.test.ts` «в игре: …» | щелчок по жрецу — 300 кадров без заклинаний; щелчок мимо — заклинания есть |
| Жрец в охране в лаборатории | состояния `built/guard-priest`, `built/guard-priest-selected` | `tests/far-orders-lab.test.ts` | не выделен — колдует (кадр 9); выделен — 80 кадров без заклинаний; `cmd=1@manSelect…` (снять) — колдует (кадр 14) |
| Не сломано | `tests/combat-rng-exact`, `playthrough/play-chain`, `play-records`, `c1–c3`, `magic-exact*`, `magic-lab`, `tests/sound/*`, панели и ввод (16 файлов) | — | ✅ зелёные |

Закрыто позже: `epites2` (build-1, pf 1005) — кусок Е2 (ниже); «нельзя» на кадр позже (pf 212 → 213) — кусок Г (отказ места в
обработке нажатия, как FUN_081e0510 case 5).
Смена выделения из боковой панели («−» касты, правый щелчок по портрету — «только каста») тоже шлёт `manSelect` — тест
`far-select.test.ts` «из боковой панели».

### Кусок Е2 — стройка после приказа в дальнем виде (`epites2`, критерий 10)

Три причины, все — симуляция и звук, каждая по коду оригинала и данным трассы эталона:

1. **Назначение.** «Труба» 0x1a (FUN_081c0d60) каждому выделенному по порядку набора зовёт cProvince::vslot60 0x81d4140
   (то же племя, работник, `workBuilding` ≠ здание → UnassignMan, AssignMan, `workBuilding` := здание), затем Man_CmdToBuilding.
   В порте — в команде ядра `manToBuilding`: её первым видит модуль экономики (`economy/commands.ts`: `assign` и `false` — команду
   дальше исполняет бой), порядок модулей ядра `economy` → `combat`. ✅ трасса: у эталона `assigned[25]` стройки 0 → 8 на кадре
   приказа (pf 382), у порта так же.
2. **Очередь путей.** FUN_081534f0 снимает с очереди только обслуженный запрос (unlink после жадного пути / волны); порт
   чистил очередь целиком — 48 из 56 рабов, не попавших в квоту кадра, оставались со state «волна» вне очереди и не шли
   (`combat/requests.ts`). ✅ трасса: у эталона все 56 — status 2 с путём на pf 383; у порта теперь так же.
3. **Порядок в кадре.** vslot55 постройки (звук) зовётся из прохода построек FUN_0813c1b0, а он в cProvince::Do — раньше людей
   (FUN_08147c40 «-manlist»): вход человека в кадре f слышен в кадре f+1. ✅ трасса: раб №1279 вошёл на кадре 1008, epites2 —
   1009. Звук порта (зовётся после всего кадра) берёт число людей внутри на конец прошлого кадра (`sound/index.ts`).

| Что | Чем | Тест | Результат |
|---|---|---|---|
| Трасса памяти эталона по кадрам | `stages/24-ui-tails/src/build_trace.py record` (сценарий build этапа 21 + `/proc/<pid>/mem`: рабы, стройка — workers, assigned, menInside); жирное — `work/24-ui-tails/build-trace/`, манифест `out/manifest-build-trace.sha256` | — | 1250 кадров без пропусков; приказ pf 381, вход №1279 pf 1008, epites2 pf 1009 (как build-1: 377 → 1005, 628 кадров) |
| `build-1` сервер игры | запись этапа 21 | `tests/sound/scenarios.test.ts` «build-1» | ✅ epites2 pf 1005 строка в строку; с куском Г (cannot) — 128/128 |
| Новая запись `build` (своя) | `work/24-ui-tails/build-trace/s24-build-1/build.sound.log` | разовый прогон | разовый прогон до куска Г: 126/128 — cannot +1 и place +1 (щелчок постановки лёг на границу кадра, как п. 29 assumptions этапа 21); epites2 и все parancs — строка в строку. В тесты не входит |
| Юнит | — | `tests/far-order-e2.test.ts` | назначение по порядку набора и до мест; вне провинции — нет; очередь хранит необслуженных; звук стройки — по людям на начало кадра |
| Не сломано | `combat-*` (35 файлов), `magic-exact*`, `economy-*` (23), `ai-*`, `playthrough/c1–c3`, `play-chain`, `play-records`, `sound/*` (15) | — | ✅ зелёные |

Пути отдельных рабов у порта и эталона расходятся на клетку уже с pf 398 (например, №839 (133,231) у эталона, (132,232) у порта),
но вход первого (№1279) — кадр в кадр. Не разбиралось ❓.

## Кусок В — подсказка под курсором в полосе сообщений провинции (критерии 3, 4, 7)

**Как устроено (📖 по коду, ✅ памятью и кадрами эталона).** Цикл экрана провинции FUN_080bb590 (0x80bbb30…0x80bbbb0) каждый
кадр: курсор сдвинулся (Intuition +0xa0/+0xa4) или в полосе нет сообщений (+0x90 = 0), и фокус есть (Intuition +0xac) —
полоса +0x78 = фокус->GetHelpText(), +0x7c = 10. GetHelpText (libmvos 0x8fb60) — своя строка +0x50 или родителя. Process
0x818c640: показывается подсказка, если +0x78 ≠ 0 и (+0x7c ≠ 0 или текущего сообщения нет); +0x7c −1. Paint 0x818e4f0 —
small_black, то же место и «маятник», что у сообщений; строка «NULL» (фоны) не рисуется — рисуется текущее сообщение.
Что под курсором — конструктор cVOProvince FUN_080bc060 (строки кнопок верхней полосы, фонов), cVODate, cVOJewel,
cVOManaJug::GetHelpText 0x81a12c0, cVOProvinceMap::GetHelpText 0x80bf450 (человек под курсором — имя касты vslot44; в ближнем
виде — тайл клетки: 0x2aa/0x299 Circle of Birth, 0x3e4…0x3e7 Circle of Magic), кнопки панелей — `button.help`.
Порт: `port/src/app/hover-help.ts` (что под курсором), `app/msgbar.ts` (`msgBarHover`, Process/Paint с «NULL»),
`app/session.ts` (кадр провинции: Process, затем подсказка), `app/msgbar-lab.ts` (вид `msgbar`: `at=`, `bld=`).

| Что | Чем | Тест | Результат |
|---|---|---|---|
| Подсказка в полосе: место, шрифт small_black, текст, «маятник» длинной строки | 15 кадров `stages/24-ui-tails/src/help_frames.py` (новая партия, провинция 25, до первой подсказки обучения — сообщений нет; два сеанса; `work/24-ui-tails/help/`, манифест `out/manifest-help-frames.sha256`): Circle of Birth ×3 (+0x84 = 3, 50, 105), кнопки info, sound, far, sp, кувшин маны Sun, дата, драгоценности, нижняя полоса и фон верхней («NULL» — пусто), трое людей (Jarakhi, Commander, Swordsman) | `tests/help-frames.test.ts` | ✅ вся нижняя полоса (0, 0x240, 800×24) — 100 % на всех 15 (маска — только курсор 40×40 на кадре `bar`, курсор на самой полосе); Circle of Birth на +0x84 = 50 и 105 сходится только со сдвигом «маятника» |
| Что под курсором = GetHelpText оригинала | строка +0x78 из памяти игры на тех же 15 кадрах против `provinceHelp` порта в той же точке (камера — из памяти cProvince +0x40dc0) | `tests/help-frames.test.ts` «строка в памяти» | ✅ 15/15 (кнопки, поля, «NULL», тайл, имена людей; человек под курсором в памяти +0x40e44 ≠ 0 ровно на кадрах `man-*`) |
| +0x7c между кадрами = 10 | метки памяти тех же кадров | там же | ✅ 15/15 → подсказка ставится после Process 0x40 кадра (порт: `msgFrame` — Process, затем `msgBarHover`) |
| Подсказка кнопки панели постройки (Ceremony серая — NoPriest; emv cVOBldMen) | кадры этапа 16 `a-pyr-empty/pyr-empty-hint`, `a-pyr/pyr-in-hint`, `a-pyr/men-back-hint` (`work/16-panels-rest/a/frames`, манифест этапа 16): тест этапа 16 сверял только боковую панель | `tests/help-frames.test.ts` «кадры этапа 16» | ✅ нижняя полоса 100 % на 3 кадрах («No appropriate priest in the building», «Back to the building info») |
| Ввод → полоса | AppSession: движение мыши на кнопку Province Info → в полосе её строка, +0x7c = 10; на фон — «NULL», пусто | `tests/hover-help.test.ts` «ввод → полоса» | ✅ |
| Кнопки верхней полосы (11), дата, драгоценности, кувшины (5 сфер, «%d mana of … sphere»), фоны, тайлы, клетка под точкой, −/+ cVOBldMIB | код FUN_080bc060, 0x80bebf0, 0x80be950, 0x81a12c0, 0x80bf450, 0x80e0b00; english.sdb | `tests/hover-help.test.ts` | ✅ юнит; кадрами — кнопки info/sound/far/sp, кувшин Sun, дата, драгоценности (остальные кнопки — тот же код, 📖) |
| NoXP / NoJewel (Ceremony) | состояния `built/help-pyramid-noxp`, `-nojewel` (лаборатория); кадра нет | `tests/hover-help.test.ts` «лаборатория» | 📖 (NoXP — текст ✅ глазами этапом 16; NoJewel — кадра нет, см. assumptions) |

## Кусок Г — палатка лагеря «в руке» (критерии 3, 4, 8)

Разбор по коду 📖 (`port/src/app/shell.ts`, `session.ts`, `view/province/buildings.ts`): клавиша l / кнопка sator —
cVOProvince::Notify 0xc5 (FUN_081afeb0: постройка 0x34 в руке, mouseState 5, клетка и placingOnMap — сразу по курсору);
движение — FUN_081dcb50 (клетка, placingOnMap = курсор в окне карты FUN_081e76a0). Рисование — cProvince::Paint 0x81d93b0
шаг 7, после людей и снарядов (ближний FUN_081b10a0, дальний FUN_081b1ae0 — сразу после людей): картинка стадии 0 (набор
+0x6c[0], ближний/дальний), сдвиг по маске (ближний — как FUN_081b0bf0, дальний — l1·9 − **0x15**, у обычной постройки
0x13), палитра vslot5 (= код места 0) ? 2·племя : **0x10** (17-я палитра файла), вывод cGD vslot 0x3c — PutAnimBitmapAlfa_I
((экран + картинка) >> 1). Щелчок (FUN_081e0510 событие 0, case 5, вид < 2): годно — в список построек, mouseState 0,
сообщение 0x2c; негодно — cWarningMsg warning_bldplace_* по DAT_0865a120 и звук 0xb **в обработке нажатия**, постройка
остаётся в руке, а щелчок идёт дальше как в mouseState 0 (рамка dragX/dragY, 0x2b). Правая кнопка (событие 2, case 5) —
0x2c: снять (и дальше приказ выделенным). Снять ещё — l повторно (0xc5 с 0).

| Что | Чем | Тест | Результат |
|---|---|---|---|
| Палатка под курсором: ближний вид, годно / нельзя (код 3) / после отказа / за курсором (код 1); дальний вид годно / нельзя (код 1); поставлена в дальнем виде | `stages/24-ui-tails/src/tent_frames.py` (новая партия, провинция 25; 8 шагов, метки памяти: placingBuilding +0x40998, mouseState +0x40dd4, клетка +0x98/+0x9c, вид, камера, число построек); манифест `out/manifest-tent-frames.sha256` | `tests/tent-frames.test.ts` | ✅ пиксели картинки призрака (индекс ≠ 0, без курсора эталона move.spn) — 100 % на всех 7 кадрах с призраком/палаткой: 10943, 10923, 10923, 10167 (ближний), 406, 406 (дальний), 478 (поставлена); клетки (41,79), (39,79), (37,78), (36,105), (36,45) = FUN_081dcb50 порта; после отказа mouseState 5 и placingBuilding ≠ 0 (в руке), построек 20 → 21 только после годного щелчка; камера F2 (340, 192) = порт |
| Отказ места — в кадре нажатия (звук cannot) | С11 `build-1` этапа 21 (лесопилка в дальнем виде) | `tests/sound/scenarios.test.ts` «build-1» | ✅ cannot pf 212 строка в строку (было +1 кадр — последняя строка белого списка куска Е2); `build-1` сервер игры 128/128 до приказа и после |
| Ввод: l → движение → отказ → в руке → годное место → build → рука пуста; правая кнопка — снять; отказ — рамка, годно — без рамки | сеанс `AppSession` | `tests/tent-hand.test.ts` | ✅ (📖 по коду; «в руке» после отказа ✅ метки эталона) |
| Поставленная постройка видима сразу (туман: Place → свой обзор) | кадр tent 07-far-placed | `tests/tent-frames.test.ts` | ✅ после пересчёта видимости при смене числа построек (`view/province/screen.ts`; до этого — тёмная палитра) |
| Лаборатория `tent-hand` | `built/tent-near`, `built/tent-far` | `tests/tent-lab.test.ts` | ✅ клетки и коды = метки эталона; кадр вида = кадр эталона по пикселям призрака (> 95 % полосы над курсором — края с людьми и травой) |

**Что кадром не сверяется.** «Окно» палатки — её призрак: сверяются непрозрачные пиксели картинки призрака (100 %).
Остальной экран кадром не сверяется: это живая провинция новой партии на кадрах 300+ — люди идут на работу с первого кадра
(пути порта и эталона расходятся на клетку, кусок Е2 ❓), курсор эталона move.spn поверх призрака, анимации построек и птицы
зависят от кадра провинции, который в этой записи известен только с точностью до кадра чтения. После слияния этапа 25 анимации
карты в порте есть, но сверка всего окна карты требует точного кадра и точных людей — дороже, чем даёт; не расширялось.

Не сверено с эталоном (📖): правая кнопка (снять) и рамка после отказа — по коду; постройка из сетки «в руке» — тот же код
(сверена только звуком build-1 и местом щелчка этапа 21), её призрак кадром не снимался.

## Кусок В2 — подсказки элементов панелей провинции (критерии 3, 4, 7)

**Как найдено.** Все записи .sdb, которые код кладёт в +0x50 объекта (cVObject::SetHelpText / прямая запись; поиск —
`cLocaleEntry` строки и запись `+0x50` объекта в той же функции), и переопределения GetHelpText. Порт: кнопки — `button.help`,
объекты без своей картинки (числа, блоки, полосы, портреты, значки) — область `kind: 'help'` (`view/panels/panel.ts`,
`view/panels/province/help.ts`; прямоугольник объекта — из конструктора, у чисел — значок + фон, у портретов и полос — картинка ❓).
Что выше в дереве: кнопка, затем наименьшая область, иначе фон панели («NULL») — `app/hover-help.ts`.
**Сверка** — память эталона: `stages/24-ui-tails/src/help_panels.py scan` повторяет сцены наборов этапа 14 (сохранения и точки
оттуда) и в каждой обходит сетку точек боковой панели (шаг 12, 585 точек) — строка +0x78 в каждой точке; `port/tests/help-panels.test.ts`
сравнивает со строкой `provinceHelp` порта в той же точке (то же сохранение, та же постройка / выделение). Манифест —
`out/manifest-help-panels.sha256`. Кадры полосы — `help_panels.py frames` (`tests/help-panels.test.ts`, кадры).

| Объект (адрес) | Ключ (english.sdb) | Элемент порта | Условие | Сверено |
|---|---|---|---|---|
| cVOProvince FUN_080bc060 | HTLE_BacktotheRealm … HTLE_SidePanelSwitch (11) | кнопки верхней полосы (hover-help.ts TOP_HELP) | — | ✅ кадры В (info, sound, far, sp) |
| cVODate 0x80bebf0 / cVOJewel 0x80be950 | HTLE_DateDisplay / HTLE_JewelDisplay | поля верхней полосы | — | ✅ кадры В |
| cVOManaJug::GetHelpText 0x81a12c0 | manajug_* («%d mana of … sphere») | кувшины | +0xd8 = 0 (не сетевое окно) | ✅ кадр В (Sun) |
| cVOProvinceMap::GetHelpText 0x80bf450 | manname_* (vslot44) / HTLE_BirthPoint / HTLE_CircleOfMagic | карта | человек под курсором; иначе тайл (вид 0) | ✅ кадры В; Circle of Magic 📖 |
| фоны: cVOSidePanel, карта, верхняя полоса, cVOMsgBar, cVOBldPanel, cVOManPanel, cVOBuildings … | HTLE_SidePanel, HTLE_ProvinceMap, HTLE_MenuBar, HTLE_MessageBar, HTLE_GT_BldPanel, HTLE_GT_ManPanel, HTLE_Buildings(«Buildings»?), HTLE_BuildingFrame(s/x), HTLE_GT_Bld_<класс>, HTLE_ManBar, HTLE_ManQueue, HTLE_GT_ManIconi, HTLE_GT_SelectedSlider, HTLE_MotePanel, HTLE_MagicItemPanel, HTLE_FormationPanel, HTLE_LamaPanel, HTLE_MannaofSelectedCharacters, HTLE_NumberofMan, HTLE_GT_Bld_Current | фон («NULL» — рисуется сообщение) | — | ✅ память (все сцены) |
| cVOBuildingInfo 0x80c2650 | bldstat_worker / _slave / _transporter / _max | счётчики шапки постройки (building.ts) | видимость — FUN_080c2ea0 | ✅ память |
| vslot6 подпанелей (cVOBldSuper 0x80e41e0 и др.) | HTLE_GT_Bld_DemB / HTLE_GT_Bld_Leave / HTLE_MeninBuilding | кнопки dem / tkhg / emp (bld-common.ts) | кнопка видна | ✅ память |
| cVOBldMIB 0x80e0b00 | HTLE_GT_Bld_SubType / HTLE_GT_Bld_AddType | кнопки −/+ касты | — | ✅ память |
| +0x460 подпанелей | HTLE_GT_Bld_MIB; HTLE_ImportantMans (Producer); HTLE_ManinBuilding (Processor); HTLE_GT_Bld_PyrMIB (Pyramid) | блок MIB 0xa0×0x74 | — | ✅ память |
| cVOBldProducer 0x80e4570 | HTLE_Ennyikajavaneghonapra / HTLE_Ennyikajavanahazban | числа (0x28, 0x15c), (0x3a, 0x1a4) | — | ✅ память |
| cVOBldProcessor 0x80e4ec0 | HTLE_GT_Bld_Gold/_Jade/_Jewel/_SJewel/_SGold/_SJade | шесть чисел | — | ✅ память |
| cVOBldStore 0x80e66f0 | HTLE_<Corn|Meat|Wood|Stone|Gold|Jade>inBuilding, HTLE_SumofResources | 12 чисел + сумма | — | ✅ память |
| cVOBldPanel FUN_080e8af0 (стройка) | HTLE_GT_Bld_Wood/_Stone/_ReqJewel, _WoodLine/_StoneLine/_JewelLine, _NWood/_NStone/_NJewel, _Finish | значки, полосы, числа | строка ресурса есть | ✅ память |
| cVOBldSchool 0x80eb370 / vslot6 0x80ec5f0 | HTLE_SchoolManPic, HTLE_DaysLeft, HTLE_Choosethetypeyouwanttotrainhere; кнопки — HTLE_GT_Bld_SelectManPic1…8 (_6_Not) | портрет, число дней, переключатели касты | — | ✅ память |
| cVOBldPalace 0x80ecb10 / vslot6 0x80ed640 | HTLE_GT_Bld_SchoolManPic, _DaysLeft, _EduPullDown; _GovB_JewN («%d» = EGY_DB_GOVERNOR_ARA) | портрет, дни, шпион/торговец, кнопка наместника | нет наместника — кнопка | ✅ память |
| cVOBldPyramid 0x80efe60 / vslot6 0x80f0660 | HTLE_GT_Bld_PyrMIB, _PyramydManPic, _DaysLeft, _EduCount, _SacrificeB; Ceremony: _CeremonyB/_NoPriest/_NoXP/_NoJewel | блок, портрет, дни, число рабов, кнопки | Ceremony — ceremonyHelpKey | NoPriest ✅ кадры; прочее 📖 |
| FUN_080ee040 (больница) / 0x80eeea0 | HTLE_GT_Bld_Birthes, _PHealth, _CHealth; _HIcon1/2/3 | число, полосы, значки | значки — по типу 10 / 0x10 / прочие | ✅ память |
| cVOBldWeap 0x80f2d00 | HTLE_GT_Bld_PHealth, _Swordsman, _Spearman, _Archer, _Hero | полоса, 4 числа | — | ✅ память |
| cVOBldHWeap 0x80f13a0 (оружейная) | HTLE_GT_Bld_MIB, _DaysLeft, _ManNum, _WoodNum, HTLE_GT_Catapult_Wood, _Catapult | блок, 5 чисел | — | ✅ память |
| cVOBldAnimal 0x80f3c20 | HTLE_GT_Bld_MIB, _AnimalPic, _DaysLeft, _AnimalNum | блок, портрет, числа | — | ✅ память |
| cVOBldMen 0x80f5ef0 / 0x80f6200 / FUN_080f5020 | HTLE_GT_Bld_Next / HTLE_GT_Bld_Back / HTLE_GT_Bld_Leave | кнопки next, emv, tkhg | — | emv ✅ кадр этапа 16; прочее 📖 |
| cVOManIcon 0x80d5ea0 | HTLE_PictureofMan / HTLE_DropMan | портрет касты, «−» | — | ✅ память |
| cVOManPanel 0x80c18a0 / FUN_080c7f40 | HTLE_GT_Groupper / HTLE_GT_Ungroupper | GROUP / UNGROUP группы и одного | видимость кнопки | ✅ память |
| FUN_080cdb10 | HTLE_HealthofSelectedCharacters / Stamina… / Experience… | три полосы группы | — | ✅ память |
| FUN_080c7c50 | HTLE_Promotethisman / …thesemen, HTLE_Demotethisman / …thesemen | promote / demote | один / группа | ✅ память |
| cVOManValue::GetHelpText 0x80c56e0 | manpanel_manvalue_*_full + «: v/max» (ST — в сотых) | пять полос одного | XP — без «/max» | ✅ память |
| cVOManPicOb, FUN_080c6dc0, cVOLamaPanel2 | manpanel_charinfo («%s - Click here…»), manpanel_cmd_stop/holdpos/patrol, panel_lama_* | портрет одного, кнопки команд, груз ламы | — | ✅ память |
| FUN_080de8d0 | HTLE_TurnRight45degree / TurnLeft…, HTLE_Formation1…4 | кнопки строя | — | ✅ память |
| FUN_080d6f20, cVOBuildings 0x80da9e0 | HTLE_BuildingChangeSwitch; кнопки — bhelptextcore1/2/3 (имя, цены selap); HTLE_Buildings, HTLE_BuildingFrame | переключатель, кнопки построек, сетка, рамки | формат — по ценам ❓ | ✅ память |
| cVOProvExit (конструктор, +0x2a4) | exitvo_mission | серая Emulate окна выхода | Emulate выключена | ✅ память и кадр (глазами) |

Не сделано / недостижимо:

| Объект (адрес) | Ключи | Что это | Почему |
|---|---|---|---|
| cVOBuildingSelection 0x80fb1e0 | HTLE_GT_Bld_SelectManPic1…3 | выбор касты работников ставящейся постройки — панели в порте нет | не сделано: панели нет (этап 14 её не делал); те же ключи у кнопок школы — сделано |
| FUN_080d0060 (заклинания), FUN_080d2430 (предметы) | BLDTEXT____manna «%s - %d mana - %s» (moonN, цена, moonN_desc); MI_* (имя предмета) | кнопки заклинаний и предметов | не сделано: цена заклинания — параметр магии, вид его не знает; таблица тип предмета → MI_* не разобрана (расхождение записано) |
| Province Info FUN_0807b7e0 | provinfo_help_*, provinfo_edu_*, NV*_help, cVOGovernorEnabler::GetHelpText 0x807fc40 (provinfo_enable/disablegovernor) | свой экран и своя полоса (DAT_084c9134 на время Info), тот же цикл (стр. ~1502) | не сделано: механизм найден, элементы Info и его полоса — нет; маска HELP_BAR в realm-trade-frames остаётся |
| Realm (cRealmMenu, cBigMap, cVOTime, окна Realm) | HTLE_Options, HTLE_Diplomacy, HTLE_TimeScale, Trade_*, diplomacy_* … | экран Realm — своя полоса DAT_084c9130 (cApplication 0x81a6c..) | не сделано: вне провинции (вид Realm этапа 6) |
| cVOCharPanel 0x80c9a80, cVOSetMultiGame, cVOConn/TCP/IPX, HTLE_GS_* | персонажи, мультиплеер | недостижимо в Prophecy (мультиплеер, сценарии) | — |
| cProvince FUN_08180230 (TeamHandler) | HTLE_Formation1…4, HTLE_Inferiorwindow, HTLE_Choosealeaderofyours … | окно построений (кнопка form, клавиша T) — свой цикл и cVOTHHelpBar | не сделано: окна TeamHandler в порте нет |


**Результат сверки памятью** (`port/tests/help-panels.test.ts`, 28 сцен × 585 точек): **24 сцены — 100 % точек**:
постройки a4-s6 — Boathouse, Hut, Farm1, Mstore, Store1, Barrack1, Quarry, Ranch, School3, Barracka1, Goldsmith1, Blacksmith,
Mhut1, Armourer, Lamal (15) и Hosp1 (−2), a4-s3 — School1, Mhut2, Jaguarlair и Hosp2 (−2); сетка построек — обе страницы;
люди a5-new — группа (grp3, grp5), ведущий со строем (lead-sq), погонщик с ламами (driver). Записанные расхождения
(`HELP_MISMATCH`): значки больницы (2 точки верхней строки картинки, Hosp1 / Hosp2 ❓); жрец (56 точек — кнопки заклинаний
«%s - %d mana - %s» не сделаны); Comm1 с предметами (44 точки — кнопки предметов MI_* не сделаны, портрет у эталона назван
предметом ❓). По ходу сверки найдено и исправлено: подпись cVOManValue — полная (`manpanel_manvalue_*_full`), ST в сотых;
портрет одного — `manpanel_charinfo`; stop / holdpos / patrol — `manpanel_cmd_*`; полосы группы — строка у подписи cTextBox;
груз ламы — `panel_lama_*`; кнопки школы — имена каст (`HTLE_GT_Bld_SelectManPic*`), группа переключателей 3 × ряды;
кнопки сетки — «имя /Wood:… Stone:… Jewel:… builder required/» (`bhelptextcore1–3`, cVOBuildings 0x80da9e0), область
«Buildings» и рамки; порядок наложения — последний по дереву (число лам под блоком MIB).

**Кадры** (`help_panels.py frames`, точки `src/help_panels_frames.json`, `work/24-ui-tails/help-panels/frames/`): нижняя полоса
100 % на 7 кадрах — Boathouse («Resources per month»), Mstore («Corn»), Hosp1 («Number of births per year»), Armourer
(«Number of people needed to build a Wonderbow»), вторая страница сетки (фон — пусто), жрец («Hit Points: 90/90»), погонщик
(«Promote this man»); окно выхода с людьми Кортеса — «You must complete the mission!» ✅ память и глазами, полоса не
сверялась попиксельно: у эталона в ней кнопка письма (cVOLetterButton — текст с 0xaf, Paint 0x818e4f0), писем в провинции
порт не моделирует ❓. Тест-таблица «ключ → элемент» без эталона — `port/tests/help-panels-keys.test.ts`.
