# Миссии Prophecy, испанцы, победа — спецификация для модуля `port/src/missions/`

Кусок А этапа 12: разбор кода. Источник — псевдокод `work/4-balance/readable/theocracy.real/` (пересоздаёт
`stages/4-balance/out/readable`) и дизассемблер `work/4-balance/theocracy.real.objdump` там, где псевдокод терял
аргументы. Пометки: ✅ эталон (здесь — по сохранениям эталона, см. §3.4) / 📖 код / ❓ догадка. Числа — именами
параметров `selap.txt` (`stages/4-balance/out/balance/params.tsv`) или «литерал по адресу».
Ключи текстов — `english.sdb`; карта «адрес cLocaleEntry → ключ» — `src/annotate.py` (запись 0x18 байт: текст +0x10,
флаг «имя файла» +0x14).

Слова: **провинция N** — номер в `realm.provinces` (`FUN_082cc6b0(realm+0x1468, N)`, обратно — `FUN_081ca000`);
**живой** человек — `hp (+0x60) > 0` и `doing (+0x11c) ∉ {2, 10}`; **число живых племени** в провинции —
`FUN_08147e70(cManList +0x40b98 + 0x30·племя)`: командиры, их подчинённые и одиночки (+0x18 того же списка) 📖.
`MissionInfo_Show(текст)` 0x820e7f0 — модальное окно брифинга (§7), запирает таймер Realm на время показа.
Ролики (`*.mpg`, `FUN_0817bbe0`) порт не играет — на их месте ничего (текст брифинга и так показывается).

## Содержание
1. Обработчик и автомат миссии
2. Миссии и таймеры дракона
3. Сохранение
4. Испанцы
5. Победа и поражение
6. Вопросы из «Входящих»
7. Окна
8. Что нужно от ядра
9. Не разобрано

---

## 1. Обработчик `cMissionHandler` и автомат `cMission`

### 1.1 Объекты
- Создаёт `cScenarioCampaign::cScenarioCampaign` 0x8229730 (только Prophecy) → `cMissionHandler::cMissionHandler`
  0x8215f00 📖. Указатель живёт в `iScenario+8` и в `realm+0x1f394` (Realm получает его при создании/загрузке) 📖.
- Поля обработчика (`iMissionHandler` 0x820f420): `+0` массив миссий (13 слотов, **слот 0 пуст**, 1…12 — миссии),
  `+4` массив таймеров (4), `+8` cTomyTime «текущие сутки обработчика», `+0x20` = 13 (число слотов), `+0x24` = 4,
  `+0x28` vptr 📖.
- Порядок миссий (номер = индекс в массиве; так же в `.tsg` и в `missionstat`) 📖:

| № | класс | провинция | ключ имени |
|---|---|---|---|
| 1 | `cMission_MountainVillage` | 19 | `mission_name_01` |
| 2 | `cMission_VillageOfJaguar` | 26 | `mission_name_02` |
| 3 | `cMission_Scroll` | 28 | `mission_name_03` |
| 4 | `cMission_Scroll_lost` | 28 | `mission_name_04` |
| 5 | `cMission_Vampire` | 23 | `mission_name_05` |
| 6 | `cMission_Dragon` | 43 | `mission_name_06` |
| 7 | `cMission_HeavyArmory` | 5 | `mission_name_07` |
| 8 | `cMission_TwoRings` | 11 | `mission_name_08` |
| 9 | `cMission_Josda_Pre` | 38 | `mission_name_09` |
| 10 | `cMission_Josda` | 38 | `mission_name_10` |
| 11 | `cMission_TheWall` | 2 | `mission_name_11` |
| 12 | `cMission_WallChecker` | 2 | `mission_name_12` |

- Таймеры (`cMissionTimer`: cTomyTime +0, vptr +0x14, `+0x18 missionNo` (0xff — нет), `+0x19 fired`, `+0x1a armed`;
  испанские ещё `+0x1c landingsLeft` = `SPAIN_UNITS_BY_PROV` в конструкторе) 📖: 0 `Dragon0`, 1 `Dragon1`, 2 `Spain0`,
  3 `Spain1`. Слот 3 таймера (+0x14 от vptr) — `Fire`.

### 1.2 Поля `cMission` (база, 0x820e440)
| смещ. | поле | смысл |
|---|---|---|
| +0xc | `time` | дата начала (cTomyTime) |
| +0x24 | `province` | указатель провинции — пишет `Start` |
| +0x28 | `name` | cLocaleEntry `mission_name_NN` |
| +0x2c | `complete` | 0 идёт / 1 успех / 2 провал |
| +0x2d | `active` | миссия идёт |
| +0x2e | `initialized` | брифинг по сроку показан (`Initialize`); 0 — игрок вошёл раньше срока |
| +0x2f | `timeIsActive` | дата начала назначена |
| +0x30 | `objectives` | число целей в списке целей |
| +0x34 | `endDelay` | отсчёт кадров провинции от исхода до развязки |
| +0x38 | `finished` | развязка (`Finish`) выполнена; конструктор ставит 1, `Start` — 0 |
| +0x39 | `firstTime` | ещё ни разу не стартовала (`Start` ставит 0) |

Базовые слоты (vptr +8, смещение 8+4N) 📖:

| N | смысл | база |
|---|---|---|
| 1 / 2 | Load / Save | сутки `time` (u32) + 5 байт: complete, active, initialized, timeIsActive, firstTime |
| 3 | `Start(provinceObj)` — игрок вошёл в провинцию | firstTime := 0, finished := 0 |
| 4 | `Check()` → 0/1/2 | 1 |
| 5 | `Initialize()` — наступил срок (брифинг) | — |
| 6 | `Reset()` 0x820e6b0 | active = complete = timeIsActive = initialized = 0; +0x24 := 0; endDelay := `MISSION_END_SHOW_DELAY`; time очищено (0) |
| 7 / 8 | текст цели i / цель i выполнена | NULL / 0 |
| 9 | `Finish()` — развязка | finished := 1 |
| 10 | `OnLeaveProvince()` | — |
| 11 / 12 | читы «выполнить» / «провалить» (из консоли; порту не нужны, кроме случая §2.10) | печать |
| 13 | можно ли авторасчёт боя / сдача (`MissionList_AllowAutoBattle` 0x820f100 — И) | 1 |
| 14 | можно ли «игрок сдаётся» (`MissionList_AllSlot14` 0x820f150 — И) | 1 |
| 15 | «держит бой» (`MissionList_AnyKeepsBattle` 0x820f1a0 — ИЛИ → `hostilesPresent`) | 0 |
| 16 | показывать кнопку целей (`FUN_0820f1f0` — ИЛИ) | 1 |
| 17 | `allows(племя)` — ИИ можно трогать провинцию (`FUN_0820f270` — И) | complete ≠ 0 |

`GetResult` 0x820e6f0: `complete ≠ 0 ? complete : Check()` 📖. `TickEndDelay` 0x820e730: если `endDelay < 1` → 1, иначе
`endDelay−1` и 0 📖. Отсчёт **никто, кроме `Reset`, не восстанавливает** 📖 (у миссии, развязка которой случилась, повторного
исхода не бывает).

### 1.3 Список миссий провинции — `cMissionHandler::vslot1` 0x8216310 (vptr+0xc)
Новый cNode-список; в сетевой игре — пустой. По номеру провинции добавляет миссии 📖:

| провинция | в список, если |
|---|---|
| 2 | `TheWall`, если complete = 0 (без проверки active); **`WallChecker` — всегда** |
| 5 | `HeavyArmory`, если complete = 0 (**без проверки active**) |
| 19 | `MountainVillage`, если complete = 0 (**без проверки active**) |
| 26 | `VillageOfJaguar`, если complete = 0 (**без проверки active**) |
| 11 | `TwoRings`, если active и complete = 0 |
| 23 | `Vampire`, если active и complete = 0 |
| 43 | `Dragon`, если active и complete = 0 |
| 28 | `Scroll`, если active и complete = 0; затем `Scroll_lost`, если active и complete = 0 |
| 38 | `Josda`, если active и complete = 0; затем `Josda_Pre`, если active и complete = 0 |
| прочие | пусто |

Отсюда «в 5, 19, 26 можно войти раньше срока»: список не пуст, `Start` найдёт `active = 0` и сам начнёт миссию (тексты `*1`).

Кто зовёт: вход в провинцию (`cProvince::vslot1` 0x81c81d0 → `province.missionObj` +0x40aa4), смена владельца на испанцев
(§1.7), запрос ИИ (§6а). На выходе (`cProvince::vslot2` 0x81c9110) список освобождается 📖.

### 1.4 Когда что зовётся
**Вход игрока в провинцию** (`cProvince::vslot1` 0x81c81d0, одиночная игра), по порядку 📖:
1. экономика входа (Governor_Run, Emulate, EatHealBirth) — уже в порте;
2. `missionObj := handler.vslot1(prov)` (§1.3) — ГСЧ нет;
3. `AISpawnArmy` владельца 0…7 ≠ игрок — порт, этап 11;
4. `handler.vslot5(prov)` 0x8217cd0 (§1.5) → если 1 — `FUN_08060ec0(prov)` (создать боевой ИИ cBattleAI, этап 17);
5. … расстановка людей без места `FUN_081ca040` и т. д. (ядро);
6. ближе к концу входа (0x81c8f83): **`MissionList_Start(missionObj, prov)`** 0x820f370 — каждой миссии списка `Start(prov)`
   (если не сеть и не `flag50`) 📖. Здесь расстановка `misiNNN.man` и прочее (§2).

**Кадр провинции** (`cProvince::Do` 0x81da420, 12 кадров/с; шаг 13 в таблице этапа 8 `mechanics.md` §1.1 — после
`paintObjList`, до боевого ИИ) 📖: `MissionList_TickResults(missionObj)` 0x820f300 — каждой **активной** миссии:
`r = GetResult()`; если `r ≠ 0` и `TickEndDelay()` вернул 1 → `Finish()`. То есть **`Check()` зовётся каждый кадр
провинции, пока исхода нет** (и каждый кадр отсчёта тоже — `GetResult` при `complete ≠ 0` его не зовёт). Частота проверок
для `MISSION_END_SHOW_DELAY` — **кадры провинции**: развязка через `MISSION_END_SHOW_DELAY + 1` кадров после исхода
(первый кадр с исходом — отсчёт с `MISSION_END_SHOW_DELAY` до …, `Finish` — в кадре, где `endDelay < 1` уже до вычитания) 📖.
В том же кадре (`FUN_081d7e40`, шаг 4): `MissionList_AnyKeepsBattle` ИЛИ-добавляется к `hostilesPresent`; в провинции 43,
пока у списка есть миссия с complete = 0 (`FUN_0820f240` = ложь), враги считаются присутствующими 📖.
Капитуляция/авторасчёт (шаг 16 и `FUN_081da420`, 0x81dad36…0x81dae1d): если список не пуст и `AllowAutoBattle` ложно —
игроку **не** предлагается/не делается сдача и авторасчёт; `AllSlot14` ложно — нет «Player surrenders» 📖.

**Выход из провинции** (цикл провинции `FUN_080bb590`, после цикла кадров), по порядку 📖:
1. `MissionList_OnLeaveProvince` 0x820f2c0 — всем миссиям списка `OnLeaveProvince()` (у 1, 2, 5, 7, 11 и др. — провал,
   если исхода не было, и сразу `Finish`);
2. `MissionList_FinishDecided` 0x820f0c0 — активным с complete ≠ 0 — `Finish()` (не дожидаясь отсчёта);
3. затем `cProvince::vslot2` 0x81c9110 (экономика выхода, `AIMenToArmy`, сброс `underAttack`, список миссий освобождается),
   `FUN_081fa220` (Realm), `Realm_CheckGameEnd` (§5).
Кнопка 0x7c0 окна выхода из провинции — `MissionList_FailAll` 0x820f080: активным complete := 2 и `Finish()` (§7).

**Сутки Realm** (`FUN_081f94a0`, первым): `handler.vslot2(ToDays(дата Realm))` = `DailyTick` 0x8216480 (§1.6). Если после
него `cBigMap+0x4f4 = 0` — печать «Most ki kene lepni» (игра кончилась) 📖.

**После суток** (кадр Realm с прошедшими сутками, после проходов провинций): `Spain_CheckEarlyArrival` 0x81fa6a0 (§4.2).
**Каждый кадр Realm, выход из провинции, смена владельца провинции не на экране** — `Realm_CheckGameEnd` 0x81fa4f0 (§5).

### 1.5 `handler.vslot5(prov)` 0x8217cd0 — «можно ставить боевой ИИ» (vptr+0x1c)
Возврат 1 — после `AISpawnArmy` создаётся боевой ИИ (`FUN_08060ec0`) 📖:
- провинции 2, 11, 23, 43: 1, если у **всех** миссий `prov.missionObj` complete ≠ 0 (`FUN_0820f240`; пустой список — 1);
- 5, 19, 26: 1, если у своей миссии (`HeavyArmory`, `MountainVillage`, `VillageOfJaguar`) `firstTime = 0` (уже стартовала
  раньше), иначе 0;
- 28: 0, если `Scroll.active`, иначе 1;
- прочие (в т. ч. 38): 1.

### 1.6 Сутки обработчика — `DailyTick` 0x8216480 (vptr+0x10), аргумент — номер суток Realm
Ничего в сети. `P(N)` = «провинция N у игрока» (`owner == gameInfo.playerTribe`); «дата + (г, м, д)» = `spanDays` порта.
Порядок строго такой 📖 (адреса — 0x82164xx…0x82174ee):
1. `handler.time := сутки` (это и есть `day` в `.tsg`).
2. Если `WallChecker.complete ≠ 0` → `WallChecker.Initialize()` (слот 5).
3. **Испанцы, однократно**: если `Spain0.armed = 0` → дата `(SPAIN_ENTER_YEAR, 3, 7)` (с нуля: 1519/04/08), missionNo 0xff,
   armed 1, fired 0. Если `Spain1.armed = 0` → та же дата + `trunc(SPAIN_TIME_OFFSET_DAY / 2)` суток (сдвиг `sar` со знаком) ✅
   (сохранения эталона: Spain0 1519/04/08, Spain1 1519/06/13 с первых суток партии).
4. **Таймеры 0…3 по порядку**: `fired = 0` и `armed ≠ 0` и дата таймера **равна** сегодняшней → `fired := 1`, `Fire()`.
5. **М1**: если `timeIsActive = 0` → `time := сегодня + (MISSION_001_YEARLEFT, 0, 0)`, timeIsActive 1 (срабатывает в первые
   же сутки) ✅. Если timeIsActive и не active и complete = 0 и `time = сегодня` → `Initialize()`.
6. **М2**: если `P(32) ∨ P(33) ∨ P(18)` (проверка в этом порядке) и `timeIsActive = 0` → `time := сегодня +
   (MISSION_002_YEARLEFT, 0, 0)` ✅ (эталон: при P(32) в первые сутки — 1424/07/04). Затем как М1: срок → `Initialize()`.
7. **М3**: если timeIsActive = 0, active = 0, complete = 0 и `P(28)` → `time := сегодня + (0, MISSION_003_MONTHLEFT, 0)` и
   **сразу окно `mission03_info`** (`FUN_0820f500` — то же окно, §7). Срок → (ролик `scroll.mpg`) → `Initialize()`.
8. **М4**: если `Scroll.complete = 2` и `Scroll_lost.timeIsActive = 0` → `time := сегодня + (MISSION_004_YEARLEFT, 0, 0)`.
   Срок (и active = 0, complete = 0) → `Initialize()`.
9. **М5**: если `Vampire.active = 0` и `complete = 0` → `Initialize()` **каждые сутки** (условия и срока нет) ✅ (эталон: с
   первых суток active = 1, initialized = 1).
10. **Таймер Dragon0** (если `Dragon0.armed = 0`): при `Scroll.complete = 1` → дата = сегодня + (10, 0, 0) — **литерал 10 лет**
    (0x8216c0e, не параметр), missionNo 6, armed 1, fired 0. Ещё раз (если всё ещё не armed): `P(42)` → сегодня + (1, 0, 0)
    — литерал 1 год (0x8216ca8) 📖.
11. **М6 Dragon**: если `timeIsActive = 0` и `P(43)`: если `Dragon1.armed = 0` → Dragon1 = сегодня + (MISSION_006_YEARLEFT, 0, 0),
    missionNo 6, armed 1; затем `Dragon.time := сегодня + (MISSION_006_YEARLEFT, 1, 10)`, timeIsActive 1 и **Dragon0: fired := 1,
    armed := 1 (таймер о Змее гасится навсегда)** 📖. Срок → (ролик `dragon.mpg`) → `Initialize()`.
12. **М7**: если `P(15) ∨ P(16) ∨ P(3) ∨ P(8)` и timeIsActive = 0 → `time := сегодня + (MISSION_007_YEARLEFT, 0, 0)`. Срок → `Initialize()`.
13. **М8 TwoRings**: active = 0 и complete = 0 → `Initialize()` каждые сутки (как М5) ✅.
14. **М9 Josda_Pre**: если timeIsActive = 0, active = 0, complete = 0 и **число провинций игрока > 5** (по всем провинциям Realm)
    → `time := сегодня + (0, 0, 15)` — **литерал 15 суток** (0x8217163) 📖. Срок → `Initialize()`; затем, если
    `Josda.timeIsActive = 0` → `Josda.time := сегодня + (MISSION_010_YEARLEFT, 0, 0)`.
15. **М10 Josda**: срок (timeIsActive, не active, complete = 0) → если `Josda_Pre.complete = 0` — `Josda_Pre.slot12()`
    (+0x38, «провал»: §2), затем `Josda.Initialize()`.
16. **М11 TheWall**: если timeIsActive = 0, active = 0, complete = 0 и **провинций игрока > 4** → `time := сегодня + (0, 0, 15)`
    (литерал 15, 0x821740f) ✅ (эталон `s10-m1-w-19`: 5 провинций 1419/07/04 → дата 1419/07/19; при этом М9 не взведена).
    Срок → `Initialize()`.

Все сравнения сроков — **точное равенство** (`cTomyTime::Equals`): дата, которую пропустили, больше не наступит 📖.
ГСЧ в `DailyTick` нет, кроме того, что внутри `Fire` (§4) и `Initialize` (§2) 📖.

### 1.7 Смена владельца на испанцев
`Province_ChangeOwner` (cProvince.c, 0x81d68c1): если не `flag50` и новый владелец 6 — каждой миссии списка провинции
(`missionObj` или временный `vslot1`) `FUN_0820e7d0`: active 0, initialized 0, timeIsActive 0, **complete 2, finished 1** —
провал **без** `Finish()` (без текстов и наград) 📖. Затем список пересобирается. В конце `Province_ChangeOwner` —
`Realm_CheckGameEnd`, если провинция не открыта на экране 📖.

### 1.8 Прочие слоты обработчика
- `vslot3(n)` 0x8217500 — «Force activated mission» по клавиатурной последовательности в Realm (`cBigMap` 0x81a96f0,
  «Key sequence m0»); чит, порту не нужен 📖.
- `vslot6(prov)` 0x8217d40 — «миссия провинции завершена» (complete ≠ 0; для 28 — Scroll, при провале — Scroll_lost);
  вызывающих не найдено ❓.
- `vslot4(code)` 0x8217bc0 — конец игры (§5).
- `FUN_0820fdf0` — печать `missionstat` (консоль) 📖. `FUN_0820ff40` — Reset всех миссий и таймеров (из 0x81fc89d, создание
  нового Realm) 📖.

---

## 2. Миссии и таймеры дракона

### 2.0 Общее у миссий
- **ГСЧ.** Ни одна миссия сама `Rnd` не зовёт 📖. ГСЧ тратится только косвенно — создание людей (расстановка `.man`,
  герои: `cProvince` vslot +0xe4 → создание человека, `cMan::cMan` — 2 Rnd на человека по этапу 8 ❓ для героев/кастовых
  конструкторов не перепроверено) — в порядке строк файла и порядке вызовов ниже.
- **Расстановка** `ManCfg_PlaceMen(файл, prov, список|0)` 0x82144c0 / `ManCfg_Load` 0x8214ac0: файл
  `data/mission/mancfg/misiNNN.man` зашифрован XOR (ключи «theocracy sux» и «mutant technology» по позиции; тело после
  7 байт «RSA4096»); строка — `каста племя x y количество`, пустые строки пропускаются; каждый человек — prov vslot +0xe4
  `(prov, &xy, каста, племя)` в клетку (x, y); не встал — «Failed to place man» 📖 (подробнее — §2.3 отчёт по М3).
- **Герой** = человек кастой героя (0x21 мечник-герой, 0x22 копейщик-герой, 0x23 лучник-герой) племени игрока: координаты
  карты (x, y) переводятся prov vslot +0x1c (аргумент 0xf) в клетку, создаётся prov vslot +0xe4, затем man vslot +0x58(k) —
  имя `manname_heroK`, затем предметы `FUN_080a8120(man, item)` в порядке перечисления 📖. Не встал — печать «Failed to place
  hero», предметы не выдаются 📖.
- **Предмет на землю** — prov vslot +0xd8 `(prov, &клетка, item)`, клетка — тем же переводом (x, y) 📖.
- **Открытие постройки** — байт глобальной таблицы 0x865a760 + i := 1 (в сейве — `Province.globalTable[i]`) 📖.
- **Тексты.** Суффикс `1` (`*_s1/e1/f1`) — когда миссия начата входом раньше срока (`initialized = 0`), `0` — после брифинга.
- **Здания-цели** — здания провинции с `bld+0xc & 2` (флаг карты), список строится в `Start`; «захвачено» — владелец здания
  (+0x3c) = игрок; при захвате флаг снимается (`&= ~2`) и счётчик −1 📖.
- **Порядок в `Check`**: complete := 0; «нет живых людей игрока» → complete := 2; дальше проверка цели, и **успех перекрывает
  провал** того же кадра (кроме М10) 📖.
- **Перезапуск.** `Start` зовётся при **каждом** входе, пока миссия в списке провинции (§1.3), и каждый раз заново строит
  свои списки и (у М3, М8, М11) заново расставляет людей ❓ (повторная расстановка при повторном входе — по коду так, в эталоне
  не проверено). Списки и счётчики подклассов в сейв не идут (§3.2).
- `Finish` без предшествующего `Start` ничего не делает (`finished = 1` с конструктора) 📖.

### 2.1 М1 Mystery of Nine Hills — `cMission_MountainVillage`, провинция 19 (0x8217ef0)
- Поля: +0x3c список зданий-целей, +0x54 счётчик. Reset 0x8218270: список пуст, +0x54 = 0, objectives = 1.
- Запуск: §1.6 п. 5 (сразу, срок `MISSION_001_YEARLEFT` лет) ✅. **Initialize** 0x8217f90: active 1, initialized 1, окно
  `mission01_info`.
- **Start** 0x8217fe0: база; если active = 0 → active 1, initialized 0, текст `mission01_text_s1`, иначе `mission01_text_s0`;
  +0x24 := prov; список зданий-целей (все здания с флагом 2), +0x54 = их число. Людей не расставляет.
- **Check** 0x8218170: нет живых игрока → 2 (сразу возврат — **без** перекрытия успехом); иначе захват зданий (§2.0);
  +0x54 = 0 → 1.
- **Finish** 0x8218350: успех — `Province_ChangeOwner(prov, игрок, 1)`, текст `mission01_text_e1`/`e0`, **постройка
  `0x865a76c` (таблица[0xc]) := 1** (Llama Lair ❓ по тексту); провал — `mission01_text_f1`/`f0`. Список чистится, active 0.
- **OnLeave** 0x82184d0: если не finished: complete 0 → 2, `Finish()`. Слот 13 → 0 (нет авторасчёта/сдачи).
- Цель: `mission01_obj_0`, выполнена при +0x54 = 0.

### 2.2 М2 Gardens of Death — `cMission_VillageOfJaguar`, провинция 26 (0x82186e0)
- Поля и Reset — как М1. Запуск §1.6 п. 6 ✅. **Initialize** 0x8218780: окно `mission02_info`.
- **Start** 0x82187d0 — как М1 с текстами `mission02_text_s1`/`s0`. **Check** 0x8218960 — как М1 (провал без перекрытия).
- **Finish** 0x8218b40, успех, по порядку: `Province_ChangeOwner(prov, игрок, 1)`; текст `mission02_text_e1`/`e0`;
  **`0x865a768` (таблица[8]) := 1** (Jaguar Lair ❓); гибнут (`Man_Die` + `Man_Vaporize`) все живые **одиночки касты 2**
  (ягуары ❓ по смыслу) всех племён 0…10, кроме 9 (только списки одиночек +0x40bb0); герой: каста 0x21, игрок, карта
  (0xc2, 0x111), имя 10 (`manname_hero10`), предмет `cMI_Axe_of_Nature`; на землю в (0xcc, 0xff) — `cMI_Jaguar_Killer` 📖
  (аргументы — по дизассемблеру 0x8218ca1…0x8218dab). Провал — `mission02_text_f1`/`f0`.
- OnLeave 0x8218e90 — как М1. Слот 13 → 0. Цель `mission02_obj_0` (+0x54 = 0).

<!-- M3-6 -->

### 2.7 М7 Arrows of Thunder — `cMission_HeavyArmory`, провинция 5
- Поля и Reset 0x821c0b0 — как М1. Запуск §1.6 п. 12. **Initialize** 0x821be10: окно `mission07_info`.
- **Start** 0x821be60: как М1, тексты `mission07_text_s1`/`s0`.
- **Check** 0x821bfc0: complete 0; нет живых → 2; захват зданий; +0x54 = 0 → 1 (**перекрывает** провал).
- **Finish** 0x821c190: успех — `Province_ChangeOwner(prov, игрок, 1)`, текст `mission07_text_e1`/`e0`, ролик `armory.mpg`,
  **`0x865a766` (таблица[6]) := 1** (Armoury ❓); провал — `mission07_text_f1`/`f0`.
- OnLeave 0x821c350 — провал, как М1. Слот 13 → 0, **слот 15 → (complete = 0)** («держит бой»).
- Цель `mission07_obj_0` (+0x54 = 0).

### 2.8 М8 Violated Concordance — `cMission_TwoRings`, провинция 11
- Поля: +0x3c дом колец (cBld_Ring), +0x40/+0x44 предметы-половины. Reset 0x821c840: +0x3c = 0, objectives 1.
- Запуск: §1.6 п. 13 — `Initialize` 0x821c5c0 с первых суток (active 1, initialized 1, **брифинга нет**) ✅.
- **Start** 0x821c5e0: текст всегда `mission08_text_s0`; +0x3c := **последнее** здание с флагом 2 (нет — Fatal); расстановка
  `misi008.man` — **60 человек племени 7**: копейщики (1) 23 — (73,81)×12, (41,138)×3, (46,147)×3, (59,122)×3, (66,161)×2;
  мечники (26) 8 — (77,124)×3, (74,151)×3, (73,174)×2; лучники (6) 9 — (80,155)×3, (77,186)×3, (61,194)×3; рабы (25) 20 —
  (40,148)×20; на землю `cMI_RingPiece1` (тип 0x18) в (0x8f, 0xca) и `cMI_RingPiece2` (0x19) в (199, 0x162) 📖.
- **Check** 0x821c7d0: нет живых → 2; `cBld_Ring+0x178 ≠ 0` → 1 (перекрывает).
  Флаг дома колец ставит `cBld_Ring::vslot51` 0x8295d10 (человек вошёл в здание, из шага движения `FUN_0809c890`): если
  `items[0]`, `items[1]` человека — 0x18 и 0x19 (в любом порядке) — оба удаляются, человек получает `cMI_RingTogether` (0x1a),
  +0x178 := 1; племя не проверяется; +0x178 не сохраняется (`Ring_InitCommon` обнуляет) 📖.
- **Finish** 0x821c920, успех по порядку: `Province_ChangeOwner(prov, игрок, 1)`; ролик `tworings.mpg`; текст
  `mission08_text_e0`; герой каста 0x22 в (0x33, 0x86), имя 5, `cMI_Earring_of_Shielding` (0x2d), `cMI_Spears_of_Piercing`
  (0x1c); на землю в (0x8e, 0xa2) `cMI_Head_Cutter_Axe` (0x13) и `cMI_Axitars_Blade` (0x26); гибнут **все живые испанцы**
  (племя 6) провинции (`ManList_KillAll(prov+0x40cb8)`). Провал — `mission08_text_f0`.
- OnLeave — база (ничего: миссия переживает выход). Слот 13 → 0, слот 15 → (complete = 0). Цель `mission08_obj_0` (complete = 1).

### 2.9 М9 Defend the province — `cMission_Josda_Pre`, провинция 38
- Полей нет, objectives 0. Запуск: §1.6 п. 14 (провинций игрока > 5, литерал 15 суток). **Initialize** 0x821ce10: окно
  `mission09_text_i0`.
- **Start** 0x821ce60 (при любом входе в 38, пока в списке): текст `mission09_text_s0`; `Province_ResetBattle(prov)` 0x81d7e10;
  **`Province_ChangeOwner(prov, игрок, 0)`** — провинция даром; complete := 1.
- Check — вернуть complete. **Finish** 0x821cf30 (через отсчёт): сообщение панели `cMsg(mission09_msg_epites)` в очередь
  `DAT_084c912c` («Go to the realm map and back, to build.»); active 0.
- Провал: в день начала М10 обработчик зовёт слот 12 — complete := 2 молча (Finish не сработает, finished = 1) 📖.

### 2.10 М10 Guardians of Time — `cMission_Josda`, провинция 38
- Поле +0x3c — число живых врагов. Reset 0x821d3d0: +0x3c = 0, objectives 1.
- Запуск: срок М10 ставит М9 (§1.6 п. 14–15). **Initialize** 0x821d050 (на дате, не при входе!): active 1, initialized 1;
  если **38 у игрока** — расстановка `misi010.man` племени 4 (Iztahuacan) и `FUN_081fa470(realm, prov38, {0,0,1})` —
  **игрока сразу переносит в провинцию 38** ❓ (тот же вызов, что вход по заставке); иначе — `Province_ChangeOwner(prov38, 4, 1)`,
  active 0, complete 2 (Finish не выполнится — текста нет ❓).
  `misi010.man`: группа 1 — герой-лучник (35) 1 в (17,295), мечники (26) 80 в (16,293), копейщики (1) 30 в (16,293), жрец
  Солнца (0) 2, жрецы 21/22/23 по 1, жрец Душ (24) 2, разведчик (31) 1 — в (11,292); группа 2 — мечники 50 и копейщики 30
  в (73,34), жрец Солнца 1 и разведчик 1 в (66,24) 📖.
- **Start** 0x821d1a0: текст `mission10_text_s0`, без расстановки.
- **Check** 0x821d200: нет живых игрока → 2 и **возврат**; иначе +0x3c = живые всех племён 0…10, кроме игрока и 9 (все три
  списка), 0 → 1. Владелец не проверяется.
- **Finish** 0x821d480: успех — текст `mission10_text_e0`; герой каста 0x22 в (0x8b, 0x11c), имя 8, `cMI_Flame_Spears` (0x1f),
  `cMI_Ghost_Shield` (0xd); `Tribe_AddMana(игрок, SUV_JOSDA_MANA, 4)` (третий аргумент — литерал 4, смысл ❓ — сфера?);
  **владелец не меняется**. Провал — `mission10_text_f0` и `Province_ChangeOwner(prov, 4, 1)`.
- OnLeave — база. Слот 13 → 0. Цель `mission10_obj_0` (+0x3c = 0; до первого Check — «выполнена»).
- Итог М10 читает первая высадка испанцев (§4.3 п. 5).

### 2.11 М11 The Mountain Fortress — `cMission_TheWall`, провинция 2
- Поля: +0x3c список зданий-целей, +0x54 счётчик; +0x58 список отмеченных людей, +0x70 счётчик; +0x74 герой, +0x78 Snake Bow;
  +0x7c «стена разрушена». Reset 0x821e570: всё 0, objectives 3. +0x7c не сохраняется (это делает М12).
- Запуск: §1.6 п. 16 (провинций игрока > 4, 15 суток) ✅. **Initialize** 0x821daa0 → `Activate(1)` 0x821da50: active 1,
  initialized 1, окно `mission11_info`.
- **Start** 0x821dac0: +0x24, счётчики 0; если initialized = 0 — «Ezt egy kicsit elsietted» и `Activate(0)` (без окна, но
  initialized := 1); текст `mission11_text_s0`; `misi011.man` **племени 0 (литерал, не «игрок»)**: лучники (6) 5 в (72,308) и
  6 в (83,310), мечники (26) 3 в (74,303); герой каста 0x23 игрока в (0x47, 0x13a), имя 0x11, `cMI_Snake_Bow` (0x22);
  список зданий с флагом 2; список живых людей племён 0…10 (кроме игрока и 9) с **`man+0x28 & 1`** (метка из карты ❓ —
  «жрецы» по тексту).
- **Check** 0x821e130: initialized = 0 → 2; complete 0; нет живых → 2 (продолжает);
  **стена** (если +0x7c = 0): тайлы (0x27,99), (0x26,100), (0x27,100), (0x27,101) по очереди; тайл открыт игроку
  (`(u32 tile+6 >> 4·игрок) & 0xf ≠ 0`); человек в центральной клетке тайла или в 8 соседних (таблица prov+0x400bc), у
  которого `items[0]` или `items[1]` — тип 0x2f (`cMI_Symbol_of_Power`), племя любое → `cWallDestruct` (анимация
  `walldestruct.sp0`, на 10-м кадре `FUN_08215c30` меняет тайлы (0x28,0x5f), (0x28,0x60) → 0x19e, (0x29,0x61) и клетки людей),
  +0x7c := 1; захват зданий; мёртвые из списка отмеченных — вон, +0x70 −1; **+0x54 = 0 и +0x70 = 0 → 1** (стена не нужна).
- **Finish** 0x821e730: успех — `Province_ChangeOwner(prov, игрок, 1)`, `mission11_text_e0`, на землю `cMI_Axe_of_Flame`
  (0xe) в (0xa4, 0x98); провал — `mission11_text_f0` только если initialized ≠ 0.
- OnLeave 0x821e950 — провал, как М1. Слот 13 → 0, слот 15 → (complete = 0).
- Цели: `mission11_obj_0` — стена (+0x7c), `mission11_obj_1` — +0x70 = 0, `mission11_obj_2` — +0x54 = 0.

### 2.12 М12 `cMission_WallChecker` (служебная), провинция 2
- Поле +0x3c (u8) «стена разрушена» — **единственное поле подкласса в сейве**: Load 0x821ec60 / Save 0x821ec90 = база + u8.
  Reset 0x821ee10: +0x3c = 0. objectives 0.
- **Initialize** 0x821ecc0: active 1, initialized 1, complete 0 — обработчик зовёт его в начале каждых суток, если
  complete ≠ 0 (§1.6 п. 2), т. е. «перезаряжает» после исхода.
- **Start** 0x821ece0 (каждый вход в 2): база, +0x24, active 1, complete 0; если +0x3c ≠ 0 — сразу `FUN_08215c30` (стена
  разрушена без анимации).
- **Check** 0x821ed80: complete 0; если +0x3c = 0 и тайл **(0x28, 0x60)** есть и его `u16+2 & 0xfff = 0x19e` → +0x3c := 1,
  complete 1. (В `missions.md` — «(0x58,0x60)», ошибка: 0x58 — это x + y/2 в индексе тайла.)
- Finish 0x821ee50: active 0. **Слот 16 → 0** (кнопку целей не включает), **слот 17 → 1** (ИИ провинции 2 не держит).

---

## 3. Сохранение

### 3.1 Где
`iScenario::Save` 0x82259f0: u8 `scenarioFlag` (iScenario+0xc := `flag50`), затем `handler.Save` (vptr+0x28, `iMissionHandler`
0x820fd60), затем Realm (`FUN_081fb920`), который **пишет обработчик ещё раз** (cRealm.c:79). Загрузка (`iScenario::vslot3`
0x8225950 и Realm 0x81fba80) читает его дважды в **тот же** объект — вторая копия побеждает 📖; в сохранениях эталона копии
всегда равны ✅. Порт: `save.game.missions` и `save.game.realm.missions2` — писать обе одинаково.

### 3.2 Раскладка (`iMissionHandler::Load` 0x820fcd0 = порядок записи)
1. u32 `day` — номер суток последнего `DailyTick` (= `realm.day − 1` в сохранении) ✅.
2. 4 таймера (`cMissionTimer` Load 0x8211dc0): u32 сутки даты, u8 `missionNo`, u8 `fired`, u8 `armed` → в порте
   `flags = [missionNo, fired, armed]`; у Spain0/Spain1 ещё u32 `landingsLeft` (`extra` 4 байта LE) ✅ (`[3,0,0,0]`).
   - **Сюрприз**: `cMissionTimer_Spain::Save` 0x8213720 при `flag50 ≠ 0` (сеть) перед записью зовёт свой слот 0 —
     сброс (дата 0, флаги 0, счётчик `SPAIN_UNITS_BY_PROV`) 📖. В одиночной игре не срабатывает.
3. 12 миссий (слот 0 пуст, пропускается) по номерам 1…12: u32 сутки `time`, 5 × u8 = `[complete, active, initialized,
   timeIsActive, firstTime]` ✅ (`missionstat` и сохранения сходятся); `WallChecker` — ещё 1 байт (`extra`, §2.12).
   Других полей подклассы **не** пишут (списки зданий, счётчики целей, точки пути вора и пр. — живут только в памяти;
   восстанавливаются в `Start` при следующем входе) 📖 — подробности по классам в §2.
4. Не в обработчике: `realm+0x838` — счётчик перевзводов испанцев (`realm.unk838`, u32) 📖; флаги «постройка открыта»
   миссиями — байты глобальной таблицы 0x865a760 (`Province.globalTable` в каждой провинции) 📖.

### 3.3 Значения
- `time` = 0 и timeIsActive = 0 — «срок не назначен»; `Reset` (новая партия, `FUN_0820ff40`) обнуляет дату.
- `firstTime` = 1 в конструкторе и после загрузки init.dat ✅; 0 после первого `Start`.
- `finished` (+0x38) в сохранение **не идёт** 📖: после загрузки остаётся тем, что было в памяти объекта (конструктор — 1).
  Обработчик при загрузке создаётся заново (`cScenarioCampaign`), значит после загрузки `finished = 1` у всех, кроме тех, кого
  `Start` сбросит при входе ❓ (на исход не влияет: `Finish` зовётся только из списков при `complete ≠ 0`, а `Start` ставит 0).
- `endDelay` (+0x34) в сохранение не идёт: после загрузки = `MISSION_END_SHOW_DELAY` (Reset в конструкторе) 📖.

### 3.4 Проверка на сохранениях эталона (`src/mission-tsg.ts`)
`node --import ./register.mjs mission-tsg.ts <файлы.tsg>` (в `stages/12-missions/src/`) — печатает обработчик по смыслу.
Прогон по 1957 сохранениям `work/**` (сводка — `work/12-missions/all-missions.txt`, не в git):
- init.dat: всё нули, firstTime 1, Spain `landingsLeft` 3, `day` 0 ✅;
- с первых суток: `day = realm.day − 1`, Spain0 1519/04/08, Spain1 1519/06/13 armed, М1 timeIsActive с датой 1424/07/04,
  М5 и М8 active + initialized ✅ (`11-ai/scenarios/daily/t01.tsg`);
- `0-oracle/runs/s10-m1-w-19-143050`: 5 провинций игрока (19, 22, 25, 31, 32) → М11 дата +15 суток, М2 (P(32)) +5 лет ✅,
  М9 (нужно > 5) не взведена ✅;
- `s10-m5-via-ally-33`: P(33) → М2 +5 лет ✅;
- ни в одном сохранении нет исхода миссии, высадки испанцев, `realm+0x838 > 0` — это съёмка куска Б.

---

## 4. Испанцы

### 4.1 Даты
См. §1.6 п. 3: Spain0 = `(SPAIN_ENTER_YEAR, 3, 7)`, Spain1 = Spain0 + `trunc(SPAIN_TIME_OFFSET_DAY/2)` ✅.

### 4.2 Ранний приход — `Spain_CheckEarlyArrival` 0x81fa6a0
Зовётся из кадра Realm **после** прохода провинций, только если в этом кадре прошли сутки (шов `afterDays`) 📖.
1. Только Prophecy (`scenarioId = 0`).
2. `MissionHandler_SpainPending` 0x8217dd0 = 0 (т. е. «можно переносить»), когда **дата Spain0 = (SPAIN_ENTER_YEAR,3,7)** и
   `Spain0.landingsLeft ≥ SPAIN_UNITS_BY_PROV` (беззнаково); иначе 1 и ничего не делаем 📖. После первого переноса дата уже
   другая — перенос **однократный**.
3. `n` = число провинций Realm, чей владелец ≠ игрок. Если `n ≤ SPAIN_PROV_LIMIT` (беззнаково):
   `d = trunc80(0 + Rnd · (SPAIN_RND_YEAR · (DAT_085a5878 / DAY_SECONDS) + 1))` = `trunc(Rnd · (SPAIN_RND_YEAR·365 + 1))` —
   **1 вызов `Rnd(RandomServer)`**, x87: `fimull` целого, `fldz; faddp`, `fistpl` с RC=11 (отсечение) — `x87.ts` порта.
   `MissionHandler_ResetSpainDate(d)` 0x8217e20: Spain0 := сегодня(Realm, уже после +1 суток) + d; Spain1 := сегодня + d +
   `SPAIN_TIME_OFFSET_DAY/2` (деление C, к нулю); флаги armed/fired и счётчики не трогает 📖. Печать «Spanish date is reset to
   %d days...».
   Если `n > SPAIN_PROV_LIMIT` — ГСЧ не тратится 📖.
4. Следствие: при d = 0 высадка в **ближайший** `DailyTick` (он получает сегодняшнюю дату) 📖.

### 4.3 Высадка — `cMissionTimer_Spain0::Fire` 0x82138d0 / `Spain1::Fire` 0x8213ad0
По порядку 📖:
1. `p = Spain_ChooseLandingProvince()` 0x82137a0 (ГСЧ — ниже).
2. `town = province(p).town` (+0x40ab0, город на карте Realm, cCross).
3. Новый отряд Realm `FUN_0812aaa0(племя 6, cUCMDEnter(town))` — тот же конструктор, что у ИИ (`realm/model.ts newUnit`,
   `ai/realm-ops.ts`): попадает в коллекцию отрядов Realm (`realm+0x1f398`) первой командой «войти в город».
4. `FUN_081ed050(province p)`: если у провинции vslot +0xe0 истинно и её номер 15, 25 или 32 — в провинцию добавляется
   объект `cPunt` (лодки/корабли на карте провинции, координаты из таблицы `DAT_0865a1e0 + 8·p`); `puntChecked := 1` ❓
   (только картинка провинции; поле `puntChecked` — в сейве? см. «Не разобрано»).
5. Только Spain0, если `landingsLeft == SPAIN_UNITS_BY_PROV` (первая высадка): окно `MissionInfo` с текстом
   `missionSpain_info_0`, если `GetMissionStatus(10) == 1` (Josda выиграна), иначе `missionSpain_info_1` (`FUN_0820f500`, §7);
   ролик `spain.mpg` 📖.
6. Отряду: `+0x44 := 0`, `+4 (численность) := SPAIN_UNIT1_FORCE` (Spain0) / `SPAIN_UNIT2_FORCE` (Spain1); `FUN_081287c0(town,
   unit)` — отряд в город: в список отрядов города (+0x24), позиция отряда := позиция города (+4, +8), город отряда, провинция
   отряда := провинция города (+0x20) 📖. Люди в отряде не создаются — только число (как у ИИ; люди появятся по `tribe6.dsc`
   при входе в провинцию, этап 11).
7. **Rearm** (то же, что `cMissionTimer_Spain::Rearm` 0x8214230, вписано в Fire): если `landingsLeft ≠ 0` — дата +=
   `SPAIN_TIME_OFFSET_DAY` суток, fired := 0, landingsLeft −1, `realm+0x838` +1 («Incrasing spain units on realm») 📖.

Итог: на таймер `SPAIN_UNITS_BY_PROV + 1` высадок (D, D+90, D+180, D+270 и D+45, …, D+315 при числах selap); `realm+0x838`
растёт на каждой высадке, кроме последней у каждого таймера, до `2·SPAIN_UNITS_BY_PROV` 📖. Порядок в один день: таймеры
0…3 по номеру (§1.6 п. 4).

### 4.4 Выбор места — `Spain_ChooseLandingProvince` 0x82137a0
Таблица провинций `DAT_084ca528` = **{15, 25, 32, 5}** (прочитано из `.data` бинарника) 📖. Проход по ней по порядку: владелец
6 → в список S; иначе владелец = игрок → в список P.
- S не пуст: `S[trunc(Rnd · |S|)]` — 1 Rnd;
- иначе P не пуст: `P[trunc(Rnd · |P|)]` — 1 Rnd;
- иначе: `таблица[trunc(Rnd · 4.0)]` — 1 Rnd.
Всегда **ровно 1 вызов Rnd** на высадку; вычисление `0 + Rnd·k` в x87 и `fistpl` с RC=11 (4 `fldcw` в функции) 📖.

### 4.5 Дальше
Отряд идёт в город (`cUCMDEnter`) и входит в провинцию — это Realm/ИИ (этапы 10, 11). Испанцы в провинциях — этап 11.

---

## 5. Победа и поражение

`Realm_CheckGameEnd` 0x81fa4f0 — как в `port/src/core/gameend.ts` (сверено с псевдокодом и строками, этап 8) 📖. Кто зовёт:
кадр Realm (каждый), выход из провинции (`FUN_081fa470`), `Province_ChangeOwner` (если провинция не на экране) 📖.
Условия только Prophecy, `flag50 = 0`, `cBigMap+0x4f4 ≠ 0` (игра идёт). Итог передаётся `handler.vslot4(code)`, затем
`cBigMap+0x4f4 := 0` (сутки Realm больше не идут) 📖.

`cMissionHandler::vslot4(code)` 0x8217bc0 (vptr+0x18) 📖:
| code | что | текст |
|---|---|---|
| 0 | GAME OVER (SPAIN) | окно `FUN_0820f500` с **`gameover_1`** (go_spain.txt), фон `gameover_2.raw` + `gameover_2b.raw` |
| 1 | GAME OVER (AZTEC) | **`gameover_2`** (файл misi000f.txt), `gameover_3.raw` + `gameover_3b.raw` |
| 2 | YOU WIN | **`gameover_0`** (go_win.txt), `gameover_1.raw` + `gameover_1b.raw`; ролик `end.mpg`; титры `FUN_08145920` |
Номера ключей **не совпадают** с кодами (адреса текстов 0x8662bf4 / 0x8662bdc / 0x8662c0c = записи `gameover_1/2/0` + 0x10) 📖.
Сеть — ничего. Окно — то же `cVOMissionInfo` (§7). После любого кода `cBigMap+0x4f4 = 0`: в меню игра **не** выходит —
партия остаётся на карте Realm, сутки больше не идут (цикл суток при 0 не крутится), выйти — только через Exit 📖.
`victory_back.raw` / `defeat_back.raw` (`data/bstat/`) — окно статистики боя, к концу партии отношения не имеют 📖.

Порт: `checkOutcome` ядра уже зовёт `realmGameEnd` после `missions.check`; модулю миссий остаётся показать окно по коду
(событие для вида) — §8.

---

## 6. Вопросы из «Входящих»

**(а) `AIProvince_IsMissionLocked` 0x8053b70.** Берёт `prov.missionObj` (если игрок сейчас в этой провинции), иначе строит
временный список `handler.vslot1(prov)` (§1.3) и освобождает его. Вопрос «можно ли трогать»: при племени 11 —
`FUN_0820f240(list)` = **у всех миссий списка complete ≠ 0** (пустой — да); иначе `FUN_0820f270(list, племя)` = И по
миссиям слота 17 `allows(племя)` (база: complete ≠ 0; переопределяет только `WallChecker` — §2.12) 📖. Заперта, если
«нельзя» ИЛИ (провинция не игрока и номер ∈ {2, 5, 11, 19, 23, 25, 26, 28, 38, 43}) — вторую часть порт уже делает
(`ai/provinces.ts`). Значит, обработчик «держит» провинцию, пока в её списке есть миссия без исхода:
- 19, 26, 5 — с начала партии до исхода своей миссии (в список попадают без active);
- 2 — пока `TheWall.complete = 0` (и `WallChecker`, см. §2.12);
- 11, 23 — пока активна (М5 и М8 активны с первых суток);
- 43 — пока `Dragon` активна; 28 — пока активны `Scroll`/`Scroll_lost`; 38 — пока активны `Josda`/`Josda_Pre`.

**(б) 2 вызова ГСЧ при входе до `AISpawnArmy`.** `handler.vslot1` (+0xc) зовётся до `AISpawnArmy` и ГСЧ **не берёт**
(только строит список); `vslot5` (+0x1c) зовётся **после** `AISpawnArmy` и тоже без ГСЧ 📖. Обработчик миссий — не источник
этих двух вызовов. ГСЧ миссий при входе — в `Start` (`MissionList_Start` 0x81c8f83, после расстановки людей без места):
расстановка `misiNNN.man` создаёт людей (`cMan::cMan` — 2 Rnd на человека, этап 8) — см. §2.

**(в) Новая партия.** Мана ИИ 0 → 70000 — правило входа в провинцию (`cProvince::vslot1`, `aiManaOnProvinceEnter` ядра);
`scenarioFlag` — `iScenario::Save` пишет `flag50` (0); `unk40a30` — `FUN_081f9ff0` при перерисовке карты. Всё уже в
`core/newgame.ts` (этап 7) — **не миссии** 📖. Миссиям принадлежит заставка новой партии `cScenarioCampaign::vslot1` 0x82297b0:
если `flag50 = 0` и `scenarioFlag ≠ 0` (только после init.dat): ролик `josda.mpg`, окно `MissionInfo_Show(mission00_text_s0)`
(фон `data/mission/s1.raw`/`s1b.raw`, `FUN_08229b10`); «Ok» → вход в провинцию 25 (`FUN_081fa470(realm, prov 25)`); отказ →
`cBigMap+0x4f4 := 0` (в меню) 📖. В порте вход ведёт приложение (`startProphecy`); окно — этап 12 (§7).

**(г) Флаг `+0x40a31` (`underAttack`).** Ставит `FUN_081db1a0` (и `realm+0x5c0` +1, `FUN_081fcb00`) в
`Realm_AttackPlayerProvince` 0x81fa820 — отряд **чужого** племени вошёл в провинцию игрока (или игрок — в чужую, ветка
`AIArmyToUnit`); снимает `FUN_081db1d0` (и `realm+0x5c0` −1) при выходе игрока из провинции (`cProvince::vslot2`) 📖. Т. е.
«в провинции идёт бой, который игрок ещё не провёл» — пока такой есть, `Realm_CheckGameEnd` не объявит поражение. К миссиям
отношения не имеет 📖.

---

## 7. Окна

**Главное:** окно брифинга `cVOMissionInfo` со свитком `cScrollTextVO` в порте уже есть — `port/src/view/intro.ts`
(заставка Prophecy, совпала с кадрами эталона). Все окна миссий, конца игры и первой высадки — **то же окно**, меняются три
аргумента (текст-файл, фон, накладка) и флаг кнопки Back (в миссиях всегда 0; 1 — только у заставки 0x822983f) 📖. Окно
выхода из провинции — этап 14 (`view/panels/windows/exit.ts`). Новые: окно целей, титры. На карте Realm миссий нет никак 📖.

### 7.1 Брифинг — `MissionInfo_Show(text, bg, overlay, showBack)` 0x820e7f0 и `FUN_0820f500(handler, text, bg, overlay)`
- Свой экран 800×600, модальный цикл. Возврат `MissionInfo_Show`: 1 по 0x29a (OK), 0 по 0x309 (Back); `FUN_0820f500` — то же
  без Back, выходит по OK 📖. Текст — запись `.sdb`, это **имя файла** (`data/mission/text/english/misi001s.txt` и т. п.).
- Фон `bg` (800×600) в (0,0) без прозрачности; накладка в (0,0) с маской (индекс 0 прозрачен), размеры разные 📖.
- Кнопки (cVOAButton с текстом, шрифт `data/fonts/play.mft`, по центру, нажатая сдвиг (1,1)) 📖:

| кнопка | строка | прямоугольник | клавиша | действие |
|---|---|---|---|---|
| OK | `mission_info_ok` | (426,515) 76×45 | Return | закрыть, 1 |
| Back | `mission_info_back` | (350,515) 76×45 | Esc | закрыть, 0 (только при showBack) |
| Pause | `mission_info_pause` | (500,515) 76×45 | BackSpace | стоп/пуск свитка |
| Reply | `mission_info_reply` | (580,515) 84×45 | Space | свиток с начала |

- Свиток 0x81f4090: (405,104) 280×356, шрифт `data/fonts/small_1pix.mft`, цвет — индекс 8 палитры шрифта; без переноса строк;
  строка i в (0, 15 + i·(L+5)); старт `scroll = 20 − 356` (текст выезжает снизу); скорость 1 пиксель за
  1e6/`INFO_SCROLL_PIXEL_PER_SEC` мкс, остаток переносится, пропуск кадра сбрасывает отсчёт; в конце (`scroll ≥ H − 356`) —
  стоп, окно не закрывается 📖 (всё это уже в `intro.ts`).
- Таймер Realm: `FUN_0820f500` запирает и отпирает (пара); **`MissionInfo_Show` только запирает** — после брифинга время
  Realm, вероятно, стоит, пока игрок не снимет паузу ❓ (сверить в эталоне, кусок Б).
- Таблица «текст → фон + накладка» (все в `data/mission/`) 📖 (ветки e1/f1 у М1–2 — тем же вызовом ❓):
  М1: info n1+lib, s n1+la1b, e n1+lv1b, f t1+ll1b; М2: info n1+jib, s n1+jsb, e m1+jv2, f n1+jeb;
  М3: info (`mission03_info`) h1+scb, s0 n1+ss3b, e0 n1+se1b, f0 t1+sl2b; М4: s0 n1+ss2b, e0 n1+se1b, f0 n1+sl2b;
  М5: s0 n1+vs, f0 t1+vlb; М6: info (Dragon0) n1+di, s0 d1+db, e0 n1+dv, f0 d1+db; М7: info hi+hib, s0 h1+h1b,
  e0 heb1+heb1b, f0 he+heb; М8: s0 l1+tws, e0 l1+twe, f0 l1+twf; М9: i0 n1+ji, s0 j1+js; М10: s0 j1+j1b, e0 n1+ji,
  f0 jvs+jvsb; М11: info fbi+fbib, s0 fbs+fbsb, e0 fbe+fbeb, f0 fbf+fbfb; испанцы: n1+sp2; конец игры — §5.
- Заставка новой партии — `mission00_text_s0`, фон `s1.raw` + `s1b.raw`, с Back (§6в).

### 7.2 Окно целей — `cVOMissionObjective` 0x82101b0
- Открывает кнопка «mo» верхней полосы провинции: (0x124, 3), сообщение 0xbf, клавиша m, подсказка `HTLE_MissionObjectives`.
  Кнопка включена, только если у списка провинции есть миссия со слотом 16 = 1 (`FUN_0820f1f0`, Prophecy), иначе — серая
  (`+0x12ff9 = 1`, `CreateDPal`) 📖. Окно — по **первой** миссии списка (`MissionList_CreateObjectiveVO` 0x820f3b0); нет — печать
  «No available mission on this province.» 📖.
- Модальное, окно в (199,171) 405×258, фон `data/mission/objective/alap.raw`; заголовок `movo_title` в (207,16) окна и имя
  миссии (`mission_name_NN`) в (207,50), шрифт `data/fonts/small_black.mft`, выравнивание 0 (центр по x ❓); кнопка закрытия
  (181,226) окна, `gomb.raw`/`gombb.raw` 55×25, надпись `movo_button_0`; клавиши Esc/Return закрывают 📖.
- До 3 целей (i < objectives): поле 245×40 в (90, 80+41i) окна, текст = слот 7 миссии, разрез по `\n`, строки по вертикали
  по центру поля (`y0 = trunc((40 − (k·h + 4k − 4))·0.5)`, шаг h+4; h — высота глифа первого символа); галка: слот 8 ≠ 0 →
  `pipa.raw`, иначе `pipakeret.raw` (25×25) в (59, 87+41i) 📖.
- Содержимое считается **один раз** при открытии (обновить — открыть заново) 📖. Закрывается и при открытии статистики боя.

### 7.3 Окно выхода из провинции (этап 14, связь с миссиями)
Emulate (0x7ba) серая, если Prophecy и (в провинции есть люди племени 6 или список миссий не пуст и `FUN_0820f240` = 0);
подсказка `exitvo_mission`. «Да» на бегство (0x7c0) → `MissionList_FailAll` (провал всех активных с текстом провала), затем
бегство 📖.

### 7.4 Титры после победы — `FUN_08145920`
Те же, что пункт меню credits: картинки `data/credits/1.raw…9.raw` 800×600 в (0,0); следующая — Space (или сообщение 4 с
параметром 0 ❓ левая кнопка); выход — Esc (сообщение 4 с параметром 2 ❓) или после 9-й; автосмены нет 📖.

### 7.5 Высадка на Realm
Кроме окна первой высадки (§4.3 п. 5) — ничего на карте Realm 📖. В провинции высадки 15/25/32 — лодка `cPunt`
(`data/8/punt/punt_anim.spn`, `punt_shadow.spn`; точки 15 → (5719,1486), 25 → (3556,712), 32 → (2432,913)) ❓ условие vslot +0xe0.

---

## 8. Что нужно от ядра (предложения)

Сейчас шов `MissionsModule` (`core/seams.ts`): `day`, `afterDays`, `check`. Этого мало: миссии живут в основном **в
провинции**. Предложения (правка ядра — отдельным коммитом с записью во «Входящие» этапа 5):

| # | что | зачем (адрес) |
|---|---|---|
| 1 | `provinceEnter?(s, prov, ctx)` — **два места**: `listOnEnter` сразу после экономики входа (до маны ИИ/`AISpawnArmy`) — построить список миссий провинции; `startOnEnter` в конце входа, после `placeVoidMen` | `cProvince::vslot1` 0x81c81d0: `vslot1` до `AISpawnArmy`, `MissionList_Start` 0x81c8f83 в конце. Можно одним вызовом в конце, если список строить там же: до `Start` его никто, кроме `vslot5`, не читает ❓ — но `vslot5` нужен до боевого ИИ (п. 4) |
| 2 | `provinceFrame?(s, prov, ctx)` — после боя/магии, до `ai.provinceFrame` | `MissionList_TickResults` — шаг 13 `cProvince::Do` 0x81da420, до боевого ИИ (шаг 14) |
| 3 | `provinceLeave?(s, prov, ctx)` — **первым** в `leaveProvince` (до магии/экономики/ИИ) | `MissionList_OnLeaveProvince` + `FinishDecided` в `FUN_080bb590` до `cProvince::vslot2` |
| 4 | запрос «провинцию держит миссия»: `missionAllows?(s, prov, tribe): boolean` в `SimContext` (или `MissionsModule.allows`) — ИИ (`ai/provinces.ts MissionAllows`) берёт его вместо параметра `originalAi(allows)`; и «можно ставить боевой ИИ» (`handler.vslot5`) | `AIProvince_IsMissionLocked` 0x8053b70 (§6а); `cProvince::vslot1` → `FUN_08060ec0` |
| 5 | запросы для боя/окна выхода: `keepsBattle(prov)` (слот 15, ИЛИ к `hostilesPresent`; провинция 43), `allowAutoBattle(prov)` (слот 13), `allowSurrender(prov)` (слот 14), `allDone(prov)` (`FUN_0820f240`: Emulate в окне выхода) | `FUN_081d7e40`, `FUN_081da420` 0x81dad36…, `cVOProvExit` (этап 14) |
| 6 | команда игрока `missionsFailAll` (кнопка «бежать» 0x7c0 окна выхода) — модуль берёт через `command` | `MissionList_FailAll` 0x820f080 |
| 7 | смена владельца провинции (испанцы) — событие или хук ядра `ownerChanged(prov, old, new)`: миссиям провинции молчаливый провал при new = 6 | `Province_ChangeOwner` 0x81d68c1 (§1.7); сейчас смену владельца делают Realm/бой — модуль миссий её не видит |
| 8 | события вида: `missionInfo { text, bg, overlay, back }` (окно брифинга/итога; в порте модальность — приложение запирает таймер), `missionMessage { key }` (панель, М9), `objectivesButton { enabled }`, `gameEnd { code }` (окно по §5), `credits` | §7 |
| 9 | общий помощник ядра «новый отряд Realm в городе провинции» (`FUN_0812aaa0` + `FUN_081287c0`) — сейчас его копии в `realm/model.ts` и `ai/realm-ops.ts`; миссиям нужен третий | §4.3 |
| 10 | доступ к людям провинции для миссий: «число живых племени», «убить всех живых племени / касты», «создать человека/героя в клетке карты» (prov vslot +0x1c, +0xe4, man +0x58), «предмет человеку / на землю» (+0xd8, `FUN_080a8120`), «тайлы карты» (М11/М12) — через `SpellBody`-подобный шов боя или свой шов `missionBody` | §2 |
| 11 | `check` миссий: ядро уже зовёт `realmGameEnd`; модулю нужен **код** исхода, чтобы показать окно (сейчас событие `outcome.code` есть — достаточно) и «после исхода сутки не идут» (`flow ≠ 'playing'` — уже так) | §5 |
| 12 | вход в провинцию по требованию миссии (М10 Initialize → `FUN_081fa470(prov 38)`) — команда `enterProvince` через `ctx.dispatch` из `day` | §2.10 |

---

## 9. Не разобрано

<!-- TODO -->
