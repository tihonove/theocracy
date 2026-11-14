# Game Settings (Realm) — cOptionsPanel

Разбор кода вида оригинала (theocracy.real). Пометки: ✅ сверено с кадром/файлом эталона, 📖 только по коду, ❓ предположение.
Кадры: `work/14-panels/frames/realm-s3-built/settings*.png`, `work/14-panels/frames/settings-s3-built/*`,
`work/0-oracle/runs/check-frames-231144/settings.png`, `work/14-panels/frames/hotkeys-s2-days/key-o.png`.
Источники: `readable/theocracy.real/cRealmMenu.c` (FUN_08166950), `cOptionsPanel.c`, `cVOSlider.c`, `cVORadioB.c`, `cVOMessageSet.c`,
`_other/08170000-0817ffff.c` (FUN_0817b230/0817b410), `_other/08060000-0806ffff.c` (FUN_0806b1a0 — таблица сообщений), libmvos `cVOAButton.c`, PutText 0x58b40.

## 1. Чем открывается

| что | значение | источник |
|---|---|---|
| кнопка | верхняя полоса Realm (0x85, 3), 23×23, `data/realm/3.raw` / `3b.raw`, id сообщения 0xb | cRealmMenu 0x8190620 ✅ (уже в `port/src/view/realm/realm.ts`) |
| горячая клавиша | eKeyCode 0x1a = `o`, поле +0xbc кнопки (cVOAButton::Process, событие 8: `key == +0xbc` и квалификатор == +0xc0) | `REALM_HOTKEYS.settings` в `port/src/app/shell.ts` ✅ кадр `hotkeys-s2-days/key-o.png` — панель на (119,102) |
| подсказка в строке состояния | `HTLE_Options` / `HTLE_SoundOptions` = «Game Settings (O)» | english.sdb ✅ кадр settings.png (курсор на кнопке) |
| обработчик | cRealmMenu::Notify 0x8191d20, `case 0xb`: `FUN_081a7ec0(bigmap(realm+0x140c), 0)` (сброс режима мыши карты в 0 + SetPointer) → `new 0x6c0` → `FUN_08166950(p, 1)` → цель сообщений (+0x48) = верхний слой Intuition (+0x24 → +0x14) → добавить в хвост его детей → `cVObject::MoveToCenter` | 📖 |
| время | аргумент `1` → поле +0x78 = 1 → в конструкторе `FUN_081f93f0(realm)` = **timeLock** (счётчик realm+0x1410; если до этого 0 — `cMsgSender::Send(realm+0x5c8, 0)`); в деструкторе при +0x78 ≠ 0 `FUN_081f9430(realm)` = **timeUnlock** | 📖 |
| из провинции | cVOProvince (case 0xba) зовёт тот же FUN_08166950 — аргумент там не разобран (❓ 0 — без остановки времени) | 📖 |

Порт: открыть → команда `timeLock`; закрыть (любой путь) → `timeUnlock`.

## 2. Класс и адреса

| что | адрес |
|---|---|
| класс | `cOptionsPanel` : cVOBitmap, размер 0x6c0, vtable 0x835a840 |
| конструктор / построитель | FUN_08166950 (в файле cRealmMenu.c) |
| Paint (vslot1) | 0x816ae10 |
| Process | 0x816a930 |
| Notify | 0x816a990 |
| деструктор | 0x816ab10 |
| статические ресурсы (инициализатор) | FUN_0816c2b0; освобождение FUN_0816b6c0 |
| строка сообщений | cVOMessageSet (vtable 0x84d0240): vslot1 0x82d2440 (текст), Notify 0x82d23e0; перевод кнопка→скорость FUN_081668b0, скорость→кнопка FUN_08166900 |
| ползунок | cVOSlider (0x84d00a0): vslot1 0x82cef60, Notify 0x82cea60, SetRange FUN_082cf1b0; бегунок cVODragBox |
| переключатель | cVORadioB 0x82d0530 (конструктор), Notify 0x82d09c0 |
| запись `.gamesettings` | **FUN_0817b230** (запись!), чтение — FUN_0817b410 |

⚠️ В `port/src/core/save/gamesettings.ts` в комментарии перепутано: FUN_0817b230 — **запись** («Writing GameSetings»), FUN_0817b410 — **чтение** («Loading GameSetings» / «Using Default») 📖, ✅ строки в game.log.

## 3. Раскладка

Панель: `data/realm/panel/options.raw` 563×397, режим **key** (+0x74 = 1 → cGD +0x30 PutBitmapAMask_I, индекс 0 прозрачный).
MoveToCenter → **(119, 102)** = (400 − 563/2, 300 − 397/2) ✅ (совпадение фона 92 % пикселей на 4 кадрах; остальное — элементы поверх).
Значки столбцов «стоп / медленно / как есть» над кружками — часть options.raw ✅.

### 3.1 Текст панели (Paint 0x816ae10, после фона)

Шрифты: `DAT_085bfaa0` = `data/fonts/big_black.mft`, `DAT_085bfb60` = `data/fonts/small_black.mft`.
PutText (x, y, clip, выравнивание); заголовок — вариант с eTextAlignment = 0 (**по центру**: x − len/2), остальные — без выравнивания (левый край).

| ключ | текст | шрифт | отн. | абс. |
|---|---|---|---|---|
| gamesettings_title | Game Settings | big_black, центр | (0x11b, 0xd) = (283, 13) | (402, 115) |
| gamesettings_sfx | Soundfx volume | small_black | (39, 65) | (158, 167) |
| gamesettings_ambient | Ambient volume | small_black | (39, 101) | (158, 203) |
| gamesettings_scroll | Scroll Speed | small_black | (39, 139) | (158, 241) |
| gamesettings_low ×3 | Low | small_black | (39, 80 / 116 / 154) | (158, 182 / 218 / 256) |
| gamesettings_high ×3 | High | small_black | (177, 80 / 116 / 154) | (296, 182 / 218 / 256) |
| gamesettings_cdmusic | CD Tracks | small_black | (64, 185) | (183, 287) |
| gamesettings_ptrgrab | Trap Mouse | small_black | (64, 292) | (183, 394) |

Не рисуются (ключи есть): `gamesettings_cd` «CD volume», `gamesettings_scrolltype` «Scroll Type», `gamesettings_cancel` «Cancel» (кнопка не добавлена) 📖 ✅ кадр.
Позиции текста по кадру глазами сходятся; попиксельно текст не сверял (❓ смещение y PutText — как в `port/src/view/text.ts`).

### 3.2 Дети — в порядке добавления (каждый вставляется в голову списка +0x10, т.е. список обратный; не перекрываются)

| # | поле | тип | id | ресурс | отн. | абс. | размер | ✅ |
|---|---|---|---|---|---|---|---|---|
| 1 | +0x300 | cVOSlider (Soundfx) | 2 | дорожка `data/realm/trade/csik.raw` (key); бегунок `data/panel/opt/gomboc.raw` (cVODragBox) | (0x58, 0x50) = (88, 80) | (207, 182) | 81×16, бегунок 14×16 | ✅ |
| 2 | +0x3a0 | cVOSlider (Ambient) | 3 | то же | (88, 0x74 = 116) | (207, 218) | то же | ✅ |
| 3 | +0x4e0 | cVOAButton «OK» | 0 | `data/provinfo/g1.raw` / `g1b.raw` (нажата); текст `gamesettings_ok` «OK» шрифтом `data/fonts/small_black.mft` (DAT_085a7180), по центру, нажатая — сдвиг (1,1); звук DAT_085c0b40 | (0xfa, 0x16f) = (250, 367) | (369, 469) | 55×25 | ✅ (наведение — кнопка светлее на ~(8,8,8): кадр settings-hover-ok) |
| 4 | +0x80 | cVOAButton-флажок «Trap Mouse» | 5 | `data/realm/panel/gombpi.raw` (красный, выкл) / `gomb6b.raw` (синий, вкл); toggle=1, сообщение при отпускании; подсказка `HTLE_OptionsPointerGrab` «Window traps mouse pointer»; +0xed = 1 | (0x26, 0x124) = (38, 292) | (157, 394) | 13×13 | ✅ |
| 5 | +0x170 | cVOAButton-флажок «CD Tracks» | 6 | то же; подсказка `HTLE_OptionsCDMusic` «Turn on/off playing CD tracks» | (0x26, 0xb9) = (38, 185) | (157, 287) | 13×13 | ✅ |
| 6 | +0x260 | cVOSlider (Scroll Speed) | 7 | как 1 | (88, 0x9a = 154) | (207, 256) | 81×16 | ✅ |
| 7…21 | new 0xf4 | cVOMessageSet ×15 | 0xfff | см. 3.3 | (0xeb, 0x41 + 20·i) = (235, 65 + 20i) | (354, 167 + 20i) | 294×17 | ✅ |

Создан, но **не добавлен** (не видно): ползунок +0x440 CD volume (id 4, (88,1), 0..255) и кнопка +0x5d0 «Cancel» (id 1, (0xed, 0xe2) = (237,226), g1/g1b) 📖 ✅ кадр.
Флажки кнопок: «OK» b(+0xb2,+0xb3,+0xb4) = (0,0,1); флажки и кружки — (1,0,1) и (1,1,0). +0xb2 = залипающая (toggle), +0xb3 = сообщение при нажатии (иначе при отпускании), +0xb4 ❓.

### 3.3 Ползунок cVOSlider (поля относительно объекта)

+0x70 картинка дорожки, +0x74 цвет (0x40,0x40,0x40), +0x78 бегунок, +0x7c min, +0x80 max, +0x84 значение, +0x88 шаг (= 1), +0x8c вертикальный (0),
+0x8d рисовать картинкой (1 → AMask = key), +0x8f подгонять размер бегунка (0), +0x90 двигать бегунок по значению из Notify (0).
Бегунок: границы (0,0,81,16) от дорожки, картинка 14×16, y = 0.

- Значение → x бегунка: `x = (((v − min)·0xffff / ((max − min) − (step − 1))) & 0xffff) · (81 − 14) / 0xffff` (целые, беззнаковые) 📖.
  ✅: scroll 80 при 50..200 → 13 → абс. x 220 (все кадры); FX 179 при 0..255 → 47 (абс. 254), Ambient 204 при 0..500 → 27 (абс. 234) — кадр check-frames-231144 (`FX: 179 Ambient: 204` в game.log); при громкостях 0 — бегунки на 207 ✅.
- Перетаскивание бегунка → значение: `v = min + XX·((max − min) − (step − 1)) / 0xffff`, где XX — нормированная позиция cVODragBox (0..0xffff, слово +0x92). Изменилось — сообщение родителю {slider, v} 📖.
- Клик по дорожке мимо бегунка ничего не меняет ✅ (settings-changed: клики (280,189), (215,226), (280,264) — значения те же; scroll остался 80 в .gamesettings).
- Пределы (SetRange FUN_082cf1b0): Scroll 50..200 (0x32, 200), Soundfx 0..255, Ambient 0..500, CD 0..255 📖.

### 3.4 Строки сообщений (cVOMessageSet)

Список индексов — `DAT_084c95c0` (15 × u32, .data) = **2, 3, 4, 5, 17, 7, 8, 9, 10, 11, 14, 15, 16, 13, 6** 📖 ✅ (подписи на кадре в этом порядке).
Каждая строка: cVORadioB (3 столбца, «нажать повторно — остаётся», id 0) из трёх cVOAButton `data/realm/panel/gomb6k.raw` (серый) / `gomb6b.raw` (синий), 13×13,
в точках (0,0), (13,0), (26,0) строки → абс. x **354, 367, 380** ✅. Текст `message_name_*` шрифтом small_black в (+0x32, 0) строки → абс. (404, 167 + 20i) (vslot1 0x82d2440).
Подсказки кнопок: левая `HTLE_OptionsMsgSet0` «Time will stop if you receive this message», средняя `…MsgSet1` «Time will slow down…», правая `…MsgSet2` «Passing of time will not change…».

Таблица сообщений (FUN_0806b1a0): запись k по адресу 0x0859b900 + 0x44·k: +0 = 6000, +4 = 0/0x3c, +8, +0xc, +0x10 локаль текста, +0x28 локаль имени, **+0x40 скорость** (u32: 0 / 1 / −1).

| столбец (кнопка) | скорость | смысл (подсказка) |
|---|---|---|
| 0 левая | 0 | время останавливается |
| 1 средняя | 1 | время замедляется |
| 2 правая | −1 | время не меняется |

FUN_08166900 (скорость → кнопка): 0→0, 1→1, −1→2; FUN_081668b0 (кнопка → скорость): 0→0, 1→1, 2→−1. Клик меняет таблицу **сразу** (Notify cVOMessageSet), без отмены ✅.

| i | k | ключ | текст | по умолчанию | слот `.gamesettings` (k − 1) |
|---|---|---|---|---|---|
| 0 | 2 | message_name_bcomp | Building completed | −1 | 1 |
| 1 | 3 | message_name_starv | Starving in a province | **0** | 2 |
| 2 | 4 | message_name_sfull | Stores are full | −1 | 3 |
| 3 | 5 | message_name_mrest | Unemployed workers | −1 | 4 |
| 4 | 17 | message_name_mineempty | Mine is empty | −1 | 16 |
| 5 | 7 | message_name_noter | Shortage of resources | −1 | 6 |
| 6 | 8 | message_name_noslr | No slave to carry | −1 | 7 |
| 7 | 9 | message_name_nowob | No builder is working | −1 | 8 |
| 8 | 10 | message_name_chnat | Losing a province | −1 | 9 |
| 9 | 11 | message_name_uarri | Caravan arriving (Enter) | −1 | 10 |
| 10 | 14 | message_name_unitwait | Caravan arriving (Wait) | −1 | 13 |
| 11 | 15 | message_name_unitdie | Caravan has starved to death | −1 | 14 |
| 12 | 16 | message_name_unitnores | No resources to transport | −1 | 15 |
| 13 | 13 | message_name_unitstarving | Caravan starving | −1 | 12 |
| 14 | 6 | message_name_nores | No resources | −1 | 5 |

Не показаны: k = 0 attack (в файл не пишется), 1 unitattack (слот 0), 12 unitnofood (слот 11; текст «KINGA!!!…» — заглушка).

## 4. Поля состояния

`.gamesettings` (пишет FUN_0817b230, читает FUN_0817b410; по умолчанию без файла — в скобках):

| поле порта | что это | откуда/куда | панель | по умолчанию |
|---|---|---|---|---|
| `mouse` u8 | Trap Mouse, DAT_084c9614 | флажок id 5 | ✅ settings-changed → 1 | 0 |
| `value51` u32 | **Scroll Speed** = cGameInfo+0x51 (`game.settings51`) | ползунок id 7, 50..200 | пишется только при OK / клавише | 0x50 = 80 |
| `volume` u16 | **громкость Soundfx** (среднее L/R SoundCard) | ползунок id 2, 0..255 | при движении — сразу в SoundCard | 179 |
| `unk2` u16 | **громкость Ambient**, DAT_084c9754 | ползунок id 3, 0..500 | сразу | 204 (в .data до чтения — 500) |
| `slots[k]` 17 × i32 | скорость сообщения k + 1 (0x0859b984 + 0x44·k), 0 / 1 / −1 | строки сообщений (таблица 3.4) | сразу в таблицу | все −1, кроме slots[2] = 0 |
| `unkLast` u8 | **CD Tracks** вкл (DAT_084c9764+0x90) | флажок id 6 | сразу FUN_081a3ae0 | 1 |

✅ сверка settings-s3-built: до — (0, 80, 0, 0, все −1 кроме [2]=0, 1); после кликов (Trap Mouse, CD Tracks, кружки (362,174)/(386,194)/(374,214)) —
(1, 80, 0, 0, [1]=0, [2]=−1, [3]=1, остальные −1, 0) — ровно: строка 0 → левый (0), строка 1 → правый (−1), строка 2 → средний (1).
Громкости 0 в эталоне — звуковой карты нет (`FX: 0 Ambient: 0 CD: 0` в game.log), поэтому и «по умолчанию» в большинстве прогонов 0/0.

Из полей порта: `GameSettings.mouse/value51/volume/unk2/slots/unkLast` можно переименовать в trapMouse / scrollSpeed / sfxVolume / ambientVolume / msgSpeed / cdTracks.
Начальные значения панели (конструктор): громкости — из SoundCard/DAT_084c9754/VCD; scroll — `gameInfo+0x51`; CD Tracks нажат, если DAT_084c9764+0x90; **Trap Mouse нажат, только если мышь реально захвачена** (VMouse +0x1c), а не по флагу —
✅ settings-reopen: флаг 1, но в Realm (curProvince = 0 — захвата нет) флажок снова красный.

## 5. Кнопки и клавиши (Notify 0x816a990 по id, Process 0x816a930)

| событие | действие | команда порта |
|---|---|---|
| OK (id 0) | `gameInfo+0x51 = scroll`; FUN_0817b230 (записать `.gamesettings`); закрыть (+0x4c = 1) → деструктор → timeUnlock | записать `settings` (все поля) + `settings51` в сохранение; `timeUnlock` |
| клавиши `o` (0x1a), Escape (1), Return (0x48) — Process, событие 8 | то же, что OK (не «отмена»!) | то же |
| Cancel (id 1) | вернуть громкости из +0x79/+0x7e/+0x7a, закрыть — **кнопка не добавлена, недостижимо** | — |
| Soundfx (id 2) | SoundCard громкость (L = R = v) сразу | `settings.volume` (звук — немой) |
| Ambient (id 3) | DAT_084c9754 = v сразу | `settings.unk2` |
| CD volume (id 4) | VCD громкость — недостижимо | — |
| Trap Mouse (id 5) | нажата → флаг 1 и захват мыши, если открыта провинция; иначе флаг 0 и отпустить | `settings.mouse` |
| CD Tracks (id 6) | FUN_081a3ae0(CD, нажата) | `settings.unkLast` |
| Scroll (id 7) | в Notify нет ветки — значение живёт в ползунке до OK | — |
| кружок строки | таблица скоростей сразу | `settings.slots[k−1]` |

Отмены нет: громкости, CD, мышь и скорости сообщений меняются сразу и остаются; закрытие любым путём пишет файл.
Process на событии 0x40 — RefreshTree родителя (перерисовка).

## 6. Открытые вопросы

- ❓ Где читается скорость сообщения (+0x40 таблицы) — как именно «стоп / замедление» действуют на время (это уже не панель, а Realm/сообщения).
- ❓ Срабатывает ли при открытой панели ещё и кнопка Realm с той же клавишей `o` (панель на верхнем слое; по кадру key-o открывается, закрытие по `o` не снято).
- ❓ Аргумент FUN_08166950 из провинции (cVOProvince case 0xba).
- ❓ +0xb4 и +0xed у cVOAButton.
- ❓ Попиксельная сверка текста (y PutText), подсветка OK при наведении — по коду палитра BPal (+0x98..0x9a = 8,8,8), по кадру светлее ✅, формула не сверена.
- ❓ Порядок рисования детей (голова/хвост списка) — элементы не перекрываются, на кадр не влияет.

## Что не разобрано

- потребитель таблицы скоростей сообщений (влияние на время);
- точная формула подсветки кнопки OK при наведении и звук нажатия (DAT_085c0b40, звук ползунков +0x2f4/+0x2f8 — PlayLoop при перетаскивании);
- перетаскивание бегунка cVODragBox (захват/границы/GetXX) — только формула значения;
- вызов из провинции.
