# Окна выхода: cVOExit (Realm), cVOProvExit (провинция), cConfirmVO (меню и др.)

Пометки: ✅ сверено с кадром эталона, 📖 только по коду, ❓ предположение.
Адреса — theocracy.real (`work/4-balance/readable/theocracy.real/…`), libmvos — `work/1-code-map/decomp/libmvos.so.0.9/`.
Тексты — `english.sdb` (`\n` — перенос строки в cTextBox).

## Общее: кнопка cVOAButton окна и горячие клавиши

- Все три окна — кнопки cVOAButton `data/panel/exit/gomb.raw` (обычная) / `gombb.raw` (нажатая), 55×25, шрифт
  `data/fonts/small_black.mft`, звук нажатия `DAT_085c0b40` (общий звук кнопок). 📖
- Горячая клавиша (`cVOAButton +0xbc`, модификатор `+0xc0` = 0): «да»-кнопка — **0x48 Return**, «нет/отмена» — **1 Escape**. 📖
  (cVOExit: `this+300 = 0x48`, `this+0x21c = 1`; cVOProvExit: Escape-кнопка `+0x130 = 0x48`, Exit `+0x220 = 0x48`, Cancel `+0x4f0 = 1`;
  cConfirmVO: Yes `+0x130 = 0x48`, No `+0x220 = 1`.) Т. е. в cVOProvExit Return = «Escape» (сдаться бегством), Escape = Cancel.
- Текст — cTextBox `(0x19, 0x1e)` шрифтом `small_black.mft` (`DAT_085bfb60`), затем `FUN_0816d6b0(textbox, 0)` ❓ (выравнивание; по кадрам —
  строки по центру ✅ quit.png / provexit-escape.png).
- Окна модальные: `+0x6e = 1`, вешаются в корень Intuition (`*(Intuition+0x24)+0x14`). Закрытие — `+0x4c = +0x4d = 1` (удалить).

## A1. Realm — cVOExit («Are you sure you want to quit?»)

| что | значение |
|---|---|
| чем открывается | кнопка Exit верхней полосы Realm (`cRealmMenu`, картинка-кнопка в (0x53, 3), сообщение **0x458**) и её горячая клавиша **Escape** (eKeyCode 1, поле `+0xbc` кнопки, в порте `REALM_HOTKEYS.exit = 1`) ✅ (кадр quit.png, Escape) |
| построитель | `cRealmMenu::Notify` 0x8191… (cRealmMenu.c:2554): `FUN_081a7ec0(bigmap, 0)` — **сброс режима Realm в 0** (eUSelect: гасит режимы Info/Storage/приказа, курсор `move.spn`), затем `cVOExit::cVOExit` 0x823acd0 в (0x10b, 0xf2) = (267, 242), `CalcAbsCoordTree(0,0,0xffff,0xffff)` |
| размер | 0x10a×0x74 = 266×116 = `data/panel/exit/alap.raw` ✅ |
| отрисовка | `cVOExit::vslot1` 0x823b250 — фон `alap.raw` (vtable +0x30 cGD — PutBitmapAMask, ключ 0) в (x, y) окна; дети: кнопки, текст |
| ввод | только кнопки (cVOAButton) |
| время | конструктор: `FUN_081f93f0(realm)` = **timeLock**; любая кнопка: `FUN_081f9430(realm)` = **timeUnlock** 📖 |

Раскладка (отн. окна / абс.):

| элемент | файл/шрифт | отн. | абс. | размер | id |
|---|---|---|---|---|---|
| фон | `panel/exit/alap.raw` | 0,0 | 267,242 | 266×116 | — |
| текст `exitvo_realm` «Are you sure\nyou want to quit?» | small_black.mft | 0x19,0x1e | 292,272 | 216×40 (0xd8×0x28) | cTextBox |
| Yes `exitvo_yes` | gomb/gombb, small_black | 0x48,0x4e | 339,320 | 55×25 | 0x7b6, клавиша Return |
| No `exitvo_no` | то же | 0x8b,0x4e | 406,320 | 55×25 | 0x7b8, клавиша Escape |

`cVOExit::Notify` 0x823b400:
- **0x7b6 Yes**: `bigmap(realm+0x140c)+0x4f4 = 0` — флаг «игра идёт»; цикл Realm проверяет его и выходит → **в главное меню**
  (тот же флаг, что «Back» заставки в `cScenarioCampaign::vslot1` 0x82297b0 — в порте действие `quitGame`). Затем timeUnlock, закрыть. 📖
- **0x7b8 No**: закрыть, timeUnlock. 📖

Порт: открыть окно = `timeLock`; Yes → `timeUnlock` + `quitGame` (в меню); No/Escape → `timeUnlock`. Режим Realm (Info/Storage) при открытии сбросить в 0.

## A2. Провинция — cVOProvExit («Gods do not favour you. Do you surrender?»)

### Чем открывается
| путь | где |
|---|---|
| **Escape** (eKeyCode 1) | обработчик клавиш провинции FUN_081e2330, `case 1: FUN_081e72f0()` (cProvince.c:36323); не работает, если `DAT_084c9125 ≠ 0` ❓ (флаг консоли/ввода) |
| **кнопка `data/panel/upper/map.raw`** (0x53, 3) верхней полосы, сообщение **0xbb** | конструктор `FUN_080bc060` (_other/080b…:3646), `cVOProvince::Notify case 0xbb → FUN_081e72f0` (cVOProvince.c:436) ✅ |

⚠ **Кнопка `data/realm/5.raw` (0xf2, 3) — это не выход**: она шлёт **0xb9** → `FUN_0807b7e0` = окно **Province Info** ✅
(кадр `provexit-btn-new/provexit-button.png` — открылось Province Info «Halls of Freedom», а не окно выхода). В порте
`shell.ts:161` (`prov-realm` → `leave()`) и `province-input.ts` («5.raw — выход в Realm») — ошибка; выход (окно/сразу) — у `map.raw`
(в порте id `map` (0x53, 3)).

### FUN_081e72f0 (cProvince.c:36694) — построитель
1. `vslot43` (`+0xb4`) = `hostilesPresent` (+0x40e7c). **0 → `+0x40aad = 1` и всё** (выход из провинции в Realm сразу, без окна).
2. Иначе: удалить прежнее окно `DAT_084ca640` (если есть), `cVOProvExit(new 0x5ac, (0x10b, 0xf2), text=exitvo_prov, province)`,
   `DAT_084ca640 = окно` (деструктор обнуляет), модально в корень; `FUN_081a30b0(&DAT_08648274, 0xf)` — остановить звук канала 15 ❓;
   `SetPointer(move.spn 0x86456a0)` — курсор по умолчанию.
3. **timeLock нет** (в отличие от cVOExit) 📖 — провинция ❓ продолжает жить под окном (на кадрах люди двигаются между provexit-escape и hover ✅ — время идёт).

`hostilesPresent` (FUN_081d7e40, cProvince.c:~27960, только одиночная игра и `flag50 = 0`): есть люди игрока (список племени игрока
`+0x40b98 + t·0x30`, или входящие отряды `enterPosFirst` игрока) **и** (есть люди другого племени t ≠ 9 (t = 0…10, 9 — пропуск) или входящие чужие,
или провинция типа 0x2b с невыполненной миссией) — **или** `MissionList_AnyKeepsBattle(missionObj)` 📖.

### Раскладка
Окно (0x10b, 0xf2) = (267, 242), **0x14d×0x74 = 333×116** = `alapprov.raw` ✅ (provexit-escape.png).

| элемент | отн. | абс. | размер | текст | id | видна |
|---|---|---|---|---|---|---|
| фон `panel/exit/alapprov.raw` | 0,0 | 267,242 | 333×116 | — | — | всегда |
| текст `exitvo_prov` «Gods do not favour you.\nDo you surrender?» | 0x19,0x1e | 292,272 | 293×40 (0x125×0x28) | — | — | всегда ✅ |
| Escape (+0x74) | 0x48,0x4e | 339,320 | 55×25 | `exitvo_escape` | 0x7be | одиночная ✅; клавиша Return |
| Exit (+0x164) | 0x48,0x4e | 339,320 | 55×25 | `exitvo_exit` | 0x7c4 | только сетевая (`isMultiplayer`); клавиша Return |
| Emulate (+0x254) | 0x8b,0x4e | 406,320 | 55×25 | `exitvo_emulate` | 0x7ba | одиночная ✅; см. «выключена» |
| пустая (+0x344) | 0x8b,0x4e | 406,320 | 55×25 | "" | 0x7ba | только сетевая, всегда выключена |
| Cancel (+0x434) | 0xce,0x4e | 473,320 | 55×25 | `exitvo_cancel` | 0x7c2 | всегда ✅; клавиша Escape |

Порядок детей (= порядок рисования): кнопки 1/3 (или 2/4), 5, затем текст. Центры кнопок 366/433/500, y 332 ✅ (кадр).

**Emulate выключена** (`Disable`: `+0xb5 = 1`, CreateDPal — серая палитра; подсказка `+0x50` = `exitvo_mission` «You must complete the mission!») 📖:
`scenarioId == 0` (Prophecy) и (`FUN_08147e70(province+0x40cb8) ≠ 0` — есть люди племени **6** (список `+0x40b98 + 6·0x30`) ❓ что за племя,
**или** есть список миссий `+0x40aa4` и `FUN_0820f240` = 0 — не у всех миссий провинции байт `+0x2c` ≠ 0 (не все завершены) ❓ смысл байта).

### cVOProvExit::Notify 0x823c0d0
| id | кнопка | действие | порт |
|---|---|---|---|
| 0x7be | Escape | новое **cConfirmVO** («`exitvo_confirm_escape`» «Do you really want to escape from this province?», Yes шлёт **0x7c0** этому окну) в **(300, 0x13b) = (300, 315)** ✅ (кадр provexit-confirm-escape.png); окно выхода не закрывается | — |
| 0x7c0 | Yes подтверждения | `MissionList_FailAll(+0x40aa4)` (если миссии есть) → `Province_EmulatedEscape(province)` 0x81eb0f0 (ход автобоя `AUTOBATTLE_ESCAPE_PERCENT`, войска игрока уходят в соседний город, провинция — сильнейшему врагу); если `DAT_0865aa68 ≠ 0` (ставят только миссии сценариев S1/S2/S8; сбрасывается в 0 при входе в провинцию → в Prophecy 0 ❓) — `+0x40aad = 1` и флаг «игра идёт» = 0. Закрыть окно | команда ядра «бегство» (новая) |
| 0x7ba | Emulate | cConfirmVO «`exitvo_confirm_emulate`» «Do you really want to leave the battle?», Yes → **0x7bc**, в (300, 315) | — |
| 0x7bc | Yes подтверждения | `Province_EmulatedBattle(province)` 0x81eb450 (ходы автобоя `AUTOBATTLE_EMULATE_PERCENT` до исчезновения стороны; победитель забирает провинцию). Закрыть | команда ядра «эмуляция боя» (новая) |
| 0x7c2 | Cancel | закрыть | — |
| 0x7c4 | Exit (сеть) | `+0x40aad = 1` (выйти в Realm), закрыть | не нужно |

No подтверждения (0xa6b) — закрывает только подтверждение. Как именно провинция покидается после Escape/Emulate: обе функции не ставят
`+0x40aad` сами (📖 grep) — ❓ выход следует из состояния боя (в цикле провинции при < 2 племён `+0x40aad = 1`, cProvince.c:27900).
Записать кадром «после Yes» (рецепт ниже).

## A3. cConfirmVO (0x823cda0) — общее окно «да/нет»

`cConfirmVO(this, text, msgYes(+0x70), id, target(+0x48))`: 0x10a×0x74 = 266×116, фон `alap.raw`, Yes `confirmvo_yes` (0x48,0x4e) id 0xa6a,
No `confirmvo_no` (0x8b,0x4e) id 0xa6b, cTextBox (0x19,0x1e) 0xd8×0x28; `+0x72` (закрывать по Yes) = 1. Notify 0x823d4b0:
Yes → послать `{this, msgYes}` цели (или родителю); если `+0x72` — закрыть; No — закрыть. Позиция задаётся создателем.

| где | текст | Yes шлёт | для чего |
|---|---|---|---|
| главное меню (cApplication.c:4213, пункт Exit id 7) | `menu_text_confirmexit` «Are you sure you want to\nleave the game?» ✅ menu-exit.png | 8 | выход из программы; `+0x72 = 0`; `MoveToCenter` → (267, 242). В порте пункт не работает |
| cVOProvExit | см. выше | 0x7c0 / 0x7bc | подтверждение Escape / Emulate |
| cVOSelectedMan.c:249 (msg 0xe) | `BLDTEXT_DemoteConfirm` «…demote this unit?» | — | разжаловать выбранного человека |
| cVOSelectedMen.c:169 (msg 0xe) | `BLDTEXT_DemoteConfirm2` «…demote these units?» | — | разжаловать выбранных |
| cVOBldPanel.c:2855 | `BLDTEXT_DemConfirm` «…demolish this building?» | — | снести постройку |

## Рецепты съёмки (эталон)
1. **cVOProvExit** — уже снято (provexit-new: консоль `man spearman 1 10` у курсора, Escape). Синтаксис консоли (cProvinceShell.c:1256, строки 0x838dfc0…):
   `man <type> <tribe(0-7)> <amount(1-255)>` — «You can put down men to the pointers' position»; типы — таблица 0x84ca180 (42):
   sunpriest spearman jaguar shadow stone shitfuck1 archer governor builder shitfuck2 commander shitfuck3 shitfuck4 cortes craftsman farmer gun
   knight musketeer lumberjack miner moonpriest starpriest naturepriest soulpriest slave swordsman chpriest lama moj lamadriver spy trader herosw herosp heroar bigknight bigmusketeer vampire vampireking dragonkiller dog. Ровно 4 слова, иначе печать справки.
2. **Открытие кнопкой**: клик **(95, 15)** — `map.raw` (0x53, 3), не 5.raw.
3. **Emulate выключена**: в той же партии `man cortes 6 3` (племя 6) → Escape → кадр (серая Emulate) + наведение на неё (подсказка «You must complete the mission!»?).
4. **Return / Escape в окне**: открыть окно, `key Return` → должно появиться подтверждение бегства; `key Escape` → окно закрывается.
5. **После Yes** бегства/эмуляции: снять 3–4 кадра с интервалом 1 с — куда попадает игрок (Realm?) и что с провинцией.
6. **Без врагов**: Escape в своей провинции без чужих → сразу Realm (кадр).
7. **Realm Exit Yes**: quit.png есть; клик Yes (366, 332) → кадр меню.

## Не разобрано / открытые
- `FUN_0816d6b0(textbox, 0)` — режим cTextBox (центр по кадрам ✅, код не смотрел).
- `DAT_084c9125` (запрет Escape в провинции), смысл племени 6 и байта миссии `+0x2c` для выключения Emulate.
- Что именно выводит из провинции после `Province_EmulatedEscape/Battle` (см. выше).
