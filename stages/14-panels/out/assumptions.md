# Этап 14 — допущения (кусок А: каркас и панели провинции)

Пометки: ✅ сверено с эталоном / 📖 только по коду / ❓ предположение. Здесь — всё с ❓ и всё, что не сверено с эталоном.
Кадры и остатки — [scenarios.md](scenarios.md); перечень панелей — [panels.md](panels.md). В конце — строки кода с ❓
(генерируется, `npm run gen:assumptions`; отстал — падает `npm run check`).

## Сверено с эталоном ✅
- Сетка построек 3×7 (BuildPanel_Create, FUN_080dcf10): рамки okeret.raw с отсечением по прямоугольнику рамки 0x32×0x2d,
  кнопки разрешённых построек (таблица Province.globalTable = DAT_0865a760), переключатель Pyramids — 100 % на кадрах build
  этапа 6 (6 сохранений/новая партия) и build-pyr (страница пирамид: 10 рамок в 2 столбца) — 3 состояния.
- Пустая боковая панель (панель людей без выделения) = фон fopanel2.raw — 3 состояния, 100 %.
- Панель постройки: шапка cVOBuildingInfo (имя, рамка eker1.raw, картинка постройки, полосы готовности) — 3 состояния, 100 %
  вне масок (подпанель класса и строка счётчиков).
- Панель группы: подписи HP/ST/XP (cTextBox: текст на 1 пикс. правее), полосы cVOSelectedSumLine (efker.raw, три строки
  цвет·LIGHT/цвет/цвет·SHADOW, длина round(доля·144)) — 100 % у двух состояний, у s6-year остаток 6 пикс. (см. ниже).
- Province Info: клавиша i и кнопка 5.raw дают один и тот же экран (кадры info = info-button) — у этапа 6 кнопка 5.raw
  значилась «выход в Realm» (исправлено); фон, заголовок provincename_25, кнопки OK/Limit, полоса сообщений, список построек
  (фон области hatter.raw с шагом −5, значки, числа) — остаток 3429 пикс. (полоса прокрутки, нижняя строка области).

## Только по коду 📖
- Переходы боковой панели (сетка ↔ панель людей; щелчок по своей постройке открывает скрытую боковую и показывает панель
  постройки; выделение людей возвращает панель людей) — side.ts; в кадрах видны конечные состояния, не порядок.
- Горячие клавиши: b (build, 0xd), пробел (sp, 0x51), i (Province Info, FUN_081e2330 case 0x14); OK Province Info — Enter,
  Escape, i (по заметке разведки notes/realm-info.md). В эталоне снимали i и кнопки; b/пробел — нет.
- Команды кнопок: dem.raw (сообщение 0xc3) — снос; кнопка постройки + щелчок по карте — постройка. Обработчики 0xc3/0xd9/0xdb
  в коде не найдены (таблица переходов) — смысл кнопок по картинкам ❓.

## Предположения ❓
- **Имена команд** `openProvinceInfo` / `closeProvinceInfo` и поля `build`/`demolish` — заготовки (уточнит этап 7).
- **Расчётные числа** — места без источника (values.ts): `bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent` (у стройки
  нужна цена из selap), `bld.finishIn`, `bld.need`, `info.birthsPerYear`, `info.health.*` — рисуются пустыми.
- **Не сделано** (маски кадров, остаток записан): подпанели классов постройки (cVOBldConstr, …Producer — сделаны только надписи
  и рамки чисел, …Palace, …School, …Store и др.), числа и видимость счётчиков шапки (mester/szallito/max: таблица DAT_084c8f62,
  поле +0xf0), видимость кнопок базы по классу (у храма — только dem.raw), панель одного человека cVOSelectedMan, блок значков
  каст и кнопки GROUP/UNGROUP группы, командная панель FUN_080c6dc0; в Province Info — список людей, здоровье, cVOJobWindow,
  cVOStatisticPanel, cVOEducation, cVOFoodWindow3, cVOStorePanel, cVOBirthPanel, кнопка наместника, полоса прокрутки списка.
- **Доля XP группы**: Σ опыта / (n·1000) (знаменатель FUN_081c43b0 не разобран); максимумы HP/ST — поле Man.max (у оригинала
  Man_GetMaxStats с прибавками) — остаток 6 пикс. у s6-year.
- **Число в элементе списка Province Info** — место (0x42, 0xc) подобрано по кадрам (дочерний cTextBox не разобран), совпало
  на 3 состояниях; полоса прокрутки scroll2.raw — место подобрано (0x29 + 4, 0x68).
- **Выезд боковой панели** (по 0xf пикс. за кадр) не рисуется — сразу конечное место.
- **Province Info открыт** — клавиши провинции молчат, карта не реагирует (в оригинале — свой модальный экран).
- **Постановка постройки** — только в ближнем виде; клетка — `cellUnder` вида (своё обращение проекции этапа 6); красное пятно
  «нельзя ставить» и призрак постройки не рисуются.
- Щелчок по своей постройке — попадание по непрозрачному пикселю картинки (hit.ts этапа 6, ❓ там же).

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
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
- `port/src/view/panels/province/building.ts` — `//   значок касты работников WORKER_ICONS (cBuilding::vslot52) в (0x1e, 0x43) — у базового класса каст нет (0x2a) ❓;`
- `port/src/view/panels/province/building.ts` — `//   emp.raw (0x57, 0x1f5; 0xd9) — какие видны, решает подпанель (vslot6) ❓; в кадрах эталона у Lumberyard — tkhg и dem.`
- `port/src/view/panels/province/building.ts` — `// Не сделано (❓, out/assumptions.md): картинка «люди в постройке» cVOBldMIB с регуляторами, числа счётчиков mester/`
- `port/src/view/panels/province/building.ts` — `/** Готовность постройки, %: у готовой 100; у стройки — нужна цена (selap *_WOOD…) — место правил 'bld.buildPercent' ❓. */`
- `port/src/view/panels/province/info.ts` — `//   заголовок cVOHeader (0x62, 8): PutText small_black.mft — имя провинции (FUN_081d4ee0; строка provincename_<номер> ❓);`
- `port/src/view/panels/province/info.ts` — `//     prizebutton.raw / prizebuttondn.raw (0x1de, 2), provinfo_limit (окно Storage Limit — панели Realm, не здесь ❓);`
- `port/src/view/panels/province/info.ts` — `//     0x26: (((0x26 − w) >> 1) + 10, (0x26 − h) >> 1) (cVOScrollItem::vslot1 0x808b850); число — ❓ (место — по кадру).`
- `port/src/view/panels/province/info.ts` — `// Не сделано (❓, out/assumptions.md): список людей (0x1a1, 100; значки data/teamh/people.spn), здоровье (FUN_08086cc0),`
- `port/src/view/panels/province/info.ts` — `const SCROLL_DX = 0xf; // число: дорожка прокрутки левее области на 0xf (0x29 + 4) — по кадру info ❓`
- `port/src/view/panels/province/info.ts` — `const COUNT_DX = 0x42, COUNT_DY = 0xc; // число: место числа в элементе — подобрано по кадрам info эталона ❓ (дочерний cTextBox элемента не разобран)`
- `port/src/view/panels/province/info.ts` — `// полоса прокрутки списка (FUN_0808c640: cVODragBox по дорожке DAT_085a1c80 = scroll2.raw) — место подобрано по кадру ❓`
- `port/src/view/panels/province/man.ts` — `//       кадр недетерминирован; порт рисует фазу 0 = исходный цвет ❓).`
- `port/src/view/panels/province/man.ts` — `//   cVOMagicItemPanel FUN_080d2430 (0x16, 0xcf): рамки mibor.raw появляются только с предметами (vslot2 0x80d2a20) ❓ не сделано.`
- `port/src/view/panels/province/man.ts` — `//   Не сделано (❓, out/assumptions.md): кнопка GROUP/UNGROUP (0xd, 0xad; членство в отряде — не в состоянии ядра), панель`
- `port/src/view/panels/province/man.ts` — `if (d.name === null && m.caste === MITEM && !m.mitem?.item) [name, icon] = MITEM_EMPTY; // с предметом — картинка предмета ❓`
- `port/src/view/panels/province/man.ts` — `*  без отсечения — 608 пикс.): дети cVObject отсекаются прямоугольниками соседей поверх ❓ (механизм отсечения не разобран). */`
- `port/src/view/panels/province/man.ts` — `disabled: () => k.demote === NO_CASTE, command: order('demote') }); // окно подтверждения BLDTEXT_DemoteConfirm (cConfirmVO) — не рисуется ❓`
- `port/src/view/panels/province/men.ts` — `//   блок значков каст FUN_080cbc40 (0xf, 2, 0x84×0x77) — ❓ не сделан (кнопки epsj/epsb, очередь cVOManQueue);`
- `port/src/view/panels/province/men.ts` — `//     (FUN_081c3f70 / FUN_081c42a0), XP — Σ опыта / FUN_081c43b0 ❓ (знаменатель не разобран — берём n·1000, предел`
- `port/src/view/panels/province/men.ts` — `//     опыта 0..1000 — structs.md); максимум — поле Man.max (Man_GetMaxStats с прибавками не разобран ❓);`
- `port/src/view/panels/province/men.ts` — `//   кнопки GROUP/UNGROUP (gug.raw, (0xd, 0x109)) и командная панель FUN_080c6dc0 (8, 0x172) — ❓ не сделаны.`
- `port/src/view/panels/province/men.ts` — `const XP_MAX = 1000; // число: предел опыта Man.xp 0..1000 (stages/4-balance/out/structs.md) — знаменатель XP ❓`
- `port/src/view/panels/province/men.ts` — `/** Параметры полос (selap [OtherValues]); вид получает их через PanelCtx.values (имена 'param.*') ❓ — по умолчанию из selap. */`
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
