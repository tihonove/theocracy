# Realm: караван — Transportation Panel (cTradeVOCore), Caravan Command Panel (cUnitCMDReq), список отрядов (cUnitReq)

Пометки: ✅ сверено с кадром эталона / 📖 только по коду / ❓ предположение. Кадров торговли нет — всё 📖.
Источник: `_other/08190000-0819ffff.c` (FUN_08196c70), `cBigMap.c` (клик по карте 0x1000…, FUN_081a9500, FUN_081ab710, FUN_081aa540),
`cUnitCMDReq.c`, `cUnitReq.c`, `cTradeVOCore.c`, `_other/08120000-0812ffff.c` (cRealmUnit, выделение), `cRealmUnit.c`, english.sdb.

## Что такое караван и откуда он берётся (Prophecy)

- «Караван» — это **любой отряд Realm** (cRealmUnit) игрока. Создаётся из провинции: подсказка `provmsg_6`:
  «set down a caravan camp in the province, send the units you want to move to another province into the camp and exit to Realm View.
  After you have selected the caravan by left clicking and after you have clicked on the destination province, the Caravan Command Panel will appear».
  Постройка — Caravan Camp (`BLDTEXT_gTent`, клавиша **L**, `HTLE_PlaceTent` «Place Caravan Camp (L)»). 📖 (по тексту игры)
- Грузоподъёмность отряда `cRealmUnit+0x4e` = Σ `man->vslot4()` по живым людям отряда (состояние ≠ 2, ≠ 10) (0x812c0xx… «+0x4e = iVar5»).
  `vslot4` переопределён только у **cMan_Lama** (0x8240cf0) — везут **ламы** (`panel_lama_corn…` «Amount of corn the llama carries»). 📖
- Флаг `+0x4d` — **не «караван», а «выделен»**: ставится при добавлении в набор выделенных `DAT_085becd8` (cSelectedUnits, `FUN_0812ddd0`),
  снимается `FUN_0812dda0`/`FUN_0812de40`; при загрузке = 0. 📖

## Чем открывается

| окно | как открыть | где | 📖 |
|---|---|---|---|
| **Transportation Panel** (FUN_08196c70, провинция = 0) | ЛКМ по **своему** отряду на карте Realm, **уже выделенному** (второй клик; без модификатора `param_3`) | cBigMap 0x1143 | 📖 |
| то же | в окне списка отрядов (cUnitReq) — кнопка мыши ≠ левой (`param_2[1] ≠ 0`, ❓ правая) по строке отряда | cUnitReq ~0x407 | 📖 |
| Transportation Panel (с провинцией) | Caravan Command Panel → кнопка 3 (`HTLE_Tradehere` «Go there and exchange goods», Notify 3 «TRADE») | cUnitCMDReq::Notify | 📖 |
| **Caravan Command Panel** (cUnitCMDReq) | выделен(ы) отряд(ы) (`DAT_085bece0 ≠ 0`) → режим карты 3 «eUnitCMD» → ЛКМ по провинции (если `prov+0x400fa == 0`) | FUN_081a9500 → FUN_081ab710 | 📖 |
| **cUnitReq** (список отрядов) | клик в точку, где **несколько** своих отрядов | cBigMap → FUN_081aa540 | 📖 |
| выделение отряда | первый ЛКМ по своему отряду (`+0x4d=0` → выделить; без модификатора — снять остальные, `FUN_081a7ec0(this,3)` — режим карты 3) | cBigMap | 📖 |

Попадание по отряду: только `tribe(+0x20) == игрок`; экранная точка `(+0x52, +0x56)`; прямоугольник x∈[x−10, x−10+w+10), y∈[y−20, y−20+h+12),
w/h — кадр спрайта отряда (`+200` cAnimBitmap). 📖

## Transportation Panel — FUN_08196c70(pos, unit, province)

`printf("StartTradeReq::Prov:%x")`. Режим боковой части («Tharm»):
- `+0x4e == 0` (нет лам) → **0**: `cTradeVOTharm0`, фон `data/realm/panel/ablak.raw`;
- иначе, `province == 0` или `unit+0xc == 0` → **1**: `cTradeVOTharm1`, `ablak2.raw`;
- иначе → **2**: `cTradeVOTharm2`, `ablak1.raw`.
Аргумент `pos` = (0x7a, высота `data/realm/ff.raw` + 0x32) — **не используется** (ядро ставится по центру). 📖
timeLock `FUN_081f93f0` в конце построения; timeUnlock — в `~cTradeVOCore` (0x82d509e) ✅ по objdump. Заголовок окна (+0x50) `Trade_erreq` («NULL»).

### Ядро cTradeVOCore (0x7b4 байт), `cVObject::MoveToCenter` → (72,45) абс. ❓ (по размеру 656×509)

| элемент | файл / текст | отн. | абс. | размер | 📖 |
|---|---|---|---|---|---|
| фон (key) | `data/realm/panel/panel.raw` | (0,0) | (72,45) | 656×509 | 📖 |
| c1NumberVO | help `NVL_help` (дни корма лам) | (115,156) | (187,201) | 68×24 | 📖 |
| c1NumberVO | `NVJ_help` (мясо ягуаров) | (115,184) | (187,229) | 68×24 | 📖 |
| c1NumberVO | `NVMC_help` (еда людей) | (115,233) | (187,278) | 68×24 | 📖 |
| c1NumberVO | `NVMM_help` (еда людей) | (115,262) | (187,307) | 68×24 | 📖 |
| cVOSlider (горизонт.) + cVODragBox | дорожка/ползунок `data/realm/panel/alsoab~1.raw` 508×12; help `Trade_Slider` | (71,367) | (143,412) | 509×13 | 📖 |
| cTradeVOCore::cClient — люди отряда (иконки `data/icon/pap4.raw` 44×60 на человека; шаг × `DAT_085a9b00` = ширина pap4) | help `Trade_Client` «Members of the caravan» | (72,383) | (144,428) | 508×86 | 📖 |
| cVOSumLine «здоровье» (цвет 0xff, 0, 0) | help `HTLE_TradeHealt` «Health status of your caravan»; значение = sum·100/max | (87,82) | (159,127) | 46×3 | 📖 |
| Exit cTextButton (id ❓) | `data/panel/gombkia.raw`/`gombbea.raw` 55×25, `menu_text_exit` «Exit», small_black; help `Trade_Exit` | (300,477) | (372,522) | 55×25 | 📖 |
| боковая часть Tharm | см. ниже; help `Trade_Tharm` | (240,47) | (312,92) | 346×313 | 📖 |

### Tharm (боковая часть), координаты от Tharm (абс. = +(312,92))

| режим | элемент | файл | отн. | id сообщения | что | 📖 |
|---|---|---|---|---|---|---|
| все | кнопка «инфо провинции» | `gomb1k.raw`/`gomb1b.raw` 36×23 | (14,5) | 0x2bcc | `Trade_PInfo` (subject province) | 📖 |
| 1 | c2NumberVO | — | (20,279) 108×22 | — | `TradeTharm1Sum1` «Amount of resources of your caravan» | 📖 |
| 1 | c2NumberVO | — | (140,279) 108×22 | — | `TradeTharm1Sum2` «… in your province» | 📖 |
| 1 | ×6 ресурсов i: c1NumberVO | — | (171, 72+29i) 49×23 | — | `TradeTharm1Res<i>` | 📖 |
| 1 | ×6: слайдер FUN_08080160 | ❓ | (48, 74+29i) | — | значение = `FUN_080b81c0(unit+0xa4, i)` (груз i) | 📖 |
| 1, 2 | ×6: кнопка «выбросить» | `gomb2k.raw`/`gomb2b.raw` 36×23 | (298, 74+29i) | 0x6f+i | `Trade_hesw` | 📖 |
| 2 | c2NumberVO | — | (17,279) 108×22 | — | `TradeTharm2Sum1` | 📖 |
| 2 | кнопка | `gombk2/gombb2` 36×23 | (189,5) | 0x2bcd | `Trade_PInfo2` (destination) | 📖 |
| 2 | кнопка | `gombk3/gombb3` 32×19 | (120,42) | 0x2f5c | `Trade_Price1` (Storage Limit subject) | 📖 |
| 2 | кнопка | `gombk4/gombb4` 32×19 | (168,42) | 0x2beb | `Trade_Price2` | 📖 |
| 2 | переключатель (нажат, если `unit+0x3c`) | `bal_ki/bal_be` 25×32 | (283,269) | 0x5674 | `Trade_Eat1` «Food supply of subject province» | 📖 |
| 2 | переключатель (если `unit+0x3d`) | `jobb_ki/jobb_be` 20×34 | (308,268) | 0x56d8 | `Trade_Eat2` | 📖 |
| 2 | ×6: c1NumberVO | — | (48, 72+29i) 48×23 | — | `TradeTharm2Res<i>` | 📖 |
| 2 | ×6: переключатель «грузить здесь» (если `unit+0x28+i`) | `gomb6k/gomb6b` 13×13 | (130, 78+29i) | 0xde+i | `Trade_Inw` | 📖 |
| 2 | ×6: переключатель «грузить там» (если `unit+0x2e+i`) | `gomb6k/gomb6b` | (178, 78+29i) | 0x14d+i | `Trade_Outw` | 📖 |

Ресурсы i = 0…5 — по порядку `HTLE_TradeButton*`: ❓ Corn, Meat, Wood, Stone, Gold, Jade (+Jewels — 7-й ключ есть, строк 6). Кнопки в режиме неактивные/недоступные
(`CreateDPal` + `+0x135=1` при условии `FUN_0812c490(unit)` ≠ … ❓) — не дорисовано.

### Поля отряда → модель порта (`RealmUnit`)

| cRealmUnit | смысл | порт |
|---|---|---|
| +0x20 u8 | племя | ❓ в `fields` |
| +0x24 | «subject»/домашняя провинция (ptr; в .tsg индекс+1) | `province` ❓ |
| +0xc | провинция назначения/текущая (`FUN_0812db50`) ❓ | `fields` ❓ |
| +0x28[6], +0x2e[6] | флаги «грузить здесь / там» по ресурсам | `unk28`, `unk2e` |
| +0x3c, +0x3d | флаги «кормиться в subject / destination» | `tail`/`fields` ❓ |
| +0x4e | грузоподъёмность (Σ лам) | `fields` ❓ |
| +0x52, +0x56 | точка на экране карты | `fields` ❓ |
| +0xa4 | склад груза (6 ресурсов) | ❓ |
| +0x8c, +0xa0 | список команд (cUCMD*), текущая | `cmds`, `currentCmd` |

## Caravan Command Panel — cUnitCMDReq (FUN_081ab710(клик, провинция))

Фон `data/realm/4gombos/4gombos.raw` 266×116, место — рядом с кликом, зажато в (0,0)…(780,500) (`FUN_081ae3e0`) ❓ формула. timeLock при открытии,
unlock в деструкторе (там же снятие выделения `FUN_0812de40`).

| кнопка | файл | отн. | id | подсказка | Notify (что делает) |
|---|---|---|---|---|---|
| 1 | `4gombos/1.raw` 45×40 | (30,27) | 1 | `HTLE_GoThereAndWait` | команды `cUCMDGoTown(prov+0x40ab0)` + `cUCMDWait`; `unit+8` = маршрут `FUN_081ca000(prov)` |
| 2 | `2.raw` | (84,27) | 2 | `HTLE_GoThereAndEnter` | `cUCMDTenting(prov+0x40ab0)` ❓ (подсказка «Enter», класс «Tenting») |
| 3 | `4.raw` | (138,27) | 3 | `HTLE_Tradehere` | `printf("TRADE")` → Transportation Panel (unit, province) |
| 4 | `3.raw` | (192,27) | 4 | `HTLE_Attack` | `cUCMDEnter(prov+0x40ab0)` ❓ (подсказка «Attack») |
| Cancel | `data/provinfo/g1.raw` 55×25, текст `HTLE_Cancel`, small_black | (106,85) | 5 | Cancel | закрыть |

Кнопки 1,2,4: очищают список команд (`+0x8c`), `+0xa0=0`, добавляют команду, окно закрывается. Расхождение подсказок и классов (2/4) — ❓, проверить в эталоне.

## cUnitReq (FUN_081aa540) — список отрядов в точке клика

Строка на отряд; ЛКМ — переключить выделение (`+0x4d`), другая кнопка — Transportation Panel этого отряда. Раскладку не разбирал.

## Команды порта

- `trade: { tribe, province, resource, amount }` — **не подходит**: в оригинале нет «продать/купить», есть груз отряда. Предлагаю:
  - `caravanCargo: { tribe, unit, resource, amount }` — слайдер груза (режим 1);
  - `caravanDump: { tribe, unit, resource }` — кнопка 0x6f+i;
  - `caravanFlags: { tribe, unit, resource, loadHere?: boolean, loadThere?: boolean, feedHere?: boolean, feedThere?: boolean }` — +0x28/+0x2e/+0x3c/+0x3d;
  - `unitOrder: { tribe, unit, province, order: 'wait' | 'tent' | 'enter' }` — Caravan Command Panel (кнопки 1, 2, 4).
- `march: { tribe, from, to, count, men? }` — отряд в оригинале не «count из провинции», а готовый cRealmUnit: нужен `unit` (id) вместо from/count,
  либо отдельная команда «сформировать отряд из лагеря» (`tribe, province, men[]`). Что делают обработчики Notify Tharm1/2 и cTradeVOCore — **не разобрано**
  (числа переноса, ограничения) — нужно до реализации.

## Рецепт открытия в эталоне

A. Если в сохранении уже есть **свой** отряд на карте Realm (состояние s4-console):
1. Загрузить сохранение, Realm. 2. ЛКМ по отряду (точка спрайта; щёлкать ~(x, y−10) от точки +0x52/+0x56) — отряд выделится.
3. Ещё раз ЛКМ туда же → Transportation Panel (по центру, панель 656×509 в (72,45)); режим 0 без лам, 1 с ламами.
4. Для Caravan Command Panel: при выделенном отряде ЛКМ по чужой/своей провинции (не по отряду) → 4 кнопки; кнопка 3 (138+…,27+…) → Transportation режим 2.
B. Если отряда нет — создать в Halls of Freedom: открыть провинцию ((421,352) на карте), клавиша **L** — поставить Caravan Camp; консолью добавить лам:
   `man lama <племя игрока> 3` (и `man lamadriver <племя> 1` ❓ нужен ли погонщик); выделить людей/лам и отправить в лагерь (ПКМ по лагерю ❓);
   выйти в Realm — появится отряд-караван; дальше как в A. Точная последовательность клика «отправить в лагерь» — ❓ (не разбирал cTent).

## Не разобрано

Notify/Paint `cTradeVOCore`, `cTradeVOTharm0/1/2`, `cClient`, слайдер FUN_08080160; обработка id 0x2bcc/0x2bcd/0x2f5c/0x2beb (открывают Province Info / Storage Limit ❓);
cUCMD* (исполнение команд); постройка Caravan Camp и формирование отряда; раскладка cUnitReq.
