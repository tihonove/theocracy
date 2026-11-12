# Ресурсы Theocracy: использование в Prophecy (уровень 3) и сводка уровней 1–4

Сгенерировано `node stages/2-resources/src/usage/report.ts` (из `out/loaders`: `npm run report`). Не править руками.
Построчно (каждый файл: путь, формат, ур.1, ур.2, ур.3, источник, правило, причина, что используется, ур.4, итог) — [`resources-report.tsv`](resources-report.tsv).

Пометки: ✅ — открыт в эталоне (`0-oracle/out/prophecy-files.txt`, короткий сценарий: меню → Prophecy → провинция → лесопилка → Realm → сохранение — это **нижняя граница**); 📖 — по коду/данным (статический разбор `theocracy.real`/`libmvos.so` и данных загрузчиками `out/loaders`); ❓ — предположение / ссылок не найдено.

Входы: `0-oracle/out/prophecy-files.txt`, бинарники и данные игры (выход этапа 0), загрузчики `out/loaders`. Имена функций в причинах — из чернового `1-code-map/out/names.tsv` (**черновой вход этапа 1**, только подписи; на статусы не влияют).
Уровень 2: `out/level2.json` ещё нет — колонка «—» (подхватится при повторном запуске). Уровень 4: `out/marks.json` нет — колонка «—».
Уровень 1: прогон загрузчика из реестра по каждому файлу.

## Итог

| набор | файлов | используется | частично | не используется | открыт в эталоне ✅ | используется только по коду/данным 📖 | ур.1 ok | ур.1 не ok |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `data/` + mvos.cfg | 7194 | 2334 | 21 | 4839 | 580 | 1781 | 7194 | 0 |
| `Addon/data` (CD) | 695 | 0 | 0 | 695 | 0 | 0 | 695 | 0 |
| всего | 7889 | 2334 | 21 | 5534 | 580 | 1781 | 7889 | 0 |

Нужных Prophecy файлов (используется + частично): **2355**; из них с проблемой уровня 1/2/4: **0**.

## По форматам (реестр загрузчиков)

| формат | файлов | используется | частично | не используется | ✅ | 📖 | ур.1 ok | ур.1 не ok |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `dsc-forms` | 8 | 8 | 0 | 0 | 0 | 8 | 8 | 0 |
| `dsc-tribe` | 8 | 8 | 0 | 0 | 7 | 1 | 8 | 0 |
| `green` | 2 | 0 | 0 | 2 | 0 | 0 | 2 | 0 |
| `ico` | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 |
| `idx` | 196 | 169 | 0 | 27 | 169 | 0 | 196 | 0 |
| `ini` | 2 | 2 | 0 | 0 | 2 | 0 | 2 | 0 |
| `map` | 81 | 44 | 0 | 37 | 44 | 0 | 81 | 0 |
| `mapanim` | 37 | 2 | 9 | 26 | 1 | 10 | 37 | 0 |
| `menucfg` | 1 | 1 | 0 | 0 | 1 | 0 | 1 | 0 |
| `mft` | 11 | 7 | 0 | 4 | 5 | 2 | 11 | 0 |
| `mhwanh` | 1465 | 1124 | 0 | 341 | 244 | 880 | 1465 | 0 |
| `numtable` | 57 | 8 | 0 | 49 | 0 | 8 | 57 | 0 |
| `pathlist` | 2 | 2 | 0 | 0 | 2 | 0 | 2 | 0 |
| `rolldemo` | 2 | 1 | 0 | 1 | 1 | 0 | 2 | 0 |
| `savestate` | 9 | 1 | 0 | 8 | 1 | 0 | 9 | 0 |
| `sdb` | 7 | 0 | 1 | 6 | 1 | 0 | 7 | 0 |
| `sprite` | 968 | 759 | 11 | 198 | 66 | 710 | 968 | 0 |
| `tdanim` | 4 | 4 | 0 | 0 | 4 | 0 | 4 | 0 |
| `text` | 4888 | 54 | 0 | 4834 | 1 | 53 | 4888 | 0 |
| `wav` | 140 | 140 | 0 | 0 | 31 | 109 | 140 | 0 |

## По каталогам

| каталог | файлов | используется | частично | не используется | ✅ | 📖 | ур.1 ok | ур.1 не ok | главные правила |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `Addon/data/fonts` | 2 | 0 | 0 | 2 | 0 | 0 | 2 | 0 | addon 2 |
| `Addon/data/help` | 564 | 0 | 0 | 564 | 0 | 0 | 564 | 0 | addon 564 |
| `Addon/data/locale` | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | addon 1 |
| `Addon/data/map` | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | addon 10 |
| `Addon/data/mission` | 56 | 0 | 0 | 56 | 0 | 0 | 56 | 0 | addon 56 |
| `Addon/data/rd` | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | addon 1 |
| `Addon/data/scenario` | 47 | 0 | 0 | 47 | 0 | 0 | 47 | 0 | addon 47 |
| `Addon/data/tutorial` | 14 | 0 | 0 | 14 | 0 | 0 | 14 | 0 | addon 14 |
| `data/` | 6 | 5 | 0 | 1 | 1 | 4 | 6 | 0 | ref-bin 4, oracle 1, windows 1 |
| `data/8` | 50 | 22 | 0 | 28 | 9 | 13 | 50 | 0 | no-refs 28, ref-bin 13, oracle 9 |
| `data/8/anim` | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | no-refs 1 |
| `data/8/bullet` | 1 | 1 | 0 | 0 | 0 | 1 | 1 | 0 | ref-bin 1 |
| `data/8/dragon` | 22 | 22 | 0 | 0 | 0 | 22 | 22 | 0 | ref-bin 22 |
| `data/8/punt` | 2 | 2 | 0 | 0 | 0 | 2 | 2 | 0 | ref-bin 2 |
| `data/8/visible` | 26 | 26 | 0 | 0 | 12 | 14 | 26 | 0 | ref-bin 14, oracle 12 |
| `data/anim` | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | no-refs 1 |
| `data/bicon` | 4 | 4 | 0 | 0 | 0 | 4 | 4 | 0 | ref-bin 4 |
| `data/bldanims` | 38 | 32 | 0 | 6 | 0 | 32 | 38 | 0 | ref-bin 32, no-refs 6 |
| `data/bldanims/cphase` | 1 | 1 | 0 | 0 | 0 | 1 | 1 | 0 | ref-bin 1 |
| `data/bldanims/new` | 2 | 2 | 0 | 0 | 0 | 2 | 2 | 0 | ref-bin 2 |
| `data/bldanims/spn` | 145 | 92 | 0 | 53 | 0 | 92 | 145 | 0 | ref-bin 92, no-refs 53 |
| `data/bstat` | 3 | 3 | 0 | 0 | 0 | 3 | 3 | 0 | ref-bin 3 |
| `data/builds` | 438 | 360 | 0 | 78 | 11 | 349 | 438 | 0 | ref-bin 349, no-refs 78, oracle 11 |
| `data/bullet` | 7 | 7 | 0 | 0 | 0 | 7 | 7 | 0 | ref-bin 7 |
| `data/campaign` | 1 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | oracle 1 |
| `data/campaign/map` | 55 | 46 | 9 | 0 | 45 | 10 | 55 | 0 | oracle 45, ref-data 10 |
| `data/campaign/realm` | 3 | 2 | 0 | 1 | 2 | 0 | 3 | 0 | oracle 2, ref-ignored 1 |
| `data/credits` | 9 | 0 | 0 | 9 | 0 | 0 | 9 | 0 | credits 9 |
| `data/descr/forms` | 8 | 8 | 0 | 0 | 0 | 8 | 8 | 0 | ref-tmpl 8 |
| `data/descr/tribe` | 8 | 8 | 0 | 0 | 7 | 1 | 8 | 0 | oracle 7, ref-tmpl 1 |
| `data/dip` | 14 | 14 | 0 | 0 | 0 | 14 | 14 | 0 | ref-bin 14 |
| `data/dip/color` | 5 | 5 | 0 | 0 | 0 | 5 | 5 | 0 | ref-bin 5 |
| `data/dumpmap` | 9 | 9 | 0 | 0 | 0 | 9 | 9 | 0 | ref-bin 9 |
| `data/fonts` | 8 | 7 | 0 | 1 | 5 | 2 | 8 | 0 | oracle 5, ref-bin 2, no-refs 1 |
| `data/help/bitmaps` | 146 | 0 | 0 | 146 | 0 | 0 | 146 | 0 | help 146 |
| `data/help/config` | 41 | 0 | 0 | 41 | 0 | 0 | 41 | 0 | help 41 |
| `data/help/menugfx` | 7 | 0 | 0 | 7 | 0 | 0 | 7 | 0 | help 7 |
| `data/help/texts` | 3384 | 0 | 0 | 3384 | 0 | 0 | 3384 | 0 | help 3384 |
| `data/icon` | 46 | 46 | 0 | 0 | 5 | 41 | 46 | 0 | ref-bin 41, oracle 5 |
| `data/icon/bg` | 16 | 16 | 0 | 0 | 1 | 15 | 16 | 0 | ref-bin 15, oracle 1 |
| `data/icon/hero` | 19 | 19 | 0 | 0 | 0 | 19 | 19 | 0 | ref-bin 19 |
| `data/locale` | 6 | 0 | 1 | 5 | 1 | 0 | 6 | 0 | language 5, oracle 1 |
| `data/locale/help` | 2 | 2 | 0 | 0 | 2 | 0 | 2 | 0 | oracle 2 |
| `data/mananim` | 370 | 329 | 11 | 30 | 183 | 157 | 370 | 0 | oracle 183, ref-bin 157, no-refs 30 |
| `data/map/netgame` | 80 | 0 | 0 | 80 | 0 | 0 | 80 | 0 | multiplayer 80 |
| `data/mapanim` | 44 | 19 | 0 | 25 | 21 | 4 | 44 | 0 | ref-ignored 19, oracle 15, anim-drop 6, ref-data 3, ref-bin 1 |
| `data/menu` | 4 | 2 | 0 | 2 | 2 | 0 | 4 | 0 | no-refs 2, oracle 2 |
| `data/mission` | 67 | 62 | 0 | 5 | 2 | 60 | 67 | 0 | ref-bin 60, no-refs 5, oracle 2 |
| `data/mission/button` | 6 | 0 | 0 | 6 | 0 | 0 | 6 | 0 | no-refs 6 |
| `data/mission/mancfg` | 6 | 6 | 0 | 0 | 0 | 6 | 6 | 0 | ref-bin 6 |
| `data/mission/objective` | 5 | 5 | 0 | 0 | 0 | 5 | 5 | 0 | ref-bin 5 |
| `data/mission/text` | 337 | 54 | 0 | 283 | 1 | 53 | 337 | 0 | language 281, ref-data 53, no-refs 1, oracle 1, ref-ignored 1 |
| `data/mitem` | 4 | 4 | 0 | 0 | 0 | 4 | 4 | 0 | ref-bin 4 |
| `data/mitem/large` | 49 | 49 | 0 | 0 | 0 | 49 | 49 | 0 | ref-bin 49 |
| `data/mitem/medium` | 49 | 49 | 0 | 0 | 0 | 49 | 49 | 0 | ref-bin 49 |
| `data/mitem/small` | 98 | 98 | 0 | 0 | 0 | 98 | 98 | 0 | ref-bin 98 |
| `data/panel` | 128 | 126 | 0 | 2 | 63 | 63 | 128 | 0 | oracle 63, ref-bin 63, no-refs 2 |
| `data/panel/bldstat` | 179 | 177 | 0 | 2 | 49 | 128 | 179 | 0 | ref-bin 128, oracle 49, no-refs 2 |
| `data/panel/build` | 83 | 83 | 0 | 0 | 42 | 41 | 83 | 0 | oracle 42, ref-bin 41 |
| `data/panel/charpanel` | 57 | 57 | 0 | 0 | 0 | 57 | 57 | 0 | ref-bin 57 |
| `data/panel/exit` | 4 | 4 | 0 | 0 | 0 | 4 | 4 | 0 | ref-bin 4 |
| `data/panel/manajug` | 6 | 6 | 0 | 0 | 6 | 0 | 6 | 0 | oracle 6 |
| `data/panel/mgomb` | 1 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | oracle 1 |
| `data/panel/opt` | 1 | 1 | 0 | 0 | 0 | 1 | 1 | 0 | ref-bin 1 |
| `data/panel/question` | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | no-refs 1 |
| `data/panel/upper` | 23 | 23 | 0 | 0 | 13 | 10 | 23 | 0 | oracle 13, ref-bin 10 |
| `data/pointer` | 13 | 8 | 0 | 5 | 8 | 0 | 13 | 0 | oracle 8, no-refs 5 |
| `data/provinfo` | 23 | 23 | 0 | 0 | 16 | 7 | 23 | 0 | oracle 16, ref-bin 7 |
| `data/provinfo/bldicons` | 43 | 43 | 0 | 0 | 9 | 34 | 43 | 0 | ref-bin 34, oracle 9 |
| `data/radar` | 2 | 1 | 0 | 1 | 0 | 1 | 2 | 0 | no-refs 1, ref-bin 1 |
| `data/rd` | 1 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | oracle 1 |
| `data/realm` | 25 | 24 | 0 | 1 | 14 | 10 | 25 | 0 | oracle 14, ref-bin 10, no-refs 1 |
| `data/realm/4gombos` | 9 | 9 | 0 | 0 | 0 | 9 | 9 | 0 | ref-bin 9 |
| `data/realm/caravanbabu` | 7 | 6 | 0 | 1 | 1 | 5 | 7 | 0 | ref-bin 5, no-refs 1, oracle 1 |
| `data/realm/lenyilo` | 3 | 2 | 0 | 1 | 0 | 2 | 3 | 0 | ref-bin 2, no-refs 1 |
| `data/realm/msg` | 5 | 5 | 0 | 0 | 1 | 4 | 5 | 0 | ref-bin 4, oracle 1 |
| `data/realm/panel` | 25 | 25 | 0 | 0 | 0 | 25 | 25 | 0 | ref-bin 25 |
| `data/realm/trade` | 17 | 17 | 0 | 0 | 0 | 17 | 17 | 0 | ref-bin 17 |
| `data/realm/umenu` | 7 | 7 | 0 | 0 | 0 | 7 | 7 | 0 | ref-bin 7 |
| `data/req` | 7 | 0 | 0 | 7 | 0 | 0 | 7 | 0 | no-refs 7 |
| `data/save` | 7 | 7 | 0 | 0 | 7 | 0 | 7 | 0 | oracle 7 |
| `data/scenario/panel` | 61 | 0 | 0 | 61 | 0 | 0 | 61 | 0 | chronicles 61 |
| `data/scenario/scn1` | 12 | 0 | 0 | 12 | 0 | 0 | 12 | 0 | chronicles 12 |
| `data/scenario/scn2` | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | chronicles 10 |
| `data/scenario/scn3` | 19 | 0 | 0 | 19 | 0 | 0 | 19 | 0 | chronicles 19 |
| `data/scenario/scn4` | 25 | 0 | 0 | 25 | 0 | 0 | 25 | 0 | chronicles 25 |
| `data/scenario/scn5` | 24 | 0 | 0 | 24 | 0 | 0 | 24 | 0 | chronicles 24 |
| `data/scenario/scn6` | 14 | 0 | 0 | 14 | 0 | 0 | 14 | 0 | chronicles 14 |
| `data/scenario/scn7` | 39 | 0 | 0 | 39 | 0 | 0 | 39 | 0 | chronicles 39 |
| `data/scenario/scn8` | 26 | 0 | 0 | 26 | 0 | 0 | 26 | 0 | chronicles 26 |
| `data/scenario/scripting` | 54 | 0 | 0 | 54 | 0 | 0 | 54 | 0 | chronicles 54 |
| `data/scenario/text` | 180 | 0 | 0 | 180 | 0 | 0 | 180 | 0 | chronicles 180 |
| `data/sounds/ambient` | 13 | 13 | 0 | 0 | 4 | 9 | 13 | 0 | ref-bin 9, oracle 4 |
| `data/sounds/builds` | 17 | 17 | 0 | 0 | 2 | 15 | 17 | 0 | ref-bin 15, oracle 2 |
| `data/sounds/events` | 40 | 40 | 0 | 0 | 24 | 16 | 40 | 0 | oracle 24, ref-bin 16 |
| `data/sounds/gadgets` | 2 | 2 | 0 | 0 | 1 | 1 | 2 | 0 | oracle 1, ref-bin 1 |
| `data/sounds/men` | 34 | 34 | 0 | 0 | 0 | 34 | 34 | 0 | ref-bin 34 |
| `data/sounds/spells` | 34 | 34 | 0 | 0 | 0 | 34 | 34 | 0 | ref-bin 34 |
| `data/spell` | 64 | 64 | 0 | 0 | 1 | 63 | 64 | 0 | ref-bin 63, oracle 1 |
| `data/svrgfx` | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | multiplayer 1 |
| `data/svrgfx/chat` | 3 | 0 | 0 | 3 | 0 | 0 | 3 | 0 | multiplayer 3 |
| `data/svrgfx/common` | 11 | 0 | 0 | 11 | 0 | 0 | 11 | 0 | multiplayer 11 |
| `data/svrgfx/ipx` | 4 | 0 | 0 | 4 | 0 | 0 | 4 | 0 | multiplayer 4 |
| `data/svrgfx/settings` | 35 | 0 | 0 | 35 | 0 | 0 | 35 | 0 | multiplayer 35 |
| `data/svrgfx/tcpip` | 13 | 0 | 0 | 13 | 0 | 0 | 13 | 0 | multiplayer 13 |
| `data/tdanim` | 4 | 4 | 0 | 0 | 4 | 0 | 4 | 0 | oracle 4 |
| `data/teamh` | 32 | 30 | 0 | 2 | 1 | 29 | 32 | 0 | ref-bin 29, no-refs 2, oracle 1 |
| `data/tutorial/panel` | 50 | 0 | 0 | 50 | 0 | 0 | 50 | 0 | tutorial 50 |
| `data/tutorial/scripting` | 42 | 0 | 0 | 42 | 0 | 0 | 42 | 0 | tutorial 42 |
| `mvos.cfg` | 1 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | oracle 1 |

## Правила (по порядку применения)

1. **oracle** (574) — ✅ путь есть в `prophecy-files.txt` → «используется». Исключение — правило anim-drop.
2. **anim-drop** (6) — ✅📖 спрайт `data/mapanim/X.spn` открывается загрузчиком `.anim`, но имя X есть в таблице исключений 0x84c9480 (cshalasz1, cshalasz2, halasz1, halasz2, halasz3, halasz4, malom, mos1, mos2, nyuz1): код 0x814e58f, 0x814e595 сравнивает имя (strcmp) и вызывает виртуальный деструктор — объект на карту не попадает. Если на файл есть и другая ссылка (как у mos1/mos2 — строки в коде), он «используется». → «не используется», хотя открыт.
3. **Категории по пути** — «не используется»: **chronicles** (464) `data/scenario/` (cScenario_N, cMission_S*, cMissionHandler_S* — черновой вход этапа 1); **tutorial** (92) `data/tutorial/` (iScenario «Playing Tutorial»); **multiplayer** (147) `data/map/netgame/`, `data/svrgfx/` (cVOSetMultiGame, cMapSelector, cNet*; функции с этими строками ссылаются только на такие же файлы); **help** (3578) `data/help/` — справка главного меню (строки `data/help/config/` 0x8337b2d, `data/help/config/pmenu.cfg` 0x8337bcd; из партии не вызывается ❓); **credits** (9) `data/credits/` — титры; **language** (286) — каталоги/файлы french, german, italian, magyar, spanish (язык из `mvos.cfg`: english); **windows** (1) `theocracy.ico`; **addon** (695) — весь `Addon/data` (см. раздел Addon).
4. **ref-bin** (1706) — 📖 полный путь файла есть строкой в `.rodata` theocracy.real и на неё ссылается код (4-байтовый адрес строки в `.text`: push/mov $imm) или таблица указателей в `.data`; либо строка в libmvos.so. Ссылка **не засчитывается**, если функция (начало — пролог `55 89 e5`) ссылается только на файлы категорий из п.3 и не исполнялась в эталоне. «Исполнялась в эталоне» — функция ссылается и на открытые в эталоне файлы.
5. **ref-tmpl** (9) — 📖 путь собирается по шаблону-строке:
   - `data/descr/tribe/tribe%d.dsc` (0x82eac88; код 0x805062c) — засчитывается: описание племени по номеру племени (sprintf, номер — байт объекта племени)
   - `data/descr/forms/tribe%d.dsc` (0x82ff34d; код 0x80611b7) — засчитывается: строи племени в бою (конструктор списка боя, номер племени)
   - `data/locale/%s.sdb` (0x838dec1; код 0x81ef803) — засчитывается: строки локализации, %s — язык из mvos.cfg [game] language
   - `%s/init.dat` (0x839157d; код 0x81f3887) — засчитывается: начальный мир; %s — каталог кампании/сценария (строки data/campaign, data/scenario/scnN)
   - `data/mapanim/%s.spn` (0x838eb96; код 0x81f21a4) — **не засчитывается**: только консольная чит-команда «anim» (рядом строки «You can recall this anim with CTRL+Z in province cheat mode», «mapbitmap»)
   - `%s/realm/provtribe.txt` (0x8395c1c; код 0x81faecd) — **не засчитывается**: при старте Prophecy не открывается (мир берётся из init.dat); рядом «Not enought tribes in %s» — похоже на генерацию/проверку мира ❓
   - `%s/tutorial%d.txt` (0x8340878, 0x83aacaf; код 0x8145779, 0x8225e88) — **не засчитывается**: обучение
   - `%s/briefing%d.txt` (0x83aacde; код 0x8225f21) — **не засчитывается**: брифинги сценариев (Chronicles)
   - `data/scenario/scn7/mancfg/unit%02d.man` (0x83be6c0; код 0x8238254) — **не засчитывается**: сценарий 7 (Chronicles)
   - каталог (`data/campaign`, `data/scenario/scn1`, `data/scenario/scn2`, `data/scenario/scn3`, `data/scenario/scn4`, `data/scenario/scn5`, `data/scenario/scn6`, `data/scenario/scn7`, `data/scenario/scn8`) + `/map/realm/mapNN.map` (44 строки с 0x8395382) — карты провинций.
6. **ref-data** (66) — 📖 путь из данных, которые сами используются: записи-имена файлов (`flags&1`) в `data/locale/english.sdb`, если ключ записи есть строкой в theocracy.real (иначе ❓, не засчитывается); пути спрайтов в `.anim`; `.anim` рядом с используемой `.map` (загрузчик .anim 0x814e3d0 вызывается из загрузчика провинции).
7. **ref-ignored** (21) — ссылки есть, но ни одна не засчитана (шаблон консольной команды, ключ .sdb не в коде, источник сам не используется) → «не используется».
8. **no-refs** (235) — ❓ ссылок не найдено → «не используется». Это файлы, на которые нет пути ни строкой, ни шаблоном, ни из данных; вероятно — остатки разработки, но путь может собираться в коде по частям, которые мы не нашли.

Статус «частично» (поверх «используется»):
- `data/mananim/*.spn` — кадры по `.idx` с тем же именем: спрайт = 8 направлений × n/8 кадров, `.idx` перечисляет номера кадров внутри направления (раскладка по данным: у 158 спрайтов совпадает ровно ❓ — чтение направлений в коде не разбиралось). Использовано меньше n → «частично».
- `data/locale/english.sdb` — записи, ключи которых есть в коде; остальные (1 файл) перечислены в колонке «что_используется».
- `.anim` кампании — записи с именами из таблицы исключений 0x84c9480 отбрасываются.
- Остальное «используется» — покадрово/поэлементно не разбиралось (колонка «что_используется» пустая).

## Частично

- `data/campaign/map/realm/map01.anim` — записей 8 из 10; отбрасываются (таблица 0x84c9480): malom, nyuz1
- `data/campaign/map/realm/map02.anim` — записей 23 из 31; отбрасываются (таблица 0x84c9480): nyuz1, malom, cshalasz2, cshalasz1, halasz2, mos1, mos2
- `data/campaign/map/realm/map19.anim` — записей 33 из 42; отбрасываются (таблица 0x84c9480): nyuz1, cshalasz2, cshalasz1, halasz1, mos2, mos1, malom
- `data/campaign/map/realm/map22.anim` — записей 35 из 49; отбрасываются (таблица 0x84c9480): cshalasz1, cshalasz2, halasz2, halasz1, halasz3, malom, nyuz1, mos1, mos2
- `data/campaign/map/realm/map25.anim` — записей 20 из 28; отбрасываются (таблица 0x84c9480): cshalasz2, halasz2, halasz3, mos1, malom, nyuz1, cshalasz1
- `data/campaign/map/realm/map26.anim` — записей 22 из 32; отбрасываются (таблица 0x84c9480): cshalasz1, halasz2, malom, nyuz1
- `data/campaign/map/realm/map28.anim` — записей 25 из 28; отбрасываются (таблица 0x84c9480): cshalasz1, halasz1, malom
- `data/campaign/map/realm/map31.anim` — записей 13 из 22; отбрасываются (таблица 0x84c9480): cshalasz2, halasz1, mos1, halasz3, cshalasz1, mos2, nyuz1, malom
- `data/campaign/map/realm/map34.anim` — записей 29 из 35; отбрасываются (таблица 0x84c9480): cshalasz1, cshalasz2
- `data/locale/english.sdb` — записей 1664 из 1689 (ключ есть в коде); не нужны: TutorialText8, TutorialText9, TutorialText10, TutorialText11, TutorialFN8, TutorialFN9, TutorialFN10, TutorialFN11, scenario_3_mission00_name, scenario_7_mission00_name, menu_text_demo, HTLE_Trash, HTLE_RankofCharacter, tradereq_ok, tradereq_provinfo, tradereq_unitinfo, mission_name_00, mission00_obj_0, mission00_obj_1, mission00_text_e0, mission00_text_f0, gameover_3, battlestat_highpriest, battlestat_special, HTLE_GS_WA_Creator_is_alone
- `data/mananim/dog_die.spn` — кадров 8 из 208: по data/mananim/dog_die.idx номера {0} из 0..25 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/dog_stand.spn` — кадров 8 из 208: по data/mananim/dog_stand.idx номера {0} из 0..25 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/dog_walk.spn` — кадров 8 из 208: по data/mananim/dog_walk.idx номера {0} из 0..25 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/farmer_stand.spn` — кадров 64 из 168: по data/mananim/farmer_stand.idx номера {0,1,2,3,4,5,6,7} из 0..20 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/gun_stand.spn` — кадров 56 из 72: по data/mananim/gun_stand.idx номера {0,1,2,3,4,5,6} из 0..8 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/magicitem_stand.spn` — кадров 8 из 208: по data/mananim/magicitem_stand.idx номера {0} из 0..25 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/moonpriest_cast.spn` — кадров 664 из 688: по data/mananim/moonpriest_cast.idx номера {0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82} из 0..85 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/slave_walk.spn` — кадров 56 из 64: по data/mananim/slave_walk.idx номера {0,1,2,3,4,5,6} из 0..7 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/slavewood_stand.spn` — кадров 64 из 192: по data/mananim/slavewood_stand.idx номера {0,1,2,3,4,5,6,7} из 0..23 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/starpriest_cast.spn` — кадров 200 из 664: по data/mananim/starpriest_cast.idx номера {0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24} из 0..82 в каждом из 8 направлений (раскладка ❓ по данным)
- `data/mananim/vampire_stand.spn` — кадров 160 из 168: по data/mananim/vampire_stand.idx номера {0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19} из 0..20 в каждом из 8 направлений (раскладка ❓ по данным)

## Addon

`Addon/data` на CD — 695 файлов. **Код его не читает** 📖: строки «addon» (без учёта регистра) нет ни в theocracy.real, ни в libmvos.so; путь к CD движок берёт из `mvos.cfg` (`cdrom_mountpoint`, по умолчанию `/mnt/cdrom`, строка в libmvos.so 0xada88), а с CD открываются только `cd.key` и `%s/movie/%s` (ролики). В эталоне ни одного пути `/mnt/cdrom/Addon` не открыто ✅. Статус всех файлов — «не используется» (правило addon). Уровень 1 для них прогоняется загрузчиком того же формата, что у `data/…`.

## Сомнительные случаи ❓

Всего 239 файлов с ❓ (фильтр по колонке «источник» в TSV). По группам:

- **no-refs · data/8** — 28: agyus.sp0, apointer.sp1, banyasz.sp0, dardas.sp0, epito.sp0, farmer.sp0, favago.sp0, fonok1.sp0, go.raw, ijasz.sp0, kardos.sp0, kem.sp0, …. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/8/anim** — 1: Green. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных (имя «green» есть в строках бинарника без каталога)
- **no-refs · data/anim** — 1: Green. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных (имя «green» есть в строках бинарника без каталога)
- **no-refs · data/bldanims** — 6: 09.sp0, 10.sp0, 26.sp0, 38.sp0, 47.sp0, 59.sp0. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/bldanims/spn** — 53: as1.spn, as2.spn, bossup-c.spn, bossup-d.spn, chick2.spn, ciz.spn, csak33.spn, csisz1.spn, csisz2.spn, csisz22.spn, drunk1.spn, drunk2.spn, …. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/builds** — 78: 1bbar1.spn, 1bfav-c.spn, 1flu-a.spn, 1flu-c.spn, 1flu-cc.spn, 2flu-a.spn, 2flu-c.spn, 2flu-cc.spn, 2tica-a.spn, 2tica-b.spn, 2tica-c.spn, 2tica-d.spn, …. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/fonts** — 1: big_1pix.mft. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/mananim** — 30: bigvampire_cast1.idx, bigvampire_cast2.idx, bigvampire_cast3.idx, chpriest_cast1.idx, chpriest_cast2.idx, chpriest_cast3.idx, moonpriest_cast1.idx, moonpriest_cast2.idx, moonpriest_cast3.idx, naturepriest_cast1.idx, naturepriest_cast2.idx, naturepriest_cast3.idx, …. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/menu** — 2: demo1.raw, demo2.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/mission** — 5: s2.raw, s2b.raw, s3.raw, s3b.raw, sp1.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/mission/button** — 6: ok.raw, okb.raw, pa.raw, pab.raw, re.raw, reb.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/mission/text** — 1: go_aztec.txt. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/panel** — 2: gombbe.raw, gombki.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/panel/bldstat** — 2: 1bbar-c1.raw, vampkis.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/panel/question** — 1: alap.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/pointer** — 5: info.spn, lama.spn, lens_add.spn, sima.spn, storage.spn. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/radar** — 1: back800.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/realm** — 1: nepeseg.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/realm/caravanbabu** — 1: nepeseg.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/realm/lenyilo** — 1: le3b.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/req** — 7: fi.raw, keret.raw, kitakaro.raw, l.raw, lo.raw, nkeret.raw, s.raw. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **no-refs · data/teamh** — 2: thfont.mft, thfont.pal. ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных
- **ref-ignored · data/campaign/realm** — 1: provtribe.txt. ссылки есть, но не из Prophecy: шаблон «%s/realm/provtribe.txt» (строка 0x8395c1c, код 0x81faeb0): при старте Prophecy не открывается (мир берётся из init.dat); рядом «Not enought tribes in %s» — похоже на генерацию/пров
- **ref-ignored · data/mission/text** — 1: misi000e.txt. ссылки есть, но не из Prophecy: запись «mission00_text_e0» в data/locale/english.sdb, но ключа в коде нет ❓
- **ref-tmpl · data/descr/forms** — 1: tribe0.dsc. шаблон «data/descr/forms/tribe%d.dsc» (строка 0x82ff34d, код 0x80610e0): строи племени в бою (конструктор списка боя, номер племени) ❓ (в эталоне открыты tribe1–7, племя 0 — возможно, «ничьё»)
- **ref-tmpl · data/descr/tribe** — 1: tribe0.dsc. шаблон «data/descr/tribe/tribe%d.dsc» (строка 0x82eac88, код 0x8050610): описание племени по номеру племени (sprintf, номер — байт объекта племени) ❓ (в эталоне открыты tribe1–7, племя 0 — возможно, «ничьё»)

Отдельно (решения без человека):
- `data/help/` целиком — «не используется»: справка вызывается из главного меню; если в партии есть вызов справки (не нашли) — пересмотреть ❓.
- `data/rd/rd.txt` открыт в эталоне при старте (подписи демо-ролика меню, cRDFrameCounter) — по правилу oracle «используется», хотя к партии отношения не имеет ❓.
- `data/campaign/realm/provtribe.txt` — шаблон `%s/realm/provtribe.txt` есть, но при старте Prophecy файл не открыт (мир из `init.dat`) → «не используется» ❓.
- `data/descr/tribe/tribe0.dsc`, `data/descr/forms/tribe0.dsc` — по шаблону `tribe%d` «используется», но в эталоне открыты только tribe1–7 ❓.
- `data/8/*.sp0` (юниты старого формата), часть `data/builds/`, `data/bldanims/spn/`, `data/mananim/*_castN.idx` — ссылок нет (правило no-refs); у `*_castN.idx` есть общий `*_cast.idx`, который в коде есть.

## Как запустить

```
cd stages/2-resources/out/loaders && npm run report      # ≈ 10 с, с уровнем 1 по всем файлам
node ../../src/usage/report.ts --no-level1               # быстро, без уровня 1
npx vitest run tests/report.test.ts                      # проверка: у каждого файла есть строка и статус
```
Данные игры — как у загрузчиков (`THEO_GAME_DIR`, `THEO_CHROOT`, `THEO_CD_DIR`). Имена функций этапа 1 — `THEO_CODEMAP_OUT` (необязательно).
