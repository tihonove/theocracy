# Realm: панель Diplomacy (cVODiplomacy) — разбор кода вида

Пометки: ✅ сверено с кадром эталона (`work/14-panels/frames/realm-s3-built/diplomacy.png`, пиксели) / 📖 только по коду / ❓ предположение.
Источник: `readable/theocracy.real/cVODiplomacy.c`, `_other/08150000-0815ffff.c` (cTribe_*, FUN_0815f450), `_other/08160000-0816ffff.c`
(ресурсы, FUN_08162390), `cDipJewelBox.c`, `cDipSureBox.c`, `cDipTextBox.c`, `cVOTribeButton.c`, `cVOHead.c`, `cDButton.c`, `cCloseButton.c`.

## Открытие, закрытие, время

| что | где | 📖/✅ |
|---|---|---|
| Кнопка верхней полосы Realm (0xe1,3), сообщение 10, клавиша **D** («Diplomacy Panel (D)») | `cRealmMenu::Notify` → `FUN_08162220` | ✅ (кадр + key-d.png) |
| Не открывается, если `gameInfo->flag50` | FUN_08162220 | 📖 |
| `cScreen::SetPointer(&DAT_086456a0)`; `new cVODiplomacy` (0xd40 байт); `+0x48` = корень экрана; вставка в корень (`Intuition+0x24 → +0x14`), `+0x6e=1` (модальная ❓) | FUN_08162220 | 📖 |
| **timeLock** `FUN_081f93f0(realm)` при открытии | FUN_08162220 | 📖 |
| **timeUnlock** (`FUN_081f9430`) у дипломатии **не найден**: ни в `~cVODiplomacy`, ни среди 15 вызовов 0x81f9430 в objdump. Счётчик блокировки (`realm+0x1410 +0x14`) после закрытия остаётся +1 | — | 📖, ❓ проверить в эталоне: идёт ли время после закрытия Diplomacy |
| Закрытие: кнопка Close (id 0xf) или клавиша (Process: событие 8, код 0xf ❓ Esc) → `SendMsg(parent, 0x10)`; удаляет родитель | Notify case 0xf / Process | 📖 |
| `Process` каждый кадр удаляет закрытые (не в списке) диалоги +0xd30/+0xd34/+0xd38 | 0x815d750 | 📖 |

Адреса: конструктор 0x815bf30, деструктор 0x815d480, Paint 0x815efe0, Process 0x815d750, Notify 0x815d870, показ кнопок действий `FUN_0815f450`.

## Список держав

- Перебор **id 1…5** (Axocopan, Yaxuna, Huatepec, Iztahuacan, Teotitlan — `TribeName_<id>`), строка **жёстко по id**: строка i = id−1, y = 56+40·i.
  Скрытые держав не «сдвигают» соседей вниз/вверх. 📖 (✅ Axocopan, id 1 — первая строка).
- Условие показа: `Tribe_IsKnown(игрок, id)` (relation ≠ 0) **и** `FUN_08159f00(tribes[id])` — у племени есть хоть одна провинция
  (обход `realm+0x1468`, `owner +0x40aae == id`). Испанцы (6) и прочие ≥6 не перечисляются никогда. 📖
- Если ни одной — показывается текст `diplomacy_no_tribes` «You have no contact with other tribes». 📖
- Создаются все 5 строк (кнопка, help-боксы, голова) всегда; к панели прикрепляются только видимые. Список строится **один раз при открытии**;
  статус (Paint) перечитывается каждый кадр. 📖

## Раскладка (панель в (164,119) абс.)

Порядок отрисовки = порядок вставки детей: [видимые строки: helpbox-имя(+кнопка внутри), helpbox-статус, голова] по id → (no_tribes) → Close → заголовок.
Потом Paint самой панели рисует статус. Кнопки действий вставляются позже (по выбору). Режимы: `copy` = gd+0x18 PutBitmap_I, `key` = +0x30 AMask, `add` = +0x24.

| элемент | файл / текст | отн. (x,y) | абс. | размер | шрифт/режим | ✅/📖 |
|---|---|---|---|---|---|---|
| фон cVODiplomacy (cVOBitmap, +0x74=1) | `data/dip/alap.raw` | (0,0) | (164,119) | 471×362 | key | ✅ |
| заголовок cTextBox | `diplomacy_main` «Diplomacy» | (40,13) | (204,132) | 391×30 (w−80) | `big_black.mft`, по центру (cTextBox) | ✅ |
| нет держав cTextBox (только если пусто) | `diplomacy_no_tribes` | (40,150) | (204,269) | 391×130 | `small_black.mft` (DAT_085bfb00) | 📖 |
| строка i: cVOHelpBox «имя» | help `diplomacy_selecttribe` | (118,56+40i) | (282,175+40i) | 135×24 | невидим, подсказка | 📖 |
| ↳ cVOTribeButton (ребёнок helpbox, +0x74=0) | `data/dip/tribe.raw`; help `diplomacy_selectbutton` | (0,0) от helpbox | (282,175+40i) | 136×25 | copy | ✅ |
| ↳↳ переключатель cVOAButton/cVOSwitch, id = tribe id (1…5), звук button1.wav | `data/dip/g1.raw` / нажатый `g1b.raw` | (6,6) от кнопки | (288,181+40i) | 16×14 | ❓ режим | ✅ место |
| ↳ имя племени | `TribeName_<id>` | (+30,+5) от кнопки | (312,180+40i) | — | `small_black.mft` (DAT_086435c0) | ✅ |
| строка i: cVOHelpBox «статус» | help `diplomacy_relationship` | (280,56+40i) | (444,175+40i) | 100×24 | невидим | 📖 |
| строка i: cVOHead | рамка выбора `data/dip/vil.raw` (только выбранная, +0x74) | (83,57+40i) | (247,176+40i) | 29×25 | add | 📖 |
| ↳ флаг | `data/dip/color/` fl, fs, fz, fp, ft для id 1…5 | (+5,+3) | (252,179+40i) | 18×20 | key | ✅ (id 1 fl — фиолетовый) |
| статус (Paint панели) | `RelationName(relation[id])` | (300,63+40i) | (464,182+40i) | — | `small_black.mft`, PutText | ✅ «Neutral» |
| Close cCloseButton (cTextButton, id 0xf) | `data/dip/butt0.raw`/`butt1.raw`, текст `diplomacy_button_close` «Close» | (208,330) | (372,449) | 55×25 | small_black | ✅ |

Текст статуса (`cTribe::RelationName` 0x815a600): 0 «Unknown», 1 **«Wary»** (`dip_rel_wary`; это война!), 2 «Hostile», 3 «Neutral» (`dip_rel_neutral`),
4 «Friendly», 5 «Allied» (`dip_rel_allied`); 2 и 4 — литералы в коде. 📖

### Кнопки действий (cDButton; все с `kg.raw`/`kgb.raw` 21×20, текст в (+35, (20−высота шрифта)/2), `small_black.mft`, help `diplomacy_changerel`)

| смещение | id | текст | отн. | абс. |
|---|---|---|---|---|
| +0x1d8 | 0xe | «Request Aid» (литерал) | (168,280) | (332,399) |
| +0x2f8 | 0xd | `dip_action_breakalliance` «Break Alliance» | (168,270) | (332,389) |
| +0x418 | 0xb | `dip_action_offeralliance` «Offer Alliance» | (168,270) | (332,389) |
| +0x538 | 0xc | «Terminate Trade Treaty» | (168,280) | (332,399) |
| +0x658 | 9 | «Offer Trade Treaty» | (168,260) | (332,379) |
| +0x778 | 10 | «Close Borders» | (168,280) | (332,399) |
| +0x898 | 7 | «Open Borders» | (168,260) | (332,379) |
| +0x9b8 | 6 | `dip_action_requestpeace` «Request Peace» | (168,270) | (332,389) |
| +0xad8 | 8 | `dip_action_declarewar` «Declare War» | (168,290) | (332,409) |

Какие видны (`FUN_0815f450`, проверено и по objdump 0x815f450…) — по relation игрока к выбранному племени: 📖

| выбор / relation | видимые кнопки |
|---|---|
| ничего не выбрано (−1) | нет |
| 5 Allied | Break Alliance, Declare War |
| 4 Friendly (торговый договор) | Offer Alliance, Terminate Trade Treaty, Declare War |
| 3 Neutral | Offer Alliance, Declare War |
| 2 Hostile (границы закрыты) | Open Borders, Declare War |
| 1 War | Request Peace |

**Request Aid, Offer Trade Treaty, Close Borders не показываются никогда** (объекты есть, в дерево не вставляются). 📖

## Выбор державы (Notify 1…5)

Клик по переключателю строки (id = tribe id): если нажат — `sel(+0xd3c) = id`, иначе −1; остальные переключатели отпускаются (`Release`);
рамка `vil.raw` — у выбранной головы. Затем `FUN_0815f450` (кнопки). 📖

## Действия → диалоги → изменения состояния

Нажатие кнопки действия: создаётся диалог, `+0xd3d = id кнопки`, диалог модальный (+0x6e=1).
`_N` в ключах = id выбранного племени. Тексты проходят `FUN_0815b3e0` (2-е и далее `%s`/`%d` → `%Xs`/`%Xd`) и `sprintf` **без аргументов** (📖; в текстах accept/reject `%d` нет).

| кнопка | диалог | вопрос | при OK/Yes | ответ | что меняется (📖) |
|---|---|---|---|---|---|
| Request Peace (6) | cDipJewelBox | `diplomacy_requestpeace_question_N` «How many jewels can you offer?» | `Tribe_RequestPeace(tribes[sel], игрок, J, 1)` → ИИ `cEmpireAI::AcceptPeace(игрок, J)` | `..._accept_N` / `..._reject_N` | согласие: relation=3 у обоих, modification=сегодня (если id<6), ИИ +J, игрок −J |
| Open Borders (7) | cDipJewelBox | `diplomacy_openborder_question_N` | `Tribe_OpenBorders` | `diplomacy_openborders_accept_N`/`reject_N` | ИИ-получатель **всегда отказывает** (решает только игрок-получатель); при согласии → 3 |
| Declare War (8) | cDipSureBox | `diplomacy_declarewar_question_N` «Are you sure?» | `cTribe::DeclareWar(tribes[sel], игрок, 1)` | `diplomacy_declarewar_answer_{allied,friendly,neutral,hostile}_N` — по relation **до** объявления | relation=1 у обоих, modification; без согласия |
| Offer Trade Treaty (9) | JewelBox | `..._offertradetreaty_question_N` | `Tribe_OfferTradeTreaty` | accept/reject | ИИ всегда отказ; Axocopan (id 1) — сразу отказ (кнопка не видна) |
| Close Borders (10) | SureBox | `..._closeborders_question_N` | `Tribe_CloseBorders` | `..._closeborders_answer_N` | 3→2 у обоих (кнопка не видна) |
| Offer Alliance (0xb) | JewelBox | `..._offeralliance_question_N` | `Tribe_OfferAlliance` → `cEmpireAI::AcceptAlliance(игрок, J)` | `..._offeralliance_accept_N`/`reject_N` | согласие: 5 у обоих, ИИ +J, игрок −J |
| Terminate Trade Treaty (0xc) | SureBox | `..._terminatetradetreaty_question_N` | `Tribe_TerminateTradeTreaty` | `..._answer_N` | 4→3 у обоих |
| Break Alliance (0xd) | SureBox | `..._breakalliance_question_N` | `Tribe_BreakAlliance` | `..._breakalliance_answer_N` | 5→3 у обоих |
| Request Aid (0xe) | JewelBox (+0x6e=1) | `..._requestaid_question_N` | `Tribe_RequestAid` | accept/reject | ИИ всегда отказ; J не списываются при отказе (кнопка не видна) |

Ответ показывается cDipTextBox (заголовок `diplomacy_messagebox` «Diplomatic Message»), сохраняется в +0xd38; после — `FUN_0815f450` и перерисовка.
Отмена (Cancel/No) — диалог закрывается, ничего не меняется. Баг оригинала: на Request Peace создаются **два** JewelBox, первый утекает (не вставлен). 📖
Изменение отношения зовёт у второй стороны тот же метод с `param_4=0`; `FUN_081f9b80(realm)` сбрасывает кэш (realm+0x140c) ❓ (вероятно, кэш маршрутов/цветов карты).
Если действие совершает ИИ против игрока — письмо игроку `FUN_08162390(id, тип, J)` (тип 0 break, 1 alliance, 2 terminate, 3 trade, 4 close, 5 open, 6 war, 7 peace, 8 aid; ключи `diplomacy_*_request_N`;
окна cDipTextBox в (200,150) / cDipRequestBox с Accept/Reject) — это не эта панель, вне разбора.

### Диалоги

| диалог | фон | место отн. панели (абс.) | содержимое |
|---|---|---|---|
| cDipJewelBox (0x6f4, msg-id 0x17) | `data/dip/box2.raw` 405×258 | (32,50) → (196,169) | заголовок (40,13,325×30) big_black `diplomacy_jewelbox` «Jewel Offer»; вопрос (20,70,365×200) small_black; cViewedSlider `FUN_0816f7f0` (165,125), макс. = казна игрока `Tribe_GetJewels`, поле `data/dip/t1.raw` 63×24 (текстбокс (49,13,44×20)); OK (122,226), Cancel (231,226) |
| cDipSureBox (0x3f8, msg-id 0x18) | `data/dip/box3.raw` 266×116 | (105,120) → (269,239) | заголовок (40,13,186×30) big `diplomacy_surebox` «SureBox» ❓(так в данных); вопрос (20,30,226×200) small; Yes (72,78), No (139,78) |
| cDipTextBox (0x2c0, msg-id 0x19) | `data/dip/box1.raw` 405×258 | (32,50) → (196,169) | заголовок (40,13,325×30) big «Diplomatic Message»; текст (40,50,325×200) small; OK (181,225) |

Кнопки диалогов — cTextButton `butt0.raw`/`butt1.raw` 55×25, small_black, звук button1.wav: OK id 0x11 «OK», Cancel 0x12, Yes 0x13, No 0x14, Close 0xf.
JewelBox при OK пишет значение слайдера (+0x470) в глобал `DAT_0864361c` = J. 📖

## Поля состояния → модель порта

| оригинал | порт (`core/save/types.ts`) |
|---|---|
| cTribe +0x8+4i relation[i] (0…5) | `Tribe.relation[i]` |
| cTribe +0x56+4i modification[i] (день `cTomyTime::ToDays(realm+0x83c)`) | `Tribe.modification[i]` |
| cTribe +0x1 jewel | `Tribe.jewel` |
| provinces `owner +0x40aae` | владелец провинции (условие показа) |
| gameInfo->playerTribe | `PanelCtx.tribe` |

## Команда порта

`diplomacy: { tribe, other, action }` подходит, но **нужно поле `jewels`** (J из JewelBox: решение ИИ AcceptPeace/AcceptAlliance зависит от суммы,
списание у игрока). Результат (accepted) нужен виду для текста ответа — событием (`diplomacyResult { tribe, other, action, accepted }`) ❓.
Значения `action` (по id кнопки): `requestPeace` (6), `openBorders` (7), `declareWar` (8), `offerTradeTreaty` (9), `closeBorders` (10),
`offerAlliance` (11), `terminateTradeTreaty` (12), `breakAlliance` (13), `requestAid` (14). В Prophecy с панели достижимы только
6, 7, 8, 11, 12, 13; jewels — у 6, 7, 9, 11, 14.

## Открытые вопросы / не разобрано

- ❓ timeUnlock после закрытия Diplomacy (см. выше) — снять в эталоне: открыть D, закрыть, посмотреть, идёт ли дата.
- ❓ `FUN_0816d6b0(textbox, 0)` — выравнивание/режим cTextBox (у заголовков 0); `cTextBox` центрирует — как в port/view/panels.
- ❓ режим вывода переключателя g1/g1b и help-подсказки (куда пишутся — строка состояния внизу, как «Diplomacy Panel (D)»).
- Не разобраны: `cViewedSlider` (FUN_0816f7f0) подробно — раскладка/ввод слайдера суммы; `cEmpireAI::AcceptPeace/AcceptAlliance` (это ИИ, этап ИИ);
  cDipRequestBox (входящие предложения ИИ).
- Кадр s6-year не просматривал (по сообщению — есть).
