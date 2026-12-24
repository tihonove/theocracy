# Часть 1. Общий механизм Chronicles и кадры эталона

Пометки: ✅ подтверждено в эталоне / 📖 только по коду / ❓ предположение. Адреса — `theocracy.real`; файлы декомпилята —
`~/workspace/theocracy/work/1-code-map/decomp/theocracy.real/<класс>.c` (далее просто `<класс>.c`), прочие функции — в
`cApplication.c` или `_other/<диапазон>.c`. Расшифрованные тексты в git не кладутся: здесь только пересказ и ключи.

## Коротко
- **Chronicles — восемь отдельных коротких сценариев-«легенд»** (The Trader, The Commander, The Priest, The Captain,
  The Architect, The Hero, The Governor, The Revolt — ключи `scenario_N_name` в `locale/<язык>.sdb`), а не кампания: каждый
  начинается со своего сохранения `data/scenario/scnN/init.dat`, все 8 доступны сразу, прогресс нигде не хранится, после
  конца сценария игра возвращается на экран выбора 📖 ✅ (кадры `c01`, `c10`).
- **Движок тот же, что у Prophecy.** В коде Prophecy — «сценарий 0» (`cScenarioCampaign`), Chronicles — сценарии 1…8
  (`cScenario_1…8`); все девять — наследники `iScenario`, создаются одной фабрикой `FUN_0817ad90` по номеру 📖.
  Сохранение, Realm, провинции, люди, бой, магия, экономика — общий код; номер сценария хранится в `.tsg` 📖.
- **Своё у каждого сценария** — только: каталог данных, племя игрока, стартовая провинция, свой обработчик миссий
  (`cMissionHandler_SN` с миссиями `cMission_SN_*` и таймерами `cMissionTimer_SN_*`) и экран-легенда перед стартом 📖.
- **Форматы файлов почти все уже читаются портом**: `init.dat` (все 9 разбираются загрузчиком этапа 2 без остатка ✅
  тест `initdat.test.ts`), картинки `.raw` (mhwanh), карты провинций `.map/.anim`, `.man`, тексты RSA4096. Нового формата
  нет; новое — **виды** (кадры `c01`, `c04`, `c09`): экран выбора, окно-легенда с кнопками Briefing/Tutorials, «облака» диалогов `cDialogCloud`.
- **Общие правила, выключенные вне Prophecy** (проверки `gameInfo.scenarioId == 0`, 17 мест): ИИ держав, конец партии по
  Realm (победа/поражение решают только миссии сценария), испанцы (ранний приход, таймеры высадки — только в обработчике
  Prophecy), дипломатия (кнопка Diplomacy на Realm серая), подсказки-обучение провинции 25, несколько мелочей 📖.
  Diplomacy серая ✅ (кадр `c14`). Порт уже повторяет часть этих проверок (`scenarioId === 0` в `ai/index.ts`, `realm/enter.ts`, `core/gameend.ts`, …).

## 1. Из главного меню в Chronicles

**Пункт меню.** `menu.cfg` (RSA4096): `scenario 20 220` — пункт Chronicles (надпись `menu_text_scenario` = «Chronicles»),
клик (60, 231) ✅ (кадр `c01`; Prophecy — `single 20 250`, клик (60, 261)). Обработчик меню `cApplication::Start`
0x8144650, `case 0xb: FUN_08145550(2, 0)` (`cApplication.c:4489`) 📖.

**Цикл сценариев `FUN_08145550(mode, sid)` 0x8145550** (`cApplication.c:4780`) 📖:
1. `sid == 0` → экран выбора `FUN_08066970` (возвращает номер 0…7 или −1), `sid = номер + 1`; печать `SID:%d`.
2. `sid == 0` (Exit) → `### Leaving scenario menu ###`, возврат в главное меню.
3. Иначе `Starting Scenario : N`, путь `FUN_0817ad60(N)` = `data/scenario/scnN` + `/init.dat`; режим 2 «normal»
   (`Scenario normal mode`) → та же загрузка сохранения `FUN_081a07f0(path, 0)`, что у Prophecy и у Load; режимы 0 «init»
   (собрать мир с нуля, `FUN_0817af70`) и 1 «edit» — для редактора сценариев (в розничной игре из меню не вызываются).
4. `gameInfo.playerTribe = DAT_0864538a` (0 в одиночной игре), затем Realm `FUN_08146010` — игра.
5. **Конец игры → снова шаг 1 (экран выбора)**: цикл `do … while(true)`. Выход в главное меню — только Exit на экране выбора.

Кроме меню, `cApplication::Start` умеет стартовать сценарий сразу (`FUN_08145550(DAT_084c9314, DAT_084c930d)`,
`cApplication.c:4494`) — по-видимому, параметр командной строки для разработчиков; откуда берутся значения, не нашёл ❓.

**Экран выбора — `FUN_08066970` 0x8066970** (строит виджет) + `FUN_080663e0` 0x80663e0 (свой экран 800×600, цикл
сообщений; `Fatal("unable to open scenario screen")`) + класс **`cBaseScenarioVO`** (наследник `cVOBitmap`; `Paint`
0x82ce000, `Notify` 0x82cddb0). Ресурсы — статические объекты `FUN_08068940` (`_other/08060000-0806ffff.c:2268`) 📖:
- фон `data/scenario/panel/scenario.raw` (794×584, рамка с зелёным окном под картинку и полем под текст);
- 8 кнопок слева: `gombki.raw`/`gombbe.raw` (211×27, отжата/нажата), x = 0x40, y = 120 + 47·i (✅ совпало с кадром, смещения нет), надпись — `scenario_N_name`;
- справа картинка выбранного сценария `scenariobmN.raw` (289×223) в (0x1ab, 0x50) и прокручиваемый текст
  (`cScrollTextVO`, область 0x1b9,0x157 / 0x11b×0x86) из файла `ScenarioFNN` = `scenario/panel/<язык>/scn_text_N.txt`
  (вступление-легенда, напр. «Humopochi … savior of the Huatepec tribe … 1309 … Province of Silversand»);
- заголовок `ScenarioTitle` = «Chronicles» в (400, 12); кнопки Exit (0x9a, 0x227) и Start (0x21b, 0x227), подписи из
  `locale` (`DAT_0859af24`, `DAT_0859af0c` — какие именно ключи, не проверял ❓).
- Клик по кнопке сценария (id 10+i) — выделить, показать картинку и текст; Start (id 2) — вернуть выбранный; Exit (id 1) — −1.
  Сразу после открытия выбран сценарий 1.
- **Все 8 кнопок создаются безусловно** (цикл `uVar3 < 8`, нет проверки пройденных) → все сценарии открыты сразу;
  **прогресса нет** — ни файла, ни поля в `.gamesettings`, ни записи о пройденном 📖; ✅ на эталоне все 8 кнопок активны с
  чистого старта, сценарий 7 стартует без прохождения 1–6 (кадры `c01`, `c11`).
- Тот же класс `cBaseScenarioVO` с другой таблицей — экран выбора туториала `FUN_08067640` (`tutorial/panel/tutorialbmN.raw`,
  `TutorialTextN`, `TutorialFNN`). `scntutbut.raw`/`scntutbutb.raw` (96×27) — маленькая кнопка; где используется, по строкам не
  видно (ссылок в декомпиляте нет) ❓; на окне-легенде кнопки — просто надписи без рамок (кадр `c04`), так что, вероятно, остаток.

**Что такое `cScenarioCampaign` и `data/campaign`.** Это **Prophecy**: `iScenario("CampaignGame")`, каталог `data/campaign`,
обработчик `cMissionHandler` (12 миссий Prophecy, драконы, испанцы), заставка `josda.mpg` + `mission00_text_s0`
(`cScenarioCampaign::vslot1` 0x82297b0) 📖 ✅ (эталон этапа 0, `prophecy.md`). Порт уже реализует именно его.

**Туториал (`data/tutorial`) — не `iScenario`.** Пункт Tutorials (`case 10: FUN_08145710`) — экран выбора (тот же
`cBaseScenarioVO`) и проигрывание ролика `tutorial/tutorialN.mpg` с текстом `tutorial_scripting_prefix/tutorialN.txt`
через `FUN_0817bbe0`; мира, `init.dat` и `cGameInfo` нет 📖 (подробно — этап 97). Те же ролики туториала вызываются и из
окна-легенды сценария кнопкой Tutorials (ниже).

## 2. `iScenario` и `cScenario_1…8`

`iScenario` (`iScenario.c`, 609 строк; объект 0x14 байт): +0 имя, +4 Realm, +8 обработчик миссий, +0xc флаг «нужна
инициализация» (u8, пишется в `.tsg`), +0x10 vptr 📖.

| Слот | `iScenario` (база) | `cScenarioCampaign` (Prophecy) | `cScenario_N` (Chronicles) |
|---|---|---|---|
| 0 деструктор | 0x8225880: удалить обработчик и Realm | база | база |
| 1 «старт» (зовётся в начале цикла Realm) | пусто | `vslot1` 0x82297b0: при флаге +0xc — ролик `josda.mpg`, заставка MissionInfo, Ok → провинция 25 | своё (см. ниже) |
| 2 Save | 0x82259f0: флаг +0xc (в сети 1, иначе 0), обработчик миссий, Realm | база | база |
| 3 Load | 0x8225950: `*** Scenario Load ***`, флаг, обработчик, Realm `FUN_081fba80` | база | база |
| 4 каталог | — | `"data/campaign"` | `"data/scenario/scnN"` |
| — create | `FUN_082258d0`: `*** Scenario Create ***`, новый Realm из каталога (режим «init», редактор) | | |
| — легенда | `FUN_08225a50` 0x8225a50: окно `cVOScenarioLegend` (ниже) | не зовёт | зовут S1…S8 |

**Наследники одинаковые по форме** (104–118 строк каждый): конструктор (имя из `scenario_N_name`, `new cMissionHandler_SN`),
`vslot1`, `vslot4` (каталог). Различия — только в `vslot1` 📖:

| Сценарий | `vslot1` | племя игрока (`gameInfo+0x2d`) | легенда | стартовая провинция (Ok) |
|---|---|---|---|---|
| 1 The Trader | 0x8229c70 | 3 | из миссии `cMission_S1_0::vslot5` | 0 |
| 2 The Commander | | 1 | `cMission_S2_0` | 0 |
| 3 The Priest | | 4 | сама `vslot1` | 2 |
| 4 The Captain | | 1 | сама | 1 |
| 5 The Architect | | 5 | сама | 0 |
| 6 The Hero | | 3 | `cMission_S6_0` (+ вторая легенда `cMission_S6_1`, briefing61) | 1 |
| 7 The Governor | 0x82375e0 | 1 | сама | 5 |
| 8 The Revolt | | 0 | `cMission_S8_0` | 0 |

- `vslot1` каждый раз пишет племя игрока (то же число лежит и в самом `init.dat`, байт 0x4c, — сверено по 8 файлам 📖),
  передаёт обработчику миссий текущую дату (слот +0x10 = «сутки»), и:
  - S1, S2, S6, S8: если партия идёт — **сразу вход в провинцию** (`FUN_081fa470(realm, провинция, 0, 0, 1)`), легенду
    показывает первая миссия при своей инициализации;
  - S3, S4, S5, S7: при флаге «нужна инициализация» показывают легенду; Back → флаг «партия идёт» (`realm+0x140c → +0x4f4`)
    = 0 → выход на экран выбора; Ok → вход в провинцию.
  ✅ S1: после Start сразу провинция, Realm не показывается (кадр `c05`); S7: легенда, затем провинция 5 (кадры `c11`, `c12`).
  ❓ Вызывается ли `vslot1` повторно при каждом возврате в Realm (тогда S1/S2/S6/S8 снова бросают в провинцию) — по `flow.md`
  слот 1 зовётся в начале цикла Realm `FUN_081a67a0`, т. е. один раз на запуск/загрузку; проверить эталоном.
- **В Prophecy игрок всегда племя 0** (`port/src/core/newgame.ts`, `SINGLE_PLAYER_TRIBE`); в Chronicles — 0, 1, 3, 4, 5.
  В порте есть места, где племя игрока Prophecy подставлено константой (`PROPHECY_TRIBE` в `app/session.ts:465`,
  `app/panels/lab.ts:67`, `app/charpanel-lab.ts:44` — там уже есть ветка `g.playerTribe` для `scenarioId ≠ 0`). Полный аудит
  «игрок = 0» в порте — работа отдельного этапа ❓.

**Загрузка сценария — та же, что у Prophecy** 📖: `init.dat` → `FUN_081a07f0` → `cGameInfo` (номер сценария → фабрика →
`cScenario_N`) → `iScenario::vslot3` (флаг, обработчик `cMissionHandler_SN` — число и типы таймеров/миссий задаёт
конструктор, в файле не хранятся) → Realm `FUN_081fba80` → провинции `cProvince::vslot1` читают `.map` по пути из файла.

**Файлы сценария** (`data/scenario/scnN/`; сравнение с тем, что порт уже читает для Prophecy — `stages/2-resources/out/formats.md`):

| Файл | Что это | Формат | Порт читает? |
|---|---|---|---|
| `init.dat` | стартовое сохранение сценария (12–267 КБ; Prophecy 551 КБ) | тот же `theosg42` (`.tsg`) | **да**: все 9 разбираются без остатка ✅ (`initdat.test.ts`), `MISSION_HANDLERS` уже знает раскладку обработчиков S1…S8 (`savestate/game.ts`) |
| `realm/realm.raw` | маска провинций карты Realm (800×546, индекс 209 — не суша) | mhwanh | да (тот же формат); **у каждого сценария своя** (md5 различны) |
| `realm/terkep.raw` | рисунок карты Realm (800×546) — та же Центральная Америка, свои границы/дороги | mhwanh | да; своя у каждого |
| `realm/provtribe.txt` | владельцы провинций (12–28 байт) | RSA4096-текст | да (как `campaign/realm/provtribe.txt`) |
| `map/realm/mapNN.map/.anim` | карты провинций: S1, S2, S8 — 1; S6 — 2; S4, S5 — 4; S3 — 5; S7 — 9 (Prophecy 44) | те же `.map`/`.anim` | да |
| `mancfg/*.man`, `scn8/mancfg/fill/start*.man` | отряды, которые миссии ставят на карту | `numtable` (RSA4096) | да (`missions/mancfg.ts` для Prophecy; формат тот же — `formats.tsv`: `.man` 55/55 ✅) |
| `back.raw` (800×600) | фон окна-легенды и окон победы/поражения | mhwanh | формат да; вид — нет |
| `legend.raw` (≈322×503) | портрет героя легенды для окна старта | mhwanh | формат да |
| `nyer.raw` | портрет к окну **победы** (венг. *nyer* — «выигрывать») | mhwanh | формат да |
| `veszit.raw` | портрет к окну **поражения** (венг. *veszít* — «проигрывать») | mhwanh | формат да |
| `scenario/scripting/<язык>/briefingN.txt` (N = 1…8, 61) | текст-сопровождение к ролику брифинга | RSA4096 (как `tutorialN.txt`) | формат да (этап 97 — ролик + текст) |
| `scenario/text/<язык>/mSNMM_0s/0e/0f.txt` | тексты старта (s), победы (e — *end*), провала (f — *fail*) миссии MM сценария N | RSA4096 (как `mission/text/misiNNNs/e/f`) | формат да |
| `…_speech.txt` (S2, S4, S6), `mS100_dialog.txt` (S1) | реплики диалогов в провинции (облака `cDialogCloud`) | RSA4096 | формат да; **вида нет** |
| `scenario/panel/*`, `panel/<язык>/scn_text_N.txt` | экран выбора (см. §1) | mhwanh, RSA4096 | формат да; **вида нет** |

Итого: **ни одного нового формата файлов**; всё, чего нет, — виды и логика.

## 3. Особый вид и интерфейс

**Окно-легенда `cVOScenarioLegend`** (1192 строки; создаёт `FUN_08225a50(текст, фон, портрет, брифинг, туториал, back)`) 📖:
- свой экран 800×600: фон `back.raw`, портрет `legend.raw`, прокручиваемый текст старта (`mSN00_0s.txt`), шрифт
  `play.mft`/`small_1pix.mft`, облако `data/8/dlgcloud.spn`;
- **шесть кнопок**: Start (`scenario_legend_ok`), Back, Pause, Replay (как у заставки Prophecy MissionInfo), плюс
  **Briefing** (сообщение 0x1bc → ролик `scenario/briefingN.mpg` с текстом `briefingN.txt`, `Playing Briefing [...]`)
  и **Tutorials** (0x22b → ролик `tutorial/tutorialN.mpg` + текст, `Playing Tutorial [...]`); Start = 0x29a (→ 1),
  Back = 0x309 (→ 0). Кнопка Back скрыта, если последний аргумент 0 (вторая легенда S6) ❓;
- аргументы по вызовам (видны как «лишние» аргументы `Fatal` в декомпиляте): брифинг/туториал = S1 1/1, S2 2/2,
  S3 3/3, S4 4/4, S5 5/5, S6 6/6 и 61/6 (вторая легенда), S7 7/7, S8 8/нет. Ролики `movie/scenario/briefing{1..8,61}.mpg`
  и `movie/tutorial/tutorial1..7.mpg` есть на диске ✅ (`work/0-oracle/disc2/movie`);
- после Start в S1 ещё ролик `start.mpg` (`cMission_S1_0::vslot5`) 📖.
- Порт: заставка Prophecy (MissionInfo `FUN_0820e7f0`, кнопки Back/Ok/Pause/Replay) **есть** (этапы 12/51); ролики — `<video>`
  (этап 61); ролик + текст-сопровождение — делает этап 97 (туториал). Окно-легенда = их сочетание + портрет + 2 кнопки.

**Окна победы и поражения сценария** — та же `FUN_0820e7f0` (MissionInfo), что окна миссий Prophecy, но с фоном
`back.raw` и портретом `nyer.raw` / `veszit.raw` и текстом `mSN00_0e` / `_0f` (`cMission_S1_0::vslot9` 0x822ac40) 📖.
После окна миссия ставит «партия не идёт» (`realm+0x140c → +0x4f4 = 0`) → выход из Realm → снова экран выбора. Окна
`victory_back.raw`/`defeat_back.raw` (конец партии Prophecy, слот 4 обработчика) в сценариях не показываются:
у `cMissionHandler_S1` слот 4 пустой (0x8229f30), а `Realm_CheckGameEnd` 0x81fa4f0 работает только при `scenarioId == 0` 📖.

**Облака диалогов `cDialogCloud`** (686 строк, `game.gfx`): используют только `cMission_S1_0`, `S2_0`, `S4_0`, `S6_0` (+ `S6_1`
через текст `scenario_6_mission00_speech`) — реплики персонажей в провинции. В Prophecy не используется → в порте нет 📖.

**Прочее, видно по строкам** (`selap.txt`-ключи `SCN_1M0_FRAME_CAMERA_LAMADRIVER`, `SCN_2M0_FRAME_CAMERA_SPY` и т. п.):
миссии двигают камеру провинции по сценарию («кинематографические» кадры) — разбирают части 2–3.

**Панели Realm/провинции — общие**, отличия по `scenarioId` (§5): Diplomacy серая; в сценарии 6 — особая кнопка в
провинции (`cVOProvince::vslot2` 0x80bed00, `scenarioId == 6` → кнопка `DAT_085a7540` недоступна ❓ какая) и особые
выходящие из шатра (`cBld_Tent` 0x827b0f0); Emulate (`cVOProvExit` 0x823b470) — своя логика только в Prophecy.

**Музыка** — общий `cCDPlayer`: в меню дорожка 3, в Realm 8, в провинции 2/5 (этап 0); на окне-легенде — дорожка 7, как на
заставке Prophecy ✅ (журнал эталона: `CD play tracks 7..7`), Realm сценария 7 — дорожка 8 ✅, после конца сценария — 3 ✅. Отдельной музыки у сценариев нет 📖
(данных нет: музыка — дорожки CD 2–8, общие).

## 4. Связь миссий и сценариев, сохранения, конец

- **Сценарии между собой не связаны**: нет переноса состояния, нет порядка, нет «следующего сценария»; каждый — свой
  `init.dat` 📖. Внутри сценария миссии и таймеры живут в своём `cMissionHandler_SN` (1–2 миссии и 0–10 таймеров, см.
  `MISSION_HANDLERS`), переходы между ними — логика обработчика (части 2–3).
- **Сохранение** — общее: из Realm (`FUN_081a0a10`), тот же `.tsg`; в нём номер сценария (`gameInfo +0x4c`), флаг +0xc
  и состояние `cMissionHandler_SN` (дважды, как у Prophecy) 📖. Запретов сохраняться по `scenarioId` не нашёл (в коде
  сохранения/кнопки Save проверок номера нет) 📖. Порт уже пишет/читает такие файлы (`core/save/codec.ts` берёт форму
  обработчика из `MISSION_HANDLERS[scenarioId]`). Живое состояние миссий S*, которого нет в `.tsg`, — неизвестно ❓.
- **Загрузка** сейва сценария — через Load главного меню (тот же `FUN_081a07f0`), после конца такой партии — главное меню
  (а не экран выбора: Load не идёт через цикл `FUN_08145550`) 📖.
- **Победа/поражение** — решают миссии сценария (окна `_0e`/`_0f`), затем экран выбора 📖; поражение ✅ (кадры `c09`, `c10`:
  в S1 бегство из провинции в бою → торговец погиб → окно Defeat с `veszit.raw` → Ok → экран выбора). Победа эталоном не снималась.

## 5. Что выключено вне Prophecy (проверки `gameInfo.scenarioId`)

Все чтения `*(int*)(gameInfo + 0x4c)` в декомпиляте (17; ещё возможны косвенные — ❓) 📖:

| Адрес | Что | Условие | Порт |
|---|---|---|---|
| `cTribe::SetupEmpireAI` 0x815aed0, `FUN_081fb5b0` (`_other/081f…:3668`), `FUN_0815af50` | ИИ держав (создание и шаг в сутки) | только 0 | есть (`ai/index.ts:17`) |
| `FUN_081f9bb0` (`cApplication.c:6092`) | разрушение ИИ племён при выходе | только 0 | — |
| `Realm_CheckGameEnd` 0x81fa4f0 | победа/поражение по Realm (GAME OVER / YOU WIN) | только 0 | есть (`core/gameend.ts`) |
| `Spain_CheckEarlyArrival` 0x81fa6a0 | ранний приход испанцев | только 0 | есть (`missions/spain.ts`) |
| `Realm_AttackPlayerProvince` 0x81fa820, `UCMDEnter` 0x812a660 / 0x81fa910 | сообщения/дипломатия при входе отряда | только 0 | есть (`realm/enter.ts`) |
| `cRealmMenu` 0x8190620 | кнопка **Diplomacy** (+0x914) серая ✅ кадр `c14` | ≠ 0 | нет (в порте Prophecy-only) ❓ |
| `cProvince::Do` 0x81da420 (`cProvince.c:29521`) | подсказки-обучение provmsg (провинция 25) | только 0 | есть (`app/warnings.ts`) |
| `cProvince::Do` (`cProvince.c:29688`) | **капитуляция** («Player/Enemy surrenders») выключена | == 1 (и сеть) | нет (в `combat/battle.ts` условия нет) |
| `cProvince::vslot45` 0x81d3be0 (`cProvince.c:25196`) | переход человека к племени 6 (испанцы) | только 0 | есть (`combat/capture.ts`) |
| провинция `FUN_080bb590` (`_other/080b…:2988`) | ветка при выходе из провинции | только 0 | ❓ |
| `cVOProvExit` 0x823b470 | Emulate | только 0 | есть (`app/panels/windows.ts:173`) |
| `cVOProvince::vslot2` 0x80bed00 | кнопка провинции недоступна | == 6 | нет |
| `cBld_Tent` 0x827b0f0 | выход людей из шатра | == 6 | нет |

Карта Realm **есть у всех** сценариев (свои `realm.raw`/`terkep.raw`, 1–9 провинций); магия, экономика, бой, люди — общий
код без проверок номера 📖. Испанцы как племя (6) могут стоять в `init.dat` сценария, но их высадки (таймеры Spain0/1)
есть только в обработчике Prophecy 📖.

## 5а. Что это значит для порта (общий механизм, без миссий 1–8)

| Кусок | Есть в порте | Нужно |
|---|---|---|
| Загрузка `scnN/init.dat` (формат, обработчики S1…S8 в `.tsg`) | есть: загрузчик и кодек `.tsg` знают `scenarioId` 1…8 и формы обработчиков | старт партии из `scnN/init.dat` вместо `campaign/init.dat` (сейчас новая игра — только Prophecy) |
| Провинции, Realm, люди, бой, магия, экономика | есть (общий код) | проверить места с «игрок = племя 0» (`PROPHECY_TRIBE`, `SINGLE_PLAYER_TRIBE`) — в сценариях игрок 0/1/3/4/5 |
| Проверки `scenarioId == 0` | большая часть есть | капитуляция в S1, Diplomacy серая, особенности S6 (шатёр, кнопка провинции) |
| Пункт меню Chronicles + экран выбора `cBaseScenarioVO` | нет (пункт серый, замечание 28) | новый экран: фон, 8 кнопок, картинка, бегущий текст, Exit/Start; общий с экраном выбора туториала (этап 97 может уже сделать) |
| Окно-легенда `cVOScenarioLegend` | частично: MissionInfo (Back/Ok/Pause/Replay), ролики `<video>`, ролик+текст (этап 97) | собрать окно: портрет, 6 кнопок, Briefing/Tutorials → ролики |
| Окна победы/поражения сценария | есть MissionInfo | подставить `back/nyer/veszit.raw` и тексты `mSN00_0e/_0f`; выход → экран выбора |
| Цикл «конец → экран выбора» | нет | оболочка приложения (`app/shell.ts`) |
| Облака диалогов `cDialogCloud` | нет | новый вид (S1, S2, S4, S6) |
| Обработчики и миссии S1…S8 | нет (есть шов `MissionsModule` и машина миссий Prophecy) | части 2–3 |
| Сохранение/загрузка сценария | кодек есть; живое состояние миссий S* — ❓ | проверка эталоном |

## 6. Кадры эталона

Сняты 2026-12-24 дважды, под блокировкой эталона: (1) живым сеансом (`stages/0-oracle/out/run menu --session`, прогон
`work/0-oracle/runs/chron99-explore`) — кадры `~/workspace/theocracy/work/99-chronicles-research/frames/session/` (имена в таблице);
(2) скриптом **`stages/99-chronicles-research/src/oracle-frames.sh`** одним прогоном `out/run` (~1,5 мин + очередь; прогон
`runs/chron99-frames-20261224222938`, `result.json` ok) — кадры `…/frames/` (`c01, c03, c04, c05, c07-s1-escape-dlg,
c09-s1-defeat, c10, c11, c12, c13-s7-after-yes, c14-s7-realm`) — та же картина, т. е. воспроизводится ✅. Хеши всех кадров —
`out/frames-manifest.sha256` (кадры не в git). Ролики в эталоне спрятаны (`no movie found …`), поэтому брифинги и
`start.mpg` не видны — только факт вызова в журнале. Разница прогонов: после бегства из провинции S7 во втором прогоне
сначала показалось общее окно итога боя **Battlestat «Defeat»** (таблица Hero/Priest/Warrior…, `c13-s7-after-yes`; это
поражение в бою, не конец сценария), в первом — нет (журнал: `Show battlestat, becouse you not waited for visualization`);
скрипт жмёт Ok в обоих случаях.

| Кадр | Что видно | Что подтверждает |
|---|---|---|
| `c01-select` | Экран «Chronicles»: рамка `scenario.raw`, слева 8 кнопок The Trader … The Revolt, выбрана первая (подсвечена), справа портрет Humopochi (`scenariobm1`), поле текста, внизу Exit и Start | экран выбора ✅; все 8 сценариев доступны сразу ✅ |
| `c03-select-s7` | Выбран The Governor: портрет правителя на троне, снизу в поле **выезжает построчно** текст легенды («This odd legend does not tell the usual…») | смена картинки/текста по клику ✅; текст — бегущая строка |
| `c04-s1-legend` | Окно-легенда сценария 1: тёмный каменный фон `back.raw`, портрет `legend.raw` (тот же Humopochi), справа бегущий текст («Humopochi was born on the shores of the Large Eastern Sea…»), внизу **Back · Tutorials · Briefing · Start · Pause · Replay** | `cVOScenarioLegend` ✅; кнопки Briefing/Tutorials ✅; в журнале перед ним `Loading OK`, `Shell Changed to Realm Shell`, `Initializing [scenario_1_mission_0]`, музыка `CD play tracks 7..7` ✅ |
| `c05-s1-province` | После Start: провинция сценария 1, **обычный интерфейс провинции Prophecy** (верхняя полоса, радар, нижняя рамка), дата 1309/05/04, драгоценностей 0, крестьяне, ламы, поле, деревня | Start → `start.mpg` (в журнале) → сразу провинция 0, без Realm ✅; вид провинции общий ✅ |
| `c06-s1-province-later` | Через 5 с камера сама уехала (журнал: `Battle situation begin`, `Villagers escape!!!`, `Camera to lamadriver.`, `Enemy killed.`, `Mozgatom a felhot` — венг. «двигаю облако», `Second strike!`) | скриптовая камера и облака диалогов миссии S1 ✅ (само облако на кадре не попало) |
| `c07-s1-after-escape` | Escape в бою: обычное окно выхода «Gods do not favour you. Do you surrender?» (Escape / Emulate / Cancel) | окно выхода общее с Prophecy ✅ |
| `c08-s1-realm` | Escape → подтверждение «Do you really want to escape from this province?» (Yes/No) | — |
| `c09-s1-after-yes` | Yes → бой «эмулирован», торговец погиб → **окно поражения сценария**: фон `back.raw`, портрет `veszit.raw` (щит с копьями), текст «Defeat!», кнопки Ok · Pause · Replay | поражение сценария = окно MissionInfo с `veszit.raw` ✅ |
| `c10-after-defeat-ok` | Ok → **снова экран выбора Chronicles** (выбран The Trader) | конец сценария → экран выбора ✅; в журнале `Writing GameSetings` и музыка меню (дорожка 3) |
| `c11-s7-legend` | Легенда сценария 7: портрет правителя на троне, текст «In the past, the Axocopans had to face and put down several rebellions…», те же 6 кнопок | легенда в `cScenario_7::vslot1` ✅ |
| `c12-s7-province` | Start → провинция сценария 7: большая битва у частоколов, дата 1399/01/17, драгоценностей 740 | вход в провинцию 5 ✅; стартовые запасы — из `init.dat` сценария |
| `c13-s7-escape-dlg` | окно выхода (как `c07`) | — |
| `c14-s7-after-escape` | **Карта Realm сценария 7**: та же рамка и карта Центральной Америки, но 9 закрашенных провинций (красная, фиолетовые, жёлтые) на юге, интерфейс Realm Prophecy; на верхней полосе кнопка-маска **Diplomacy затемнена** (у Prophecy — светлая, сравнено с `runs/e94-far-load/realm.png`), Save светлая; в журнале `cMapBitmap::ClearPic Init:data/scenario/scn7/realm/terkep.raw`, музыка дорожка 8 | своя карта Realm у сценария ✅; Diplomacy выключена ✅; Realm-интерфейс общий ✅ |

Что эталоном не проверено (❓/📖): сохранение и загрузка сценария, победа, вторая легенда S6, реплики-облака на кадре,
повторный вызов `vslot1` при возврате в Realm, сценарии 2–6 и 8 (вход не снимался).
