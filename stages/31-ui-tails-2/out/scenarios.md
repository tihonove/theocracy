# Этап 31 — сценарии против эталона

## Кусок А — подсказки кнопок заклинаний и предметов (критерии 1, 7)

**Как найдено.** SpellPanel_Build 0x80d14c0 (cVOSelectedMan.c): для кнопок 0…3 (4…5 — верховному, vtable+0x8c)
`sprintf(DAT_085bb900 + i·1000, BLDTEXT____manna, имя, цена, описание)` и +0x50 кнопки = буфер; имя — таблица DAT_085b2980
(sun1…soul6; у Природы на местах 3/4 — natural5/natural4), описание — DAT_085b2620 (`*_desc`), цена — локальная копия 36 глобалов
0x84c7b28… = `*_MannaCost` selap (места 21/22 — Nature5/Nature4). Предметы — cVOMagicItemPanel::vslot2 0x80d2a20: +0x50 кнопки =
текст записи item+0xc; запись ставит ctor cMI_* (например cMI_Mask_of_Loyality: +0xc = &MI_ML), записи — FUN_082004b0 (MI_DEFAULT,
затем 50 дескрипторов в порядке типов 1…50 — тот же порядок, что картинки MI_SMALL). Портрет — FUN_080c6810 (cVOManInfo.c):
общий буфер DAT_085a5c60, зовут при выделении одного и при смене человека под курсором (cVOManPanel::vslot2); у cMitemObj
vslot44 0x8242a90 — имя предмета.

**Сверка** — память эталона (записи этапа 24 `work/24-ui-tails/help-panels/*.json`, `stages/24-ui-tails/out/manifest-help-panels.sha256`;
пересъёмка не понадобилась): `port/tests/help-panels.test.ts` сравнивает строку `provinceHelp` порта со строкой +0x78 эталона в
каждой точке сетки боковой панели (шаг 12, 585 точек).

| Сцена | Было расхождений (этап 24) | Стало | Что сошлось |
|---|---|---|---|
| a5-new-priest (жрец Луны, 4 кнопки) | 56 | **0** | «Anger of the Moon - 25 mana - …», «Shield of the Sky - 25 mana - …», «White Wind - 300 mana - …», «Skin of Stone - 300 mana - …» |
| a5-new-items (Comm1 с двумя предметами) | 44 | **0** | кнопки «Mask of the Brave», «Axe of Flame» (24 точки); портрет «Axe of Flame - Click here for more information about the unit» (20 точек) — буфер FUN_080c6810: тест берёт из рецепта сцены, что последним под курсором был второй подобранный предмет |
| bld-a4-s6-bld-889, bld-a4-s3-bld-889 (значки больницы) | 2 + 2 | 2 + 2 | не снято: верхняя строка картинки значка (y 168) у эталона — «NULL»; объект в (x, 0x89) по FUN_080eeea0 — как у порта; причина в hit-test libmvos не найдена (`assumptions.md`) |

Остальные 24 сцены — 100 % точек, как в этапе 24.

**Кадры полосы** — `stages/31-ui-tails-2/src/help_spell_frames.py frames` (сеанс a5-new — приём `help_panels.py frames` этапа 24,
другие точки), `port/tests/help-spells.test.ts` («кадры полосы эталона»): нижняя полоса 100 % при строке +0x78 из памяти и одном из
+0x84 между метками до/после снимка. Манифест — `out/manifest-help-spells.sha256`. **Результат: 5 кадров, полоса 100 % на каждом**:
жрец Луны — «White Wind - 300 mana - …» (718, 456), «Anger of the Moon - 25 mana - …» (670, 456); Comm1 — «Mask of the Brave»
(682, 396), «Axe of Flame» (754, 396), портрет — «Axe of Flame - Click here for more information about the unit» (670, 240; съёмка
2026-11-26 — новый прогон сеанса a5-new подтвердил строку портрета).

**Тесты без эталона** — `port/tests/help-spells.test.ts`: формула цены (все 30 кнопок × selap, перестановка Природы, другая selap →
другая цена), ключи имён/описаний, таблица MI_* (51 запись, все есть в english.sdb), имя cMitemObj, буфер портрета (последовательности
выделения и наведения), состояния лаборатории (полоса под курсором).

## Кусок Б — полоса подсказок экрана Province Info (критерий 8)

**Как устроено (📖 по коду, ✅ памятью и кадрами эталона).** Province Info (построитель и цикл FUN_0807b7e0) на время экрана
создаёт свою полосу FUN_0818c8f0 ((0, 0x240), fopanel3.raw — та же cVOProvMsgBar, что у провинции; +0x50 HTLE_MessageBar
«NULL») и подменяет ею DAT_084c9134 (при выходе — прежняя). Цикл экрана (стр. 4180…4205 `_other/08070000-0807ffff.c`): после
RefreshTree — курсор сдвинулся или сообщений нет, фокус есть — +0x78 = GetHelpText фокуса, +0x7c = 10 (то же, что
FUN_080bb590). Полоса из провинции и из Realm одна и та же. Порт: дерево объектов и строки — `port/src/view/panels/province/
info-help.ts`, полоса — `port/src/app/info-help.ts` (Process, затем подсказка; Paint — `paintMsgBar`, место и «маятник» —
как у провинции: отличий полосы Info от полосы провинции в коде нет — тот же конструктор, то же место, та же кнопка письма),
сеанс — `AppSession.infoBarTick` / `paintInfoBar` (Info из провинции и из Realm, в т. ч. из окна торговли).

| Объект (адрес) | Прямоугольник (экран / родитель) | Ключ english.sdb | Условие | Сверено |
|---|---|---|---|---|
| cVOSum FUN_08086cc0 (здоровье) | (0x2e, 0x2d) 0x96×0x32 | provinfo_help_health | — | ✅ память, кадры new/realm |
| cVOStatisticPanel 0x8084860 → cVOStatisticWindow 0x80819c0 (9 строк (0, 0x13 + j·0x1d) 0x19a×0x14) | значок cVOResourceHelp (3, 0) 0x16×0x16; cVOStatHelp (0x23 / 0x5f / 0x9a / 0xe7 / 0x121, 3) 0x2a×0x15; Trash cVOValueBox (0x158, 2) 0x3c×0x14 | provinfo_<corn…rest>_icon / _slave / _worker / _building / _monthly / _stored / _trash (FUN_08082b00) | вид строки: 6 — без Stored/Trash, 7 — без Monthly, 8 — только Slaves | ✅ память (все строки, 3 состояния), кадры corn-slave, jade-trash, rest-slave |
| cVOEducation 0x8080f70 → cVOEducationBox (0, i·0x1d) 100×0x19 | (0x2a2, 0x117) | доступно ? provinfo_educenter_<каста> : provinfo_edu_<каста> (FUN_08081380, касты FUN_08081310) | доступно — наместник, governorOn и школа касты (`education`) | ✅ edu_* память и кадры; educenter_* 📖 (в сценах доступных нет) |
| cVOFoodWindow3 0x808a140 → cTextBox (0, 0, 0x78×0x28), cVOFoodEntry (0, 0x1e / 0x3c / 0x5a) 0x82×0x19 | (0x226, 0x115) | provinfo_manfoodline / _lamafoodline / _jaguarfoodline (+0x148 / +0x2b0 / +0x418); заголовок — без строки | строка видна (FoodWindow_RecalcBalance) | ✅ люди и ламы — память; заголовок закрывает начало строки людей ✅; ягуары 📖 |
| cVOStorePanel 0x8085bd0 → cVOStoreHelp (200, 3) 0x69×0x15 | (0x154, 0x1fe) 400×0x32 | provinfo_help_storestore; второй cVOStoreHelp (200, 0x21) provinfo_help_storefull в дерево не подключён | — | ✅ (storefull нигде нет в памяти) |
| cVOBirthPanel 0x8086610 → cVONumberWindow (0xcd, 0) 42×0xc | (0x1ea, 0x44) 400×0x14 | provinfo_birthht (+0xc0) | — | ✅ |
| cVOAButton Limit (0x1de, 2) / OK (0x2a1, 2) | картинка кнопки | provinfo_limithelp (local_ee0) / нет | — | ✅ |
| cVOGovernorEnabler::GetHelpText 0x807fc40 | (0x2d, 0xf7) govern0.raw | +0xb6 (нажата = governorOn) ? provinfo_disablegovernor : provinfo_enablegovernor | наместник есть (FUN_081d8610) | ✅ оба (a5-on / a5-off) |
| cVOJobWindow (0x1e, 0x11b) 0x55×0xf7 | — | provinfo_help_sliders (local_100); ползунки — без строки | governorOn | ✅ |
| списки FUN_0808c640 (0x29 / 0x1a1, 100) → область (0x13, 4) → cVOScrollItem (FUN_0808bf00 / FUN_0808bf90: +0x50 при создании места) | элемент ширина hatter / 3 × 0x26, отсечён областью 0x87 | постройка: cBuilding::vslot8 (+0xb4, имя типа) первой готовой постройки места; человек: vslot44 первого человека места (обход: члены отряда, затем лидер; затем одиночки); лидер-cHero (vslot21) кастой 0x21…0x23 — manname_hero_* | — | ✅ память (оба списка, 3 состояния; место героя-лидера init (manname_hero_spearman) — в сетке new сошлось) |
| cVOHeader, корень cVOBitmapProvinf, cVOEducation, cVOFoodWindow3, cVOStatisticPanel, контейнеры списков | — | нет строки (GetHelpText = 0 — полоса не рисует подсказку) | — | ✅ |
| полоса FUN_0818c8f0 | (0, 0x240) fopanel3.raw | HTLE_MessageBar («NULL») | — | ✅ |
| NV*_help (NVL/NVJ/NVMM/NVMC) | — | — | **не Province Info**: c1NumberVO окна торговли cTradeVOCore (`_other/08190000-0819ffff.c` стр. 1278…1308) — экран Realm | — |

**Порядок наложения** соседей: верхний — подключённый **раньше** (подключение — в голову списка, обход — от хвоста): ✅ заголовок
окна еды (cTextBox, подключён в конструкторе) закрывает начало строки людей (подключается позже, FUN_0808a560) — в первом
прогоне (порядок «позже — выше») 8 точек (552…664, 312) расходились, после смены порядка — 0.

| Что | Чем | Тест | Результат |
|---|---|---|---|
| Строка +0x78 по сетке экрана Info | `stages/31-ui-tails-2/src/provinfo_help.py shoot new a5 scan` (сетка 8…792 × 8…584, шаг 16 — 1850 точек на сцену; строка полосы DAT_084c9134 +0x78 из памяти); 3 состояния: **new** (новая партия, провинция 25, наместника нет), **a5-on** (сохранение a5-new этапа 14: люди из консоли, наместник включён — окно работ), **a5-off** (там же кнопка наместника — выключен); манифест `out/manifest-provinfo-help.sha256` | `port/tests/info-help-frames.test.ts` (строка) | ✅ 5550 / 5550 точек (84, 92 и 91 разных строк) — расхождений нет |
| Полоса в кадре: место, шрифт, текст, «маятник» длинной строки | 25 кадров тех же прогонов (метки памяти до и после снимка: +0x78, +0x7c, +0x84, сообщения): new 12 (здоровье, обучение, corn-slave, строка людей ×2 — короткая и длинная выдержка, склад, рождаемость, Limit, постройка, человек, полоса «NULL», OK — нет строки), a5-on 6 (Disable governor, ползунки, обучение, jade-trash, еда, человек), a5-off 4 (Enable governor, обучение, rest-slave, заголовок — нет строки), **realm** 3 (Info из Realm: кнопка Info → провинция 25) | там же (кадры) | ✅ нижняя полоса (0, 0x240, 800×24) — 100 % на всех 25 при +0x84 из меток (маска — курсор 40×40 только на кадре bar); строка памяти = строке порта во всех 25; сообщений в полосе Info нет во всех |
| Info из Realm (окно торговли) | кадры этапа 16 t1-pinfo, t2-pinfo, t2-pinfo2 (курсор (760, 300) — «Number of Farmers being educated») | `port/tests/realm-trade-frames.test.ts` | ✅ весь экран 100 % без маски полосы (маска `HELP_BAR` снята) |
| Условия ключа (вид строки, доступность обучения, кнопка наместника, герой-лидер, список) | код | `port/tests/info-help.test.ts` | ✅ юнит |
| Ввод → полоса | AppSession: i в провинции, курсор на обучении — строка в полосе Info; Escape — полосы нет, часы провинции не отстают | там же | ✅ (📖 по коду) |

Не сверено: частота Process полосы Info (раз в кадр экрана — как кадр оболочки порта ❓; в эталоне +0x84 за время снимка растёт
на 60…190 — кадров экрана Info в секунду больше, чем кадров провинции, но в кадрах сверяется по меткам памяти).

## Кусок В — кадры эталона для сверенного по коду, замечания валидатора 24 (критерии 10, 11)

Скрипты (сеанс эталона — общий модуль `src/oracle_session.py`, копия рецептов этапов 14 и 24 с указанием происхождения; чужие
`src/` не импортируются): `src/tails_frames.py` (NoXP, NoJewel, governor2), `src/food_frames.py` (окно еды: мясо, ягуары).
Входы-сохранения — правка родного .tsg портом: `port/tests/tails-saves.test.ts` (`THEO_WRITE_SAVES=1` → `work/31-ui-tails-2/saves/`;
без — записанные равны сборке). Манифесты: `out/manifest-tails.sha256`, `out/manifest-food.sha256`.

| Что | Кадры эталона | Тест | Результат |
|---|---|---|---|
| warning_governor2 | `tails/governor2` (живой сеанс, метки памяти: кадр провинции перед каждым действием, полоса до/после кадра): enter, barrack, gov2-0, gov2-1 | `tests/warn-session.test.ts` | ✅ сеанс порта по тем же действиям и кадрам провинции сам ставит warning_governor2; полоса 100 % на 4 кадрах (gov2-1 — срок истёк у обоих) |
| warning_governor1, warning_noslaveedu — сквозным прогоном (замечание валидатора 24) | `24-ui-tails/warn/{governor,noslave}` (run.json — строки сценария) | `tests/warn-session.test.ts` | ✅ полоса 100 % на 9 кадрах; сообщение — из сеанса (не ключ из памяти); боковая панель после подхода — тоже 0 |
| Находка: «+»/«−» cVOBldMIB перепутаны | warn/governor gov-0 (нижняя у пустой касты — ничего; у порта было «+» → warning_noman2assign), gov-1 | `warn-session`, `panels-buttons`, `economy-panels` | ✅ исправлено по Notify 0x80e1f70 (чётное — найти свободного → труба 0x1d) |
| Ceremony _NoXP | `tails/noxp`: pyr, hint, hint2 (+ after.tsg) | `tests/ceremony-help-frames.test.ts` | ✅ панель 100 % (маска курсора 40×40), полоса 100 % |
| Ceremony _NoJewel (selap MINXP 0, цена 1000) | `tails/nojewel`: pyr, hint, hint2 | там же | ✅ панель и полоса 100 % |
| Окно еды: мясо | `food/f31-meat` (ранчо №480, «+» рабов ×5 → 4 назначено) | `tests/food-window-frames.test.ts` | ✅ окно еды и экран 100 % |
| Окно еды: ягуары без мяса («все трое») | `food/f31-jag` (e7-lama/t1 + 3 ягуара) | там же | ✅ 100 %; строка ягуаров — две точки (v = 0) |
| Окно еды: люди + ягуары с мясом | `food/f31-jagmeat` | там же | ✅ 100 % (делёж мяса: x внутри (0, мясо)) |
| Окно еды: все трое с мясом | `food/f31-all` | там же | ✅ 100 % |
| side-slide-frames: кадры пакета без панели (замечание валидатора 24) | `24-ui-tails/slide` | `tests/side-slide-frames.test.ts` | ✅ теперь проверяются: метка памяти (въезд — до = 160, уезд — после = 160), «уехала — не возвращается», полоса x ≥ 640 — окно карты: совпадение с ближайшим кадром покоя без панели ≥ совпадения кадров покоя между собой (91,31 %; кадры — 94,6…98,0 %); 12 кадров |

Пути отказа (что пробовал): ягуары консолью `man jaguar 0 N` в провинции — бой (этап 24, f24-jag), поэтому правкой .tsg и Info
из Realm без входа; опыт жреца консолью не задаётся — NoJewel через selap (HIGHPRIEST_MINXP=0) как `food_oracle.py` этапа 24;
жрец из сохранения a-pyr этапа 16 выпускается при входе — кадры сняты в том же сеансе, где жрец вошёл. Сценарий governor2
одним прогоном out/run (без памяти) не сходился по фазе «маятника» (строка длиннее окна, кадров провинции между снимками у эталона
больше, чем по паузам) — переснят живым сеансом с метками кадров (`tails_frames.py`, `shoot_live`).

## Кусок Г — окна и ввод, которых не было в порте (критерий 9)

### Г1 — выбор людей по касте клавишами (FUN_081e1aa0 → «труба» 0xe FUN_081de5d0)

**Как найдено (📖).** cVOProvinceMap::Notify, событие 8 (клавиша): Ctrl (Intuition +0x75/+0x76) при cProvince +0x400f8 —
FUN_081e2120; иначе Alt (+0x77/+0x78) — FUN_081e1aa0; иначе FUN_081e2330. FUN_081e1aa0: eKeyCode (индекс KeyTableConvert) →
сообщение «трубы» {0xe, набор, Shift}; FUN_081de5d0 case 0xe — Clear (без Shift), обход одиночек (+0x102ec·4) и командиров
(+0x102e6·4) племени, подходящий живой: флаг 0x80 ? Remove : Add, счётчик; 0 у игрока — cWarningMsg(warning_nomantype).
Набор SelectedMen в памяти: cProvince +0x40de4 → [+4 + 4·племя] → tPtrSet {ёмкость 0x400, данные, число} (FUN_081c03f0).

**Сверка** — `stages/31-ui-tails-2/src/keysel_oracle.py shoot` (новая партия Prophecy, провинция 25, пробел — боковая панель;
11 шагов Alt / Shift+Alt + буква; память после каждого и 6 кадров), запись `work/31-ui-tails-2/keysel/`, манифест
`out/manifest-keysel.sha256`; тест `port/tests/keysel-oracle.test.ts`.

| Шаг | Эталон (память) | Порт | Кадр |
|---|---|---|---|
| Alt+y (шпионы) | 2: [1638, 1639] | = | боковая панель 100 % |
| Shift+Alt+h (+ герой) | 3: [1638, 1639, 768] | = | боковая панель 100 % |
| Shift+Alt+y (снять шпионов) | 1: [—, —, 768] (дыры) | = | — |
| Alt+p (жрецов нет) | 0, сообщение «You do not have this type of man» | = (warning_nomantype) | полоса 100 % |
| Alt+s (рабы) | 63, порядок ячеек | = | боковая панель 100 %, полоса (warning + provmsg_1) 100 % |
| Alt+u (рабы без места) | 63 | = | — |
| Alt+f (солдаты-одиночки) | 42 | = | боковая панель 100 % |
| Alt+l (командиры) | 3: [768, 1612, 756] | = | — |
| Alt+m (бойцы) | 47 | = | — |
| Alt+a (все) | 110 | = | — |
| Alt+w (работников нет) | 0, второе предупреждение | = | полоса (provmsg_1 + warning, текущее из памяти) 100 % |

Итог: набор (ячейки с дырами, флаг 0x80 у людей, число) = порту во всех 11 шагах; кадры: боковая панель 4/4 — 100 %
(после правки: ползунок блока значков снимается при показе панели — было 927 точек), полоса 3/3 — 100 % при +0x84 из меток.
Тесты без эталона — `port/tests/keysel.test.ts` (таблица клавиш, маршрут Ctrl/Alt, все 14 наборов на собранном поле, Shift,
порядок, ввод AppSession → manSelect, warning_nomantype, Alt + m/F2/стрелка).
Состояния каталога (без эталона, юнит-тест там же): `built/keysel-nospy` (Alt+y — warning_nomantype), `built/keysel-priests` (Alt+p — 3,
Alt+w — никого), `built/keysel-wounded` (Alt+n — №775, №791), `built/keysel-rare` (Alt+j, Alt+t, Alt+d — наборы 4, 9, 5); лаборатория —
вид `msgbar` с `keysel=`. Для Г2 новых состояний сверх `bldsel-blacksmith(-building)` нет: панель зависит только от типа постройки
в руке (адрес `place=`) и готовой кузницы — от ресурсов не зависит (FUN_080fbb70, cVOManPic::Paint), иной вид панели дать нечем.

### Г2 — выбор касты для ставящейся постройки (cVOBuildingSelection 0x80fb1e0)

**Как найдено (📖).** cVOBuildings::Notify 0x80da9e0 (кнопка сетки): постройка «в руке» (cProvince +0x40998), mouseState
(+0x40dd4) = 5; у типов 9, 0x1f, 0x1c, 0x14, 0x13, 0x17, 0x19, 0x1a — 0xed боковой панели → FUN_080fd6c0: mouseState 0,
FUN_080fbb70 (раскладка), панель +0x7eb8 вместо сетки, её +0x50 = HTLE_GT_Building_Selection. Кнопки cVOManPic (сообщения
0xee…0xf2) → cVOSidePanel::Notify → FUN_080fc760: vtable+0xdc (SetEducatedType) и +0xba постройки «в руке», FUN_080fd5d0 —
сетка, mouseState 5. Строки — cLocaleEntry (`_other/08060000-0806ffff.c` ~4441…4483), картинки — choose/v1.raw, v2.raw.

**Сверка** — `stages/31-ui-tails-2/src/bldsel_oracle.py shoot` (новая партия Prophecy, провинция 25: пробел, b, кнопки сетки
School1, School2, Barrack1, Barracka2; курсор на кнопках и фоне — строка +0x78; щелчок по касте; b), запись
`work/31-ui-tails-2/bldsel/`, манифест `out/manifest-bldsel.sha256`; тест `port/tests/bldsel-oracle.test.ts` (оболочка порта после
тех же щелчков).

| Постройка | Панель (кадр) | Подсказки (память = порт) | Выбор: +0x224 / +0xba / mouseState (память = порт) | Сетка после выбора | b |
|---|---|---|---|---|---|
| School1 (0x13) | 100 % | Lumberjack, Miner, Farmer; фон 4 × «NULL» | B: 0x14 / 0x14 / 5 | 100 % | панель людей 100 %, в руке 0 |
| School2 (0x17) | 100 % | Lumberjack, Miner, Farmer, Jeweller, Builder; фон «NULL» | E: 8 / 8 / 5 | 100 % | 100 % |
| Barrack1 (9) | 100 % (лучник — Alfa) | «You need a weaponsmith's workshop to train archers.», Swordsman, Spearman | C: 1 / 1 / 5; щелчок по лучнику — ничего (mouseState 0), кадр 100 % | 100 % | 100 % |
| Barracka2 (0x1f) | 100 % | как Barrack1 | — | — | 100 % |

Итог: 14 кадров боковой панели — 100 % (сначала 3 кадра сетки расходились на ~1600 точек: у порта кнопка постройки оставалась
нажатой — после выбора FUN_080fd5d0 создаёт кнопки сетки заново, нажатой нет; исправлено — `gridReleased`). Тесты без эталона —
`port/tests/bldsel.test.ts` (типы 0xed, раскладки, места кнопок и сообщения, лучник/кузница, ввод: выбор → щелчок по карте не
ставит, призрака нет → шахтёр → постановка → School1 с educatedCaste 0x14; b; лаборатория).

### Г3 — окно построений TeamHandler (FUN_08180230) — кадры эталона для будущей раскладки

`stages/31-ui-tails-2/src/teamhandler_oracle.py shoot` (новая партия Prophecy, провинция 25), запись `work/31-ui-tails-2/teamhandler/`
(27 кадров + index.json), манифест `out/manifest-teamhandler.sha256`. Состояния: **none** (t без выделения: окно «одиноких» бойцов —
сетка значков с полосками HP, справа портрет и три командира, Exit), **hero** (Alt+h, t: сетка строя 11×11 с героем в центре, кнопки
построений и шесть красных кнопок вверху), **comm** (Alt+l, t); по 9 кадров с курсором (полоса подсказок внизу), 4 кадра щелчков по
кнопкам построений у героя без подчинённых (видимых изменений нет), кадры после Exit. **С портом не сверялось — окна в порте нет.**
