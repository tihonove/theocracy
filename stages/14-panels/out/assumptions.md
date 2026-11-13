# Этап 14 — допущения (куски А, А2, А3, А5: каркас и панели провинции)

Пометки: ✅ сверено с эталоном / 📖 только по коду / ❓ предположение. Здесь — всё с ❓ и всё, что не сверено с эталоном.
Кадры и остатки — [scenarios.md](scenarios.md); перечень панелей — [panels.md](panels.md). Панели Realm — `parts/*-realm.md`.
В конце — строки кода с ❓ (генерируется, `npm run gen:assumptions`; отстал — падает `npm run check`).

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
  жреца (нажата 0 у нового), предметы (mibor, Alfa без флага), лама/погонщик (числа груза — 0 у новых), пустые значки
  хвоста очереди, ползунок при 5 кастах (бегунок слева, без стрелок), окно работ наместника и кнопка наместника в
  Province Info; портрет касты снимает касту; рамка вокруг отряда выделяет только ведущего.
  Выделение для сверки — по кастам и числам с кадра (рамка в живом эталоне выделяет не тот набор, что у порта).
- **Province Info**: фон, заголовок, кнопки, полоса сообщений, список построек и **список людей** (места FUN_0807f4a0, кадры
  people.spn по vtable+0xac), числа cVONumberWindow, **полосы прокрутки** (cVOSlider + cVODragBox по cGD::Box/FrameAlpha,
  высота бегунка FUN_082cf1b0) и **окна** (здоровье, рождаемость — подпись, таблица работ Slaves/Workers/Capacity/Stored/
  Trash, обучение, еда — подпись и строки едоков, склады «Storage capacity» used / total) — 6 кадров, 100 % вне полей чисел
  правил этапа 7.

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
- **Не сделано** (маски кадров, остаток записан): у одного — кнопка GROUP/UNGROUP,
  панель строя FUN_080de8d0, панель заклинаний жреца FUN_080d0060, панели ламы/погонщика, предметы cVOMagicItemPanel; в
  Province Info — окно работ наместника cVOJobWindow (кадров с наместником нет); стрелки epsj/epsb блока значков.
- **Выезд боковой панели** не рисуется; **Province Info открыт** — клавиши провинции молчат; **постановка постройки** —
  только в ближнем виде; щелчок по постройке — по непрозрачному пикселю (кусок А).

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
- `port/src/view/panels/province/bld-other.ts` — `// сверки, out/assumptions.md ❓). Расчётные числа правил — места 'bld.*' / 'info.*'.`
- `port/src/view/panels/province/bld-other.ts` — `//   cVOBldMonsta, cVOBldMen (Tent) — не сделаны ❓.`
- `port/src/view/panels/province/bld-other.ts` — `default: return []; // scroll, monsta, men — не сделаны ❓`
- `port/src/view/panels/province/bld-school.ts` — `img: caste === cs && !barrack ? img1 : img, pressedImg: img1, msg: RADIO.msg, // казарма: нажатой нет ✅ кадры a4-s6/a4-s3 (Press в FUN_080f9120 есть — причина ❓)`
- `port/src/view/panels/province/bld-work.ts` — `//     w2; ничего — w4) — от правила, без источника не рисуется ❓. База: tkhg, dem.`
- `port/src/view/panels/province/bld-work.ts` — `const cap = b.underConstruction ? 0 : b.capacity; // ❓ у стройки — Σ цены (нет в сохранении; склад-стройка показывает cVOBldConstr)`
- `port/src/view/panels/province/building.ts` — `/** Готовность постройки, %: у готовой 100; у стройки — нужна цена (selap *_WOOD…) — место правил 'bld.buildPercent' ❓. */`
- `port/src/view/panels/province/building.ts` — `if (workersShown) counter(2, COUNTER_X[2], (b.assignedMen[SLAVE] ?? 0) - slaves); // число: перевозчики = назначенные рабы (+0xf0) − рабы внутри ❓ счёт по коду неполон`
- `port/src/view/panels/province/hostiles.ts` — `* MissionList_AnyKeepsBattle) — у модуля миссий; списка миссий провинции (+0x40aa4) в сохранении ядра нет ❓ — не считаются.`
- `port/src/view/panels/province/info-windows.ts` — `//     (small_red, cVONumberWindow +0x76) у Slaves/Workers — предупреждение работы cJob +0x1c (не в сохранении ❓ — чёрный).`
- `port/src/view/panels/province/info-windows.ts` — `// команда jobKeepSum; нажатие на бегунок без сдвига переключает замок +0x11 (FUN_080b9020; Job.flag ❓ вид не разобран).`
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
