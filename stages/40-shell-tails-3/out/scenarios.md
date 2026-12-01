# Этап 40 — сценарии против эталона

Сводка по четырём кускам и сборке. Подробности (звенья, числа по точкам) — в отчётах кусков: `part-a-sound.md`,
`part-b-realm.md`, `part-c-scroll.md`, `part-d-magic.md`. Скрипты эталона — `stages/40-shell-tails-3/src/` (живой сеанс через
блокировку этапа 0; `omem.py` — чтение памяти и ввод), сырьё — `~/workspace/theocracy/work/40-shell-tails-3/`, манифесты —
`out/manifest-part-{b,c,d}.sha256`, `out/manifest-stars3.sha256`. Записи этапов 21 и 30 — их манифесты.

## Сценарии

| № | Сценарий | Эталон (скрипт → запись) | Порт (тест в `port/tests`) | Результат |
|---|---|---|---|---|
| 1 | Журнал звуков партии c0…c7, b32 (L, лагерь, постройка, поход, бой, Sun2, Load, брифинги) | записи этапа 30 | `playthrough/p2-sound` | сервер 0: **179/187** (было 169), сервер 1: **499/623** (было 486). Известные отклонения по пунктам этапа (З-1, З-2, З-4, З-5, З-7, З-8, З-9, З-11) — **пусто**. Остаток — чужие: З-3 (граница кадра записи, c0), З-6 (громкость фона в кадре конца боя, c2), З-10 (интервал сообщений Realm — реальное время, c4/c6), Б-1 (b32 после кадра 1987 и окно итогов) |
| 2 | combat-1 этапа 21 (враги консолью): нажатие кнопки вида при начале боя | запись этапа 21 | `sound/shell-sounds-40` | сервер 0 строка в строку (6/6), pf 95 |
| 3 | build-1 этапа 21: постройка «в руке», отпускание без выбора | запись этапа 21 | `sound/scenarios` | как у эталона (button1 выбора нет) |
| 4 | spell-moon1 / spell-sun1 этапа 21: play фазы 0 и громкость повторных кастов | записи этапа 21 | `sound/shell-sounds-40` | play = эталону (кадр 236), Δ до громкости повторных кастов = эталону. Расхождение: первый каст охраны вставляется в ufoList на кадр позже — шаг охраны боя/магии, не звук (❓, «Входящие» этапа 27) |
| 5 | Полоса Realm по сетке 50 × 37 точек в 5 сценах (c1-map, c1-t0, c0-list, c0-t1, c1-cmd) | `m_realmhelp.py` → `realm-help/*.json` (строка +0x78 полосы) | `tails3-realm-oracle` | **9250 / 9250** точек |
| 6 | Кадры полосы и экрана Realm в 5 сценах | `m_realmhelp.py` → `realm-help/frames/` | `tails3-realm-oracle` | 29 кадров: полоса 100 %, весь кадр (кроме курсора 40 × 40) 100 % |
| 7 | Кадр `work/13-playthrough/play/c1/cmd.png`: подсветка провинции 32 под окном команды, «Attack» | кадр этапа 13 | `tails3-realm-oracle` «c1/cmd.png» | 0 пикс. расхождения (кроме курсора) |
| 8 | Пульс подсветки: запись 33 палитры Realm | память `m_realmhelp.py` | `tails3-realm-help` | (16,16,16) под курсором, цвет владельца под окном — = порту |
| 9 | Stars3: вихрь в фазе 2, два спрайта (stars3b ключом, stars3s сложением) | `m_stars3.py` → `stars3/` (28 кадров, SIGSTOP: кадр и память одного кадра) | `tails3-stars3-oracle` | под stars3b **29 142 / 29 142** пикс. (только stars3b, как до этапа, — 228); где только stars3s — канал эталона ≥ канала спрайта 28 685 / 28 685 |
| 10 | Автоповтор epm: 8 удержаний | `m_epm.py` (e40-explore) | `tails3-repeat` | 8/8 |
| 11 | «−» касты: 8 удержаний с накопителем | `m_drop.py` (e40-explore) | `tails3-repeat` | 8/8 (и накопитель) |
| 12 | Trash: 12 удержаний | `m_box.py` (e40-explore) | `tails3-repeat` | 12/12 |
| 13 | Tharm1: 6 удержаний | `m_box.py` (e40-unitreq) | `tails3-repeat` | 6/6 |
| 14 | Ящик обучения: 14 удержаний (`built/t40-edu-governor` загружен эталоном) | `m_edu.py` (e40-edu) | `tails3-repeat` | 14/14 |
| 15 | Список отрядов cUnitReq: протяжка бегунка, 15 точек | `m_unitreq.py` (e40-unitreq) | `tails3-unitreq` | 15/15 кадров окна, значения = «UNIT CMD NOTIFY» |
| 16 | TeamHandler: бегунки лидеров (13 точек) и «одиноких» (9) | `m_team.py` (e40-team) | `tails3-team` | 22/22 кадров (0 пикс.) и память |
| 17 | Ползунок каст: s6-year после рамки (значение 1), ≤ 3 каст — нет ползунка | `m_s6.py`, `m_sel.py`, `m_gone.py` (e40-s6, e40-gone) | `tails3-men-scroll` | 100 % боковой панели; полоса = эталону |
| 18 | Кадры men этапа 14 (3 набора) на выделении из памяти эталона | `m_replay14.py` (e40-r14-new, e40-r14-s3, e40-s6) | `panels-frames`, `panels-a5-frames` | 100 % (пробы only-comm / only-sword — остаток 3 и 3 пикс., конец полосы HP, было 3 и 15) |
| 19 | Правый щелчок с заклинанием: 5 случаев в дальнем виде + 1 в ближнем | `m_farspell.py` (e40-farspell) | `tails3-far-spell` «сверка» | 6/6 (под курсором тот же человек, команды = эталону); отклик parancs — 6/6 |
| 20 | Громкость su0conc по месту = кадр вставки в ufoList | e40-farspell `sound.log` + память | `sound/shell-sounds-40` | ✅ (A — в кадре создания, B — +3 кадра) |

Итого 20 сценариев (критерий 3: не меньше 8). Расхождения: № 1 — только чужие пункты (перечислены), № 4 — шаг охраны (не звук),
№ 18 — 3 пикс. на пробах (конец полосы HP, не ползунок). У остальных расхождений нет.

Ввод мышью и клавишами на `/play.html` (e2e, без эталона): `tests/e2e/tails3-sound-game`, `tails3-realm-game`,
`tails3-scroll-game` (5 из 5), `tails3-far-spell-game` (3 из 3) — шаги в `how-to-run.md`.

## Правка → коммит → регрессионный тест → откат

Откат — подмена строки правки в файле, прогон теста, возврат файла (скрипты `mut.py` кусков и сборки). Все откаты — красные.
Сверено с `git log main..HEAD -- port/src port/states`: каждая правка поведения есть в таблице.

| Правка | Коммит | Тест | Откат |
|---|---|---|---|
| **Кусок А** | | | |
| горячая клавиша переключателя звучит (`app/sound.ts`) | 8510e004 | `sound/shell-sounds-40` (L, B), p2-sound c0, e2e `tails3-sound-game` | красный |
| лагерь «в руке» — кнопка вида (`viewMessage`) | 8510e004 | shell-sounds-40, p2-sound c0 | красный |
| щелчок по нажатому переключателю — без звука | 8510e004 | shell-sounds-40 | красный |
| свой человек — команды 0xf + 8 (`province-input.ts`) | 8510e004 | p2-sound c3 | красный |
| щелчок по постройке / пустому — 0xf | 8510e004 | p2-sound c0 | красный |
| mouseState 5: отпускание без выделения (`shell.ts`) | 8510e004 | `sound/scenarios` build-1 | красный |
| школа: educateForever = 1 (`sound/buildings.ts`) | e1756c10 | `sound/buildings`, p2-sound c3 | красный |
| вход: третье нажатие при смене вида (`session.ts`) | 9ca7b276 | p2-sound c2 | красный |
| бой в первом кадре входа — 0x2c | 9ca7b276 | p2-sound c2 | красный |
| бой позже — 0x2c в `afterEvents` | 9ca7b276 | shell-sounds-40 (combat-1) | красный |
| сообщение 1 несёт племя (`realm/enter.ts`) | 73fd49ae | `realm-move`, p2-sound c1 | красный |
| кнопки окна брифинга звучат (`session.ts`, `missions/windows.ts`) | 9acc8b50 | shell-sounds-40 (mw-m1-eve) | красный |
| кнопка паузы при открытии брифинга | 9acc8b50 | shell-sounds-40 | красный |
| часы звука под окном миссии | 9acc8b50 | p2-sound c7 | красный |
| фаза без сэмпла петлю не глушит (`sound/index.ts`) | 31a2bc6c | shell-sounds-40 (Sun2), p2-sound c3 | красный |
| выход — стоп заклинаний до фона | 31a2bc6c | shell-sounds-40, p2-sound c3 | красный |
| сценарии звука t40-snd-* в виде «звук» (`app/sound-lab.ts scriptOf`) | 33b8b6cc | `sound/sound-40-lab` | красный (4) — проверено сборкой |
| **Кусок Б** | | | |
| Stars3: второй спрайт stars3s (Add), только фаза 2 (`app/magic-view.ts`) | 1abefc5b | `tails3-stars3`, `tails3-stars3-oracle` (сборка) | красный (без stars3s — 0 / 1063 пикс. в s000; режим alfa вместо Add — тоже красный) |
| подсветка под курсором: FUN_081f9300 (на 2-м кадре) | 2ac43649 | `tails3-realm-help` | красный |
| подсветка застывает под окном | 2ac43649 | tails3-realm-help | красный |
| цвет подсветки — пульс FUN_081f8ff0 (`view/realm/map.ts`) | 2ac43649 | tails3-realm-help, tails3-realm-oracle cmd.png | красный |
| подсветка состоянием 3 в виде | 2ac43649 | tails3-realm-help | красный |
| полоса cRealm рисуется (`RealmView.bar`) | 2ac43649 | tails3-realm-oracle cmd.png | красный |
| строки кнопок окна команды (`unitcmd.ts`) | 2ac43649 | tails3-realm-help | красный |
| дерево подсказок окна торговли (`trade.ts`) | 2ac43649 | tails3-realm-help | красный |
| провинция под точкой — пиксель x − 1 (`realm.ts realmProvinceAt`) | 87199c76 | tails3-realm-oracle c1-map | красный (15 точек) |
| под окном: карта — застывшая строка, кнопки живые | d33f4f86 | tails3-realm-help, tails3-realm-oracle c1-t0 | красный (388 точек) |
| под окном Process полосы стоит | d33f4f86 | tails3-realm-help | красный |
| вид лаборатории `realm-help` (`lab/views.ts`, `app/realm-help-lab.ts`) | c875a3ef | `tails3-realm-lab` | красный — проверено сборкой |
| пометки «число:» (`map.ts`, `unitreq.ts`) | 485d6907, 2283f56c | `balance-constants` | — (комментарии, поведение не меняют) |
| **Кусок В** | | | |
| номера людей отрядов Realm (`states/built/trade.ts nextIndex`) | 7b6bbf1a | `tails3-trade-index` | красный (2) |
| отряды у 25 для t40-units-six (`trade.ts tradeUnitsAt25`) | 16e1775e | `tails3-lab`, `tails3-unitreq` | красный — проверено сборкой |
| ползунок блока значков ⇔ каст > 3 (вид `men.ts`) | e99ce455 | `tails3-men-scroll`, `panels-a5-frames` | красный (7) |
| `menSliderStep`: подключён ⇔ каст > 3 (`men-slider.ts`, `input.ts`, `panel.ts`) | e99ce455 | tails3-men-scroll, `panels-v1` | красный (2) |
| значение при входе 1 (не менялось) | — | tails3-men-scroll, `feedback-38a` | красный (3) при 0 |
| бегунок cUnitReq берётся (`app/panels/realm.ts unitReqSlide`) | 4fc2fcc2 | `tails3-unitreq` | красный |
| бегунок cUnitReq по значению (`unitreq.ts`) | 4fc2fcc2 | tails3-unitreq | красный (2) |
| бегунок TeamHandler берётся (`app/teamhandler.ts`) | 83a82449 | `tails3-team` | красный |
| бегунки окон лидеров и «одиноких» в y (`windows/teamhandler.ts`) | 83a82449 | tails3-team | красный |
| параметры вида teamhandler `ldry=`, `lonelyy=` (`teamhandler-lab.ts`) | 83a82449 | `tails3-lab` | красный — проверено сборкой |
| снимки лабораторий боя (группы ≤ 3 каст — без ползунка) | 42e3caa5 | `combat-lab`, `battle-exact-lab` | снимки обновлены; на базе без e99ce455 — зелёные со старыми |
| **Кусок Г** | | | |
| звук фазы 0 — по `spellCreated` (`sound/index.ts`) | 01350c99 | shell-sounds-40, p2-sound c3 | красный (3) |
| событие `spellCreated` при создании (`magic/cast.ts`) | 01350c99 | shell-sounds-40, p2-sound c3 | красный (3) |
| громкость только у вставленных и не отменённых (`spellVol`) | 01350c99 | shell-sounds-40, p2-sound c3 | красный |
| сценарии звука этапа 21 с `spellCreated` (`states/built/sound.ts`) | 01350c99 | `sound/lab` | красный (2) — проверено сборкой |
| дальний вид колдует (`session.ts ordersOf`) | 3ced006c | `tails3-far-spell` | красный |
| заклинание после обычного приказа | 3ced006c | tails3-far-spell | красный |
| то же в виде `magic` лаборатории (`app/magic-lab.ts`) | 3ced006c | `magic-lab` | красный — проверено сборкой |
| все выделенные колдуют (`magic-orders.ts`) | 3ced006c | tails3-far-spell (два жреца) | красный |
| цель — под курсором (`combat-orders.ts rightClickTarget`) | 3ced006c | tails3-far-spell, сверка e40-farspell | красный (7) |
| предмет (каста 5) — без заклинания | 3ced006c | tails3-far-spell | красный |
| враг по `sameSide` заклинателя | 3ced006c | tails3-far-spell | красный |
| подчинённый с кнопкой ≠ 0 | 3ced006c | tails3-far-spell | красный |
| выбор сброшен (vslot31) | 3ced006c | tails3-far-spell | красный |
| точечное по человеку — в его клетку | 3ced006c | tails3-far-spell, magic-lab | красный (3) |
| вид far-orders: `spell=` (`far-orders-lab.ts`) | 3ced006c | tails3-far-spell | красный (4) |
| М2 у ящика обучения (замер, порт не менялся) | 31ef6d90 | `tails3-repeat` («ящик обучения») | красный |
| **Сборка** | | | |
| (правок поведения в `port/src` нет) — тест кадрами Stars3, тест каталога t40-* | b0887fd2, f03ea9dc | `tails3-stars3-oracle`, `tails3-catalog` | — |
| снимок кадра `pt-gates` (`tests/__snapshots__/playthrough-lab/frames.json`: `613fefbc…` → `ee7e36cb…`) — следствие цвета подсветки 2ac43649 | 2ac43649 | `playthrough-lab` | снимок обновлён; на `main` — зелёный со старым |

Состояния каталога (`states/built/sound-40.ts`, `tails3-realm.ts`, `tails3.ts`, `tails3-magic.ts`) — `tails3-catalog` (15 состояний,
каталог и сессия лаборатории), `lab-catalog` (сохранение ↔ загрузка без потерь) и тесты видов кусков. Правки подмостки
`tests/sound/replay.ts` (9acc8b50) — тестовый код, мутациями не проверялись.

Снимки, изменённые этапом: кадр `pt-gates` вида `play` (этап 13) — 3553 пикс. в прямоугольнике (306…419, 368…429), это
осаждённая провинция на карте Realm (FUN_081d6300 = 2). Было: сложение цвета владельца; стало: красный пульс FUN_081f8ff0
(r, 0, 0) — в пикселях меняются только G и B, R насыщен. Правка 2ac43649 сверена с эталоном (палитра Realm в памяти,
кадр cmd.png — `part-b-realm.md`). Кадр лаборатории (`stateLabFrame`) не передаёт часы — `pulseUs` = 0 (r = 130), sha от
реального времени не зависит (два прогона подряд — один sha). Остальные состояния `pt-*` не изменились.
