# Этап 5 — допущения

Всё, что взято с ❓ или не сверено с эталоном. Пометки: ✅ эталон / 📖 код (декомпилят, дизассемблер, документы этапов 1–4) /
❓ предположение. **Правило чтения:** всё в коде `port/src`, `port/states` с пометкой 📖 или без пометки — **не сверено с
эталоном**, кроме перечисленного в разделе «Что сверено с эталоном». Строки кода с ❓ перечислены в последнем разделе
(генерируется, тест `port/tests/assumptions.test.ts`).

## Что сверено с эталоном ✅
Только это (остальное — 📖/❓):
- **Байты сохранения:** `запись(чтение(x)) ≡ x` на 9 `init.dat` и всех `.tsg` из `work/` (213+; прогоны эталона и копии
  этапа 3); «загрузка → сохранение» оригинала = порт с 0x40 на 8 состояниях × 2 цикла + 3 свежих прогона (С1–С3, С7, С10);
  `init.dat` → новая партия → сохранение: список изменённых полей фиксирован (С6). См. [scenarios.md](scenarios.md).
- **Поля против экрана** (25 наборов «состояние × кадр», 9 состояний, С8): дата `realm.day` (`formatDay`), казна
  `tribes[0].jewel`, «Stored» ×6, «Storage capacity», люди по кастам (живые), постройки по типам (готовые); мана
  `tribes[0].mana` — ответ консоли `mannaking` (С9); +20 рабов = «20 men created» (С9).
- **Календарь:** старт 1419/07/04, месяцы 13…19, 1419/19/05 → 1420/01/01 (`verified.md` п. 4); 10 суток за 10 с
  при 1000 мс/сутки (п. 3); время стоит после загрузки (п. 7); `msPerDay` = 1000 во всех образцах.
- **Параметры:** 933 значения = колонка `effective` `params.tsv` — её считал этап 4 по коду (📖), с экраном не сверено.
- **`.gamesettings`** (С5): 78 байт пишутся/читаются; value51 = Scroll Speed (80 → 200); загрузка берёт +0x51 из настроек (Д-20).

## Сохранение (`port/src/core/save/`)
- **Раскладка потока** — по загрузчику этапа 2 (`savestate`, 📖 декомпилят; уровень 2 ✅ — границы родных Read). Порт её
  не перепроверял по коду, проверена тождеством записи на всех образцах (выше).
- **Не встречались в данных** (раскладка только 📖, проверена записью ↔ чтением собранных кодом объектов): сообщения панели
  (`BarMsg`, все 6 типов), `cMitemObj` с предметом на земле, `cUnitCMD*`, Armourer, Bossbld, Jaguarlair/Lamal, сетки человека
  в части каст. `cRealmUnit` встречается в части `.tsg` (по одному).
- Строки (`cMsgString`, метки классов) всегда кончаются `\0` — проверяется при чтении, иначе ошибка ❓ (в образцах так).
- **Учёт байтов** (`readSaveWithStats`, `init.dat` и `save00.tsg`, по 550 831 байт): именованные поля 337 114 (61,2 %), служебные
  (счётчики, метки, флаги «есть», `\0`, сигнатура) 16 194 (2,9 %), разобрано без смысла 194 531 (35,3 %), непрозрачно 2992 (0,5 %,
  `cSpellStat`). «Именованное» = есть имя по `structs.md` (📖), не значит «сверено». Поля `unk*` и непрозрачные переносятся как есть.
- **Д-1 повторён ✅:** загрузка оригинала переворачивает порядок членов каждого отряда (`cManList::Load` FUN_08147540 📖);
  порт — `loadNormalize`, применяется в `loadGame`. Заголовок 0x00–0x3f после `\0` (мусор памяти оригинала) не повторяем:
  порт пишет имя + `\0` + нули (`withTitle`) или заголовок как прочитан; имя + `\0` совпадают побайтно (тест С1).
- Ошибка оригинала, которую порт **не повторяет**: повторная загрузка в том же процессе удваивает `enterPositions` провинций (С5, Y2).

## Имена полей и числа «как на экране» (`save/types.ts`, `query.ts`)
- **Имена полей** — по `stages/4-balance/out/structs.md` (📖); сверено с экраном только перечисленное выше.
- ❓ `gameInfo.playerTribe` (+0x2d): в `.tsg` 0 ✅, в `init.dat` 7 — значение редактора; игрок в Prophecy — племя 0.
- ❓ `realm.msPerDay` (+0x1408): имя по `time.md` (📖 «пишется в сохранение»), значение 1000 во всех образцах; что это то же поле,
  которое меняет ползунок, — не сверено (шкалу в сохранениях эталона не меняли).
- ❓ Индексы ресурсов 4 и 5 = золото, нефрит (в `structs.md` названы 0–3 и 6); `RESOURCE_NAMES` в `query.ts`. На экране сверены только нули.
- ❓ Порядок пар в пирамиде: `(victimsLeft[i], manaPerVictim[i])` чередуются; хвост пирамиды 3×u32 (`manaClock`, `sacrificePeriod`, ?) — без имён.
- ❓ У шахт первое поле добавки — `progress` (+0x18c), второе — `deposit` (+0x188, 📖; 6000 у каменоломни — то же, что у этапа 4).
- ❓ `cAIProvince` (22 байта в потоке): имена `army, armyRemainder, days, capitalArmy, fadeDays, realmUnit, transferTimer` — по порядку
  полей объекта, не по коду записи; в учёте байтов — «без смысла», кроме `realmUnit`.
- ❓ `Man.heroId` у `Comm1` — каста подчинённых (`structs.md`); `Man.voidPosReason` читается одним байтом при int-поле.
- ❓ `Man.casteField` = `caste` — ✅ для людей игрока в `init.dat` (тест), для прочих не проверено.
- ❓ `Province.men[i]` — люди племени i (📖 `structs.md`); у людей игрока `tribe` = 0 ✅ (тест).
- **Province Info** (`provinceInfo`, `summary` в `query.ts` — одна реализация на порт; тест сверки зовёт её):
  - «Stored» = Σ `stock` всех построек провинции (в т. ч. строящихся) ✅ **+ Σ `cargo` её людей — только 📖**
    (`Province_RecountResources`, `production.md` §3): во всех 37 файлах сохранений эталона (`work/5-core/saves`) груз людей = 0, правило груза
    эталоном не проверено (тест `oracle-fields` это фиксирует);
  - «Storage capacity» = Σ 6 ресурсов в складах / Σ `capacity` складов (Store1/2/3, Mstore) ✅;
  - люди — только живые (`doing ≠ 10`; s6-year: 103 в списке, 97 на экране) ✅; постройки — без строящихся (s1-orders) ✅;
  - провинция Province Info — первая с `owner` = племя игрока (Halls of Freedom, map25) — так во всех образцах ✅.
- ❓ **Значки каст и построек на Province Info не распознаём:** сравниваются наборы чисел (мультимножества). Порядок панели
  на образцах — Slave, Comm1, Swordsman, Spearman, Archer, Spy, Spearman_Hero, но это не проверка соответствия «значок → каста».
- ❓ Казна во всех 9 состояниях = 450 (партия её не тратит); другое значение сверено только в С3 (порт записал 777 — оригинал показал 777).
- ❓ `missions.day` = 0, пока время Realm ни разу не шло; потом = день Realm − 1 (по записям ✅, смысл не разобран).
- ❓ Старт новой партии из `init.dat` (С6): мана племён ИИ 0 → 70000, `scenarioFlag` 1 → 0, `unk40a30` 1 → 0 у 31 провинции —
  записано по факту, кода не смотрели; это старт кампании (этап миссий/Realm), не загрузка.

## `.gamesettings` (Д-20; `save/gamesettings.ts`)
- Раскладка 📖 (Д-20), 78 байт ✅; назван только `value51` (✅ Scroll Speed) и `volume` (📖); прочие поля ❓ (перечень ниже).
- Нет файла — `settings: null`, поле из сохранения не трогаем; какие умолчания у игры без файла — ❓.

## Параметры (`port/src/core/params/`)
- Значение = `strtol`/`strtod` строки из `selap.txt` (секция `cls` + ключ), нет ключа — `default` (.data) — 📖 по `params.tsv`
  этапа 4; все 933 совпали с колонкой `effective` (её считал этап 4, не эталон).
- `strtol` — 32-битный `long` (i386), переполнение — насыщение ❓ (в `selap.txt` переполнений нет).

## Календарь (`port/src/core/calendar.ts`; таблица — [formulas.md](formulas.md))
- Формулы 📖 `time.md` §4; с эталоном сверены переходы дат и печать (выше).
- Операции cTomyTime (сдвиг, разность, сравнение) и единицы `FUN_080b7b00` — 📖.
- «Игровые секунды» `(дата − прошлая)·86400` — u32 с переносом по `FUN_081db7e0` 📖; у `cProvince::vslot57` тип не проверен ❓.
- `EMPTY_WORLD_DATE` 1323/07/04 и `DEFAULT_TIME_SCALE` 6 — мир без сохранения (📖 `FUN_081fb5b0`), в Prophecy не используются.

## ГСЧ (`port/src/core/random.ts`, `x87.ts`)
- Последовательность и `Rnd(a,b)`/`Random(u16)` — 📖 **по дизассемблеру** `libmvos.so.0.9` + нативный x87 (те же инструкции на
  настоящем FPU, `port/scripts/rng-x87.c`). С живой игрой числа не сверялись (ГСЧ не виден на экране и не пишется в `.tsg`).
- Предполагается точность FPU «extended» (PC=11, умолчание Linux) — игра её не меняет ❓ (fldcw ставит только RC перед fistp).
- Состояние ГСЧ в `.tsg` не пишется; после «Load Game»/«Single Player» RandomServer = зерно 0x2a (cApplication.c:4409/4459) 📖.
  Порт держит его в `GameState.rng`; значит, две загрузки одного `.tsg` в оригинале дают одинаковое будущее — не проверено ❓.
- Звуковой поток `DAT_0864826c` — зерно 0x2a при старте программы (cCDPlayer.c:431) 📖; при загрузке не сбрасывается в оригинале ❓,
  порт сбрасывает (на правила не влияет).

## Ход времени и такт (`port/src/core/time.ts`, `step.ts`)
- Таймер Realm в порте — накопленные мкс от шва часов, а не отметка `gettimeofday`; при запирании оригинал запоминает прошедшее
  в целых мс, порт — в мкс (расхождение < 1 мс) ❓.
- `cGameTimer::Unlock()` у незапертого таймера: оригинал печатает ошибку и портит начало отсчёта (`начало = сейчас − начало` →
  следующий кадр Realm даст 10 суток); порт только шлёт `warning` и ничего не меняет ❓ (путь ошибки).
- После загрузки таймер заперт один раз (время стоит ✅ эталон п. 7); каким вызовом оригинал запирает его при старте — ❓.
- Бюджет 21 мс реального времени на проход провинций (`FUN_081faba0`) в порт не переносится (недетерминирован): модуль
  экономики проходит все провинции ❓ (курсоры прохода realm+0x5c4…0x5c6 — дело этапа 7).
- Таймер мыши 33 мс (`SIGALRM`, `time.md` §1) не переносится: в нём нет логики игры 📖.
- Цикл суток идёт, пока `flow = 'playing'`; в оригинале условие — флаг «игра идёт» `*(realm+0x140c)+0x4f4` ❓ (связь с исходом миссий не сверена).
- Кадр провинции: не больше одного за такт, отставание не догоняется (как ограничитель `cProvince::Do`, который только спит);
  первый кадр — сразу после входа ❓. Порядок бой → магия → ИИ боя внутри кадра ❓ (уточнят этапы 8, 9, 11).
- ИИ зовётся за племена 0…7 ≠ игрок без проверки флага `DAT_084c9da6` (что он значит — ❓; в Prophecy ИИ идёт ✅ эталон).
- `FUN_081fa6a0` (после прохода провинций, со случайностью) отдан шву миссий (`afterDays`) ❓.
- Шкала из ползунка ограничена 1…100 (`clampTimeScale`); значения вне диапазона ползунок не даёт, порт их обрезает.
- Сутки за кадр: `(ushort)n > 10` — причуда 16 бит повторена 📖; `мс_на_сутки = 0` — в оригинале деление на 0, в порте 0 суток.
- Команды племени (`build`, `setJob`, `train`, `march`, `diplomacy`, `cast`, `trade`, `demolish`) — **заготовки** полей ❓:
  ядро их не исполняет, уточнят этапы 7–11 (расширение — `CommandMap`, `out/seams.md`).

## Файлы игры от пользователя (`port/src/platform/zip.ts`, `upload.ts`, `store.ts`, `idb.ts`, `open.ts`; `lab/boot.ts`)
Здесь не правила игры, а решения порта; с эталоном сверять нечего.
- **Манифест сборки «принеси свои»** (`game-manifest.json`, 7193 строки, 820 КБ, gzip 300 КБ) — только файлы `data/`
  из `manifest-install.sha256` этапа 0: порт читает лишь `data/` (исполняемые, `Setup.exe`, `ReadME.txt` не нужны).
- **«Обязательные для Prophecy»** (601) = пути `data/` из `prophecy-files.txt` (579) + 22 файла `data/`, найденные этапом 3
  сверх него (`c-files.tsv`: открыт = «чтение», в принятом списке = «нет»; Д-15). Список снят прогонами эталона, а не
  полным прохождением 12 миссий ❓ — миссии могут открывать ещё файлы; когда станет известно — пополнить источник списка.
  Все 601 есть в манифесте установки (тест).
- **Регистр имён** не учитывается при сопоставлении с манифестом (копии под Windows/FAT); в манифесте нет путей,
  различающихся только регистром (проверяется при разборе). В хранилище и в `GameFiles` — написание манифеста.
- **Корень игры** в папке/архиве — префикс, после отбрасывания которого больше всего путей совпадает с манифестом
  (при равенстве — короче); якорных файлов не требуется. Файлы вне корня и не из манифеста — «лишние», игнорируются.
- **Отличающиеся по sha256** файлы тоже кладутся в хранилище (помечены `bad`) и попадают в `GameFiles`, если пользователь
  нажал «продолжить с неполным набором»: другая версия/патч игры может работать ❓. Без этого согласия неполный набор не открывается.
- Загрузки копятся (вторая дополняет первую); смена манифеста (sha256 его текста) — хранилище очищается.
- При повторном заходе файлы из IndexedDB не пересверяются (сверены при загрузке).
- zip: stored/deflate (`DecompressionStream('deflate-raw')`), zip64, имена — UTF-8 по флагу, иначе CP437; CRC-32 и размер
  сверяются. Шифрование, многотомные архивы, прочие методы (LZMA, deflate64…) — ошибка с объяснением.
- Перетаскивание каталога (`webkitGetAsEntry`) и File System Access (`showDirectoryPicker`) в Playwright не проверены
  (синтетическое перетаскивание даёт только файл; проверено перетаскивание zip); `<input webkitdirectory>` и zip — проверены.

## Каталог состояний и лаборатория (`port/src/lab/`, `port/states/built/`)
- **Собранные кодом состояния** (`port/states/built/index.ts`) — правки именованных полей `init.dat`, не правила игры;
  что получится дальше — дело модулей экономики/Realm/миссий. Касаются провинций с `owner` = 0 (племя игрока ✅ в `.tsg`;
  в `init.dat` поле `playerTribe` = 7 ❓ — лаборатория показывает племя 0, адрес `tribe=`).
  - `stores-full`: у построек с `capacity` > 0 сумма `stock` доведена до `capacity`, разница — кукурузой (`stock[0]`) ❓ выбор ресурса.
  - `stores-empty`: `stock` всех построек = 0 (груз людей не тронут). `treasury-0`: `tribes[0].jewel` = 0. `mana-300`: `tribes[0].mana` = 300 (как `mannaking 300` ✅).
  - `year-edge`: `realm.day` = 1419/19/05 ✅ (календарь); `missions.day` сдвинут на ту же разницу ❓; прочие даты
    (сообщения, `modification` отношений, `lastEmulateDay`/`lastEatDay` провинций) не тронуты ❓ — модули, которые их читают, увидят «скачок».
  - `no-people`: пусты `men` всех племён; у построек `workers`, `menInside`, `assignedMen` обнулены. Отряды Realm и
    прочие ссылки на номера людей не тронуты ❓.
- **Сохранения эталона в каталоге**: вариант по умолчанию — `X` (сохранение самой игры в этот момент); `Y`/`Z`/`W` — через
  `state=<имя>@Y`. Если в описании есть `gamesettings`, он передаётся в `loadGame` как настройки.
- **Лаборатория не читает настенных часов**: каждый шаг — `runner.stepBy(dt)` с фиксированным `dt` (по умолчанию 83 333 мкс),
  «пуск» — `speed` таких шагов раз в `dt/1000` мс настоящего времени. Аспект `clock` набора модулей лабораторией не используется
  (его берёт только `runner.tick()` для страницы игры).
- **Старт времени**: после `loadGame` время Realm заперто ✅; лаборатория по умолчанию (`game=run`) шлёт `resume` в первом такте,
  иначе на заглушках дата бы не менялась. Первый такт таймер не копит (заперт до команды) — сутки при 1000 мс/сутки на 14-м такте.
- **Вид `table`** — числа как на Province Info (`query.ts`: «Stored», склады, живые люди, готовые постройки); рядом — сырые суммы
  с подписью «сырое» (Σ stock построек без груза, груз людей, Σ capacity всех построек) и призраки/строящиеся отдельно. Вид — отладочный, не экран игры.
- **Сохранение человека** (`human/<файл>`) живёт в `sessionStorage` вкладки (base64): закрыли вкладку — пропало. Каталог
  `work/0-oracle/human/` (если появится) пока не подключён.

## Проверки: сторож чисел и покрытие
- **Сторож чисел баланса** (`port/tests/balance-constants.test.ts`, критерий 2): в модулях слоя sim (`core`, `states` и
  будущие модули аспектов) каждое число, кроме 0 и 1 и индекса `a[2]`, требует на своей строке пометку `число: <почему не баланс>`.
  Не проверяются, с причиной: `*.gen.ts` (таблица параметров — сам модуль параметров) и `src/core/save/` (кодек формата:
  числа — размеры, смещения, пределы раскладки). Слои platform, lab (app) — не симуляция, сторож их не смотрит. Что сторож
  ловит подложенный литерал — тест «механика» в том же файле.
- **Покрытие** (`port/vitest.config.ts`): порог 90 % строк на каждый модуль — `src/core`, `states`, `src/platform`, `src/lab`.
  Исключены — только браузер (DOM, IndexedDB, выбор файлов): `src/platform/idb.ts`, `src/platform/pick.ts`, `src/lab/main.ts`,
  `src/lab/boot.ts`; их проходит Playwright (`npm run e2e`: лаборатория, обе сборки, загрузка папки и zip).

## Как снимались числа эталона
- OCR (`stages/5-core/src/ocr.ts`): только точное совпадение глифов шрифтов игры; читает цифры и `/`; у поля имени в окне
  сохранения первая «1» не находится (рамка поля задевает глиф) — это поле не используем.
- Дата на кадре Realm **до** сохранения однажды отстала на сутки (s5-play-a4) — поэтому дата и казна берутся с кадра
  **после** сохранения (`*-saved.png`).

## ❓ в коде
Каждая строка `port/src/**/*.ts`, `port/states/**/*.ts` с ❓ (это поля и решения без источника; объяснение — сам комментарий
и разделы выше) — из модулей этапа 5 (ядро, платформа, лаборатория, состояния, корневые файлы `src/`). ❓ модулей других
этапов (`src/modules.ts`, поле `stage`) — в `out/assumptions.md` своего этапа (вид, ввод, приложение — `stages/6-shell`).
Блок пересоздаёт `npm run gen:assumptions`; отстал от кода — падает `npm run check`.

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/core/fog.ts` — `// «3·обзор от своих» ❓. Теперь вид и миссии считают одним кодом; что откуда — шапка view/province/fog.ts (разбор этапов 6, 33).`
- `port/src/core/fog.ts` — `/** Круги Nature1 — после людей ❓ порядок. */`
- `port/src/core/fog.ts` — `*  трогаются); иначе — снятие старого и постановка нового (FUN_08075620 ±1). Порядок клеток внутри списка — обход таблицы ❓. */`
- `port/src/core/fog.ts` — `* Пропущен кадр или сменились постройки/сетка/игрок — заново (liveFogNew). ❓ Порядок внутри кадра — люди, затем круги Nature1;`
- `port/src/core/fog.ts` — `*  (её держит экономика); совпадает с маской +0x5c, если в прямоугольник не заходит след соседней постройки ❓ (как`
- `port/src/core/man.ts` — `*  каст vslot3 пустой (cMan::vslot3 0x80adce0) 📖, этап 48 (замечание 25). Длину анимации (FUN_0809bef0) не трогает ❓. */`
- `port/src/core/query.ts` — `/** Ресурсы по индексу (structs.md, cBuilding+0x1a) 📖; 4, 5 = золото, нефрит ❓ (assumptions.md). */`
- `port/src/core/ruin.ts` — `*  слот постройки освобождает вызывающий; предметы не падают ❓. Остаётся в`
- `port/src/core/save/codec.ts` — `/** cCollection<T>::Load мира (0x82db440 и др.): u32 count, u32 ❓, count × зарегистрированный объект. */`
- `port/src/core/save/gamesettings.ts` — `mouse: number;        // u8 ❓ настройка мыши`
- `port/src/core/save/gamesettings.ts` — `slots: number[];      // 17 × u32 ❓ (DAT_0859b984) — в эталоне все 0xffffffff, кроме первого`
- `port/src/core/save/gamesettings.ts` — `unkLast: number;      // u8 ❓`
- `port/src/core/save/types.ts` — `// Пометки: ✅ эталон, 📖 код, ❓ предположение. Поле unk* — структурно разобрано, смысла нет; переносится как есть.`
- `port/src/core/save/types.ts` — `playerTribe: number;         // u8 +0x2d 📖 племя игрока (в .tsg 0 ✅; в init.dat 7 ❓ — значение редактора)`
- `port/src/core/save/types.ts` — `scenarioFlag: number;        // u8 iScenario+0xc ❓ «игра уже инициализирована»`
- `port/src/core/save/types.ts` — `unkRect: number[];           // 4 × u32 (FUN_080b7ed0) ❓`
- `port/src/core/save/types.ts` — `unkFlag: number;             // u8 → cGameInfo+0x2e+i ❓`
- `port/src/core/save/types.ts` — `day: number;                 // u32 cTomyTime 📖 (номер дня; в .tsg = день Realm − 1 ✅ по образцам ❓ смысл)`
- `port/src/core/save/types.ts` — `tail?: number;               // u16 только S4, S6 ❓`
- `port/src/core/save/types.ts` — `export interface MissionTimer { day: number; flags: number[] /* 3 × u8 ❓ */; extra: number[] /* Spain +4, S5_0 +1, S7_0 +2 байт ❓ */ }`
- `port/src/core/save/types.ts` — `export interface Mission { day: number; flags: number[] /* 5 × u8 ❓ */; extra: number[] /* WallChecker +1 ❓ */ }`
- `port/src/core/save/types.ts` — `unk5c0: number;              // u32 ❓ (счётчик осад, structs.md cProvince+0x40a31)`
- `port/src/core/save/types.ts` — `unk5c4: number[];            // 3 × u8 ❓`
- `port/src/core/save/types.ts` — `unk838: number;              // u32 ❓`
- `port/src/core/save/types.ts` — `/** cCollection<T>: u32 count, u32 ❓ (шаг роста), count × объект. */`
- `port/src/core/save/types.ts` — `globalTable: number[];       // 58 байт → глобальная таблица 0x865a760 ❓ (общая для провинций)`
- `port/src/core/save/types.ts` — `storageLimit: number[];      // 7 × u32 +0x40f4c ❓ «Storage Limit» по ресурсам`
- `port/src/core/save/types.ts` — `unk40a30: number;            // u8 ❓`
- `port/src/core/save/types.ts` — `underAttack: number;         // u8 +0x40a31 ❓`
- `port/src/core/save/types.ts` — `voidPosReason: number;       // u8 → +0xfc ❓ (int в объекте: 0 родился, 1 из Realm, 2 из здания, 3 нет)`
- `port/src/core/save/types.ts` — `unk100: number;              // u16 +0x100 ❓ хэндл`
- `port/src/core/save/types.ts` — `patrol: number[];            // u8 +0x189, u8, 16 байт (+0x18b, +0x194) 📖 патруль между двумя точками ❓ раскладка`
- `port/src/core/save/types.ts` — `unk87: number;               // u8 ❓`
- `port/src/core/save/types.ts` — `unk1a0: number;              // u32 ❓`
- `port/src/core/save/types.ts` — `casteField: number;          // u8 +0xb3 📖 каста в объекте (= caste ❓)`
- `port/src/core/save/types.ts` — `unkB1: number;               // u8 ❓ (обзор текущий?)`
- `port/src/core/save/types.ts` — `unkDa: number;               // u16 ❓`
- `port/src/core/save/types.ts` — `unkDc: number;               // u16 ❓`
- `port/src/core/save/types.ts` — `unkF8: number; unkFa: number; unk1bc: number; unk1bd: number; // ❓`
- `port/src/core/save/types.ts` — `unk1be: number[];            // 8 × u32 ❓`
- `port/src/core/save/types.ts` — `unk28: number;               // u32 ❓`
- `port/src/core/save/types.ts` — `unk1fe: number[];            // 8 байт ❓`
- `port/src/core/save/types.ts` — `grids: ManGrids | null;      // FUN_081903c0 по флагу ❓ локальная карта`
- `port/src/core/save/types.ts` — `heroId?: number;             // cHero u8 +0x27c 📖 (у Comm1 — каста подчинённых ❓)`
- `port/src/core/save/types.ts` — `unkC: number;                // u32 ❓`
- `port/src/core/save/types.ts` — `unk19: number;               // u8 ❓`
- `port/src/core/save/types.ts` — `unkB9: number;               // u8 ❓`
- `port/src/core/save/types.ts` — `progress?: number;           // cProdBuilding u32 +0x185 📖; у шахт +0x18c ❓`
- `port/src/core/save/types.ts` — `pyramid?: { unk230: number; victimsLeft: number[]; manaPerVictim: number[]; tail: number[] }; // ❓ порядок пар`
- `port/src/core/save/types.ts` — `unkA4: number[];             // 0x1c байт ❓`
- `port/src/core/save/types.ts` — `province: number;            // u32: 0 или номер провинции + 1 ❓`
- `port/src/core/save/types.ts` — `id: number;                  // u32 ❓ id отряда`
- `port/src/core/save/types.ts` — `fields: number[];            // 14 полей ❓ (размеры — UNIT_FIELDS)`
- `port/src/core/save/types.ts` — `unk28: number[]; unk2e: number[]; // 6 + 6 байт ❓`
- `port/src/core/save/types.ts` — `tail: number[];              // u32, u32, u8, u8, u8 ❓`
- `port/src/core/save/types.ts` — `units: Coll<{ unit: number; point: number[] }>; // cRoadUnitItem: u32 id отряда, 2 × u32 ❓`
- `port/src/core/save/types.ts` — `fields: number[];            // 5 × u32 ❓`
- `port/src/core/save/types.ts` — `province: number;            // u32 ❓`
- `port/src/core/save/types.ts` — `fields: number[];            // 2 × u32 ❓`
- `port/src/core/save/types.ts` — `provListTribe: number;       // u8 → +0x4c ❓`
- `port/src/core/save/types.ts` — `/** cAIProvince (0x80537b0, 22 байта в потоке). Имена ❓ — по порядку полей объекта (structs.md). */`
- `port/src/core/seams.ts` — `*  неё), этап 51: живой туман (core/fog.ts fogSync). Нет — по флагам карты (maskFromFlags ❓). */`
- `port/src/core/seams.ts` — `/** Текущий обзор (Man_UpdateVision, cMan +0x84 ❓ имя) — база дальности cSpell::GetRange = 3·обзор − 3. */`
- `port/src/core/seams.ts` — `*  (производство за игровые секунды), EatHealBirth (FUN_081db7e0), третий проход ❓. */`
- `port/src/core/seams.ts` — `*  удаляются — деструкторы заклинаний), до экономики выхода ❓ порядок. Нет — ничего. Этап 9. */`
- `port/src/core/seams.ts` — `/** После прохода провинций — FUN_081fa6a0 (❓ события сценария со случайностью). */`
- `port/src/core/state.ts` — `/** Настройки игрока; null — файла нет (игра берёт свои умолчания ❓). */`
- `port/src/core/state.ts` — `/** Партия идёт или кончилась (флаг «игра идёт» *(realm+0x140c)+0x4f4 и исход миссий ❓). */`
- `port/src/core/state.ts` — `*  где именно ставится запирание при старте — ❓), экран Realm. */`
- `port/src/core/step.ts` — `//        ai.provinceFrame — из кадра боя на шаге 14 (SimContext.provinceAi, этап 17; ❓ в порте раньше миссий).`
- `port/src/core/step.ts` — `// осаде не отклоняется: время и так заперто осадой (кнопка в этот миг показана нажатой — оболочка шлёт 'resume') ❓.`
- `port/src/core/step.ts` — `mods.magic.provinceLeave?.(s, p, ctx); // ChangeToRealMode жрецов и удаление ufoList: деструкторы заклинаний (этап 9) ❓ порядок`
- `port/src/core/step.ts` — `*  игрока — в списках провинции или в точках входа (подчинённые — только при живом командире ❓ упрощено: все живые).`
- `port/src/core/step.ts` — `// боя, т. е. раньше миссий ❓ (этап 17: миссии в кадре видят ИИ того же кадра; ГСЧ миссий кадра не тратят)`
- `port/states/built/ai-tactics.ts` — `const PCT = 100; // число: качество 100 %, если у племени нет записи ❓`
- `port/states/built/ai-tactics.ts` — `*  cMan::cMan (manExtraOf), характеристики — Man_RecalcStats новичка с качеством племени ❓ (сытость, направление — раба). */`
- `port/states/built/ally-annex.ts` — `// правки полей — ❓ показ; передачи и войну делают правила порта (EmpireAI_CalculateDiplomacy 0x8052ae0).`
- `port/states/built/ally-annex.ts` — `description: 'Iztahuacan — союзник почти 10 лет, воюет с Teotitlan через дорогу 14–9 (правки ❓ показ). Каждые 7 суток игроку уходит ' +`
- `port/states/built/ally-vision.ts` — `description: 'ai-war, отношения 0 ↔ 2 = 5 (союз), 1 ↔ 2 = 1 (правки ❓ показ), карта перерисована: провинции Yaxuna и их соседи открыты ✅ ' +`
- `port/states/built/ally-vision.ts` — `description: 'ai-war, война 0 ↔ 2 (письма не будет), союз 0 ↔ 1 (правки ❓ показ): Diplomacy → Axocopan → Break Alliance — ' +`
- `port/states/built/ally-vision.ts` — `description: 'ai-war, война 0 ↔ 2; 31 — у игрока, без людей девятые сутки (правки ❓ показ): на следующих сутках она уйдёт нейтралам ' +`
- `port/states/built/ally-vision.ts` — `description: 'realm-march, отряд идёт дальше, входить в чужую 22 (unitEnter), и уже на её половине дороги; 31 снова у Axocopan (правка ❓ показ): 22 открыта, пока отряд в ней 📖 (FUN_0812c1a0).',`
- `port/states/built/ally-vision.ts` — `description: 'vision-unit, отряд снят без сброса карты (правка ❓ показ; в игре — вошёл в провинцию): 22 ещё открыта ✅ (набор far).',`
- `port/states/built/anim.ts` — `*  характеристики — как у консольного человека этой касты (Man_RecalcStats, новичок) ❓. */`
- `port/states/built/anim.ts` — `recalcStats(m, s.save.game.tribes[PLAYER]?.unkRect ?? [100, 100, 100, 100], env!.params); // число: качество 100 %, если записи нет ❓`
- `port/states/built/anim.ts` — `'(полупрозрачно) 📖; рядом mocsar (ключ). С эталоном не сверено ❓ (в сценах w25/h25/k25 роя в окне не было).',`
- `port/states/built/anim.ts` — `'(5464, 1877) — Alfa и ключ вместе 📖. С эталоном не сверено ❓.',`
- `port/states/built/anim.ts` — `'разные спрайты data/mapanim (ключ и Alfa) 📖. С эталоном не сверено ❓.',`
- `port/states/built/anim.ts` — `'внутри (их нет). Племя построек провинции — как в новой партии (палитра слоя по племени) ❓.',`
- `port/states/built/anim.ts` — `'кадров) в точке клетки цели (cBullet::vslot2 📖). С эталоном кадром не сверено ❓.',`
- `port/states/built/anim.ts` — `'по живой цели — musketboom.spn (9 кадров) 📖. С эталоном не сверено ❓.',`
- `port/states/built/anim.ts` — `'сверено ❓.',`
- `port/states/built/feedback-34b.ts` — `'мест выхода (сборка без карты ❓). Смотреть: view=play&cmd=enterProvince:province=25 — у дворца; на странице игры — ' +`
- `port/states/built/feedback-84.ts` — `'(cVOManPanel::vslot2 0x80c18a0: блок +0x70 показывается при любом числе выделенных; кадра с группой нет ❓). ' + look('at=112,184'),`
- `port/states/built/feedback-84.ts` — `'Рамка — тем же кодом по окну широкого кадра, блок — в панели у правого края (веб-режим, сверять не с чем ❓ — out/differences.md). ' + look('fw=1280&at=1011,290'),`
- `port/states/built/feedback-85.ts` — `recalcStats(m, s.save.game.tribes[m.tribe]?.unkRect ?? [100, 100, 100, 100], p); // число: качество 100 %, если записи нет ❓`
- `port/states/built/index.ts` — `// и комментарии src/core/save/types.ts; пометки ✅ эталон / 📖 код / ❓ предположение). Каждое состояние проходит`
- `port/states/built/index.ts` — `/** Племя игрока в Prophecy: 0 (✅ .tsg эталона: playerTribe = 0; в init.dat поле = 7 ❓ — значение редактора). */`
- `port/states/built/index.ts` — `'(iMissionHandler, 📖 = день Realm − 1 по образцам ❓) сдвинута на столько же. Прочие даты (события, отношения) не тронуты ❓.',`
- `port/states/built/index.ts` — `'(workers, menInside 📖) и назначенные (assignedMen 📖). Другие ссылки на людей (отряды Realm, manByIndex) не тронуты ❓.',`
- `port/states/built/index.ts` — `'Realm перекрашена (цвет — таблица племён DAT_085a1fc0); одна провинция игрока — его (иначе GAME OVER). Люди и постройки не тронуты ❓ (только для вида).',`
- `port/states/built/index.ts` — `'(FUN_081d6140, состояние FUN_081d6300 = 2) 📖. Боя нет — только флаг ❓.',`
- `port/states/built/index.ts` — `'из сохранения эталона s4-console ❓ с племенем 0 (поле 4) и точкой (поля 10, 11) у города провинции игрока. ' +`
- `port/states/built/index.ts` — `'Людей в нём нет ❓ — только значок на карте.',`
- `port/states/built/magic.ts` — `const QUALITY_100 = [100, 100, 100, 100]; // число: качество 100 %, если у племени нет записи ❓ (как states/built/combat.ts)`
- `port/states/built/magic.ts` — `*  (сфера, обзор, сопротивление — CASTE_PROPS), характеристики — Man_RecalcStats новичка ❓ (как states/built/combat.ts). */`
- `port/states/built/missions.ts` — `'колец Ring (флаг 2; Man.building = номер здания ❓ подмостки). Вход → первый Check: кольца соединяются (cMI_RingTogether), успех.',`
- `port/states/built/power-letter.ts` — `// дипломатия, мир дольше 4 лет. Правки полей — ❓ показ; само письмо делают правила порта (ИИ и Realm).`
- `port/states/built/power-letter.ts` — `description: 'letter-war, отношения 0 ↔ 2 = 5 (союз; правка ❓ показ): текст allied ✅ (набор allied) — разрыва союза отдельным письмом нет 📖.',`
- `port/states/built/power-letter.ts` — `description: 'letter-war, отношения 0 ↔ 2 = 4 (правка ❓ показ: в Prophecy такого отношения не получить 📖): текст friendly ✅ (набор friendly).',`
- `port/states/built/power-letter.ts` — `description: 'letter-war, отношения 0 ↔ 2 = 2 (правка ❓ показ: в Prophecy такого отношения не получить 📖): текст hostile ✅ (набор hostile).',`
- `port/states/built/power-letter.ts` — `description: 'letter-war; нейтральные провинции — игроку, Iztahuacan и Teotitlan знакомы, их шаг ИИ — дипломатия (правки ❓ показ): ' +`
- `port/states/built/realm-panels.ts` — `const fields = [PROV_25 + 1, 0, 0, 0, TRIBE, 1, 4, 0, 78, 0, c[0] + UNIT_DX, c[1], 1, 0]; // число: поля отряда oracle/s3-built (UNIT_FIELDS ❓), сдвиг от города`
- `port/states/built/tails-74.ts` — `'Клетки и жрецы — свои (подмостки) ❓. Смотреть: view=play, cmd=enterProvince:province=25.',`
- `port/states/built/tails3.ts` — `'поля, не командами ❓.',`
<!-- ❓ в коде: конец -->
