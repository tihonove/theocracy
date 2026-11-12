# Этап 14 — допущения (куски А, А2: каркас и панели провинции)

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
- **Группа**: подписи и полосы HP/ST/XP, cVOMotePanel (повысить — недоступна), командная панель — 100 % вне масок у двух
  состояний; s6-year — 6 пикс.
- **Province Info**: фон, заголовок, кнопки, полоса сообщений, список построек и **список людей** (места FUN_0807f4a0, кадры
  people.spn по vtable+0xac), числа cVONumberWindow, **полосы прокрутки** (cVOSlider + cVODragBox по cGD::Box/FrameAlpha,
  высота бегунка FUN_082cf1b0) — 6 кадров, остаток 3218 (ниже).

## Только по коду 📖
- Переходы боковой панели, горячие клавиши b / пробел / i, OK Province Info — Enter/Escape/i (кусок А).
- Таблица каст MAN_CLASSES (имя, портрет, боец, ведёт строй, понизить/повысить, кадр people.spn) — из vtable cMan_<Класс>
  генератором; проверены в кадрах только разведчик/копейщик/… трёх состояний.
- Таблица классов построек BLD_CLASSES (подпанель по слотам vtable cBld_<Тип>, ресурс, ключ мест) и .data: места значков
  MIB (DAT_084c9000), мастер по ресурсу (DAT_084c8f62), пределы полос CAP_* (0x84c861d).
- Счётчики шапки у прочих построек: мастер — `assignedMen[MASTER_BY_RESOURCE[ресурс]]` (стройка и не производящие —
  `assignedMen[8]`), перевозчики — назначенные рабы (+0xf0 = assignedMen[25]) минус рабы внутри (в декомпиляте счёт
  потерян — вычитаемое ❓), места — `<ТИП>_ROOM_FOR_PEOPLE` (у типа без ключа — счётчик не рисуется ❓).
- Команды кнопок (заготовки, поля уточнят этапы 7–8): `menOrder` (stop 0x14, holdpos 0x16, promote 0x23, demote 0x24 —
  коды трубы команд cProvince), `setEducation`, `buyGovernor`, `upgradePalace`, `assignMen`, `build`, `demolish`,
  `openProvinceInfo`/`closeProvinceInfo`.

## Предположения ❓
- **Имена и поля команд** — заготовки; patrol — режим мыши (mouseState = 1), порт только шлёт ui `man-patrol` (не исполняет).
  Понизить в оригинале сначала спрашивает подтверждение (cConfirmVO BLDTEXT_DemoteConfirm) — порт шлёт команду сразу.
- **Расчётные числа** — места без источника (values.ts): `bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent`,
  `bld.finishIn`, `bld.need`, `bld.daysLeft` (School_DaysLeft; у эталона «----» — маска кадра), `province.jewels` (казна —
  доступность Governor/Upgrade; без источника кнопки доступны), `info.birthsPerYear`, `info.health.*` — рисуются пустыми.
- **Мигание полос** человека ниже CRITICAL_*_PERCENT (счётчик анимации DAT_085a3400) — порт рисует исходный цвет.
- **Максимум HP группы** у s6-year: порт на 2 пикс. длиннее (6 пикс.) — Σ Man.max из сохранения; в живом оригинале +0x70,
  видимо, пересчитан после загрузки (правило этапа 8, balance/combat.md §2).
- **Province Info, нижние 6 строк областей списков** (y 233…238): у эталона там фон, у порта — плитка hatter.raw (условие
  цикла cVOScrollArea::vslot1 / отсечение не разобраны) + 2 угловых пикс. FrameAlpha — остаток 3218 на всех 6 кадрах.
- **Видимость кнопок базы** у подпанелей, кроме дворца, — tkhg и dem всегда; у дворца tkhg — «внутри кто-то есть» (условие
  счёта в vslot6 потеряно), dem — без проверки провинции vtable+0xb4.
- **Люди в постройке (cVOBldMIB)**: касты блока — только стройка и дворец (поле +0xba workerCastes не в сейве); формат
  «внутри(назначено)» при FUN_081b7870 (нужны рабы-перевозчики) — только для стройки.
- **Не сделано** (маски кадров, остаток записан): подпанели cVOBldConstr, …Processor, …Store, …School (школы/казармы — та же
  механика, что дворец, но свои дети), …Hosp, …Pyramid, …HWeap, …Weap, …Animal, cVOBldSuper; блок значков каст группы
  cVOManBar и кнопка GROUP/UNGROUP; у одного — кнопка GROUP/UNGROUP (членство в отряде), панель строя FUN_080de8d0, панель
  заклинаний жреца FUN_080d0060, панели ламы/погонщика, предметы cVOMagicItemPanel; в Province Info — здоровье
  (FUN_08086cc0), cVOJobWindow, cVOStatisticPanel, cVOEducation, cVOFoodWindow3, cVOStorePanel, cVOBirthPanel, наместник.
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
- `port/src/app/panels/windows.ts` — `* MissionList_AnyKeepsBattle) — у модуля миссий; списка миссий провинции (+0x40aa4) в сохранении ядра нет ❓ — не считаются.`
- `port/src/app/panels/windows.ts` — `/** Emulate выключена (cVOProvExit, Disable) 📖: Prophecy (scenarioId 0) и есть люди племени 6 (❓ смысл; миссии — ❓ см. выше). */`
- `port/src/view/panels/province/building.ts` — `//   значок касты работников WORKER_ICONS (cBuilding::vslot52) в (0x1e, 0x43) — у базового класса каст нет (0x2a) ❓;`
- `port/src/view/panels/province/building.ts` — `//   рисуются tkhg и dem ❓ (vslot6 прочих подпанелей не разобраны).`
- `port/src/view/panels/province/building.ts` — `// Не сделано (❓, out/assumptions.md): подпанели cVOBldConstr, …Processor, …Store, …School, …Hosp, …Pyramid, …HWeap, …Weap,`
- `port/src/view/panels/province/building.ts` — `/** Готовность постройки, %: у готовой 100; у стройки — нужна цена (selap *_WOOD…) — место правил 'bld.buildPercent' ❓. */`
- `port/src/view/panels/province/building.ts` — `if (workersShown) counter(2, COUNTER_X[2], (b.assignedMen[SLAVE] ?? 0) - slaves); // число: перевозчики = назначенные рабы (+0xf0) − рабы внутри ❓ счёт по коду неполон`
- `port/src/view/panels/province/building.ts` — `// подпанель класса (cVOBldPanel FUN_080f9120): стройка / производство / дворец; прочие классы ❓ (база + производство)`
- `port/src/view/panels/province/building.ts` — `// база (cVOBldPalace::vslot6): tkhg — если внутри есть люди; dem — не шахта и не +0xc8 (провинция +0xb4 ❓ — нет)`
- `port/src/view/panels/province/building.ts` — `for (const d of BASE_BUTTONS) out.push(baseButton(d, b)); // ❓ видимость по классу не разобрана (кроме дворца)`
- `port/src/view/panels/province/info.ts` — `//   заголовок cVOHeader (0x62, 8): PutText small_black.mft — имя провинции (FUN_081d4ee0; строка provincename_<номер> ❓);`
- `port/src/view/panels/province/info.ts` — `//     prizebutton.raw / prizebuttondn.raw (0x1de, 2), provinfo_limit (окно Storage Limit — панели Realm, не здесь ❓);`
- `port/src/view/panels/province/info.ts` — `// Не сделано (❓, out/assumptions.md): здоровье (FUN_08086cc0), cVOJobWindow, cVOStatisticPanel, cVOEducation,`
- `port/src/view/panels/province/man.ts` — `//       кадр недетерминирован; порт рисует фазу 0 = исходный цвет ❓).`
- `port/src/view/panels/province/man.ts` — `//   cVOMagicItemPanel FUN_080d2430 (0x16, 0xcf): рамки mibor.raw появляются только с предметами (vslot2 0x80d2a20) ❓ не сделано.`
- `port/src/view/panels/province/man.ts` — `//   Не сделано (❓, out/assumptions.md): кнопка GROUP/UNGROUP (0xd, 0xad; членство в отряде — не в состоянии ядра), панель`
- `port/src/view/panels/province/man.ts` — `if (d.name === null && m.caste === MITEM && !m.mitem?.item) [name, icon] = MITEM_EMPTY; // с предметом — картинка предмета ❓`
- `port/src/view/panels/province/man.ts` — `*  без отсечения — 608 пикс.): дети cVObject отсекаются прямоугольниками соседей поверх ❓ (механизм отсечения не разобран). */`
- `port/src/view/panels/province/man.ts` — `disabled: () => demoteOff, command: order('demote') }); // окно подтверждения BLDTEXT_DemoteConfirm (cConfirmVO) — не рисуется ❓`
- `port/src/view/panels/province/men.ts` — `//   блок значков каст cVOManBar FUN_080cbc40 (0xf, 2, 0x84×0x77) — ❓ не сделан (ползунок eps.raw, кнопки epsj/epsb,`
- `port/src/view/panels/province/men.ts` — `//     (FUN_081c3f70 / FUN_081c42a0), XP — Σ опыта / FUN_081c43b0 ❓ (знаменатель не разобран — берём n·1000, предел`
- `port/src/view/panels/province/men.ts` — `//     длиннее эталона — +0x70 в живом оригинале, видимо, пересчитан после загрузки ❓);`
- `port/src/view/panels/province/men.ts` — `//   кнопка GROUP/UNGROUP (gug.raw, (0xd, 0x109)) — видимость по cProvince vtable+100/+0x68 не разобрана ❓ не рисуется.`
- `port/src/view/panels/province/men.ts` — `const XP_MAX = 1000; // число: предел опыта Man.xp 0..1000 (stages/4-balance/out/structs.md) — знаменатель XP ❓`
- `port/src/view/panels/province/men.ts` — `/** Параметры полос (selap [OtherValues]); вид получает их через PanelCtx.values (имена 'param.*') ❓ — по умолчанию из selap. */`
- `port/src/view/panels/province/palace.ts` — `//   база FUN_080e3ab0: dem.raw (0x2f, 0x1f5) — если не шахта (+0x7c), не +0xc8 и не провинция +0xb4 ❓; tkhg.raw (7, 0x1f5)`
- `port/src/view/panels/province/palace.ts` — `//     — если внутри есть люди (vslot6: счётчик по +0x94) ❓ условие счёта не разобрано — берём «есть кто-то».`
- `port/src/view/panels/province/palace.ts` — `// Не сделано (❓): cVOAdjustableNumber (0x62, 0x1a0) и cVOGadgetValueLine (0x61, 0x172) создаются, но в дерево не входят.`
- `port/src/view/panels/province/palace.ts` — `*  он внутри, —, раб]; прочие — поле постройки +0xba (workerCastes, не в сейве ❓ — пока только эти два случая). */`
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
