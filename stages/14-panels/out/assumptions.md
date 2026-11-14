# Этап 14 — допущения: всё с ❓ и всё, что не сверено с эталоном

Пометки: ✅ сверено с эталоном / 📖 только по коду / ❓ предположение. Кадры и остатки — [scenarios.md](scenarios.md);
перечень панелей, команд и мест — [panels.md](panels.md). В конце — строки кода с ❓ (генерируется `npm run gen:assumptions`;
отстал от кода — падает `tests/assumptions.test.ts` в `npm run check`).

## Главное
- **Панели не исполняют действий.** Кнопка шлёт команду-заготовку ядра (28 команд, [panels.md](panels.md) §3); имена и поля
  ❓ — уточнят исполнители (этапы 7–10). Без исполнителя — `unhandled`, партия не меняется ✅ тестами.
- **Числа правил не считаются**: 14 групп мест расчётных чисел ([panels.md](panels.md) §4) пусты; на кадрах эталона под
  ними маски ровно на поле числа. Province Info показывает состояние как есть — догон провинции при открытии (Emulate,
  EatHealBirth, UpdateBirthRate, Governor_Run) — команда `openProvinceInfo` этапу 7.
- **Сверено кадрами** 100 % вне масок: все панели и окна, кроме перечисленных ниже как «не сверено»; объяснённые остатки —
  стройка 155 / 158 пикс. (люди выходят из постройки в первую секунду — правила этапов 7–8) и пробы группы 3 / 15 пикс.
  (знаменатель полосы HP ❓).
- **Не сверено с эталоном (только по коду 📖)**: Tharm1/Tharm2 торговли (нужен свой отряд с ламами — в сохранениях каталога
  его нет), подпанель пирамиды и особые постройки Scroll/Monsta/Tent/Oracle/Ring/Vampire (консолью не ставятся на открытом
  месте), указатели spellcast и patrol, панель верховного жреца (кнопки 5–6), груз ламы ≠ 0, нажатый строй ≠ 0, Settings
  закрытие клавишами, кнопки действий Diplomacy при союзе/договоре (в сохранениях — только нейтралитет и война), окно
  выхода с серой Emulate.
- **Одно состояние вместо двух** (критерий 10): указатели no / attack / lens (`cursors-new`; спрайт и точка привязки от
  состояния не зависят 📖), выход из главного меню (меню одно).
- **Модальность**: пока окно открыто, ввод получает только оно ❓ (в оригинале Settings и Storage не модальны).
- **Настройки** пишет приложение, а не команда ядра (настройки — не правила игры, Д-20) ❓ решение.

## Не сделано
Сверено с кодом на день куска Г (`port/src/view/panels`, `port/src/app/panels`).

| Что | Где в оригинале | Почему | Кому / критерий |
|---|---|---|---|
| Подпанели cVOBldScroll, cVOBldMonsta, cVOBldMen (Tent), cVOBldSacrifice — у особых построек рисуются только кнопки базы cVOBldSuper (`bld-other.ts`: `default: return []`) | FUN_080f9120 | нет сохранения с такими постройками (консоль ставит их только на травяной равнине), кода вида не разбирали | предложенный этап: кадры + подпанели (критерии 7, 10) |
| Подпанель пирамиды: кнопки Ceremony/Sacrifice, cVOAdjustableNumber, число рабов — поля `todo:`; кадров нет | cVOBldPyramid 0x80efe60 | то же | то же |
| Панель людей постройки cVOBldMen (кнопки emp / 0xea — ui `bld-men`, ничего не открывают) | FUN_080f6200 | не разобрана | то же |
| Caravan Command Panel (cUnitCMDReq: щелчок по провинции при выделенном отряде), список отрядов в точке (cUnitReq), выделение нескольких отрядов (Shift) | FUN_081ab710 | нужен свой отряд с ламами в эталоне; Tharm2 в порте открывается только адресом лаборатории / тестом | предложенный этап: торговля (кадры Tharm1/2, критерии 8, 10) + этап 10 |
| Кадры Tharm1 / Tharm2 и числа c2NumberVO (TradeTharm1Sum1/2, TradeTharm2Sum1 — не рисуются) | FUN_080b8150, FUN_081d4510 | то же | то же |
| Ответ ИИ на предложение Diplomacy (accept/reject, окно cDipTextBox) | cEmpireAI::AcceptPeace / AcceptAlliance | нужен результат исполнителя (событие) | этапы 10–11 |
| Ввод ползунков окна работ наместника (cJobHandler::SetJobKeepSum) и замок работы (+0x11) — только рисуются | cVOLittleSlider, FUN_080b9020 | вид замка не разобран; команда (`setJob`?) — у этапа 7 | этап 7 |
| Окно подтверждения «понизить» (BLDTEXT_DemoteConfirm) — `menOrder demote` шлётся сразу | cConfirmVO | не сделано (окно сноса — сделано куском А6, тот же механизм `WindowsState.confirm`) | этап 14 / 7 |
| patrol — режим мыши (mouseState = 1): кнопка шлёт ui `man-patrol`, режима нет | cVOCommandPanel::Notify | режимы мыши провинции — ввод этапа 8 | этап 8 |
| Кнопка Limit в Province Info **провинции** (в Realm — открывает Storage Limit) | provinfo_limit 0x801 | окно Realm в провинции не подключено | этап 14 |
| Settings из провинции (cVOProvince case 0xba) | FUN_08166950 | аргумент «запирать время» не разобран | этап 14 |
| Режим 3 Info Realm (выбран отряд, eUnitCMD); сообщение «No information available on this province» (полоса сообщений) | FUN_081a9500 | отряды Realm — этап 10; полоса сообщений не реализована | этап 10 / 6 |
| Флаг `menSliderGone` (ползунок блока значков при ≤ 3 кастах снимается историей интерфейса) — оболочка его не ставит | FUN_080cd200 | когда ставить — не разобрано ❓ | — |
| Выезд боковой панели (по 0xf пикс. за кадр) — сразу конечное место | FUN_080fd0e0 | — | — |
| Рамка VIEWBOX (mouseState 2…4), анимация cSprABitmap указателей (кадр 0) | cProvince::Paint, cSprABitmap | не разобрано | — |
| Подсказки нижней полосы, подсветка провинции под курсором в Realm | cBigMap FUN_081f9300 | вид этапа 6 (маски кадров) | этап 6 |
| Части hostilesPresent и «Emulate серая» про миссии | MissionList_AnyKeepsBattle | списка миссий провинции (+0x40aa4) в сохранении ядра нет | этап 12 |
| Своего вида лаборатории у окна подтверждения сноса нет (тот же cConfirmVO — вид `win-exit-menu`) | — | — | этап 14 |
| Звук окон (канал 15 при открытии и др.) | FUN_081a30b0 | звук — поздний этап | звук |

## Сверено с эталоном ✅
- Сетка построек 3×7 и страница пирамид — 100 % (6 + 3 состояния).
- Пустая боковая панель = фон fopanel2.raw — 3 состояния, 100 %.
- **Один человек** cVOSelectedMan (имя, kker.raw, портрет фон+значок, 5 полос cVOManValue, повысить/понизить, командная
  панель) — кадры `man` и `side-after`, 3 состояния (разведчик, копейщик…), 100 %. Строки 0x85…0x88 mote.raw под
  прямоугольником cVOManInfo не видны (без отсечения — 608 пикс.).
- **Выделенная постройка (дворец)**: шапка, счётчики cVOLittleManCounter (видимость FUN_080c2ea0, числа: раб — рабы
  внутри, места — `PALACE_ROOM_FOR_PEOPLE` из selap), подпанель cVOBldPalace (Next …, Days left, cVOBldMIB, портрет
  обучаемой касты, радио spy/trader, Governor/Upgrade, dem.raw) — 3 состояния, 100 % вне маски числа дней.
- **Группа**: рамка kker2, блок значков каст cVOManBar (портреты cVOManPic, числа, «−», ползунок), кнопка GROUP (panels-new:
  один лидер — Spearman_Hero), подписи и полосы HP/ST/XP, cVOMotePanel, командная панель — 100 % у трёх состояний
  (s6-year — после А5: за краем блока ещё Spy и герой, два лидера — GROUP нет ✅ пробами a5-s6-year).
- **Кусок А5** (наборы a5-new, a5-s6-year — 100 %): GROUP/UNGROUP группы и одного, панель строя ведущего, заклинания
  жреца (нажата 0 у нового), предметы (mibor, Alfa без флага), погонщик cVOLamaDriverPanel (числа груза — 0 у новых; панель одиночной ламы cVOLamaPanel2 — только по коду 📖: кадра нет, код общий с погонщиком), пустые значки
  хвоста очереди, ползунок при 5 кастах (бегунок слева, без стрелок), окно работ наместника и кнопка наместника в
  Province Info; портрет касты снимает касту; рамка вокруг отряда выделяет только ведущего.
  Выделение для сверки — по кастам и числам с кадра (рамка в живом эталоне выделяет не тот набор, что у порта).
- **Province Info**: фон, заголовок, кнопки, полоса сообщений, список построек и **список людей** (места FUN_0807f4a0, кадры
  people.spn по vtable+0xac), числа cVONumberWindow, **полосы прокрутки** (cVOSlider + cVODragBox по cGD::Box/FrameAlpha,
  высота бегунка FUN_082cf1b0) и **окна** (здоровье, рождаемость — подпись, таблица работ Slaves/Workers/Capacity/Stored/
  Trash, обучение, еда — подпись и строки едоков, склады «Storage capacity» used / total) — 6 кадров, 100 % вне полей чисел
  правил этапа 7.
- **Realm** (кусок Б): Settings (3 состояния + смена значений, `.gamesettings` = эталону байт в байт), Storage Limit и курсор
  режима (3), Info — режим и курсор (3), Diplomacy — нейтралитет и война (2: список, выбор, SureBox, JewelBox, ответ),
  Transportation Panel Tharm0 (2); Diplomacy и Info запирают время и не отпирают.
- **Окна** (кусок В): cVOExit (3), cVOProvExit + cConfirmVO (2 + кнопка), cConfirmVO меню (1), cVOEditRow (24 кадра × 2),
  рамка выделения (2), указатели move (2), no / attack / lens (1).
- **Подпанели построек** (куски А4, А6): 10 классов по 2 состояния, окно сноса (2) — 100 % вне полей чисел правил, кроме
  стройки (остаток 155 / 158 объяснён).

## Только по коду 📖
- Переходы боковой панели, горячие клавиши b / пробел / i, OK Province Info — Enter/Escape/i (кусок А).
- Таблица каст MAN_CLASSES (имя, портрет, боец, ведёт строй, понизить/повысить, кадр people.spn) — из vtable cMan_<Класс>
  генератором; проверены в кадрах только разведчик/копейщик/… трёх состояний.
- Таблица классов построек BLD_CLASSES (подпанель по слотам vtable cBld_<Тип>, ресурс, ключ мест) и .data: места значков
  MIB (DAT_084c9000), мастер по ресурсу (DAT_084c8f62), пределы полос CAP_* (0x84c861d).
- Счётчики шапки у прочих построек: мастер — `assignedMen[MASTER_BY_RESOURCE[ресурс]]` (стройка и не производящие —
  `assignedMen[8]`), перевозчики — назначенные рабы (+0xf0 = assignedMen[25]) минус рабы внутри (в декомпиляте счёт
  потерян — вычитаемое ❓), места — `<ТИП>_ROOM_FOR_PEOPLE` (у типа без ключа — счётчик не рисуется ❓).
- Province Info только по коду (в трёх состояниях нет наместника): кнопка наместника cVOGovernorEnabler (видна при
  Province_HasGovernor, нажата при governorOn), Slaves/Workers из полей работы cJob (+0x14/+0x18) при наместнике,
  обучение из eduQuota и доступность кнопок ± (наместник, governorOn, школа касты; при Bossbld.upgraded), красный шрифт
  складов при «полно», полоса еды по значению (цвета Paint), лама/ягуар в окне еды. Окно работ cVOJobWindow ✅ (А5, бегунки
  0 % и 100 %; промежуточное положение — по формуле FUN_08084180 📖); замок работы (+0x11, Job.flag) — вид не разобран ❓.
- Отказ GROUP по CanLead (LEADS) — только по коду (✅ — отказ по двум лидерам). Предел подчинённых (LAMADRIVER_INFERIORS…) 📖.
- Доп. панели одного (А5) 📖: заклинания верховного жреца (кнопки 5–6), числа груза ламы ≠ 0, второй предмет с флагом / без,
  нажатый переключатель строя ≠ 0 (Man+0x1bc = unk1bc загрузчика), кнопки j/b — сверены только видом (0 у новых людей).
- Команды кнопок (заготовки, поля уточнят этапы 7–8): `setGovernor`, `trashResource`, `train` (± обучения), `menGroup`, `menOrder` (stop 0x14, holdpos 0x16, promote 0x23, demote 0x24 —
  коды трубы команд cProvince), `setEducation`, `buyGovernor`, `upgradePalace`, `assignMen`, `build`, `demolish`,
  `openProvinceInfo`/`closeProvinceInfo`.

## Предположения ❓
### Провинция (куски А–А6)
- **Имена и поля команд** — заготовки; patrol — режим мыши (mouseState = 1), порт только шлёт ui `man-patrol` (не исполняет).
  Понизить в оригинале сначала спрашивает подтверждение (cConfirmVO BLDTEXT_DemoteConfirm) — порт шлёт команду сразу.
- **Расчётные числа** — места без источника (values.ts): `bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent`,
  `bld.finishIn` (Building_FinishInDays — стройка), `bld.need`, `bld.recipe.gold / jade / jewel` (JewelRecipe — ювелирная),
  `bld.storeMonthly.0…5` (Province_RatePerPeriod — склад), `bld.daysLeft` (School_DaysLeft — школы, пирамиды, HWeap, Animal; у эталона «----» — маска кадра), `province.jewels` (казна —
  доступность Governor/Upgrade; без источника кнопки доступны), `info.birthsPerYear` (Province.birthsPerYear
  пересчитывается Province_UpdateBirthRate при открытии), `info.monthly.0…6` (Province_RatePerPeriod), `info.food.people /
  lama / jaguar` (FoodWindow_RecalcBalance) — рисуются пустыми (маски ровно на поле числа). `info.health.*` — если источник
  есть, заменяет процент полосы здоровья; по умолчанию процент из состояния (Σ HP / Σ max) ✅. **Числа Province Info при
  открытии** в оригинале считаются после догона провинции (Emulate, EatHealBirth, UpdateBirthRate, Governor_Run) — порт
  показывает состояние как есть; догон — команда `openProvinceInfo` (этап 7).
- **Мигание полос** человека ниже CRITICAL_*_PERCENT (счётчик анимации DAT_085a3400) — порт рисует исходный цвет.
- **Группа s6-year** (кусок А5): остаток 0 — выделение эталона восстановлено пробами (5 каст; мечники 778/781/1621 — по
  длине полосы HP, единственный подходящий набор). Пробы only-comm / only-sword — остаток 3 / 15 (конец полосы HP, ни один
  набор целых HP не даёт все четыре длины) ❓.
- **Ползунок блока значков при ≤ 3 кастах** (А5): FUN_080cd200 помечает его к снятию, снимается позже — по кадрам: виден сразу
  после входа (men наборов panels-*), не виден после консоли или Province Info (кадры А5). Порт: `PanelUi.menSliderGone`
  (по умолчанию нет); оболочка его не ставит — когда именно ставить, не разобрано ❓.
- **Spell по умолчанию** (А5): Man.spellNo (+0x1b4) не в сохранении; у нового жреца — 0 ✅; после загрузки — 0 ❓.
- **Команды А5** (заготовки, имена ❓): `leaveSquad` (UNGROUP одного, труба 0x2c), `formation` (строй 0x2f, поворот 0x31/0x32),
  `cast` (выбор заклинания, труба 0x20 — команда ядра), `dropItem` (бросить предмет — в оригинале без трубы, FUN_080a83b0).
  Ползунок окна работ (cJobHandler::SetJobKeepSum) и замок работы — ввод не сделан (рисуется только) ❓.
- **Портрет касты** (А5): обычный щелчок снимает касту ✅; «оставить только касту» (параметр сообщения ≠ 1 — какой кнопкой
  мыши, не разобрано) — у порта нет ❓.
- **Синий средней строки полосы здоровья** (d0 0f ??) — по кадру (8…15 дают тот же пиксель).
- **Полоса еды** у эталона на 1 пикс. левее x + 2 (cGD::Frame не разобран) — поле маски расширено на 1 пикс. влево.
- **Предупреждение работы** (красные Slaves/Workers, cJob +0x1c) — не в сохранении, порт рисует чёрным.
- **Выделение кастой из блока значков** (портрет — оставить касту, «−» — убрать) меняет выделение оболочки сразу; в
  оригинале — сообщение 0x10 трубы провинции (исполняется в такте).
- **Подпанели классов постройки** (кусок А4, `province/bld-*.ts`): выбор — FUN_080f9120 по слотам vtable 📖; кнопки
  базы — по vslot6 каждой подпанели 📖 (tkhg — «внутри кто-то есть»: непустые слоты +0x94 = длина `workers` сохранения ❓
  пустых слотов в потоке нет; dem — не шахта, не особая +0xc8, нет чужих hostilesPresent). **dem** — окно cConfirmVO
  «BLDTEXT_DemConfirm» по центру (cVOBldPanel::Notify 0xc3; ✅ кадры dem-922 на 2 состояниях), Yes — команда `demolish`
  (в оригинале FUN_080fa880 + vtable+0xf8 + FUN_080f9120 — исполнит этап 7), No/Escape — закрыть; **tkhg** —
  команда-заготовка `leaveBuilding` (имя ❓; в оригинале труба 8 + 0x1b по каждому человеку, затем 3/0xf); **emp** (пирамида)
  и 0xea открывают панель людей cVOBldMen — не сделана ❓ (ui `bld-men`).
- **Кадры А4/А6** ([scenarios.md](scenarios.md)): у казармы Barracka1 радио-кнопка обучаемой касты не нажата — FUN_080f9120
  жмёт кнопку из списка School3 (+0x3d54), а не своего (+0x3dd4) 📖✅; у стройки рабов внутри у эталона 4, у порта 8 —
  остаток 155/158 записан: число MIB — снимок +0x94 при выделении, эталон через 1/16/46 с после входа показывает 4 ✅,
  список меняют люди в первую секунду кадров провинции (правила 7–8; порт показывает файл сохранения); точка щелчка
  лодочной снята с кадра (ближний вид у края карты у эталона и порта разный ❓ — камера этапа 6); Pyramid, Scroll, Monsta,
  Tent, Oracle/Ring/Vampire без кадров.
- **Касты MIB** — +0xba из .data конструктора типа (`BLD_CLASSES.castes`; у Store/Hosp/особых не задано — «*»), стройка
  [строитель, —, раб], школы/казармы [—, —, раб], дворец — как раньше. «Всегда парой» (+0x71) у раба — FUN_081b7870:
  стройка, cProdBuilding/cMineBuilding (ресурс < 7), ювелирная 📖.
- **Стройка**: строки ресурсов — только если цена selap (`BLD_CLASSES.cost`, ключи из конструкторов типа) ≠ 0; число —
  needLeft (не больше цены); полоса cVOBldConstrLine: первые две картинки — копия, третья — AMask (конструктор частично
  выброшен декомпилятором ❓); линия доли — цвет 0xff → (ff, 00, 00) ❓ (кадра со стройкой, где доля ≠ 0, см. scenarios.md).
- **Ювелирная**: картинка рецепта hweap/w1…w4 выбирается по числам JewelRecipe (правило) — без источника не рисуется
  (маска); запас золота/нефрита провинции — `provinceStock` ядра (cProvince vslot68 resTotal) 📖.
- **Склад**: Σ запаса — по 7 ресурсам постройки (+0x1a…+0x32), «%d/%d» с местами +0xae (у стройки — Σ цены ❓, склад-стройка
  показывает cVOBldConstr, поэтому не встречается).
- **Hosp / Weap / HWeap / Animal** (кусок А6, из состояния по vslot2, ✅ кадры 100 % без масок `todo:`): полосы здоровья —
  Σ HP / Σ max HP (cur[0] / max[0]) живых людей племени игрока (HP > 0, действие ≠ 2 и ≠ 10) по кастам войска
  (FUN_080e3ab0 +0x348, 14 байт) и жителей (+0x358, 8 байт); циклы идут по 16 и 9 байт — байты +0x356, +0x357, +0x360
  конструктор не пишет ❓ (считаем, что ни с кем не совпадают; если там 0 — жрец касты 0 считался бы трижды); у Hosp
  SetValue раньше SetMax (значение прижимается к прошлому максимуму — порт берёт установившееся min(cur, max)); воины Weap
  — мечники/копейщики/лучники только подчинённые и одиночки (лидеры — нет), герои — все; HWeap — поля cArmouryBuilding
  (`armoury[0]` slavesUsed, `[1]` woodUsed) и рецепт из параметров (H_ARMOURER_WoodToCatapult / _SLAVE_IN_CATAPULT), число
  (0x6e, 0x164) — vslot62 «может работать» (0/1); Animal — число лам (каста 0x1c) внутри и у логова ягуаров (так в коде),
  рисуется под MIB (на кадрах не видно).
- **Сделаны частично** (поля `todo:…` — маски сверки): Pyramid — кнопки Ceremony/Sacrifice (доступность —
  Pyramid_CanCeremony и флаги племени), cVOAdjustableNumber. **Не сделаны**: cVOBldScroll, cVOBldMonsta, cVOBldMen (Tent),
  cVOBldSacrifice (панель жертвы пирамиды) — у особых построек рисуются только кнопки базы cVOBldSuper.
- **Выезд боковой панели** не рисуется; **Province Info открыт** — клавиши провинции молчат; **постановка постройки** —
  только в ближнем виде; щелчок по постройке — по непрозрачному пикселю (кусок А).

- ❓ **Точка щелчка лодочной (`CLICK_FIX`, `port/tests/lib/bld-sets.ts`)**: у постройки у верхнего края карты ближний вид эталона после подхода другой, чем у порта (прижатие камеры к краю карты — вид этапа 6); точка щелчка снята с кадра эталона, а не посчитана портом. Сама подпанель сверена 100 % (`scenarios.md` §2).

### Realm (кусок Б)
- ❓ **Поля отряда Realm (`UNIT_FIELDS`, `port/states/built/realm-panels.ts`)**: состояние `built/realm-caravan` собирает свой отряд, копируя 14 полей отряда из `oracle/s3-built`; смысл части полей не разобран (модель ядра, этап 5 — генератор относит эту строку в `stages/5-core/out/assumptions.md`). В эталоне такое состояние не проверено: окно торговли сверено на отряде эталона, сделанном своим через консоль `tribe 5`.
#### Общее
- ❓ **Модальность.** Пока открыто окно Realm, ввод получает только верхнее окно; кнопки, клавиши, правый клик Realm молчат.
  В оригинале Diplomacy и диалоги модальны (+0x6e = 1 📖), а Settings и Storage — нет (кнопки Realm, вероятно, работают). Не снято.
- ❓ Подсветка кнопки в фокусе у **нажатой** кнопки — тоже Add (8, 8, 8) (по коду libmvos не разобрано); у отпущенной ✅.
- Подсказки нижней полосы (строка состояния: «Game Settings (O)», имя провинции под курсором) — не реализованы видом этапа 6;
  кадры сверяются без нижней полосы (24 пикс.).
- Подсветка провинции под курсором (cBigMap, FUN_081f9300 → prov+0x40aac) — вид Realm этапа 6 её не рисует; на кадрах режимов
  Info/Storage — маска 69×42 вокруг города под курсором (мигает: в части кадров её нет).
- 📖 Команды-заготовки (`setStoreLimit`, `diplomacyOffer`, поля `diplomacy.action`) — имена и поля ❓, уточнят этапы 7, 10, 11.

#### Settings
- ❓ Настройки пишет **приложение**, не команда ядра: это не правила игры (Д-20); `GameState.settings` сразу (громкости, флажки,
  скорости сообщений — как Notify 0x816a990), по OK — ещё `save.game.settings51` и файл `.gamesettings` в хранилище
  (FUN_0817b230); при загрузке слота и новой партии файл читается (FUN_0817b410). В оригинале файл пишется в домашний каталог.
  Предложение ядру (этап 5): команда `setSettings` в CoreCommands, если понадобится воспроизводимость в записи такта.
- ❓ Без `.gamesettings` окно показывает: громкости 0 (звуковой карты нет — как эталон, «FX: 0 Ambient: 0» ✅), scroll — `settings51`,
  сообщения — все «не меняется», кроме «Starving» (стоп) ✅ файл эталона, CD Tracks вкл ✅, Trap Mouse выкл.
- 📖 Trap Mouse нажат при открытии, только если мышь захвачена (VMouse +0x1c) — в Realm никогда ✅ (settings-reopen).
- ❓ Перетаскивание бегунка (cVODragBox) — обратная формула значения по доле 0..0xffff (📖), захват — за бегунок; клик по
  дорожке ничего не меняет ✅. Звуки ползунков и кнопок — нет (звук — поздний этап).
- ❓ Где читается скорость сообщения (+0x40 таблицы FUN_0806b1a0) — не разобрано (этапу писем/сообщений).
- 📖 Закрытие клавишами o / Escape / Return (Process 0x816a930) — как OK; кадр закрытия клавишей не снят.
- ❓ Окно из провинции (cVOProvince case 0xba → FUN_08166950) — не подключено (аргумент «запирать время» не разобран).

#### Storage Limit
- 📖 Cancel (0x125, 0x14a) — за краем окна (293 + 55 > 311): не рисуется и не нажимается; кадр окна без неё — 100 % ✅.
- ❓ «Stored» — Σ stock складов (тип Store1/2/3, Mstore — `isStore` ядра) готовых, `unkB9 = 0`; в оригинале — vslot 0xa8 ≠ 0
  (не разобран). ✅ числа на двух состояниях.
- ❓ Автоповтор ▲/▼ (vslot2 0x8080740) — раз в кадр оболочки, пока кнопка нажата (событие 0x40 — кадр экрана).
- 📖 Escape и Return тоже записывают лимиты (Process 0x82d86a0).

#### Info
- ❓ Сообщение «No information available on this province» при клике по чужой — не выводится (полоса сообщений не реализована);
  ✅ окно не открывается, кадр = Realm.
- 📖→✅ timeLock при клике (и по чужой) без timeUnlock: Realm после Province Info стоит (кадры `dipwar-s3-built/after-info-0/3`).
- ❓ Режим 3 (eUnitCMD, выбран отряд: DAT_085bece0) после клика — не сделан (отряды Realm — этап 10).
- Догон провинции при открытии — команда `openProvinceInfo` (кусок А); что она делает при дне, равном последнему расчёту, — ❓.

#### Diplomacy
- 📖→✅ timeLock без timeUnlock (кадры `dip-s3-built/after-dip-0/3`: дата стоит, Pause нажата).
- ✅ Заголовок SureBox «SureBox» создан, но не вставлен — не виден (кадр dip-sure).
- ❓ Поле суммы JewelBox: cViewedSlider::Process 0x816fda0 зовётся на каждое событие ввода — в порте раз в кадр, пока ▲/▼ нажата;
  в эталоне три клика дали 81 (разгон за время удержания), в порте — по 1 за кадр нажатия. Кадр с суммой — маска поля.
- ❓ Ответ на предложения с суммой (accept/reject — решение ИИ) не показывается: нужен результат исполнителя (событие, этап 10/11).
  Ответ без согласия (Declare War, Break Alliance, Terminate Trade Treaty, Close Borders) — сразу, по отношению до действия ✅
  (Declare War, кадр dip-answer).
- 📖 Request Aid, Offer Trade Treaty, Close Borders — объекты есть, кнопки не вставляются (FUN_0815f450): в порте не видны.
- ❓ Надпись cTextButton у нажатой кнопки — сдвиг +0x118/+0x11c (аргумент конструктора не разобран) — не рисуется.
- ❓ Клавиша d при открытом диалоге ничего не делает (Process диалога не разобран).
- Находка эталона: консольная `tribe N` (N = 1…5) + Diplomacy → `Fatal: cTribe::IsKnown : It's me!!!` (аварийный выход);
  `tribe 6` (испанцы) → «GAME OVER» (у игрока нет провинций). Второе состояние Diplomacy снято действием в игре (Declare War).

#### Торговля (Transportation Panel)
- ✅ Tharm0 (отряд без лам): окно 100 % (кадры `dipwar-s3-built/unit-click2/3`, консолью `tribe 5`). Tharm1 (ламы) и Tharm2
  (торговля с провинцией через Caravan Command Panel) — 📖 только по коду, кадров нет (нужен свой отряд с ламами).
- 📖 Портреты и числа людей отряда (cClient), полоса здоровья при pct > 0, ширина бегунка при непустом отряде — не сверены.
- ❓ Прокрутка области людей (cVOSlider::Notify 0x2a) не разобрана — бегунок слева.
- ❓ Числа c2NumberVO (TradeTharm1Sum1/2, TradeTharm2Sum1: FUN_080b8150, FUN_081d4510) не разобраны — не рисуются.
- 📖 Tharm1::Process 0x82d67b0 переносит груз между отрядом и провинцией каждый такт — это симуляция; вид шлёт `caravanCargo`.
- ❓ Ящики Tharm1 недоступны при unit+0x10 = 0 (FUN_08080a50) — не сделано; «выбросить» в Tharm2 — та же `caravanDump` (в Notify Tharm2 нет обработки 0x6f+i).
- ❓ Имена полей отряда (fields[0] = subject +0x24, номер + 1 ✅ кадр; [1..3] счётчики лам/ягуаров/людей; [9] грузоподъёмность; [13] назначение) и команд `caravanCargo`, `caravanDump`, `caravanTrade` (последняя — деструктор Tharm2: флаги, cUCMDTrade ×2, cUnitCMDLast).
- ❓ Кнопки Tharm `trade-pinfo` (Province Info subject), `trade-pinfo2`, `trade-price1/2` (Storage Limit) — в порте ничего не открывают (окно торговли — верхнее; порядок окон под ним не сделан).
- ❓ Выделение отряда: один отряд (в оригинале — набор DAT_085becd8, Shift); клик мимо отряда при выделенном — снимает выделение
  (в оригинале — Caravan Command Panel cUnitCMDReq по провинции, FUN_081ab710) — **не сделано**; список отрядов в точке (cUnitReq) — не сделан.
- ❓ В Prophecy игрок — племя 0, своих отрядов в сохранениях каталога нет: в порте окно проверено состоянием `built/realm-caravan`
  и видом `realm-trade`; в новой партии своего отряда нет — e2e кладёт его в партию (как `built/realm-caravan`) и открывает окно двумя щелчками ❓ (не путь игрока).

### Окна (кусок В)
#### Окна выхода
- ❓ **Главное меню, Yes.** В оригинале Yes cConfirmVO меню (сообщение 8) — выход из программы; страница браузера себя не
  закрывает — Yes закрывает окно, экран остаётся меню (решено без человека; этап 6 записал «Exit ничего не делает» — теперь окно
  открывается и закрывается как в оригинале ✅ кадр menu-exit).
- 📖 **Yes/Escape подтверждений провинции** — команды-заготовки `provinceEscape` / `provinceEmulate` (имена ❓); исполнит модуль боя
  (Province_EmulatedEscape 0x81eb0f0 / Province_EmulatedBattle 0x81eb450). Как провинция покидается после них — не снято
  (рецепт — notes/windows-exit.md п. 5); с заглушкой игрок остаётся в провинции.
- ❓ **hostilesPresent без миссий.** Части «провинция 0x2b с невыполненной миссией» и MissionList_AnyKeepsBattle не считаются:
  списка миссий провинции (+0x40aa4) в сохранении ядра нет (модуль миссий, этап 12). Люди: «список не пуст» (призраки
  считаются ❓ — FUN_08147e70 не разобран до конца).
- ❓ **Emulate серая**: только «Prophecy и люди племени 6» 📖; часть «не все миссии провинции выполнены» — модулю миссий.
  Кадра с серой Emulate нет (рецепт `man cortes 6 3` не снят); подсказка «You must complete the mission!» в нижней полосе не рисуется.
- 📖 `DAT_084c9125` (запрет Escape в провинции — флаг консоли/ввода) — не учтён (в порте консоли нет).
- ❓ Окно провинции модально: карта, клавиши и панели провинции под ним молчат; прокрутка у края (provTick) идёт.
- 📖 Звук канала 15 при открытии (FUN_081a30b0) — нет (звук — поздний этап).
- ❓ Фокус кнопок окон выхода — подсветка Add (8, 8, 8), как у cVOAButton окон Realm; на кадрах кнопки в фокусе не сняты.

#### Строка ввода cVOEditRow
- ✅ Рамка FrameAlpha: линии на 1 короче прямоугольника (углы — по кадрам), шрифт, сдвиг (1, 2), курсор 2×15 в (0, 1).
- ❓ **Яркость курсора**: общий счётчик libmvos +5 на каждую перерисовку строки; порт шагает раз в кадр оболочки (браузер —
  60 к/с; частота перерисовки окна в эталоне не измерена). Сверка кадров берёт яркость из кадра (значение проверяется: из ряда
  0…155).
- 📖 Прокрутка при длинном имени, клик мышью (ближайшая граница), Insert (замена), Delete, предел 40, Shift-знаки — по коду,
  кадров нет (рецепты — notes/windows-editrow.md).
- ❓ Escape в окне имени закрывает его (как Cancel) — так было у этапа 6; у Ok/Cancel оригинала горячих клавиш нет 📖, не снято.
- ❓ Лента слота под окном имени светлее (фокус кнопки списка застыл под модальным окном) на кадре этапа 6 save-name, но не на
  кадрах editrow-* (тот же клик) — зависит от того, успел ли кадр обработать кнопку; вид этапа 6 фокус списка не рисует (маска
  ленты в `saveload-view.test.ts`).

#### Рамка выделения и указатели
- ✅ Рамка: 2 пикс., SELECTBOX, |курсор − начало|, ближний и дальний вид, только пока кнопка нажата.
- 📖 Рамка VIEWBOX (mouseState 2…4) — не рисуется (что за прямоугольник — не разобрано).
- ❓ Указатель пересчитывается каждый кадр оболочки, в оригинале — на кадре провинции (раз в 83 мс).
- ✅ move (кадры нажатия 0…4), no, attack, lens — спрайты и точки привязки по кадрам. 📖 patrol (mouseState 1 — приказ «патруль»,
  в порте нет), spellcast — не сняты (вампир консолью не выделился); вторая картинка spellcast — сложением ❓; анимация
  cSprABitmap (patrol 5 кадров, spellcast 17) — кадр 0 ❓.
- 📖 «Может бить» — касты с переопределёнными cMan::vslot18/19 (FUN_081c20c0), проверено, что переопределения возвращают 1, у части
  классов. ❓ Тип цели заклинания жрецов JudasPriest1…5 (vslot32 по номеру заклинания) — 0, пока модуль магии не даст
  `spellTarget`; вампиры и ChPriest — 2 📖.
- ❓ Дальний вид: человек под курсором не ищется (попадание по людям в дальнем виде не разобрано) — сразу клетка.
- ❓ Окно поверх провинции ставит move (FUN_081e72f0) и держит его, пока открыто (FUN_081e76e0 под модальным окном — не проверено).

#### Торговля (второе состояние)
- ✅ Transportation Panel на oracle/s5-days@X — 100 %. Tharm1/2 (ламы) — не сняты (отряда с ламами нет в каталоге; рецепт дороже
  часа) → «Предложенные этапы».

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/panels/cursors.ts` — `*  (spellNo в сохранении ядра не разобран ❓ — 0, пока модуль магии не даст своё через spellTarget); прочие — 0. */`
- `port/src/app/panels/cursors.ts` — `const under = sc.viewId === VIEW_FAR ? null : manAt(c.pointer, sc.province, sc.view, win); // дальний вид: попадание по людям не разобрано ❓`
- `port/src/app/panels/cursors.ts` — `/** Нарисовать указатель в (x, y): кадр — по анимации нажатия (cSprClick) или 0 (cSprABitmap ❓ анимация не разобрана). */`
- `port/src/app/panels/cursors.ts` — `if (kind === 'spellcast') { // cSprABitmapAdd: вторая картинка — сложением ❓`
- `port/src/app/panels/input.ts` — `//   миссии, sator (0x14f, 3; 0xc5; l = 0x17) — место рождения: окна/режимы не этого куска ❓ (не открываются).`
- `port/src/app/panels/input.ts` — `// обучения — это правила (этап 7), поэтому открытие и закрытие — команды-заготовки ядра (поля уточнит этап 7) ❓ имена.`
- `port/src/app/panels/input.ts` — `/** Клавиша i (FUN_081e2330 case 0x14 → FUN_0807b7e0). Province Info открыт — клавиши провинции молчат ❓. */`
- `port/src/app/panels/lab.ts` — `const MEN_DEFAULT = 12; // число: сколько своих выделять по умолчанию (вид лаборатории ❓)`
- `port/src/app/panels/realm-lab.ts` — `return { ...r, trade: tradeUiOf(state, i, params ?? { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }, o.dest ?? -1) }; // число: без параметров ❓`
- `port/src/app/panels/realm.ts` — `//                         Ok / p / Escape / Return — команда setStoreLimit и timeUnlock; Cancel недостижим (за краем окна ❓).`
- `port/src/app/panels/realm.ts` — `// Пока открыто окно, работают только его кнопки и клавиши (❓ в оригинале Settings и Storage не модальны —`
- `port/src/app/panels/realm.ts` — `/** Выделенный свой отряд Realm (индекс в realm.realmUnits; cRealmUnit +0x4d, набор DAT_085becd8 — один отряд ❓). */`
- `port/src/app/panels/realm.ts` — `/** Параметры selap.txt, нужные окнам (торговля: CORNSTRENGTH, MEATSTRENGTH — дни корма); нет — 1 ❓ (лаборатория). */`
- `port/src/app/panels/realm.ts` — `*  поле 4) = игрок. Последний в списке — сверху ❓. */`
- `port/src/app/panels/realm.ts` — `const NO_PARAMS = { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }; // ❓ лаборатория без параметров`
- `port/src/app/panels/realm.ts` — `// режим 2: построитель FUN_0807b7e0 — timeLock до проверки владельца; чужая — «No information…» в полосу (❓ не рисуем)`
- `port/src/app/panels/realm.ts` — `// клик мимо отряда при выделенном: в оригинале — Caravan Command Panel по провинции (FUN_081ab710) ❓ не сделано; снять выделение`
- `port/src/app/panels/windows.ts` — `/** Emulate выключена (cVOProvExit, Disable) 📖: Prophecy (scenarioId 0) и есть люди племени 6 (❓ смысл; миссии — ❓ см. выше). */`
- `port/src/view/panels/province/bld-classes.ts` — `//   панель людей cVOBldMen (+0x7658) открыта — только она (FUN_080f6200) ❓ не сделана;`
- `port/src/view/panels/province/bld-common.ts` — `//   каждому человеку внутри труба 8 и 0x1b (выйти), затем 3/0xf; 0xd9 emp / 0xea — панель людей cVOBldMen (не сделана ❓).`
- `port/src/view/panels/province/bld-other.ts` — `// доступностью (пирамида) — поля «todo:…» (маски сверки, out/assumptions.md ❓). Расчётные числа правил — места 'bld.*' / 'info.*'.`
- `port/src/view/panels/province/bld-other.ts` — `//   cVOBldMonsta, cVOBldMen (Tent) — не сделаны ❓.`
- `port/src/view/panels/province/bld-other.ts` — `*  байты +0x356, +0x357, +0x360 конструктор не пишет ❓ — считаем, что ни с кем не совпадают). */`
- `port/src/view/panels/province/bld-other.ts` — `default: return []; // scroll, monsta, men — не сделаны ❓`
- `port/src/view/panels/province/bld-work.ts` — `//     w2; ничего — w4) — от правила, без источника не рисуется ❓. База: tkhg, dem.`
- `port/src/view/panels/province/bld-work.ts` — `const cap = b.underConstruction ? 0 : b.capacity; // ❓ у стройки — Σ цены (нет в сохранении; склад-стройка показывает cVOBldConstr)`
- `port/src/view/panels/province/building.ts` — `/** Готовность постройки, %: у готовой 100; у стройки — нужна цена (selap *_WOOD…) — место правил 'bld.buildPercent' ❓. */`
- `port/src/view/panels/province/building.ts` — `if (workersShown) counter(2, COUNTER_X[2], (b.assignedMen[SLAVE] ?? 0) - slaves); // число: перевозчики = назначенные рабы (+0xf0) − рабы внутри ❓ счёт по коду неполон`
- `port/src/view/panels/province/hostiles.ts` — `* MissionList_AnyKeepsBattle) — у модуля миссий; списка миссий провинции (+0x40aa4) в сохранении ядра нет ❓ — не считаются.`
- `port/src/view/panels/province/info-windows.ts` — `//     (small_red, cVONumberWindow +0x76) у Slaves/Workers — предупреждение работы cJob +0x1c (не в сохранении ❓ — чёрный).`
- `port/src/view/panels/province/info-windows.ts` — `// команда jobSlider (ввод — jobKnobAt ниже, app/panels/input.ts); событие ползунка sInput 4/2 (vslot2 0x8083360; ❓ какое — не`
- `port/src/view/panels/province/info-windows.ts` — `// полоса: у эталона (s6-year) начинается на 1 пикс. левее x + 2 из Paint — cGD::Frame не разобран ❓; поле — с x + 1`
- `port/src/view/panels/province/info-windows.ts` — `if (n[i]) out.push({ name: FOOD_VALUES[i]!, rect: { x: FOOD.x + FOOD.lineX + FOOD_BAR.dx - 1, y: FOOD.y + ry + ((FOOD.h - lh) >> 1) + FOOD_BAR.dy, w: FOOD_BAR.max + 1, h: SUM_RGB.length } }); // число: 1 пикс. левее (кадр ✅, причина ❓)`
- `port/src/view/panels/province/info.ts` — `//   заголовок cVOHeader (0x62, 8): PutText small_black.mft — имя провинции (FUN_081d4ee0; строка provincename_<номер> ❓);`
- `port/src/view/panels/province/info.ts` — `//     prizebutton.raw / prizebuttondn.raw (0x1de, 2), provinfo_limit (окно Storage Limit — панели Realm, не здесь ❓);`
- `port/src/view/panels/province/info.ts` — `// Не сделано (❓, out/assumptions.md): здоровье (FUN_08086cc0), cVOJobWindow, cVOStatisticPanel, cVOEducation,`
- `port/src/view/panels/province/man-extra.ts` — `//     нового жреца — 0 ✅ кадр priest; после загрузки — 0 ❓ (память объекта не разобрана). Полоса маны cVOSelectedShortSumLine построена, но в дерево не`
- `port/src/view/panels/province/man-extra.ts` — `//     Paint 0x80d1e20 — без флага item+2 (MagicItem.flag ❓) Alfa, иначе copy; сообщения 0xeb / 0xec — бросить предмет.`
- `port/src/view/panels/province/man.ts` — `//       кадр недетерминирован; порт рисует фазу 0 = исходный цвет ❓).`
- `port/src/view/panels/province/man.ts` — `//   cVOMagicItemPanel FUN_080d2430 (0x16, 0xcf): рамки mibor.raw появляются только с предметами (vslot2 0x80d2a20) ❓ не сделано.`
- `port/src/view/panels/province/man.ts` — `if (d.name === null && m.caste === MITEM && !m.mitem?.item) [name, icon] = MITEM_EMPTY; // с предметом — картинка предмета ❓`
- `port/src/view/panels/province/man.ts` — `*  без отсечения — 608 пикс.): дети cVObject отсекаются прямоугольниками соседей поверх ❓ (механизм отсечения не разобран). */`
- `port/src/view/panels/province/man.ts` — `out.push(...lamaElements(m)); // хвост списка детей cVOSelectedMan (+0x1c) ❓ порядок`
- `port/src/view/panels/province/man.ts` — `disabled: () => demoteOff, command: order('demote') }); // окно подтверждения BLDTEXT_DemoteConfirm (cConfirmVO) — не рисуется ❓`
- `port/src/view/panels/province/men.ts` — `//     при каст > 3 (FUN_080cd200: иначе снят); ширина бегунка и стрелки epsj/epsb — ❓ (кадров нет, порт рисует бегунок`
- `port/src/view/panels/province/men.ts` — `//     (FUN_081c3f70 / FUN_081c42a0), XP — Σ опыта / FUN_081c43b0 ❓ (знаменатель не разобран — берём n·1000, предел`
- `port/src/view/panels/province/men.ts` — `//     длиннее эталона — +0x70 в живом оригинале, видимо, пересчитан после загрузки ❓);`
- `port/src/view/panels/province/men.ts` — `const XP_MAX = 1000; // число: предел опыта Man.xp 0..1000 (stages/4-balance/out/structs.md) — знаменатель XP ❓`
- `port/src/view/panels/province/men.ts` — `/** Параметры полос (selap [OtherValues]); вид получает их через PanelCtx.values (имена 'param.*') ❓ — по умолчанию из selap. */`
- `port/src/view/panels/province/palace.ts` — `//   база FUN_080e3ab0: dem.raw (0x2f, 0x1f5) — если не шахта (+0x7c), не +0xc8 и не провинция +0xb4 ❓; tkhg.raw (7, 0x1f5)`
- `port/src/view/panels/province/palace.ts` — `//     — если внутри есть люди (vslot6: счётчик по +0x94) ❓ условие счёта не разобрано — берём «есть кто-то».`
- `port/src/view/panels/province/palace.ts` — `// Не сделано (❓): cVOAdjustableNumber (0x62, 0x1a0) и cVOGadgetValueLine (0x61, 0x172) создаются, но в дерево не входят.`
- `port/src/view/panels/province/side.ts` — `// Выезд панели (FUN_080fd0e0 / FUN_080fcfd0, vslot2: по 0xf пикс. за кадр) порт не рисует — сразу конечное место ❓.`
- `port/src/view/panels/realm/common.ts` — `*  PutText в (+0x122, +0x126); у нажатой — ещё сдвиг +0x118/+0x11c (аргумент конструктора ❓ не разобран — не рисуем). */`
- `port/src/view/panels/realm/diplomacy.ts` — `// ядра 'diplomacy' / 'diplomacyOffer' (исполнит этап 10/11; ответ ИИ — окно cDipTextBox — по событию, ❓ не сделано).`
- `port/src/view/panels/realm/diplomacy.ts` — `*  Offer Alliance, Request Aid) — заготовка ❓ имя; 'diplomacy' ядра — без суммы (cDipSureBox). Исполнит этап 10/11. */`
- `port/src/view/panels/realm/diplomacy.ts` — `* Поле суммы cViewedSlider::Process 0x816fda0 — вызывается на каждое событие ввода, в порте — раз в кадр (❓), пока ▲/▼`
- `port/src/view/panels/realm/diplomacy.ts` — `*  У действий JewelBox ответ — accept/reject по решению ИИ (cEmpireAI) — в порте ждёт события исполнителя (❓ не сделано). */`
- `port/src/view/panels/realm/settings.ts` — `* Настройки без файла .gamesettings (FUN_0817b410 «Using Default» ❓): scroll — поле сохранения +0x51; громкости 0`
- `port/src/view/panels/realm/storage.ts` — `/** Лимиты складов провинции (cPricesPanel Ok: prov+0x40f4c[i] = значение, i = 0..5) — заготовка ❓ имя; исполнит этап 7/10. */`
- `port/src/view/panels/realm/storage.ts` — `/** «Stored» строки i: FUN_081d45c0(prov, i, 1) — Σ stock складов (vslot 0xa8; Store1/2/3, Mstore ❓), готовых (+0xb8 = 0) и +0xb9 = 0.`
- `port/src/view/panels/realm/storage.ts` — `// Cancel (0x125, 0x14a) выходит за окно (293 + 55 > 311): отсечён окном ❓ — на кадре полоска 18 пикс. — резьба рамки (не рисуем)`
- `port/src/view/panels/realm/trade.ts` — `*  разницу между отрядом и провинцией) — заготовка ❓ имя; исполнит этап 7/10. */`
- `port/src/view/panels/realm/trade.ts` — `/** Выбросить груз ресурса (cTradeVOTharm1::Notify 0x82d61e0, кнопка 0x6f + i) — заготовка ❓ имя. */`
- `port/src/view/panels/realm/trade.ts` — `*  команды cUCMDTrade(subject), cUCMDTrade(destination), cUnitCMDLast) — заготовка ❓ имя; исполнит этап 10. */`
- `port/src/view/panels/realm/trade.ts` — `const ptr = (v: number) => v - 1; // указатель на провинцию в .tsg — номер + 1, 0 — нет ❓ (✅ кадр unit-click2: 1 → provincename_0)`
- `port/src/view/panels/realm/trade.ts` — `if (!p) return; // ❓ числа Tharm1/2 (FUN_080b8150, FUN_081d4510) не разобраны — не рисуем`
- `port/src/view/panels/realm/trade.ts` — `out.push(number2({ x: X + T1.sum[0].x, y: Y + T1.sum[0].y, w: T1.sumW, h: T1.sumH }, () => null)); // TradeTharm1Sum1 ❓`
- `port/src/view/panels/realm/trade.ts` — `out.push(number2({ x: X + T1.sum[1].x, y: Y + T1.sum[1].y, w: T1.sumW, h: T1.sumH }, () => null)); // TradeTharm1Sum2 ❓`
- `port/src/view/panels/realm/trade.ts` — `out.push(number2({ x: X + T2.sum.x, y: Y + T2.sum.y, w: T1.sumW, h: T1.sumH }, () => null)); // TradeTharm2Sum1 ❓`
- `port/src/view/panels/realm/trade.ts` — `command: c => ({ type: 'caravanDump', tribe: tribe(c), unit: u.unit, resource: i }) }); // ❓ у Tharm2::Notify обработки 0x6f + i нет`
- `port/src/view/panels/realm/trade.ts` — `const k = { x: r.x + KNOB.x, y: r.y + KNOB.y, w: kw, h: kh }; // ❓ положение бегунка при прокрутке ≠ 0 не разобрано (cVOSlider::Notify)`
<!-- ❓ в коде: конец -->
