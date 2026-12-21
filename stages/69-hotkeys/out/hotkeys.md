# Этап 69 — все горячие клавиши: справка игры, код оригинала, порт

Пометки: ✅ сверено с эталоном (в прошлых этапах, ссылка), 📖 только по коду оригинала, ❓ предположение / проверить.
Статус «до этапа» — по дереву `2dcbb086` (до правок этапа 69). «Стало» — что сделал этап (g / u — коммит 61198029, пачка 1 —
c079fddc, пачка 2 — b45bc7fd); «как было» — клавиша работала и не менялась. «Тест» — у каждой клавиши Prophecy:
`port/tests/hotkeys-69-web.test.ts` прогоняет **каждую** клавишу таблицы в классике (кадр 800) и в веб-режиме (кадр 1422) —
она что-то делает, и в вебе — то же самое (команды ядру, партия, оболочка без вида; камера — к той же клетке по окну своего
режима); рядом — тесты прежних этапов и этапа 69. Допущения — `assumptions.md`, конфликты с браузером — `differences.md`,
что не влезло — `proposed-stages.md`. Справка игры — §1 (путь в файлах игры).

**Общее правило (этап 69):** клавиши кнопок боковой панели работают и когда панель **скрыта** (как у оригинала: `cVObject::ProcessTree`
без проверки видимости 📖, `assumptions.md`) — `port/src/app/panels/input.ts panelInputRegions`.

## 1. Источники справки

| Где | Путь | Что внутри |
|---|---|---|
| **Справка внутри игры** (экран Help: главное меню → Help / Shift+H, в провинции и Realm — Shift+F1; FUN_08131400) | `~/workspace/theocracy/raw/installed/data/help/config/gameplay.cfg` → `config/gameplay/hotkeys.cfg` → тексты `data/help/texts/<язык>/gameplay/hotkeys/{realm,realmn,province,provincen}.txt` (заголовок `…/gameplay/hotkeys.txt` = «Hotkeys») | Раздел Gameplay → Hotkeys: «Realm keys» + список, «Province keys» + список. Файлы зашифрованы RSA4096 (XOR «theocracy sux» / «mutant technology», `stages/1-code-map/out/formats.tsv`); расшифровано скриптом в scratchpad, в git не кладём. Языки: english, german, french, italian, spanish, magyar (переводы того же списка, построчно не сверял ❓) |
| ReadME на диске / в установке | `~/workspace/theocracy/raw/installed/ReadME.txt` (= `disc2/ReadMe.txt`, отличие — только дата), раздел «V. HOTKEYS» | Тот же список, **без** Realm `F5 — save` и без Province `Alt+c` (console), `Alt+v` / `Alt+b` (chat line open / close) |
| Подсказки кнопок (строки `data/locale/english.sdb`) | ключи `HTLE_*`, `manpanel_cmd_*`, `message_name_uarri` | «Normal View (F1)», «Bird's-eye View (F2)», «Strategic View (F3)», «Province Info Panel (I)», «Game Settings (O)», «Teamhandler Panel (T)», «Mission Objectives (M)», «Place Caravan Camp (L)», «Building Panel (B)», «Show or Hide Side Panel (Space)», «Back to Realm View (Esc)», «Formation 1…4 (F9…F12)», «Make a group of selected units (G)», «Ungroup selected units (U)», «Stop (S)», «Hold position (H)», «Patrol (P)», «Spread (X)», «Storage Limit Panel (P)», «Diplomacy Panel (D)», «Save Game (F5)», «Caravan arriving (Enter)» (настройка сообщений Realm) |
| Мануал / образы | в `raw/` и `disc2/` других документов с клавишами нет (только DirectX `.hlp`) | — |

## 2. Как читать таблицы
- Клавиша — как в справке; в скобках eKeyCode (индекс `KeyTableConvert`, `port/src/input/keys.ts`): 1 Esc, 2…11 цифры 1…9, 0,
  0xc…0x25 a…z, 0x26…0x31 F1…F12, 0x32…0x35 стрелки, 0x36 BackSpace, 0x43 «-», 0x44 «=», 0x45 Tab, 0x46 Home, 0x47 End,
  0x48 Return, 0x4c «\», 0x51 пробел, 0x5f PgUp, 0x60 PgDn, 0x61 Insert, 0x62 Delete.
- Маршрут клавиши карты провинции — `cVOProvinceMap::Notify`, событие 8: Ctrl → `FUN_081e2120`, иначе Alt → `FUN_081e1aa0`,
  иначе `FUN_081e2330` (все — `work/1-code-map/decomp/theocracy.real/cProvince.c`, ~34006…36580). Горячая клавиша кнопки —
  поле `+0xbc` cVOAButton (квалификатор `+0xc0`), её ловит сама кнопка (cVOAButton::Process, событие 8), пока кнопка на экране.
  Все записи `+0xbc` найдены сканом `theo.dis` (пары `movl $key,off / movb $q,off+4`) и проверены по месту.
- «Справка» — текст игры (ReadME совпадает, кроме отмеченного). «—» — в справке нет.
- Статус порта: **работает** / **не работает** / **иначе** (чем) — по коду порта и тестам; «вживую» — проверить на `/play.html`.
  Веб-режим и классика в порте идут **одним** путём ввода (`app/main.ts` keydown → `keyCodeOf` → `AppSession.input`); отличие
  веб-режима — только Alt+Enter (страница, §7).

## 3. Провинция

| Клавиша | Справка | Код оригинала 📖 / ✅ | Расхождение справки с кодом | Порт до этапа | Стало | Тест |
|---|---|---|---|---|---|---|
| F1 (0x26) | normal view | FUN_081e2330 case 0x26: без Shift — FUN_081d8970 (ближний вид); ✅ звук/смена вида `views-1` (этап 21) | — | работает: `app/province-input.ts provKey` (KEY_F1) | как было | `tests/hotkeys-69-web.test.ts` «виды F2 / F3 / F1» (классика и веб); `tests/input-province.test.ts` |
| Shift+F1 | help | case 0x26 + Shift (Intuition +0x73/+0x74): не сетевая — FUN_08131400 (экран Help) | — | **не работает**: экрана Help в порте нет (`provKey` только отсекает Shift) | не сделано: экран Help — предложенный этап (`proposed-stages.md` П1); Shift+F1 по-прежнему ничего не делает | — |
| F2 (0x27) | bird's-eye view | case 0x27 FUN_081d8c30 (дальний) | — | работает: `provKey` | как было | `tests/hotkeys-69-web.test.ts` «виды»; `tests/input-province.test.ts` |
| F3 (0x28) | strategic view | case 0x28 FUN_081d8ed0 (карта) | — | работает: `provKey` | как было | `tests/hotkeys-69-web.test.ts` «виды»; `tests/input-province.test.ts` |
| t (0x1f) | team handler | case 0x1f FUN_081e71e0 (окно построений) | — | работает: `app/shell.ts` TEAM_KEY → `teamOpen` (этап 32) | как было | `tests/hotkeys-69-web.test.ts` «t — окно построений»; `tests/team-window.test.ts` |
| i (0x14) | province info | case 0x14 FUN_0807b7e0 | — | работает: `app/panels/input.ts panelKey` (INFO_HOTKEY); e2e `keys-layout-game.spec.ts` | как было | `tests/hotkeys-69-web.test.ts` «i — Province Info»; e2e `keys-layout-game.spec.ts` |
| o (0x1a) | game settings | кнопка sound.raw `+0x12798 = 0x1a` (FUN_080bc060) | — | работает: `view/province/panel.ts` TOP_BUTTONS sound; `app/panels/prov-settings.ts` | как было | `tests/hotkeys-69-web.test.ts` «o — настройки»; `tests/panels-v2-settings.test.ts` |
| m (0x18) | mission objective | кнопка mo `+0x13000 = 0x18` (FUN_080bc060) | — | работает: `app/shell.ts` KEY_MISSION_OBJECTIVES (этап 12) — проверкой кода, не кнопкой ❓ (у кнопки hotkey не задан) | как было (в провинции без миссии окна нет — как у оригинала, кнопки целей нет) | `tests/hotkeys-69-web.test.ts` «m — цели миссии» (действие missionObjectives); окно — `tests/missions-app.test.ts` |
| l (0x17) | place tent | кнопка sator `DAT_085a76fc = 0x17` (FUN_080bc060); ✅ c0 pf 108 (этап 40) | — | работает: TOP_BUTTONS sator | как было | `tests/hotkeys-69-web.test.ts` «l — лагерь»; `tests/camp.test.ts` |
| b (0xd) | building panel | кнопка build `DAT_085a75fc = 0xd` | — | работает: TOP_BUTTONS build | как было | `tests/hotkeys-69-web.test.ts` «b — постройки» |
| Space (0x51) | side panel | кнопка sp `+0x130f0 = 0x51` | — | работает: TOP_BUTTONS sp; `tests/panels-commands.test.ts` | как было | `tests/hotkeys-69-web.test.ts` «верхняя полоса: Space»; `tests/panels-commands.test.ts` |
| s (0x1e) | stop | кнопка stop командной панели FUN_080c6dc0 `+0x12c = 0x1e` (у одного и у группы; «труба» 0x14) | — | работает: `view/panels/province/man.ts` MAN_BUTTONS.stop | как было (кнопка); теперь и при скрытой панели | `tests/hotkeys-69-keys.test.ts` «s — стоп кнопкой скрытой панели»; `tests/hotkeys-69-web.test.ts` (классика и веб) |
| h (0x13) | hold position | кнопка holdpos `+0x21c = 0x13` **и** FUN_081e2330 case 0x13 → «труба» 0x16 (без кнопки, любым выделенным) | — | **иначе**: только кнопкой (`man.ts`, есть только у бойцов); у не-бойцов h молчит ❓ | работает: кнопка holdpos + обработчик карты (`keygroups.ts` hold → menOrder holdpos 0x16 всем выделенным; с кнопкой — две «трубы», как у оригинала) | `tests/hotkeys-69-keys.test.ts` «hk69-hold», юнит маршрута; состояние `hk69-hold`; `tests/hotkeys-69-web.test.ts` (классика и веб) |
| p (0x1b) | patrol | кнопка patrol `+0x30c = 0x1b` (режим мыши 1, затем правый щелчок) | — | работает: `man.ts` patrol (только у бойцов — как кнопка) | как было (только кнопка — так и в оригинале); теперь и при скрытой панели | `tests/hotkeys-69-keys.test.ts` (регионы скрытой панели); `tests/hotkeys-69-web.test.ts` (классика и веб) |
| x (0x23) | spread | кнопка spread `+0x3fc = 0x23` создаётся, но в дерево не добавлена (InitTree — 3 кнопки); работает case 0x23 → «труба» 0x13 FUN_081c2b90 (разбежаться: до 3×Rnd на человека) | кнопки нет, клавиша есть | **не работает**: ни клавиши, ни команды 0x13 в порте | работает (пачка 2): `keygroups.ts` spread → команда симуляции `menSpread` («труба» 0x13; `combat/orders.ts spreadMen` — центр, шаг 5, ГСЧ trunc(3·Rnd − 1) по коду 📖, ✅ эталон) | `tests/hotkeys-69-keys2.test.ts` (формула, ГСЧ, командир, команда, ввод, hk69-spread, hk69-spread-squad); e2e `hotkeys-69-keys2-game.spec.ts`; `tests/hotkeys-69-web.test.ts` (классика и веб); ✅ эталон: `tests/hotkeys-69-spread-oracle.test.ts` (цели 39 из 41, двое в центре — по ГСЧ, допустимо) |
| c (0xe) | character info | кнопка `+0x458 = 0xe` в FUN_080c7f40 (панель одного) → cVOManInfo::Notify → окно cVOCharPanel (закрыть — Escape, `+0xbc = 1`) | — | **не работает**: окна Character Info (cVOCharPanel) в порте нет | **работает (этап 85, замечание 56):** портрет панели одного — кнопка с клавишей c (`view/panels/province/man.ts` CHARINFO_BUTTON), окно `view/panels/province/charpanel.ts`; и при скрытой панели ✅ A18c; при группе — ничего ✅ A25 (`stages/85-char-info/out/research.md`) | `tests/hotkeys-69-web.test.ts` «c — окно Character Info» (классика и веб), `tests/feedback-85-charpanel-app.test.ts`; e2e `tests/e2e/charpanel-85-game.spec.ts` |
| Insert / Delete / Home / End / PgUp / PgDn (0x61, 0x62, 0x46, 0x47, 0x5f, 0x60) | spell 1…6 | case 0x61/0x62/0x46/0x47/0x5f/0x60 → «труба» 0x20, слоты 0…5; ✅ этап 9/30 (Delete = кнопка 1) | — | работает: `man-extra.ts` SPELL_HOTKEYS | как было; теперь и при скрытой панели (кнопки панели жреца) | `tests/hotkeys-69-keys.test.ts` (регионы скрытой панели); `tests/hotkeys-69-web.test.ts` (классика и веб) |
| f (0x11) | focuses on selected unit | case 0x11: FUN_081c4790 — центр камеры на среднем по выделенным; никого — на выбранной постройке (+0x1039d) | «unit» — на самом деле среднее группы / постройка | **не работает** (нет обработчика) | работает: `keygroups.ts focusCell` + `cycleScroll` (FUN_081e74d0) | `tests/hotkeys-69-keys.test.ts` «focusCell», «hk69-focus»; e2e `hotkeys-69-keys-game.spec.ts`; `tests/hotkeys-69-web.test.ts` (классика и веб); ✅ эталон: `tests/hotkeys-69-tab-oracle.test.ts` (средняя клетка, камера) |
| Alt+Space (0x51) | selects all previously selected types | FUN_081e1aa0 case 0x51: только если выделен ровно один — «труба» 0xc: все этой касты (без Clear) | «previously selected types» — на деле только при одном выделенном | работает: `app/keygroups.ts` sameCaste (этап 32) | как было | `tests/hotkeys-69-web.test.ts` «наборы … Alt+Space при одном выделенном»; `tests/team.test.ts` |
| Alt+u / s / w / y / p / t / f / l / m / d / j / a / h / n (0x20, 0x1e, 0x22, 0x24, 0x1b, 0x1f, 0x11, 0x17, 0x18, 0xf, 0x15, 0xc, 0x13, 0x19) | выбор по касте (рабы без работы, рабы, работники, разведчики, жрецы, торговцы и погонщики, бойцы, командиры, военные, wonderbow, ягуары, все, герои, бойцы < 50 % HP) | FUN_081e1aa0 → «труба» 0xe, наборы 2, 0xb, 3, 6, 10, 9, 7, 1, 0xc, 5, 4, 0, 8, 0xd (`app/keysel.ts` KEY_SETS); ✅ эталон `tests/keysel-oracle.test.ts` (этап 31) | Alt+n — HP ≤ max/2 (не «< 50 %»); Alt+l — все командиры (герои — Alt+h) | работает: `app/keysel.ts`, `shell.ts` keySelectOf | как было | `tests/hotkeys-69-web.test.ts` «выбор по касте»; `tests/keysel.test.ts`, `tests/keysel-oracle.test.ts` ✅ |
| Shift+Alt+буква | «more people can be selected» | байт Shift: набор **переключается** — уже выделенные этой касты снимаются (флаг 0x80 → Remove), прочие добавляются; Alt+a Shift не смотрит | справка: «добавить», код: «переключить» | работает: `keySelect(toggle)` ✅ этап 31 | как было | `tests/hotkeys-69-web.test.ts` «выбор по касте» (Shift+Alt+s дважды); `tests/keysel.test.ts` |
| Alt+i (0x14) | people assigned to a building | case 0x14 (не сетевая, выбрана постройка): работники постройки, не внутри; только правый Shift — сначала Clear | — | работает: `keygroups.ts` workers (rshift) | как было | `tests/hotkeys-69-web.test.ts` «Alt+i — работники выбранной постройки»; `tests/team.test.ts` |
| Tab (0x45) | jumps on selected men forward | FUN_081e2330 case 0x45: FUN_081bfe80 (счётчик +1) → прокрутка к человеку (FUN_081e74d0) | — | **не работает**: обработан только Ctrl+Tab | работает: `keygroups.ts tabStep` + `cycleScroll` | `tests/hotkeys-69-keys.test.ts` «tabStep», «hk69-tab»; e2e `hotkeys-69-keys-game.spec.ts`; `tests/hotkeys-69-web.test.ts` (классика и веб); ✅ эталон: `tests/hotkeys-69-tab-oracle.test.ts` (счётчик −1 → 0 → 1, камера) |
| Ctrl+Tab | jumps backward | FUN_081e2120 case 0x45: FUN_081bffc0 (счётчик −1) → FUN_081e74d0 | — | работает: `keygroups.ts` cycle (cycleStep/cycleScroll); **браузер Ctrl+Tab не отдаёт** (§7) | как было | `tests/hotkeys-69-keys.test.ts` «hk69-tab» (Ctrl + Tab назад); `tests/hotkeys-69-web.test.ts` (классика и веб) |
| Enter (0x48) | — | case 0x48: FUN_081bfd00 — человек под текущим счётчиком Tab → прокрутка к нему | нет в справке | **не работает** | работает: `keygroups.ts enterCell` + `cycleScroll` | `tests/hotkeys-69-keys.test.ts` «enterCell», «hk69-tab»; `tests/hotkeys-69-web.test.ts` (классика и веб); ✅ эталон: `tests/hotkeys-69-tab-oracle.test.ts` |
| Ctrl+d (0xf) | kills selected | FUN_081e2120 case 0xf → «труба» 0x25 FUN_081c2ac0 (Man_Die выделенным) | — | работает: `keygroups.ts` kill → menKill | как было | `tests/hotkeys-69-web.test.ts` «Ctrl+d — убить выделенных»; `tests/team.test.ts` |
| Ctrl+правый щелчок | forces command off | FUN_081e0510 событие 2: «труба» 0x12 (идти) с флагом «forced» = левый Ctrl не нажат (и флагом левого Shift) | только левый Ctrl | **не работает**: `manMove.flag` есть, ввод его не передаёт (всегда true) ❓ | работает: `shell.ts forcedOff` — с левым Ctrl `flag: false` у manMove / manToBuilding / manAttack (`main.ts`: поле `lctrl`); пачка 2: с левым Shift «идти» без рекурсии (`manMove.recursion = false`, `main.ts`: поле `lshift`) — байт +0xc трубы 0x12 = 4-й аргумент FUN_080a85d0; Shift у «в здание» / «атаковать» и флаг 0x19 — нет ❓ `assumptions.md` | `tests/hotkeys-69-keys.test.ts` «Ctrl + правый щелчок»; `tests/hotkeys-69-keys2.test.ts` «Shift + правый щелчок» (веб — та же цепочка `AppSession.input`; точка щелчка зависит от ширины кадра — юнитом в вебе не сверено ❓) |
| Ctrl+1…9, 0 (2…11) | selects a team (запомнить) | FUN_081e2120: FUN_081d0ed0 → «труба» 6 (набор := выделенные) | справка «1-9», код и 0 (10 наборов) | работает: `keygroups.ts` store; e2e `keys-layout-game.spec.ts`; **Ctrl+цифра — вкладки браузера** (§7) | как было | `tests/hotkeys-69-web.test.ts` «наборы» (Ctrl+3); `tests/team.test.ts`; e2e `keys-layout-game.spec.ts` |
| 1…9, 0 | selects the previously selected team | FUN_081e2330 до switch: vslot18 (Clear) + FUN_081d0e20 (набор) | то же (и 0) | работает: `keygroups.ts` pick (этап 34) | как было | `tests/hotkeys-69-web.test.ts` «наборы» (1, 2, 3, 0); `tests/team.test.ts` |
| Alt+1…9, 0 | selects more teams | FUN_081e1aa0: FUN_081d0e20 без Clear | то же | работает: `keygroups.ts` recall; **Alt+цифра — вкладки в Firefox/Linux** (§7) | как было | `tests/hotkeys-69-web.test.ts` «наборы» (Alt+3); `tests/team.test.ts` |
| w (0x22) | shows the battle in the province | кнопка боя cVOBattleButton (610, 2) `+0x12efc = 0x22`; сообщение 0xc4 → камера к месту боя (+0x12f38); кнопка мигает 100 кадров после события (FUN_080c1860) | работает, только пока кнопка видна | **не работает**: кнопки боя в порте нет | работает (пачка 2): `app/battle-button.ts` + `BATTLE_BUTTON` (`view/province/panel.ts`): удар по человеку игрока (событие `manHit` с клеткой жертвы) — кнопка (610, 2) battle0.raw на 100 кадров провинции, мигает (кадр % 5 < 3), в дереве только пока счётчик идёт; w или щелчок — камера к клетке (как Tab: `cycleScroll`) | `tests/hotkeys-69-keys2.test.ts` (шаг счётчика, мигание, hk69-battle: кнопка, регион, w → скорость прокрутки); `tests/hotkeys-69-web.test.ts` (классика и веб) |
| g (0x12) | group | кнопка GROUP панели группы FUN_080cdb10 `+0xac0 = 0x12` | — | **не работает** (замечание 36; у кнопки нет hotkey) | работает: hotkey 0x12 у GROUP (`men.ts`, коммит 61198029); при скрытой панели — тоже (`panels/input.ts`); ✅ эталон (запись `g_oracle.py`) | `tests/group-g.test.ts`, `tests/group-g-oracle.test.ts` ✅; e2e `hotkeys-69-g-game.spec.ts`, e2e `hotkeys-69-keys-game.spec.ts` (скрытая панель); `tests/hotkeys-69-web.test.ts` (классика и веб) |
| u (0x20) | ungroup | кнопка UNGROUP группы `+0xc44 = 0x20`; одного — FUN_080c7f40 `+0x3274 = 0x20` | — | **иначе**: у одного работает (`man-extra.ts` KEY_U), у группы — нет hotkey | работает: hotkey 0x20 у UNGROUP группы (коммит 61198029); при скрытой панели — тоже | `tests/group-g.test.ts`, `tests/group-g-oracle.test.ts` ✅; e2e `hotkeys-69-g-game.spec.ts`; `tests/hotkeys-69-web.test.ts` (классика и веб) |
| F9…F12 (0x2e…0x31) | formation 1…4 | переключатели строя FUN_080de8d0 `+0x314/+0x404/+0x4f4/+0x5e4 = 0x2e…0x31` (сообщения 9…0xc → «труба» 0x2f); панель — у одного ведущего | только когда открыта панель строя | **не работает**: у `FORMATION_SWITCHES` нет hotkey | работает: hotkey у `FORMATION_SWITCHES` (`man-extra.ts`); и при скрытой панели | `tests/hotkeys-69-keys.test.ts` «hk69-formation», юнит кнопок; состояние `hk69-formation`; e2e `hotkeys-69-keys-game.spec.ts`; `tests/hotkeys-69-web.test.ts` (классика и веб) |
| = (0x44) | turns formation right | кнопка j FUN_080de8d0 `+0x134 = 0x44` (сообщение 4 → «труба» 0x31) | то же | **не работает** (нет hotkey у `form-j`) | работает: hotkey 0x44 у `form-j` | `tests/hotkeys-69-keys.test.ts` «hk69-formation»; e2e `hotkeys-69-keys-game.spec.ts`; `tests/hotkeys-69-web.test.ts` (классика и веб) |
| - (0x43) | turns formation left | кнопка b `+0x224 = 0x43` (сообщение 5 → «труба» 0x32) | то же | **не работает** (нет hotkey у `form-b`) | работает: hotkey 0x43 у `form-b` | `tests/hotkeys-69-keys.test.ts` «hk69-formation»; e2e `hotkeys-69-keys-game.spec.ts`; `tests/hotkeys-69-web.test.ts` (классика и веб) |
| \ (0x4c) | reorganises formation | case 0x4c: один выделен, ведущий строя → «труба» 0x2e + 0x33 | — | работает: `keygroups.ts` relayout | как было | `tests/hotkeys-69-web.test.ts` «строй: … \\»; `tests/team.test.ts` (relayoutCommands) |
| F8 (0x2d) | screenshot | case 0x2d: `scr%04d.bmp`, ScreenShot(); с Shift — FUN_08073520 ❓ | Shift+F8 не в справке | **не работает** | работает (пачка 2), иначе: F8 — PNG кадра на скачивание `scr%04d.png` (`session.ts` действие `screenshot` → `main.ts` canvas.toBlob); Shift+F8 (дамп карты FUN_08073520) — только счётчик +1, файла нет ❓ (`differences.md`) | `tests/hotkeys-69-keys2.test.ts` «F8»; `tests/hotkeys-69-web.test.ts` (классика и веб) |
| F5 (0x2a) | — | case 0x2a: «Scroll Type» DAT_0865a974 0→1→2 по кругу (режим прокрутки мышью; по умолчанию 1) | нет в справке | **не работает** | работает (пачка 2): `ProvInput.scrollType` (`province-input.ts`), F5 — 1 → 2 → 0 → 1, вход в провинцию — 1; классика: 1 — край ∓S/2, 0 — у края скорость мыши ×2, 2 — края нет; веб: 0 и 2 — без прокрутки у края (`differences.md`) | `tests/hotkeys-69-keys2.test.ts` «F5»; `tests/hotkeys-69-web.test.ts` (классика и веб) |
| Backspace (0x36) | pause | case 0x36 (не сетевая): FUN_080ff010 — окно паузы cPausePanel (кнопка Resume) | — | **не работает**: окна паузы в провинции нет | работает (пачка 2): окно `view/panels/windows/pause.ts` (cPausePanel: pausepanel.raw по центру, pause_title, Resume) — модально, такты партии стоят; закрыть — Resume, BackSpace, Return (`cVOResumeButt::Process`) | `tests/hotkeys-69-keys2.test.ts` (окно, hk69-pause: кадры стоят, три способа закрыть); e2e `hotkeys-69-keys2-game.spec.ts`; `tests/hotkeys-69-web.test.ts` (классика и веб); ✅ эталон: `tests/hotkeys-69-pause-frame.test.ts` (кадр окна) |
| Esc (1) | back to Realm View | case 1 FUN_081e72f0: чужие есть — окно cVOProvExit, нет — в Realm; ✅ этап 14 | — | работает: `shell.ts` provExit | как было | `tests/hotkeys-69-web.test.ts` «Escape — в Realm»; `tests/windows-exit.test.ts` ✅ |
| Стрелки (0x32…0x35) | — | матрица клавиш cIntuition (не обработчик), при любом квалификаторе | нет в справке | работает: `province-input.ts` isArrowKey | как было | `tests/hotkeys-69-web.test.ts` «стрелка — камера» (камера едет в обоих режимах); `tests/wide-sim.test.ts` |
| Alt+c (0xe) | console | обработчика в FUN_081e1aa0 **нет**; Alt+C — клавиша **закрытия** консоли разработчика (SetExitKey 0xe, 2); открыть её в одиночной игре нечем ✅ `stages/0-oracle/out/console.md` | справка неверна | вне цели (консоль разработчика) | — | — |
| Alt+v (0x21) | chat line (open) | case 0x21: cVOConsole::Edit чата — только в сетевой игре (+0x2c) | — | вне цели (мультиплеер) | — | — |
| Alt+b (0xd) | chat line (close) | case 0xd: cVOConsole::Hide чата | — | вне цели (мультиплеер) | — | — |

## 4. Realm

| Клавиша | Справка | Код оригинала 📖 / ✅ | Расхождение | Порт до этапа | Стало | Тест |
|---|---|---|---|---|---|---|
| p (0x1b) | storage limit | cRealmMenu `+0x700 = 0x1b` (кнопка 4.raw → режим карты); ✅ `hotkeys-s2-days/key-p` (этап 14) | — | работает: `shell.ts` REALM_HOTKEYS | как было (только кнопка — так и в оригинале); теперь и при скрытой панели | `tests/hotkeys-69-keys.test.ts` (регионы скрытой панели); `tests/hotkeys-69-web.test.ts` (классика и веб) |
| i (0x14) | province info | `+0x7f0 = 0x14` (5.raw); ✅ key-i | — | работает | как было | `tests/hotkeys-69-web.test.ts` «Realm» (i, Escape) |
| o (0x1a) | game settings | `+0xac0 = 0x1a` (3.raw); ✅ key-o | — | работает | как было | `tests/hotkeys-69-web.test.ts` «Realm» (o, Escape) |
| d (0xf) | diplomacy panel | `+0x9d0 = 0xf` (1.raw); ✅ key-d | — | работает | как было; Escape закрывает — этап 69 (§5) | `tests/hotkeys-69-web.test.ts` «Realm» (d, Escape); `tests/hotkeys-69-keys.test.ts` «Diplomacy» |
| F5 (0x2a) | save (только справка игры) | `+0x8e0 = 0x2a` (кнопка Save) | в ReadME нет | работает: REALM_HOTKEYS save | как было | `tests/hotkeys-69-web.test.ts` «Realm» (F5 — окно Save, Escape) |
| l (0x17) | message history | cVOMsgBar::cVOLetterButton `+0xbc = 0x17` (кнопка письма gomb.raw полосы сообщений) | — | **не работает**: кнопки письма / окна писем в порте нет ❓ | сделано этапом 68 (в `main`: `shell.ts LETTER_HOTKEY = 0x17`, `view/panels/realm/msghist.ts`); в ветке этапа 69 — после слияния с `main`, здесь не дублируется | этап 68 |
| Shift+F1 | help | cBigMap::vslot2 case 0x26 + Shift → FUN_08131400 | — | **не работает** (нет экрана Help) | не сделано: экран Help — П1 (`proposed-stages.md`) | — |
| B / N / M (0xd, 0x19, 0x18) | timeslider | cBigMap::vslot2: FUN_081f9390 (1 / 0x32 / 0x64), если FUN_081fcb40 = 0 | — | работает: `shell.ts` REALM_SPEED_KEYS | как было | `tests/hotkeys-69-web.test.ts` «Realm» (n, m, b) |
| Backspace (0x36) | pause | cVOTime FUN_081ae4d0 `+0x138 = 0x36` | — | работает: REALM_HOTKEYS pause | как было | `tests/hotkeys-69-web.test.ts` «Realm» (Backspace дважды) |
| Esc (1) | exit | cRealmMenu `+0x610 = 1` → окно cVOExit; ✅ `key-escape` (этап 14) | — | работает | как было | `tests/hotkeys-69-web.test.ts` «Realm» (Escape — окно выхода, Escape — No); `tests/windows-exit.test.ts` ✅ |

## 5. Окна и экраны (клавиши кнопок)

Тесты окон в классике и вебе — `tests/hotkeys-69-web.test.ts`: Province Info (i, Escape, i, Return), Game Settings провинции
(o, Escape, o, Return), TeamHandler (t, Escape, t), окно паузы (Backspace дважды), Realm — Storage (p), Info (i, Escape),
Settings (o, Escape), Diplomacy (d, Escape), Save (F5, Escape), выход cVOExit (Escape, Escape). Прочие — тесты в строках ниже.

| Окно | Клавиши (код оригинала 📖) | Порт до этапа |
|---|---|---|
| Province Info | OK — Enter, Escape, i (FUN_0807b7e0) | работает: `view/panels/province/info.ts` |
| Game Settings (провинция и Realm) | o / Escape / Return (cOptionsPanel Process 0x816a930) | работает: `prov-settings.ts`, `app/panels/realm.ts` |
| Storage Limit | p / Escape / Return (cPricesPanel::Process 0x82d86a0) | работает |
| Diplomacy | d (Process 0x815d750); Close — cCloseButton, но конструктор cVODiplomacy переписывает `+0xcb4 = 1` → **Escape** | **иначе**: только d; Escape не закрывает. **Стало (этап 69):** Close — Escape (`realm/diplomacy.ts`), d — как было; тест `tests/hotkeys-69-keys.test.ts` «Diplomacy» |
| Diplomacy: SureBox / JewelBox / ответ | cYesButton / cOKButton — Return, cNoButton / cCancelButton — Escape (конструкторы 0x8161…); OK ответа cDipTextBox — cOKButton, Return | **не работало** (hotkey не было). **Стало (этап 69):** Yes / OK — Return, No / Cancel — Escape, OK ответа — Return; тест `tests/hotkeys-69-keys.test.ts` «Diplomacy» |
| Список отрядов (cUnitReq) | Escape | работает |
| Выход Realm (cVOExit), выход провинции (cVOProvExit), cConfirmVO | Yes / Emulate — Return, No / Cancel — Escape (cVOProvExit `+0x220`, `+0x130` = 0x48, `+0x4f0` = 1) | работает: `windows-exit.test.ts` ✅ этап 14 |
| Окно построений (TeamHandler) | Escape или t (цикл FUN_08180230) | работает: `app/teamhandler.ts` |
| Character Info (cVOCharPanel) | Escape (`+0xbc = 1` кнопки Close), пробел (Process 0x80cb050 — съедает: боковая панель не переключается) | работает (этап 85): `view/panels/province/charpanel.ts`, `app/panels/windows.ts`; тест `tests/feedback-85-charpanel-app.test.ts` |
| Mission Objectives / итоги боя | Return, Escape | работает: `view/missions/objectives.ts`, `windows/battlestat.ts` |
| Заставка миссии / конец партии (cVOMissionInfo) | Ok — Return, Back — Escape, Pause — Backspace, Replay — Space | работает: `view/intro.ts`, `session.ts gameOverInput` |
| Save / Load (cVOLoadSaveReq), строка имени (cVOEditRow) | Cancel — Escape; ←/→, Home/End, BackSpace, Delete, Insert, Return | работает: `windows-editrow.test.ts` |
| Титры | Space, Escape | работает: `app/credits.ts` |
| Главное меню | Help — Shift+H (`+0xbc = 0x13`, `+0xc0 = 1`) | Help — пункт вне цели (не работает по правилам, замечание 28) |
| Окно паузы провинции (cPausePanel, Resume) | Resume — BackSpace (0x36) или Return (0x48) (cVOResumeButt::Process 0x82d0460), щелчок | нет окна. **Стало (этап 69, пачка 2):** окно `windows/pause.ts`, клавиши BackSpace / Return |

## 6. Отладка и читы (вне цели)
Работают только при флагах, которые ставит консоль разработчика (`allcheat` / `onlycheat`, cProvinceShell) или режим
редактора (FUN_080635a0); консоль в одиночной игре не открывается ✅ `stages/0-oracle/out/console.md`. В порт не переносим.
- Провинция, DAT_084c9124 (FUN_081e2330, первый switch, затем обычный): 1…8 — `_DAT_084ca13e`; a, d, e, f, h, i, j, l, s, u, w,
  y — создать постройку/людей под курсором; b «Only for test»; g — поставить/снять наместника; k — убить; m — предмет
  (FUN_0820d1f0); n — заклинание по сфере; q, r; v — «Real visibility»; x — «Surrender mode»; z — «Men tire»; F4, F6, F7;
  F8 — «Dropped tribe»; F9…F12 — отряды мечников/копейщиков/лучников; `;` `'` ; KP_Home / KP_End (FUN_0820f040 / f000).
  DAT_084c9125 (`onlycheat`) — обычные клавиши (кроме цифр) отключены.
- Alt+q (0x1c) при DAT_084c9124 — окно итогов боя (FUN_081d81d0); Ctrl+z (0x25) при нём же — mouseState 6.
- Realm (cBigMap::vslot2, DAT_084c9123): 1…7 — +50 ресурса, a, b (вражеская постройка), f, s, x, r, v, g, Space (номер
  провинции), `;` — режим «key sequence» (iddqd, m0…m9, mission info).

## 7. Конфликты с браузером и веб-режимом
Порт: `app/main.ts` keydown — для **любой** клавиши с eKeyCode `preventDefault()` и в игру; клавиши без eKeyCode (Meta, …) —
браузеру. Страница забирает себе только Alt+Enter (веб-режим, `app/page-keys.ts`). В полном экране Chromium — Keyboard Lock
только на Escape.

| Клавиша | Что делает браузер | Что делает порт | Можно ли перехватить |
|---|---|---|---|
| F1 | справка браузера (Chrome) | preventDefault → игре | да, keydown preventDefault (вживую ❓) |
| F3 / Ctrl+F | поиск | preventDefault | да |
| F5 | перезагрузка | preventDefault (Realm — Save, провинция — Scroll Type) | да; **риск**: фокус вне страницы — перезагрузка и потеря партии |
| F11 | полный экран браузера | preventDefault → игре (Formation 3) | вживую ❓ (в `stages/53-wide-screen/out/differences.md` написано «порт F11 не трогает» — по коду он его забирает) |
| F12 | DevTools | preventDefault | в Chrome DevTools открываются до страницы ❓ — вживую |
| Tab | фокус | preventDefault | да |
| Ctrl+Tab / Ctrl+Shift+Tab | вкладки | (Ctrl+Tab — игре) | **нет** (зарезервировано в Chrome/Firefox); только в полном экране с `navigator.keyboard.lock()` всех клавиш (Chromium) |
| Ctrl+1…9 | вкладки | игре | Chrome — обычно отдаёт ❓, Firefox — нет; обход есть: Ctrl+Shift+цифра (этап 34, подсказка `#keys-note`) |
| Alt+1…9 | вкладки (Firefox/Linux) | игре | нет; обход Alt+Shift+цифра |
| Alt+буква | меню окна (Firefox, Alt+f/e/v…; Chrome Linux Alt+f/e) | preventDefault | обычно да ❓ — вживую |
| Alt+Space | меню окна ОС (Windows, часть WM Linux) | игре | **нет** (ОС) |
| Ctrl+d | закладка | preventDefault | да |
| Ctrl+W / Ctrl+T / Ctrl+N | закрыть / новая вкладка / окно | — | нет (в игре не нужны) |
| Backspace | (давно не «назад») | preventDefault | да |
| Escape при захвате / полном экране | снимает захват / выходит из полного экрана | Keyboard Lock (Chromium, полный экран) или синтез Escape игре (`app/pointer-lock.ts`) | частично (этап 53) |
| Ctrl+правый щелчок | macOS — правый щелчок / контекстное меню | contextmenu подавлен | да |
| Insert, PgUp, PgDn (заклинания) | на клавиатурах Mac нет Insert | — | обход ❓ (Fn-сочетания) |
| = / - / \ (строй) | при Shift браузер даёт «+»/«_» — eKeyCode нет (как X-keysym оригинала) | по `e.key` | — |

## 8. Список работ (Prophecy, в порте не работает или работает иначе)

| # | Клавиша | Что сделать | Где | Сложность |
|---|---|---|---|---|
| 1 ✅ 61198029 (+ скрытая панель 8ef10a6e; эталон ✅) | g (группа), u (группа) | hotkey 0x12 / 0x20 кнопкам GROUP / UNGROUP панели группы | вид `view/panels/province/men.ts` | мало |
| 2 ✅ пачка 1 | F9…F12, =, - | hotkey 0x2e…0x31, 0x44, 0x43 кнопкам панели строя | вид `view/panels/province/man-extra.ts` | мало |
| 3 ✅ пачка 1 | Tab | вперёд: FUN_081bfe80 (счётчик +1) + та же прокрутка, что Ctrl+Tab | ввод `app/keygroups.ts` | мало |
| 4 ✅ пачка 1 | Enter (провинция) | FUN_081bfd00: прокрутка к человеку под текущим счётчиком | ввод `app/keygroups.ts` | мало |
| 5 ✅ пачка 1 | f | FUN_081c4790 + центр камеры (как case 0x11: (X−(c−1))·0x10, (X+c−1)·10 → FUN_081e74d0) | ввод `app/shell.ts` / `keygroups.ts` | мало–средне |
| 6 ✅ пачка 1 | h без кнопки | case 0x13 → «труба» 0x16 любым выделенным (не только бойцу с кнопкой) | ввод | мало (проверить дубль с кнопкой ❓) |
| 7 ✅ пачка 2 | x (spread) | «труба» 0x13 FUN_081c2b90 — **нужна команда симуляции** (смещения по Rnd) + клавиша | симуляция `combat/` + ввод | средне |
| 8 ✅ пачка 1 (+ Shift у «идти» — пачка 2) | Ctrl+правый щелчок | флаг forced = !левый Ctrl (и флаг левого Shift) в «трубе» 0x12/0x1a/0x1e | ввод `app/combat-orders.ts` (поле `flag` уже есть) | мало–средне |
| 9 ✅ пачка 1 | Diplomacy Escape | Escape закрывает (как d); проверить Return/Escape в SureBox/JewelBox | ввод `app/panels/realm.ts` | мало |
| 10 ✅ пачка 2 | w | кнопка боя cVOBattleButton (610, 2): появление по событию боя, мигание, сообщение 0xc4 — камера к бою | вид + ввод, событие от симуляции | средне |
| 11 → П2 ✅ этап 85 | c | окно Character Info (cVOCharPanel) — сделано этапом 85 (замечание 56) | вид (новое окно) | много |
| 12 ✅ пачка 2 | Backspace (провинция) | окно паузы cPausePanel / Resume | вид + ввод | средне |
| 13 ✅ пачка 2 | F8 | снимок кадра (в вебе — скачать PNG); Shift+F8 ❓ | платформа | мало (своё порта — отличие) |
| 14 ✅ пачка 2 | F5 (провинция) | Scroll Type — режим прокрутки мышью (DAT_0865a974) | ввод/вид прокрутки | средне ❓; не в справке — по решению менеджера |
| 15 → П1 | Shift+F1 (провинция и Realm), Help в меню | экран справки FUN_08131400 (тексты `data/help`, разделы, картинки) — нет аспекта | вид (новый экран) | много — кандидат в отдельный этап |
| 16 ✅ этап 68 | Realm l | кнопка письма и окно истории сообщений Realm — нет аспекта ❓ | вид + ввод | много–средне |

**Сделать нельзя / вне цели:**
- Alt+c, Alt+v, Alt+b — консоль разработчика и чат (сетевая игра); консоль в одиночной игре не открывается — вне цели.
- Отладочные и читерские клавиши (§6) — только при флагах консоли разработчика; вне цели.
- Ctrl+Tab (и Ctrl+Shift+Tab) — браузер не отдаёт странице; работает только в полном экране при `navigator.keyboard.lock()`
  на все клавиши (Chromium) — решение и запись — в `out/differences.md`. Alt+Space — забирает ОС.
- Ctrl/Alt+цифра — в части браузеров вкладки; обход Shift уже есть (этап 34).
