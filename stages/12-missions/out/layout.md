# Этап 12 — окна миссий: раскладка → источник → код → тест (кусок Г)

Окна миссий — **то же окно** `cVOMissionInfo`, что заставка Prophecy (этап 6, `view/intro.ts`) и конец партии (этап 8,
`view/gameover.ts`): меняются текст (ключ `english.sdb` → файл `data/mission/text/english/…`), фон и накладка
(`data/mission/<имя>.raw`); у миссий нет кнопки Back. Новое окно одно — цели `cVOMissionObjective` (на каркасе панелей этапа 14).
Источник раскладки — [formulas.md](formulas.md) §7 (📖 код), кадры — [scenarios.md](scenarios.md) «Находки» (✅ эталон,
`~/workspace/theocracy/work/12-missions/scenarios/*/`). Пометки: ✅ — тест сверяет с кадром эталона, 📖 — с кодом.
Строки таблицы проверяет `port/tests/missions-layout-doc.test.ts` (файлы порта и тестов есть, подстрока теста есть).

| Окно | Элемент раскладки | Источник | Порт | Тест |
|---|---|---|---|---|
| окно миссии | кнопки Ok (426,515) 76×45 / Pause (500,515) / Replay (580,515) 84×45, без Back; Return / BackSpace / Space | MissionInfo_Show(…, 0) 0x820e7f0, FUN_0820f500, cVOMissionInfo 0x82110e0 | `port/src/view/missions/info.ts` | `tests/missions-windows-layout.test.ts` «кнопки Ok (426,515)» 📖 |
| окно миссии | фон PutBitmap_I (0,0), накладка PutBitmapAMask_I (0,0), свиток (405,104) 280×356 | cVOMissionInfo::vslot1 0x8211990, cScrollTextVO 0x81f4090 | `port/src/view/missions/info.ts` | `tests/missions-windows-frames.test.ts` «окно cVOMissionInfo против эталона» ✅ 18 кадров |
| окно миссии | текст → фон + накладка (таблица по миссиям; М5 e0 = n1 + v1b, f0 = t1 + sl2b — по кадрам) | FUN_0820f500, таблица formulas.md §7.1; `data/mission/*.raw` | `port/src/missions/windows.ts` | `tests/missions-windows-layout.test.ts` «каждая картинка есть в data/mission/»; `tests/missions-windows-frames.test.ts` «ветки *1 берут картинки ветки *0» ✅ |
| окно миссии | нет картинки — чёрный фон ❓ (в таблице таких не осталось) | — (assumptions-G.md) | `port/src/view/missions/info.ts` | `tests/missions-windows-layout.test.ts` «нет картинки» 📖 |
| брифинг | М1 `mission01_info` (n1 + lib), М3 `mission03_text_s0` (n1 + ss3b), М9 `mission09_text_i0` (n1 + ji), М11 `mission11_info` (fbi + fbib) | Initialize 0x8217f90, 0x8219100, 0x821ce10, 0x821daa0 | `port/src/view/missions/info.ts` | `tests/missions-windows-frames.test.ts` «брифинг М1»; «брифинг М3 (Initialize)»; «брифинг М9»; «брифинг М11» ✅ |
| окно активации М3 | `mission03_info` (h1 + scb) сразу при P(28) | DailyTick 0x8216480 (шаг 7) | `port/src/view/missions/info.ts` | `tests/missions-windows-frames.test.ts` «окно активации М3» ✅ |
| окно при входе | М1 `s1` (n1 + la1b), М5 `s0` (n1 + vs), М8 `s0` (l1 + tws) | Start 0x8217ff0… (formulas.md §2) | `port/src/view/missions/info.ts` | `tests/missions-windows-frames.test.ts` «окно М1 при входе раньше срока»; «окно М5 при входе в 23»; «окно М8 при входе в 11» ✅ |
| итог миссии | успех М1 `e1`, М3 `e0`, М5 `e0`; провал М3 `f0`, М5 `f0`, М8 `f0` | Finish (formulas.md §2), MISSION_END_SHOW_DELAY | `port/src/view/missions/info.ts` | `tests/missions-windows-frames.test.ts` «итог М1: успех»; «итог М3: провал»; «итог М8: провал» ✅ |
| первая высадка | `missionSpain_info_1` (n1 + sp2; `_0`, если М10 выиграна) | cMissionTimer_Spain0::Fire 0x82138d0 | `port/src/view/missions/info.ts` | `tests/missions-windows-frames.test.ts` «первая высадка испанцев» ✅ |
| конец партии | GAME OVER (AZTEC) `gameover_2`, (SPAIN) `gameover_1`, YOU WIN `gameover_0` | cMissionHandler::vslot4 0x8217bc0 | `port/src/view/gameover.ts` | `tests/missions-windows-frames.test.ts` «GAME OVER (AZTEC)»; «GAME OVER (SPAIN)»; «YOU WIN» ✅ |
| окно целей | окно (199,171) 405×258, фон `objective/alap.raw` (AMask) | cVOMissionObjective 0x82101b0, MissionList_CreateObjectiveVO 0x820f3b0 | `port/src/view/missions/objectives.ts` | `tests/missions-windows-layout.test.ts` «место (199,171) 405×258» 📖; `tests/missions-windows-frames.test.ts` «окно целей cVOMissionObjective против эталона» ✅ 4 кадра |
| окно целей | заголовок `movo_title` (207,16), имя `mission_name_NN` (207,50) — середина строки в x; кнопка (181,226) gomb/gombb, `movo_button_0`, Return / Esc | cVOMissionObjective 0x82101b0 | `port/src/view/missions/objectives.ts` | `tests/missions-windows-layout.test.ts` «кнопка (181,226) окна» 📖; `tests/missions-windows-frames.test.ts` «enter-11-fail/objectives-enter» ✅ |
| окно целей | до 3 целей: поле 245×40 в (90, 80+41i), строки по «\n» по центру поля, шаг h+4; галка pipa / pipakeret (59, 87+41i) | cVOMissionObjective 0x82101b0 (слоты 7, 8) | `port/src/view/missions/objectives.ts` | `tests/missions-windows-layout.test.ts` «до 3 целей»; `tests/missions-windows-frames.test.ts` «enter-23-win/objectives-enter» ✅ (2 цели) |
| полоса провинции | кнопка «mo» (0x124,3) доступна, если objectivesButton; клавиша m | FUN_0820f1f0, cVOProvince::Notify 0x80c0460 (сообщение 0xbf) | `port/src/app/missions/windows.ts`, `port/src/app/shell.ts` | `tests/missions-app.test.ts` «клавиша m — окно целей»; «на заглушке миссий кнопки целей нет» 📖 |
| высадка на Realm | отряд Realm племени 6 — спрайт `caravanbabu/nepeseg.spn`, палитра 6 (как все отряды, этап 10) | FUN_0812cc80, FUN_0812e010 | `port/src/view/realm/realm.ts` | `tests/missions-lab.test.ts` «палитру племени 6»; «отряд племени 6 в таблице и на карте Realm» 📖 |

## Сверка с эталоном — итог
- **cVOMissionInfo: 18 кадров** (брифинги 1, 3, 9, 11; активация 3; окна при входе 1, 5, 8; итоги — успех 1, 3, 5, провал 3, 5, 8;
  первая высадка; GAME OVER AZTEC/SPAIN, YOU WIN): положение свитка подбирается (кадр снят по настоящему времени); **всё, что не
  совпало, — 339–342 пикселя в прямоугольнике 29×26 под указателем мыши** (рисует оболочка; место — где его оставил скрипт
  съёмки); вне указателя — 0. Текст каждого окна найден по ключу из таблицы модуля (свиток совпал) — значит, и ключ ✅.
- **cVOMissionObjective: 4 кадра** (М8, М1, М5 — две цели, М3): окно поверх кадра эталона, остаток в прямоугольнике окна **0**
  из 104 490.
- Не сверено с кадром (кадров нет): брифинг М2, М6, М7, М10, окна М4, М6 (Dragon0), М7, М10, М11 при входе и их итоги —
  только таблица по коду 📖 и наличие картинок.
