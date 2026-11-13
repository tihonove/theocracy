# Province Info из Realm — разбор кода вида (этап 14)

Пометки: ✅ сверено с кадром эталона / 📖 только по коду / ❓ предположение.
Кадры: `work/14-panels/frames/realm-s3-built/`, `realm-s6-year/`, `hotkeys-s2-days/`. Псевдокод: `work/4-balance/readable/theocracy.real/`.

**Главное:** Info в Realm — **тот же построитель** `FUN_0807b7e0`, что и Province Info в провинции. Своей раскладки у
Realm нет. Отличается только вход: режим cBigMap → клик по провинции. Раскладку панели целиком описывает заметка о
панелях провинции (другой субагент). Здесь — вход, выход, время, верхний уровень раскладки и Limit.

## 1. Чем открывается

| Что | Значение | Где | Пометка |
|---|---|---|---|
| Кнопка Info верхней полосы | (0xaf, 3) = (175, 3), 23×23, `data/realm/5.raw` / `5b.raw` (нажата), сообщение **0xa43a**, подсказка `HTLE_ProvinceInfo` = «Province Info Panel (I)» | `cRealmMenu::cRealmMenu` 0x8190620 (кнопка this+0x734, подсказка +0x784) | 📖; клик (185,13) открыл режим ✅ |
| Горячая клавиша | **I**: eKeyCode **0x14** (KeyTableConvert: 12 + 8 = «i»), модификатор 0. Пишется в кнопку: +0x7f0 = this+0x734+**0xbc** (ключ), +0x7f4 = +0xc0 (модификатор). Проверяет `cVOAButton::Process` (libmvos, `param_2[1] == +0xbc`, `+0xc0 == qualifier`) и шлёт сообщение кнопки 0xa43a — то же, что клик | cRealmMenu ctor; libmvos cVOAButton.c стр. 1456–1460 | 📖; I работает ✅ (`hotkeys-s2-days/key-i`, `key-i-info`) |
| Путь сообщения | cRealmMenu::Notify 0x8191d20 не обрабатывает 0xa43a → ForwardMsg родителю → `cBigMap::Notify` 0x81aa4d0: 0xa43a → `FUN_081a7ec0(bigmap, 2)`, затем `FUN_0812de40(&DAT_085becd8)` | | 📖 |
| Режим | `FUN_081a7ec0(bigmap, m)`: печать `MLBPhase: [..] -> [..]`, `bigmap+0x70 = m`; при m = 0 ещё `FUN_0812de40(&DAT_085becd8)`; `cScreen::SetPointer(DAT_084c9128, PTR_DAT_084c9d90[m])`. Имена режимов (`FUN_081a7e70`): 0 eUSelect, 1 **ePricePanel** (Storage), 2 **eProvInfo**, 3 eUnitCMD | _other/081a0000 стр. 1090 | 📖 |
| Курсор режима | таблица 0x84c9d90 (4 указателя): [0] 0x86456a0 — cSprClick, `data/pointer/move.spn` (обычная «рука»); [1] 0x8645a60 — cSprBitmap `data/8/priceinf.raw` 18×19; **[2] 0x8645b40 — cSprBitmap `data/8/provinf.raw` 24×19**; [3] 0x8645760 — cSprClick `move.spn` (другой объект). Привязка курсора (0, 0) — левый верхний угол в точке мыши (рамка спрайта = (0,0,w,h)) | статика `FUN_0817e9d0` и соседи (_other/08170000 стр. 3894–4125); байты 0x84c9d90 из бинарника | 📖; Storage: курсор ровно 421..438 × 352..370 при мыши (421, 352) ✅ |
| Клик в режиме | `cBigMap::vslot2` 0x81a96f0 (Process): событие 4 (кнопка мыши), точка внутри rect карты. Режим 1 или 2: `param_2[1] == 0` (левая) → `FUN_081a9500(bigmap, pos, 0)`; `== 2` (правая) → отмена. После любого левого клика по карте режим сбрасывается: `FUN_081a7ec0(this, DAT_085bece0 ? 3 : 0)` (DAT_085bece0 ≠ 0 — ❓ выбран отряд). Правый клик → режим 0 | дизассемблер 0x81a9eb0–0x81a9faf | 📖; после клика курсор обычный ✅ (`info-foreign-then-own-hover`) |
| Провинция под точкой | `FUN_081f8f40(realm+0x14a4, pos)` → номер (0xff — нет) → `FUN_082d0200(realm+0x1468, n)` — cProvince. Нет провинции — ничего не открывается, но режим всё равно снимается | FUN_081a9500 0x81a9500 | 📖 |
| Звук клика | `FUN_081a3000(&DAT_08648274, 7)` при клике по провинции | FUN_081a9500 | 📖 |
| Своя/чужая | В **FUN_081a9500** режим 2 не проверяет владельца: при `param_3 == 0` всегда `FUN_0807b7e0(prov)`. Проверка — **в начале построителя**: `prov+0x40aae (owner) != gameInfo->playerTribe && gameInfo->flag50 == 0` → `cWarningMsg("warning_noprovinfo")` = «No information available on this province» в полосу сообщений (`FUN_0818d720`: `DAT_084c9130`, если `prov->vslot54` (realMode) = 0, иначе `DAT_084c9134`) и выход без панели | 0x807b7e0, стр. 2958–2985 | 📖; чужая не открылась ✅ (`info-foreign` = `realm` попиксельно) |
| Время | Построитель **сначала** зовёт `FUN_081f93f0(realm)` (timeLock: счётчик `realm+0x1410 +0x14` += 1, при переходе 0→1 сообщение «pauser» 0) — **до** проверки владельца. timeUnlock в построителе нет ни на одном пути (вызовов 0x81f9430 в 0x807b7e0–0x807f48b нет). Итог: после Info (и после клика по чужой) Realm остаётся на паузе, пока игрок не пустит время (`FUN_081f9390` со скоростью ≥ 1 → `FUN_081f9470`, сброс счётчика) | 0x807b7f9; 0x81f93f0/0x81f9430/0x81f58c0 (счётчик +0x14) | 📖 (в прогонах Realm и так на паузе — не проверить ❓) |

Порт: `timeLock` при открытии (и при клике по чужой); **без** `timeUnlock` при закрытии — повторить как в оригинале 📖.

## 2. Классы и адреса

| Что | Адрес | Примечание |
|---|---|---|
| Построитель + модальный цикл | `FUN_0807b7e0` (0x807b7e0–0x807f48b) | собственный cScreen 800×600 (`local_2c`), cMasterVO 0x84; цикл `BeginRefresh … EndRefresh` до флага закрытия; в конце `cIntuition::ActivateScreen(Intuition, прежний)`, восстановление `DAT_084c9134` |
| Другие входы в тот же построитель | `cVOProvince::Notify` (сообщение 0xb9, кнопка в провинции); `cProvince` обработчик клавиш (стр. 36371, case **0x14** — I); cTradeVOTharm0/1/2 (торговля) | значит, раскладка одна ✅ (кадр Realm-Info = провинция по виду) |
| Отрисовка/ввод вложенных окон | cVOBitmapProvinf, cVOJobWindow, cVOStatisticPanel, cVOEducation, cVOFoodWindow3, cVOStorePanel, cVOBirthPanel, cVOHeader, cVOProvMsgBar, FUN_08086cc0 (здоровье), FUN_0808c640 (cVOScrollWindow ×2) | см. заметку панелей провинции |
| Закрытие | в цикле: сообщение кнопки **0x800** (OK) или клавиша (`sInput` тип 8, объект −1) с eKeyCode **0x48** (Enter), **0x14** (i), **1** (Escape) | стр. 3996–4002 |
| Limit | сообщение кнопки **0x801** → `FUN_081ac4b0(&{200,200}, shownProvince, 0)` — тот же Storage Limit Panel, что и из Realm (см. `realm-storage.md`); панель встаёт поверх (MoveToCenter), Info продолжает цикл | стр. 4003–4007 |

## 3. Что построитель делает с состоянием перед показом (важно для порта)

Перед созданием окон (стр. 2987–2998), 📖:
1. `shownProvince = prov`; `FUN_081a30b0(&DAT_08648274, 0xf)` (звук ❓).
2. `prov->vslot57(ToDays(realm+0x83c))` = **Province_Emulate** 0x81db390 — догон экономики до текущего дня.
3. `Province_EatHealBirth(prov, days)` 0x81db7e0; `Province_UpdateBirthRate(prov)` 0x81db530.
4. `prov->vslot66()` = **Province_RecountResources** 0x81d2f50.
5. Если есть наместник — `Governor_Run(prov+0x103a1)`.

После закрытия (стр. 4207–4229): если есть наместник — квоты обучения из cVOEducation пишутся в `prov.eduQuota[15,19,20,8,14,26,1,6]` и снова `Governor_Run`.

То есть **открытие Info из Realm меняет состояние** (догон провинции). В порту — команда, а не чистый вид. Предложение ❓:
`openProvinceInfo { tribe, province }` (симуляция: timeLock + догон 2–5); закрытие — `closeProvinceInfo { tribe, province, eduQuota? }`.
Что делает «догон» при дне, равном последнему расчёту (провинция в Realm уже обсчитана) — не разбирал ❓.

## 4. Раскладка верхнего уровня (абсолютные = относительные: окно 0,0 800×600)

Порядок — порядок добавления в дерево (создание, затем вставка). 📖 по аргументам конструкторов; ✅ — совпадение с `info.png`.

| Элемент | Ресурс / класс | x, y, w, h | Пометка |
|---|---|---|---|
| фон | `data/provinfo/alap.raw` 800×600, cVOBitmapProvinf | 0, 0 | 📖 ✅ |
| работы (слева, касты) | cVOJobWindow | 0x1e, 0x11b, 0x55, 0xf7 = 30, 283, 85, 247 | 📖 |
| таблица Slaves/Workers/Capacity/Monthly/Stored/Trash | cVOStatisticPanel | 0x7f, 0x104, 0x19a, 300 = 127, 260, 410, 300 | 📖 ✅ (шапка «Slaves» на y≈267) |
| обучение (справа) | cVOEducation | 0x2a2, 0x117 = 674, 279 | 📖 ✅ |
| еда | cVOFoodWindow3 | 0x226, 0x115 = 550, 277 | 📖 ✅ («Food supply») |
| склад | cVOStorePanel | 0x154, 0x1fe, 400, 0x32 = 340, 510, 400, 50 | 📖 ✅ («Storage capacity 1677 / 2300») |
| рождаемость | cVOBirthPanel | 0x1ea, 0x44, 400, 0x14 = 490, 68, 400, 20 | 📖 ✅ («Births per year 6») |
| заголовок (имя провинции) | cVOHeader | 0x62, 8, 200, 0x2d = 98, 8, 200, 45 | 📖 ✅ («Halls of Freedom») |
| OK | cVOAButton, `data/provinfo/g1.raw` / `g1b.raw` 55×25, шрифт `small_black.mft` (DAT_085bfb60), текст `provinfo_exit` = «OK», сообщение 0x800 | 0x2a1, 2 = 673, 2 | 📖; клик (700,14) закрыл ✅ |
| Limit | cVOAButton, `data/provinfo/prizebutton.raw` / `prizebuttondn.raw` 83×25, шрифт small_black, текст `provinfo_limit` = «Limit», подсказка `provinfo_limithelp`, сообщение 0x801 | 0x1de, 2 = 478, 2 | 📖; клик (520,14) открыл Storage ✅ |
| здоровье Villagers/Army | FUN_08086cc0, подсказка `provinfo_help_sliders` ❓ | 0x2e, 0x2d = 46, 45 | 📖 |
| список построек | cVOScrollArea(0x3a) → FUN_0808c640 (cVOScrollWindow) | 0x29, 100 = 41, 100 | 📖 ✅ |
| список людей | cVOScrollArea(0x2f) → FUN_0808c640 | 0x1a1, 100 = 417, 100 | 📖 ✅ |
| кнопка наместника (если есть) | cVOAButton DAT_085a1b00/1aa0 | 0x2d, 0xf7 = 45, 247 | 📖 |
| нижняя полоса подсказок | cVOProvMsgBar `data/panel/fopanel3.raw` 804×24; rect (x?, 0x240=576, 600, 0x12) | y = 576 | 📖 ✅ (подсказка под курсором) |
| курсор | `SetPointer(&local_2c, 0x86456a0)` — обычный `move.spn` | — | 📖 ✅ |

Числа, шрифты и шаги внутри вложенных окон — в заметке о панелях провинции.

## 5. Кнопки → команды порта

| Кнопка | Оригинал | Команда порта |
|---|---|---|
| Info (верх Realm), I | режим eProvInfo, курсор provinf | вид/ввод, команды нет |
| клик по своей | построитель (timeLock + догон) | `timeLock` + предложение ❓ `openProvinceInfo` |
| клик по чужой | timeLock + предупреждение | `timeLock` (+ сообщение в полосу ❓) |
| правый клик в режиме | режим 0 | нет |
| OK, Enter, Esc, I | выход из цикла; квоты обучения при наместнике | предложение ❓ `closeProvinceInfo` (или `setEduQuota`) |
| Limit | Storage Limit поверх | см. `realm-storage.md` |
| ползунки/обучение/Trash внутри | `setJob`, `train`, … | см. заметку панелей провинции |

## 6. Открытые вопросы

- ❓ Куда и как долго выводится «No information available on this province»: на `info-foreign` (через 1,5 с, курсор вне карты) полоса пустая, кадр = `realm`. Сообщение уходит в коллекцию `cVOMsgBar` (+0x88), показ не разбирал.
- ❓ `DAT_085bece0` (режим 3 после клика) — похоже на «выбран отряд».
- ❓ Подсветка провинции под курсором (`FUN_081f9300` → `prov+0x40aac`) видна в `info-mode`, в s3 `storage-mode` — нет, в s6 — в обоих. Это общая подсветка cBigMap (не режим), вероятно, мигает. Для панелей не важна.
- ❓ Пауза после Info из запущенного Realm — по коду остаётся, в эталоне не проверено (прогоны на паузе).
- Не разбирал: вложенные окна (у другого субагента), FUN_081a30b0 (звук?), `gameInfo->flag50`.
