# Поток партии Prophecy

Источники: выгрузка `~/workspace/theocracy/work/1-code-map/decomp/theocracy.real/<Класс>.c` (ниже — просто `<Класс>.c`),
функции без класса — `_other/<диапазон>.c`. Эталон — `stages/0-oracle/out/prophecy.md` (дальше «эталон, п. N»).
Пометки: ✅ эталон, 📖 код/данные, ❓ предположение. Подсистемы: `game.flow`, `game.realm`, `game.province`,
`game.saves`, `game.menu`, `game.missions`.

## Коротко
- Prophecy в коде — «сценарий 0», `cScenarioCampaign` (`iScenario` с именем `"CampaignGame"`), каталог `data/campaign` 📖 (`FUN_0817ad90` @0817ad90 — фабрика сценариев 0…8, `FUN_0817ace0` @0817ace0 — каталоги; `_other/08170000-0817ffff.c`, `cApplication.c`).
- **Новая партия — это загрузка сохранения**: `data/campaign/init.dat` — файл того же формата, что `save/saveNN.tsg` (маркер `theosg42`, внутри 44 `cProvince`, 44 `cTown`, 67 `cRoad`, пути `data/campaign/map/realm/mapNN.map`) 📖 (данные: `strings init.dat`; загрузчик тот же `FUN_081a07f0`).
- Два экрана-цикла: **Realm** (`FUN_081a67a0` @081a67a0, `cApplication.c`) и **Province** (`FUN_080bb590` @080bb590, `_other/080b0000-080bffff.c`) 📖; переходы видны в журнале (`Shell Changed to Province Shell` / `Shell Restored to Realm Shell`) ✅ (эталон, п. 3, 5).
- Экономика и календарь идут **только в цикле Realm**; в Province таймер Realm заперт, но люди ходят и дерутся ✅ (эталон, «Коротко», п. 4) 📖 (`FUN_081fa470` запирает `cGameTimer`, см. `time.md`).

## 1. Меню → старт
1. Главное меню (`cVOPrimaryMenu`, `game.menu`): пункт Prophecy ✅ (эталон, п. 1).
2. `FUN_081457e0(2)` @081457e0 (`cApplication.c`, вызов из меню в `cApplication.c:4411/4478`): путь `FUN_0817ad60(0)` = `"data/campaign" + "/init.dat"`, режим 2 «normal» → `FUN_081a07f0(path, 0)` (загрузка с флагом «не редактор») 📖.
   Режимы 0 «init» (`FUN_0817af70` — собрать мир заново: `FUN_081f99b0` → `FUN_081fb5b0` читает `realm.raw`/`terkep.raw`, `hero.cfg`, `mitem.cfg`) и 1 «edit» — для редактора 📖.
   При загрузке `FUN_081f99b0` тоже вызывается (из `FUN_0817b610`), но по флагу realm+0x5b4 идёт в ветку `FUN_081fb170` (перечитать `realm.raw`, связать дороги, разобрать `.map` провинций) — герои и предметы берутся из `init.dat` 📖; ✅ strace эталона: в Prophecy `realm.raw`/`terkep.raw` открываются, `hero.cfg`/`mitem.cfg` — нет (`0-oracle/out/prophecy-files.txt`).
3. Загрузка `FUN_081a07f0` @081a07f0: печатает `Loading Game`, читает заголовок 0x48 байт (имя 64 байта + `theosg42`), сверяет маркер, проверяет, что пусты `ManIndexArray`/`BuildingIndexArray`, создаёт `cGameInfo` (`FUN_0817b610`), печатает `Loading OK` ✅ (строки в журнале — эталон, п. 2) 📖.
4. `cGameInfo` (`DAT_084c9610`, имя из `Fatal("cGameInfo::cGameInfo …")`): номер сценария (+0x4c), племя игрока (+0x2d), 11 объектов племён (по 0x84 байта, `FUN_08159b20`) и объект сценария (+0x48) 📖.
5. Сценарий грузит себя: `iScenario::vslot3` @08225950 печатает `*** Scenario Load ***`, читает флаг «нужна инициализация» (+0xc), состояние `cMissionHandler`, затем создаёт объект Realm (`DAT_085c0b74`, 0x1f3b4 байт, загрузчик `FUN_081fba80`) ✅ (строка в журнале) 📖.
6. `FUN_08146010` @08146010 включает экран Realm и запускает цикл `FUN_081a67a0` 📖. В начале цикла вызывается слот 1 сценария (вызов vptr+0xc) → `cScenarioCampaign::vslot1` @082297b0 (только если не редактор и стоит флаг +0xc):
   печать `*** Initializing Campaign Game ***`, ролик `josda.mpg`, заставка с текстом `mission00_text_s0` (кнопки Back/Ok) ✅ (эталон, п. 2) 📖.
   Back → флаг «игра идёт» (`*(realm+0x140c)+0x4f4`) = 0 → выход в меню ✅ 📖; Ok → `FUN_081fa470(realm, провинция №25)` — сразу вход в свою провинцию ✅ (эталон, п. 3) 📖.
7. Стартовые запасы Prophecy заданы в `data/selap.txt` `[Mission]`: `SUV_START_JEWEL=450` (✅ 450 драгоценностей на экране, эталон, п. 3), `SUV_START_WOOD=800`, `SUV_START_STONE=700`, `SUV_START_MEAT=250`, `SUV_START_CORN=500` 📖; где они применяются, не нашёл ❓.

## 2. Realm
- Объект Realm — класс `cRealm` (vptr `08396ad8` по +0x1f3b0, конструктор `FUN_081fc4b0`; функции — `cRealm.c`) 📖. Он хранит: дату `cTomyTime` (+0x83c), мс на игровой день (+0x1408), таймер партии `cGameTimer` (+0x1410), провинции `cCollection<cProvince>` (+0x1468), дороги `cCollection<cRoad>` (+0x147c), перекрёстки/города `cCollection<cCross>` (+0x1490, `cTown` — наследник `cCross`), отряды на дорогах `cCollection<cRealmUnit>` (+0x1f398) 📖 (порядок записи в `FUN_081fb920` @081fb920, загрузка `FUN_081fba80`; `cRealm.c`).
- Провинций 44, у каждой своя карта `data/campaign/map/realm/mapNN.map` (+ `.anim` у части), загрузка — `cProvince::vslot1` @081c81d0 📖 (данные; `formats.tsv`).
- Каждый кадр Realm (`FUN_081a67a0`): ввод, `FUN_081f97e0` @081f97e0 — ход времени (сутки, см. `time.md`), отрисовка карты `cBigMap`, радар `cRealRadarVO`, дата `cVODate`/`cVOTime` 📖.
- Клик по провинции на `cBigMap` (`FUN_081a9500` …, `cBigMap.c:1249`): правый клик по **своей** провинции (племя == игрока, нет флага +0x400fa) → вход в Province; в режимах панелей — Province Info (`FUN_0807b7e0`), Storage Limit (`FUN_081ac4b0`), приказ отряду (`FUN_081ab710`) 📖; вход правым кликом ✅ (эталон, п. 10).
- Отряды между провинциями — `cRealmUnit` с очередью команд `cUnitCMD` (`cUCMDGoTown`, `cUCMDEnter`, `cUCMDWait`, `cUCMDTrade`, `cUCMDTenting`, `cUCMDDie`) — см. `units.md` 📖.

## 3. Вход в Province и выход
- `FUN_081fa470(realm, провинция, …)` @081fa470: запереть таймер Realm (`FUN_081f93f0`) → цикл провинции `FUN_080bb590` → отпереть (`FUN_081f9430`) и **снова запереть**, т. е. после выхода время стоит, пока игрок не нажмёт Pause ✅ (эталон, п. 7: «вход в провинцию ставит время на паузу») 📖.
- Внутри цикла провинции каждый кадр — `cProvince::Do` (`FUN_081da420` @081da420, `cProvince.c`): ограничитель кадра 83 333 мкс, обход людей (`-manlist`), зданий, снарядов 📖 (см. `time.md`).
- Выход (Escape) ✅ (эталон, п. 5). После выхода `FUN_081fa220` @081fa220: люди, стоящие у выходов провинции (`cVOProvExit`), превращаются в `cRealmUnit` с командой `cUCMDGoTown` (к соседнему городу) + `cUCMDWait`, или только `cUCMDWait` 📖. Так войско/караван уходит из провинции на карту Realm ❓ (механику выходов не проверял).
- Обратно: `cRealmUnit` с `cUCMDEnter` входит в провинцию (так же заходят испанцы, `cMissionTimer_Spain0`) 📖.
- **Провинции без игрока.** Каждый кадр Realm `FUN_081faba0` @081faba0 по кругу обновляет все провинции (три прохода, у каждого бюджет 21 мс — `0x15`, по `gettimeofday`) 📖. Подробная экономика (еда, лечение, рождаемость — `cProvince::EatHealBirth`, `FUN_081db7e0`) считается **только для провинций игрока** (ранний выход, если племя ≠ игрока) 📖; чужими управляет ИИ (`game.ai`, см. `ai.md`) 📖.

## 4. Победа и поражение
Проверка `FUN_081fa4f0` @081fa4f0 (только сценарий 0 и не редактор; вызывается в конце `FUN_081f97e0`, т. е. каждый кадр Realm, и при выходе из провинции) 📖:
- считает провинции игрока, провинции Испании (племя 6), провинции с флагом +0x40a31 (❓ бой/осада) и `cRealmUnit` игрока;
- **поражение**: нет ни провинций, ни отрядов, ни флага → `--- GAME OVER (AZTEC)---` (испанских провинций нет) или `--- GAME OVER (SPAIN)---` (есть) ✅ (AZTEC видели: эталон, п. 4, «Конец партии») 📖;
- **победа**: счётчик испанских высадок (realm+0x838, растёт в `cMissionTimer_Spain0/Spain1`, «Incrasing spain units on realm») равен `2 × SPAIN_UNITS_BY_PROV` (selap: 3) и у Испании нет провинций → `--- YOU WIN ---` 📖. Испанцы приходят с `SPAIN_ENTER_YEAR=1519` (selap `[Mission]`) 📖 — победа, видимо, «пережить и выбить конкистадоров» ❓.
- Итог показывается слотом `iScenario`-обработчика (объект по realm+0x1f394, вызов vptr+0x18 = слот 4) с кодом 0/1/2; экраны `data/bstat/victory_back.raw`, `defeat_back.raw` 📖; экран Defeat с Ok/Pause/Replay ✅ (эталон, п. 4).
- Миссии внутри Prophecy (`cMission_*`, `cMissionHandler`) — см. `diplomacy-missions.md` (B2) 📖.

## 5. Сохранение и загрузка (`game.saves`)
- Сохранение только из Realm: `cRealmShell.c:339`, `cBigMap.c:2002` → `FUN_081a0a10` @081a0a10 ✅ (эталон, п. 8; `Saving Game`/`Saving OK`) 📖. Слот выбирает `cVOLoadSaveReq` (`FUN_0819ea00`, `save/save%02d.tsg`, 10 слотов) ✅ 📖. Автосохранение `save/as_save.tsg` — `cApplication.c:3203` 📖 (когда — ❓).
- Состав файла 📖: заголовок 0x48 (имя + `theosg42`) → `cGameInfo` (`FUN_0817b830`: номер сценария, племя игрока, 11 племён) → сценарий (`iScenario::vslot2` @082259f0: флаг +0xc, `cMissionHandler`) → Realm (`FUN_081fb920`: сообщения, `cSpellStat`, таймер, дата, мс/день, провинции, отряды, дороги, перекрёстки, миссии, счётчик испанцев).
- Объекты пишутся «с меткой класса»: длина + имя класса, при чтении фабрика `FUN_08073f50` сравнивает имя (`"cUnitCMDLast"`, …; `Fatal("LoadRegistredObject …")`); базовый класс `cSaveObj` 📖. Провинция пишет людей и здания целиком (фабрики `cBldReg_*::vslot2` и `FUN_08253b40`-подобные для `cMan_*`) 📖.
- При сохранении флаг «нужна инициализация» обнуляется, поэтому загрузка сейва не показывает заставку снова 📖 (`iScenario::vslot2`). Загрузка — пункт Load меню (`cApplication.c:4461`) → тот же `FUN_081a07f0` → Realm ✅ (эталон, п. 9).

## 6. Главный цикл (схема)
```
меню → FUN_081457e0(2) → FUN_081a07f0(init.dat) → FUN_08146010 → FUN_081a67a0 (Realm, без паузы между кадрами)
   └ кадр: ввод → FUN_081f97e0 (сутки: FUN_081f94a0 ×N, дата+1) → FUN_081faba0 (провинции, ≤21 мс) → отрисовка
   └ правый клик → FUN_081fa470 → FUN_080bb590 (Province, кадр ≥ 83.3 мс) → Escape → FUN_081fa220 → Realm
```
Подробно — `time.md`.

## 7. Прочие подсистемы по ходу партии
- `game.sound`: музыка — дорожки CD через `cCDPlayer`; в меню дорожка 3, на заставке 7, в провинции 2 или 5 (случайно), в Realm 8 ✅ (эталон, п. 2, 3, 5) 📖 (класс `cCDPlayer`, `classes.tsv`). Подробно не разобрано.
- `game.text`: все надписи — ключи `data/locale/<язык>.sdb` (`cLocaleEntry`, загрузчик `cLocaleDataBase::Load`, `formats.tsv`); файл — число записей u32, затем «длина ключа u8, ключ, 0, длина u32, текст», ключ и текст XOR 0x2a 📖 (расшифровано, 1689 записей в `english.sdb`). Тексты миссий/заставок — `data/mission/text/<язык>/` ✅ (`code-map.md`).
- `game.ui`, `game.gfx`, `game.menu` (кроме пунктов Prophecy/Load) — не разобраны: панели `cVO*` и отрисовка в этом куске не описываются.

## Не разобрано
- Где применяются `SUV_START_*` (стартовые ресурсы) и почему init.dat их не содержит ❓.
- Флаги провинции +0x40a31 и +0x400fa (вероятно «бой» и «нельзя войти») ❓; смысл вызова итогового экрана (слот 4 объекта realm+0x1f394).
- Когда пишется `as_save.tsg`; полный формат `.tsg` (порядок полей внутри `cProvince`) — следующий спринт.
- Подробно, как ИИ ведёт провинции без игрока, — в `ai.md` (B2).

## Что проверить в эталоне
1. **Ok на заставке** → журнал `Shell Changed to Province Shell` сразу, без экрана Realm; Back → меню (`*** Initializing Campaign Game ***` до этого) — ожидание по `cScenarioCampaign::vslot1`.
2. **Время после выхода из провинции стоит**: выйти Escape, 10 с не трогать — дата не меняется; нажать Pause — пошла (`FUN_081fa470`).
3. **Поражение без людей**: консолью `killtribe` своего племени (или убить всех) и пустить время → `--- GAME OVER (AZTEC)---` в журнале (`FUN_081fa4f0`).
4. **Сейв после старта**: сохранить сразу после старта и загрузить — заставки `josda.mpg`/текста быть не должно (флаг +0xc).
