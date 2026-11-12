# Дипломатия, сообщения, миссии (Prophecy)

Подсистемы `game.diplomacy`, `game.missions`.

Пометки: ✅ видно в эталоне (`stages/0-oracle/out/prophecy.md`), 📖 только по коду, ❓ предположение.
Код — `work/1-code-map/decomp/theocracy.real/`. Тексты — `data/locale/english.sdb` (ключи). Числа миссий — из
`data/selap.txt`, раздел `[Mission]` (читает `FUN_080b3e70` из `cApplication::Start`, `cApplication.c`).
Виртуальные вызовы читаются по правилу `code-map.md`: `(*(p+N)+K)` — слот `[(K-8)/4]` (проверено на
`cVODiplomacy::Notify` и `cMissionHandler::vslot2`) 📖.

## 1. Дипломатия

- Состояние держится в безымянной структуре `cTribe` (строки `cTribe::…` в `_other/08150000-0815ffff.c`): на каждое
  чужое племя — число-отношение по `tribe+8+4·id`, у племени — запас драгоценностей (`tribe+1`) 📖.
- Шкала отношений (`FUN_0815a1e0`…`FUN_0815a550`): 0 — незнакомы, 1 — война, 2 — враждебно (закрытые границы),
  3 — нейтралитет (начальное, `FUN_0815a6e0` «cTribe::Init»), 4 — торговый договор, 5 — союз 📖.
- В панели три подписи: `dip_rel_wary` «Wary», `dip_rel_neutral` «Neutral», `dip_rel_allied` «Allied» (`FUN_0815b230`) 📖;
  в эталоне одна держава — **Axocopan — Neutral** ✅ (prophecy.md, `diplomacy.png`).
- Действия (`cVODiplomacy::Notify` @ 0815d870, коды кнопок 6…0xe) и переходы 📖:

| Действие (функция) | Из → в | Окно |
|---|---|---|
| Request Peace (`FUN_0815ad30`) | 1 → 3 | `cDipJewelBox` — «How many jewels can you offer?» 📖 |
| Open Borders (`FUN_0815ab80`) | 2 → 3 | `cDipJewelBox` 📖 |
| Offer Trade Treaty (`FUN_0815a9c0`) | → 4 | `cDipJewelBox` 📖 |
| Offer Alliance (`FUN_0815a800`) | → 5 | `cDipJewelBox` 📖 |
| Request Aid (`FUN_0815ae30`) | — (перевод драгоценностей) | `cDipJewelBox` 📖 |
| Declare War (`FUN_0815ac70`) | → 1 | `cDipSureBox` — «Are you sure?» 📖 |
| Close Borders (`FUN_0815aac0`) | 3 → 2 | `cDipSureBox` 📖 |
| Terminate Trade Treaty (`FUN_0815a900`) | 4 → 3 | `cDipSureBox` 📖 |
| Break Alliance (`FUN_0815a740`) | 5 → 3 | `cDipSureBox` 📖 |

- Предложение с драгоценностями: ИИ-племя принимает, если `предложено ≥ N · цена`, где N — число элементов в списке
  ИИ (`ai+0x30`), цена — поле ИИ (`+0x14` союз, `+0x10` мир) (`FUN_08052a20`, `FUN_08052a80`); при согласии
  драгоценности переходят (`FUN_0815b160` прибавить / `FUN_0815b180` «cTribe::SubJewel») 📖. Что за список N — ❓
  (похоже на провинции племени).
- Ответ показывает `cDipTextBox` (тексты `diplomacy_<действие>_accept_N` / `_reject_N`, N — племя 1…5) 📖.
- ИИ сам шлёт игроку предложения и разрывы: `FUN_08162390` (вызывается из тех же функций, когда цель — игрок) открывает
  `cDipRequestBox`/`cDipTextBox` с текстами `diplomacy_*_request_N` (союз, мир, помощь «asks for %d jewels», объявление
  войны, разрыв союза, торговый договор, границы) 📖. Как часто ИИ это делает — не разобрано ❓.
- Дипломатия только с племенами 1…5 (Axocopan, Yaxuna, Huatepec, Iztahuacan, Teotitlan; `TribeName_1..5`);
  другие — `Fatal("cTribe::CheckValidTribe")` (`FUN_0815a6c0`) 📖. Испанцы (6) вне дипломатии 📖.

## 2. Караваны (это «торговля»)

- «Trade» — это не обмен с другими племенами, а **перевозка ресурсов между провинциями**: панель «Transportation Panel»
  (`Trade_Title`), `cTradeVOCore` + страницы `cTradeVOTharm0..2`, команда юнита `cUCMDTrade` 📖.
- Караван создаётся через постройку «Caravan Camp» (`building_tent`); люди в лагере становятся караваном
  (подсказка `provmsg_6`) 📖; караван ест (строки `Corn Req`/`Meat Req` в `cUCMDTrade.c`), может умереть с голоду
  (`message_unitdie`) 📖. Ресурсы: Corn, Meat, Wood, Stone, Gold, Jade, Jewels (`HTLE_TradeButton*`) 📖.
- Торговец (`cMan_Trader`, `mandesc_trader`) делает перевозку повторяющейся без новых приказов 📖. Цен нет — ❓
  (обмена «по цене» в коде не нашёл; `Trade_Price1/2` — это лимиты склада).

## 3. Сообщения

- Виды: `cMsg` (0), `cProvMsg` (1, о провинции), `cUnitMsg` (2, о караване), `cLetterMsg` (3, дипломатическое
  письмо), `cWarningMsg` (4) — по загрузчику полосы сообщений `FUN_0818cd00`; сообщения сохраняются в сейв 📖.
- Создание: `FUN_0806a170` (`_other/08060000-0806ffff.c`) по номеру типа берёт строку из таблицы `DAT_0859b900`
  (шаг 0x44) и печатает `provMESSAGE:::[…]` ✅ (в журнале эталона: `[Halls of Freedom: Unemployed workers]`,
  `[A Lumberyard has built in the Halls of Freedom]`).
- Типы (`message_name_*`): Attack, Building completed, Starving, Stores are full, Unemployed workers, No resources,
  Shortage of resources, No slave to carry, No builder is working, Losing a province, Caravan arriving/starving/died,
  Mine is empty 📖.
- Что делает время: `FUN_08069f40` кладёт сообщение в полосу (`cVOMsgBar`) и вызывает `FUN_081f9390(realm, режим)`
  с режимом из таблицы; режимы — «время остановится / замедлится / не изменится» (`HTLE_OptionsMsgSet0..2`),
  выбираются в Game Settings на каждый тип ✅ (prophecy.md, `settings.png`) / 📖 (код).
- `cMessageHistory`, `cUnitReq`, `cUnitCMDReq` — окна интерфейса (cVObject); `cSndNot` — звуковое уведомление
  анимации (создаёт `cAnimPlayer::vslot9`), к дипломатии не относится 📖.

## 4. Миссии

**Все несюжетные `cMission_*` — Prophecy.** Их создаёт только `cMissionHandler::cMissionHandler` @ 08215f00,
а его — только `cScenarioCampaign::cScenarioCampaign` @ 08229730 («CampaignGame», данные `data/campaign`) 📖.
Классы `*_S<N>` создают `cMissionHandler_S<N>` ← `cScenario_<N>` (например `cScenario_1` @ 08229bd0 →
`cMissionHandler_S1` @ 08229d30 → `cMission_S1_0`) — это Chronicles 📖.

| Класс | Режим | Кем создаётся | Миссия (`mission_name_NN`) | Как заводится (`cMissionHandler::vslot2` @ 08216480) |
|---|---|---|---|---|
| `cMission_MountainVillage` | Prophecy | 08215f00 | 01 Mystery of Nine Hills | старт + `MISSION_001_YEARLEFT`=5 лет ✅ (лог: 1419→1424/07/04) |
| `cMission_VillageOfJaguar` | Prophecy | 08215f00 | 02 Gardens of Death | игрок владеет пров. 0x20/0x21/0x12, + `MISSION_002_YEARLEFT`=5 📖 |
| `cMission_Scroll` | Prophecy | 08215f00 | 03 Hands of the Snake (`misi003.man`) | игрок владеет пров. 0x1c, + `MISSION_003_MONTHLEFT`=2 мес. 📖 |
| `cMission_Scroll_lost` | Prophecy | 08215f00 | 04 The Unexpected Attack (`misi004.man`) | после провала Scroll (Complete=2), + `MISSION_004_YEARLEFT`=10 📖 |
| `cMission_Vampire` | Prophecy | 08215f00 | 05 Sons of Blood (`misi005.man`) | сразу ✅ (`Initializing [Sons of Blood]`) |
| `cMission_Dragon` | Prophecy | 08215f00 | 06 Rise of the Beast | через таймеры Dragon, `MISSION_006_YEARLEFT`=10 📖 |
| `cMission_HeavyArmory` | Prophecy | 08215f00 | 07 Arrows of Thunder | `MISSION_007_YEARLEFT`=1 📖 (условие ❓) |
| `cMission_TwoRings` | Prophecy | 08215f00 | 08 Violated Concordance (`misi008.man`) | сразу ✅ (`[Violated Concordance]`) |
| `cMission_Josda_Pre` | Prophecy | 08215f00 | 09 Defend the province. | ❓ (вступление к Josda) |
| `cMission_Josda` | Prophecy | 08215f00 | 10 Guardians of Time (`misi010.man`) | `MISSION_010_YEARLEFT`=10 📖 |
| `cMission_TheWall` | Prophecy | 08215f00 | 11 The Mountain Fortress (`misi011.man`) | ❓ |
| `cMission_WallChecker` | Prophecy | 08215f00 | 12 `wall_checker` (служебная: разрушена ли стена) | 📖 |
| `cMissionTimer_Dragon0/1` | Prophecy | 08215f00 (vptr пишется прямо в нём) | дракон: текст, затем «Destroying buildings… Killing people» | после успеха Scroll или захвата пров. 42 📖 |
| `cMissionTimer_Spain0/1` (база `cMissionTimer_Spain`) | Prophecy | 08215f00 (так же) | высадка испанцев, ролик `spain.mpg` | `SPAIN_ENTER_YEAR`=1519, `SPAIN_UNITS_BY_PROV`=3 раза через `SPAIN_TIME_OFFSET_DAY`=90 дн. 📖 |
| `cMI_RingPiece1/2` | Prophecy | `cMission_TwoRings::vslot3` @ 0821c5e0, фабрика предметов `FUN_0820d1f0` | половинки кольца | 📖 |
| `cMI_RingTogether` | Prophecy | `cBld_Ring::vslot51` @ 08295d10, `FUN_0820d1f0` | Ring of Concordance (`DESC_MI_RPT`) | 📖 |
| `cCheckPoint` | обе | `FUN_0805cb70` (`cProvince.c`), путь ИИ «AI route not found» | не миссия — точка маршрута | 📖 |
| `cMission_S*`, `cMissionTimer_S*`, `cMissionHandler_S*` | Chronicles | `cScenario_<N>` | `scenario_N_mission…` | 📖 |

Миссия 00 «Blood for Freedom» (`mission00_text_s0` = `misi000s.txt`) — вступительный текст Prophecy: его показывает
`cScenarioCampaign::vslot1` @ 082297b0 после `josda.mpg` ✅ (заставка в prophecy.md); слот 0 в обработчике пуст 📖.

**Как устроена миссия** (`cMission` @ 0820e440, `cMission.c`) 📖:
- поля: имя (`cLocaleEntry`, +0x28), условие по времени `cTomyTime` (+0xc), флаги Complete (+0x2c; 0 нет,
  1 успех, 2 провал), Active (+0x2d), Initialized (+0x2e), TimeIsActive (+0x2f), FirstTime (+0x39) — печать
  `FUN_0820e4b0`; сохранение/загрузка — слоты 1/2 (`cMission::vslot1/2`), пишут время и эти 5 флагов;
- цикл (`cMissionHandler::vslot2`, каждый тик Realm): ставит время (`Activating time condition…`) → когда дата
  наступила, слот 5 «Initializing» (Active=Initialized=1) → игрок входит в провинцию миссии:
  `cMissionHandler::vslot1` @ 08216310 по номеру провинции (0x13, 0x1a, 0x1c, 0x17, 0x2b, 5, 0xb, 0x26, 2)
  отдаёт активные миссии → слот 3 (старт: расстановка людей из `data/mission/mancfg/misiNNN.man`, `FUN_082144c0`;
  строка `.man` — 5 чисел, ❓ тип, племя, x, y, флаг) → слоты 7/8 — текст и выполнение цели i (`missionNN_obj_i`),
  слот 9 — проверка исхода, показ текста успеха/провала;
- провал — «Nincs elo ember a provincian (mission fail)» (в провинции не осталось людей игрока) 📖;
- награды — магические предметы и герой: Scroll → `cMI_Dragon_Ring`, `cMI_Shield_of_Fire`; Vampire →
  `cMI_Heavens_Blade` и др. + `SUV_VAMPIRE_JEWEL`=500 драгоценностей; Josda → `SUV_JOSDA_MANA`=1000 маны (вызовы
  в `cMission_Vampire.c`:510, `cMission_Josda.c`:308) 📖.
- Окна: `cVOMissionInfo` @ 082110e0 — брифинг со скроллом (кнопки Ok/Back/Pause/Replay ✅ на заставке);
  `cVOMissionObjective` @ 082101b0 — «Mission Objectives» с галочками (`data/mission/objective/*.raw`) 📖.

**Загрузчик текстов `data/mission/text/<язык>/*.txt`** (для карты форматов) 📖: путь берётся из `english.sdb`
(`missionNN_text_s0/e0/f0`, `missionNN_info`, `gameover_N`) → `FUN_0820e7f0` (показать текст миссии) →
`cVOMissionInfo::cVOMissionInfo` @ 082110e0 → `cScrollTextVO::cScrollTextVO` @ 081f4090: `cTextFile::OpenR`,
`ReadLine` по 60 (0x3c) символов. Файлы зашифрованы (`RSA4096`, расшифровка в `cTextFile::ReadChar`, libmvos) 📖.
Суффиксы: `s` — начало, `e` — успех, `f` — провал, `i`/`b` — доп. ❓ (по ключам `_e0`/`_f0` и `gameover_2`=`misi000f`).

**Вывод для порта Prophecy:** нужны `cMission`, `cMissionHandler` (+`iMissionHandler`, `iScenario`,
`cScenarioCampaign`), `cMissionTimer` с `cMissionTimer_Dragon0/1`, `cMissionTimer_Spain`/`Spain0`/`Spain1`, все 12
несюжетных `cMission_*` выше, `cMI_RingPiece1/2`, `cMI_RingTogether`, `cVOMissionInfo`, `cVOMissionObjective` 📖.
Не нужны: `cMission_S*`, `cMissionTimer_S*`, `cMissionHandler_S*`. `cCheckPoint` нужен, но как часть ИИ/путей 📖.

## Не разобрано
- Как часто и по какому правилу ИИ-племена сами предлагают союз/объявляют войну; что за N в цене предложения ❓.
- Точные условия запуска HeavyArmory, Josda_Pre, TheWall, Josda (видны проверки владения провинциями, не расписаны) ❓.
- Смысл полей `.man` и дополнительных текстов `misi009i`, `misi010b` ❓.
- Значения `ALLIED_JOIN_YEARS`=10, `SPAIN_PROV_LIMIT`=6, `SPANISH_ATTACK_PLAYER_CHANCE`=1000 (`data/selap.txt`)
  читаются, но где используются — не нашёл ❓.

## Что проверить в эталоне
1. 📖 **Время миссий:** новая партия, пустить время до 1424/07/04. По коду: в журнале `Initializing [Mystery of Nine Hills]`,
   миссия MountainVillage активна; вход в провинцию 0x13 показывает брифинг `misi001s.txt`.
2. 📖 **Мир за драгоценности:** `allcheat` (или `resource`), Diplomacy (D) → Axocopan → Declare War, затем Request Peace
   с 0 и с большой суммой. По коду: отношение 3→1, затем отказ при малой сумме и «accept» с переходом драгоценностей.
3. 📖 **Остановка времени сообщением:** в Game Settings выставить «Building completed» на «stop», достроить лесопилку
   в Realm. По коду: после `provMESSAGE:::[A Lumberyard has built…]` время встаёт на паузу.
4. 📖 **Награда миссии Sons of Blood:** `teleport`/`man` войском в провинцию 0x17, убить Daemon King и захватить здания.
   По коду: Complete=1, +500 драгоценностей (`SUV_VAMPIRE_JEWEL`) и предметы `cMI_Heavens_Blade` и др.
