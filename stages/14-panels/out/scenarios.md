# Этап 14 — сценарии против эталона: кадры панелей и окон

Критерии 3 и 10: каждая панель против кадра эталона не меньше чем для 2 состояний; статичные области — 100 % или разница
объяснена числом. Сценарий = набор кадров эталона (живой оригинал, скрипт съёмки, блокировка этапа 0) + тот же старт и те же
действия на порте + сравнение кадра в каждой точке «shot». Все тесты — в `npm run check` (по записям, без живого эталона);
нет кадров в `work/14-panels/` — тесты кадров пропускаются (`it.runIf`). Пометки: ✅ эталон / 📖 код / ❓ предположение.
Маска — то, что панель порта не рисует или что зависит не от панели; у каждой маски — причина (здесь и в
[assumptions.md](assumptions.md)). Остаток — число несовпавших пикселей вне масок; тест требует ровно записанное число.

## Сводка (прогоны 2026-11-12…13; все тесты зелёные)
**32 набора кадров эталона**: 26 каталогов `work/14-panels/frames/` (335 PNG под манифестами; сверяются 25 наборов,
`trade-s4-console` — проба без сверки) и 6 наборов `province-<s>` этапа 6 (кадр `build`). Вне масок 100 % у всех кадров,
кроме четырёх объяснённых остатков: стройка 155 / 158 пикс., пробы группы 3 / 15 пикс.

| Панель | Наборы кадров | Состояний | Результат | Маски и причина | Тест |
|---|---|---|---|---|---|
| Сетка построек 3×7 | `province-<s>` этапа 6 (`build`) | 6 | 100 % | — | `panels-build.test.ts` |
| Сетка, страница пирамид | `panels-new`, `panels-s3-built`, `panels-s6-year` (`build-pyr`) | 3 | 100 % | — | `panels-frames.test.ts` |
| Боковая пустая | те же (`side`) | 3 | 100 % | — | `panels-frames.test.ts` |
| Один человек | те же (`man`, `side-after`) | 3 | 100 % | — | `panels-frames.test.ts` |
| Дворец (шапка, счётчики, cVOBldPalace, MIB) | те же (`bld`) | 3 | 100 % вне масок | «дни до выпуска» — число правил School_DaysLeft (этап 7) | `panels-frames.test.ts` |
| Группа людей | те же (`men`); `a5-new`, `a5-s6-year` (`grp3`, `grp-sq`, `grp5`, `drv-grp`) | 3 + 2 | 100 % | — | `panels-frames.test.ts`, `panels-a5-frames.test.ts` |
| Пробы группы (портрет касты снимает касту) | `a5-s6-year` (`men-0`, `only-*`) | 1 | `only-comm` **3**, `only-sword` **15** пикс., остальные 0 | — ; остаток — конец полосы HP: знаменатель полосы ❓ (§3) | `panels-a5-frames.test.ts` |
| Доп. панели одного: строй, жрец, погонщик (одиночная лама cVOLamaPanel2 — без кадра, 📖), предметы | `a5-new`, `a5-s6-year` | 2 | 100 % | — | `panels-a5-frames.test.ts` |
| Province Info и его окна | `panels-*` (`info`, `info-button`) | 3 | 100 % вне масок | поля чисел правил этапа 7 (`infoValueRects`: Births per year, Monthly, полоса еды); бегущая строка полосы и курсор (не панель) | `panels-frames.test.ts` |
| Окно работ наместника, кнопка наместника | `a5-new`, `a5-s6-year` (`gov-info`, `gov-on`) | 2 | 100 % вне масок | те же поля чисел правил | `panels-a5-frames.test.ts` |
| Подпанели классов постройки (10 классов) | `bld-a4-s6`, `bld-a4-s3`, `bld-s1-orders`, `bld-s2-days` | по 2 на класс | 100 % вне масок, кроме стройки | поля чисел правил (`bldValueRects`); стройка — остаток **155 / 158**: рабы внутри (у эталона 4, у порта 8 по сохранению — люди выходят в первую секунду, правила этапов 7–8) | `panels-bld-frames.test.ts` (§2) |
| Окно подтверждения сноса | `bld-a4-s6`, `bld-a4-s3` (`dem-922`, `dem-922-no`) | 2 | 100 % окна | фон — кадр эталона | `panels-bld-frames.test.ts` |
| Game Settings | `realm-s3-built`, `realm-s6-year`, `hotkeys-s2-days`, `settings-s3-built` | 3 | 100 %; `.gamesettings` = эталону байт в байт | нижняя полоса (подсказки строки состояния — вид этапа 6) | `realm-panels-frames.test.ts` |
| Storage Limit + курсор режима | те же | 3 | 100 % | нижняя полоса; подсветка провинции под курсором 69×42 (её не рисует вид Realm этапа 6) | `realm-panels-frames.test.ts` |
| Info (режим) | те же | 3 | 100 % | то же | `realm-panels-frames.test.ts` |
| Diplomacy, SureBox, JewelBox, ответ | `dip-s3-built` (нейтралитет), `dipwar-s3-built` (война) | 2 | 100 % | поле суммы JewelBox 44×20 на `dip-jewel-3` — разгон за время удержания ❓ (§4) | `realm-panels-frames.test.ts` |
| Transportation Panel (Tharm0) | `dipwar-s3-built`, `trade-s5-days` | 2 | 100 % окна | — | `realm-trade.test.ts` |
| cVOExit (выход Realm) | `realm-s3-built`, `realm-s6-year`, `hotkeys-s2-days` | 3 | 100 % | нижняя полоса | `realm-panels-frames.test.ts` |
| cVOProvExit + cConfirmVO | `provexit-new`, `provexit-s3-built`, `provexit-btn-new` | 2 (+ кнопка) | 100 % окон | фон — кадр эталона (провинция живая) | `windows-exit.test.ts` |
| cConfirmVO меню | `menu-exit` | 1 (меню одно) | 100 % весь экран | — | `windows-exit.test.ts` |
| cVOEditRow | `editrow-s3-built`, `editrow-s6-year` | 2 × 24 кадра | 100 % весь экран | яркость курсора — из кадра (значение проверяется: ряд 0…155) | `windows-editrow.test.ts` |
| Рамка выделения | `drag-new`, `drag-s3-built` | 2 | 100 % (множество пикселей SELECTBOX) | — | `windows-cursors.test.ts` |
| Указатель move | `drag-new`, `drag-s3-built` | 2 | 100 % | — | `windows-cursors.test.ts` |
| Указатели no, attack, lens | `cursors-new` | **1** | 100 % | — ; второго состояния нет (спрайт и точка привязки от состояния не зависят 📖) | `windows-cursors.test.ts` |
| Виды лаборатории = кадр эталона | `realm-settings`/`-storage`/`-diplomacy`, `win-exit-realm`, `win-exit-menu`, `win-editrow` | 2 / 1 | 100 % окна | — | `realm-panels-lab.test.ts`, `windows-lab.test.ts` |

**Не сверено с эталоном** (кадров нет; раскладка только по коду 📖 — [assumptions.md](assumptions.md)): Tharm1/Tharm2
торговли (нужен свой отряд с ламами), подпанель пирамиды, особые постройки Scroll/Monsta/Tent/Oracle/Ring/Vampire, указатели
spellcast и patrol, кадры с верховным жрецом, одиночной ламой (cVOLamaPanel2), ненулевым грузом ламы, нажатым строем ≠ 0,
Diplomacy при союзе/договоре, окно выхода из провинции с серой Emulate. На одном состоянии (не на двух): указатели
no/attack/lens (`cursors-new`) и окно выхода главного меню (меню одно).

## Как пересоздать
Живой эталон — только под блокировкой этапа 0 (скрипты берут её сами), по одному прогону. Точки щелчков считает порт.
```sh
# провинция (наборы panels-*, a5-*) → out/manifest-frames-province.sha256
cd port && THEO_WRITE_TARGETS=1 npx vitest run tests/panels-targets.test.ts && cd ..
python3 -I stages/14-panels/src/frames_province.py shoot        # [набор…]; list — перечень
python3 -I stages/14-panels/src/frames_province.py manifest
# подпанели построек (bld-*, сохранения a4) → out/manifest-frames-buildings.sha256
python3 -I stages/14-panels/src/frames_buildings.py create a4-s3   # сохранение с постройками (консоль эталона)
cd port && THEO_WRITE_TARGETS=1 npx vitest run tests/panels-bld-targets.test.ts && cd ..
python3 -I stages/14-panels/src/frames_buildings.py shoot
python3 -I stages/14-panels/src/frames_buildings.py manifest
# Realm и окна (realm-*, hotkeys-*, settings-*, dip*, trade-*, provexit-*, menu-exit, editrow-*, drag-*, cursors-new)
python3 -I stages/14-panels/src/frames_realm.py shoot           # [набор…]; list — перечень → out/manifest-frames-realm.sha256
# таблицы из кода оригинала → port/src/view/panels/province/tables.gen.ts
python3 -I stages/14-panels/src/panel_tables.py
```
Манифесты и `work/` сверяет `port/tests/panels-manifests.test.ts` (sha256 каждого файла; всё, что читают тесты, — под
манифестом; у каждого кадра — `shot` в `run.json` набора). `run.json` (сценарий съёмки, по нему прогон порта) и `state.txt` не
под sha256: в них каталог прогона и время; их строки выписывает скрипт из git.

## 1. Провинция: боковая, сетка, люди, Province Info (куски А, А2, А3)
| Набор | Состояние | Как | Кадры |
|---|---|---|---|
| `province-<s>` этапа 6 | новая партия, s1-orders, s2-days, s3-built, s4-console, s6-year | кнопка build (371, 13) после входа | `build` (сетка 3×7) |
| `panels-new` | новая партия (init.dat) | Ok заставки → провинция 25 (ближний вид) | `enter`, `side` (пробел), `bld` (щелчок по храму), `men` (рамка), `man` (щелчок по одиночке), `build` (b), `build-pyr` (Pyramids), `side-after` (b), `info` (i), `info-closed` (OK), `info-button` (кнопка 5.raw) |
| `panels-s3-built` | oracle/s3-built@X | Load → Realm → правый клик → «ближний» по храму (точка — targets.json) | те же + `near` |
| `panels-s6-year` | oracle/s6-year@X | то же | те же |

Кадры — `~/workspace/theocracy/work/14-panels/frames/<набор>/` (не в git), sha256 — `out/manifest-frames-province.sha256`.
Точки щелчков (своя постройка, одиночка, рамка группы, точка «ближнего» вида) считает порт:
`tests/panels-targets.test.ts` (проверяет, что щелчок порта по точке выделяет ровно то, что ждёт сценарий) →
`work/14-panels/targets.json` (тоже под манифестом).

### Результат (прогон 2026-11-12, куски А2, А3)
Сравнивается область панели: боковая — (640, 30, 160×546) вместе с украшением d2; Province Info — весь экран, кроме курсора
и бегущей строки. Маска — то, что панель порта не рисует, с причиной ([assumptions.md](assumptions.md)).

| Панель | Кадры × состояний | Совпало | Маски | Остаток | Объяснение |
|---|---|---|---|---|---|
| сетка 3×7 (`build` этапа 6) | 1 × 6 | 100 % | — | 0 | — |
| сетка, страница пирамид (`build-pyr`) | 1 × 3 | 100 % | — | 0 | — |
| боковая пустая (`side`) | 1 × 3 | 100 % | — | 0 | — |
| **один человек** cVOSelectedMan (`man`, `side-after`) | 2 × 3 | 100 % | — | 0 | — |
| **выделенная постройка** — дворец: шапка, счётчики, cVOBldPalace + cVOBldMIB (`bld`) | 1 × 3 | 100 % вне маски | дни до выпуска (0x12, 0x128) — число правил School_DaysLeft (этап 7; у эталона «----») | 0 | — |
| группа (`men`): kker2, блок значков cVOManBar, GROUP/UNGROUP, подписи, полосы, команды | 1 × 3 | 100 % | — | 0 / 0 / 0 | выделение — по кастам и числам с кадра (рамка в живом эталоне недетерминирована: люди ходят); s6-year (было 3876): за краем блока (видно 3 значка) ещё Spy и Spearman_Hero — два лидера, GROUP нет; мечники — 778/781/1621 (длина полосы HP 138) — куском А5 по пробам a5-s6-year |
| Province Info (`info`, `info-button`): всё окно, вкл. здоровье, рождаемость, таблицу работ, обучение, еду, склады | 2 × 3 | 100 % вне масок | поля чисел правил этапа 7 (`infoValueRects`): Births per year, Monthly строк 0…6, полоса еды (по 1 полю на видимую строку); бегущая строка полосы, курсор | 0 | — |

Находки по ходу сверки (А2):
- mote.raw (0, 0x85) панели одного виден только ниже cVOManInfo (0x89) — соседний прямоугольник поверх закрывает его;
- числа cVOGadgetNumber/cVONumberWindow — справа налево по цифрам (5 цифр по 7 пикс.), третий столбец списка Info —
  `(столбец · ширина) / 3`, а не `столбец · (ширина / 3)` (прежнее место числа и полоса прокрутки были подобраны по кадру);
- бегунок прокрутки — во всю дорожку, пока список помещается (FUN_082cf1b0: границы·0x87 / (ряды·0x26 + 10));
- у дворца видимы только счётчики раба и мест (мастер/перевозчик скрыты: ресурс 7), места — `PALACE_ROOM_FOR_PEOPLE` selap (80).

Находки куска А3:
- фон области списка Province Info — плитки hatter.raw с шагом **высота − 1** (cVOScrollArea::vslot1: local_30 += высота − 1),
  а не высота: из-за этого были «лишние» 6 строк; у cGD::FrameAlpha линия, дошедшая до края отсечения, на 1 пикс. короче —
  углы колец дорожки (отсечение — прямоугольник объекта);
- статистика Province Info: Capacity = места − рабы (+0xf0 = assignedMen[0x19]) − мастера; Slaves/Workers — одиночки по
  постройке работы; Stored — запас провинции ядра ✅; Monthly — правило (маска);
- cTextBox подписей окон — слово за словом, пробел = высота 'A' / 3 (paintTextBox Realm): прямой putText давал сдвиг 4 пикс.;
- полоса здоровья: синий у средней строки в псевдокоде потерян (два байта d0 0f) — по кадру 8…15;
- блок значков группы: очередь в (−прокрутка·0x2c, 0x29) (FUN_080cd200), ползунок виден и при 3 кастах (код помечает его
  к снятию — на кадре он есть), бегунок gomboc прижат к границам ползунка (y = высота eps − высота gomboc);
- полоса еды у эталона начинается на 1 пикс. левее x + 2 из cVOFoodLine::Paint (cGD::Frame не разобран) ❓.

Находки куска А: рамка okeret.raw с отсечением; страница пирамид — 10 рамок в 2 столбца; фон области списка — hatter.raw
со сдвигом −5; cTextBox — текст на 1 пикс. правее; **кнопка 5.raw — Province Info, map.raw — выход в Realm**.

## 2. Подпанели классов постройки (куски А4, А6)

Кадры — `src/frames_buildings.py` (наборы, точки щелчков — порт: `tests/lib/bld-sets.ts`, `tests/panels-bld-targets.test.ts`
→ `work/14-panels/targets-bld.json`), манифест — `manifest-frames-buildings.sha256` (кадры, созданные сохранения, точки).
Сохранения с постройками нужных классов сделаны консолью эталона: `allcheat` + `building <имя>` + щелчок с Shift (готовая,
cBuilding::vslot10): `a4-s6` (из s6-year; живой сеанс s14a4-explore, шаги — events.log рядом) и `a4-s3` (из s3-built,
`frames_buildings.py create a4-s3`) — work/14-panels/a4/saves. Съёмка: Load → провинция (дальний вид) → по постройке:
[подходы: постройка у края окна дальнего вида — «ближний» по точке к ней и снова «дальний», А6] → «дальний» → «ближний» →
щелчок zoom → щелчок по постройке. Время (календарь) в провинции стоит — порт рисует из того же файла (люди при этом живут —
см. стройку). В наборах a4 после последней постройки — снос: кадры `dem-922` (окно cConfirmVO) и `dem-922-no` (после Escape).
Сверка — `tests/panels-bld-frames.test.ts`: боковая панель (640, 30, 160×546); маски — поля чисел правил (`bldValueRects`:
места `bld.*`, `info.birthsPerYear`) и неразобранные поля `todo:` (остались только у пирамиды — [assumptions.md](assumptions.md)).

| Класс | Набор / кадр (постройка) | Состояний | Остаток | Маски и почему |
|---|---|---|---|---|
| cVOBldSchool (обучение) | a4-s6/bld-714 School3 (радио 5), a4-s3/bld-714 School1, a4-s6,s3/bld-818 Barracka1 (радио 3), bld-475 Barrack1 | 4 типа × 2 | 0 | дни до выпуска (School_DaysLeft, этап 7) |
| cVOBldConstr | bld-s1-orders/bld-629, bld-s2-days/bld-629 — стройка лесопилки | 2 | **155 / 158** | Finish in (Building_FinishInDays, этап 7). Остаток — рабы внутри: у эталона 4 (счётчик, перевозчики, MIB «4(8)»), у порта 8 (в сохранении список +0x94 и menInside = 8). Число MIB — снимок +0x94 при выделении (FUN_080e16f0 из vslot6); прогон `s14a6-constr-time`: выделение через ~1, 16 и 46 с после входа — всегда 4 ✅ → четверо выходят из постройки в первую секунду кадров провинции (люди живут и при стоящем календаре — правила этапов 7–8); гипотеза «кадр снят поздно» отвергнута |
| cVOBldProducer | bld-462/471 Hut, bld-461 Boathouse, bld-463 Farm1, bld-476 Quarry, bld-480 Ranch (a4-s6, a4-s3) | 6 типов × 2 | 0 | Monthly Production, In province stores (этап 7) |
| cVOBldProcessor | bld-879 Goldsmith1 (a4-s6, a4-s3) | 2 | 0 | выработка, рецепт ×3, картинка рецепта (JewelRecipe, этап 7) |
| cVOBldStore | bld-466 Mstore, bld-468 Store1 (a4-s6, a4-s3) | 2 типа × 2 | 0 | выработка по 6 ресурсам (Province_RatePerPeriod, этап 7) |
| cVOBldHosp | bld-889 Hosp1 (a4-s6), Hosp2 (a4-s3) | 2 | 0 | рождения (этап 7); полосы здоровья — из состояния (А6) |
| cVOBldWeap | bld-919 Blacksmith (a4-s6, a4-s3) | 2 | 0 | нет (А6: полоса здоровья и воины по кастам — из состояния, весь прямоугольник) |
| cVOBldHWeap | bld-921 Armourer (a4-s6, a4-s3) | 2 | 0 | дни (этап 7); числа рабов/дерева/«работает» и картинка рецепта — из состояния (А6) |
| cVOBldAnimal | bld-922 Lamal (a4-s6), Jaguarlair (a4-s3) | 2 | 0 | дни (этап 7); число лам — под MIB (А6) |
| окно сноса cConfirmVO | dem-922, dem-922-no (a4-s6, a4-s3) | 2 | 0 | — (прямоугольник окна; фон — кадр эталона) |
| cVOBldSuper | bld-920 Mhut1 (a4-s6), Mhut2 (a4-s3) | 2 | 0 | — |
| cVOBldPalace | `bld` наборов panels-* (кусок А2) | 3 | 0 | дни до выпуска |

Промахи А4 (Boathouse, Farm1, Store1 — точка zoom у края окна дальнего вида) пересняты в А6 с подходами (`zoomTo` в
`tests/lib/bld-sets.ts`); у лодочной (у верхнего края карты) ближний вид эталона после подхода другой, чем у порта — точка
щелчка снята с кадра (`CLICK_FIX`, ❓ прижатие камеры к краю карты, вид этапа 6). `MISSED` пуст. Не сняты: Pyramid, Scroll, Monsta, Tent (Men),
Oracle/Ring/Vampire — консолью эталона на открытом месте провинции 25 не поставились (красная подсветка: «только на
травяной равнине»), подпанели Scroll/Monsta/Men не сделаны.

Находки по кадрам (А4): картинка шапки у стройки — своя по типу (bossu-c1 — только у улучшенного дворца, vtable+0x70), поверх
cTextBox «Under Construction» (small_1pix, палитра 8); у стройки счётчик мест виден (исключения FUN_080c2ea0 — только у
готовой); процент шахты — остаток месторождения (cMineBuilding::vslot21); значок счётчика выше 0xf сдвинут делением к нулю;
полосы cVOBldConstrLine — все три AMask; значок обучаемой касты в шапке (vtable+0xd8); «/Year» госпиталя и подписи склада/
производства — PutText с центром, кроме «/Year» (от края); cTextBox «In province stores» — по центру; у казармы радио-кнопка
обучаемой касты на кадре не нажата (А6: FUN_080f9120 в ветке типа 0x1e жмёт кнопку из списка радио School3 +0x3d54,
а не своего +0x3dd4 — ошибка оригинала 📖✅); полосы cVOGadgetValueLine: каналы цвета·интенсивность отсекаются (не
округляются) ✅ Weap; MIB рабов «%d(%d)» у Armourer (vslot18 берёт дерево); портрет логова —
cVOManPic (фон data/icon/bg/<племя>.raw).

## 3. Доп. панели людей, окно работ наместника, s6-year/men (кусок А5)
Наборы `a5-new` (новая партия) и `a5-s6-year` (oracle/s6-year@X) — `frames_province.py`: консоль разработчика (`man <каста> 0 n`
у курсора, `mitem <тип>`), щелчки/рамки по созданным людям; в конце — Province Info с наместником и сохранение
(`work/14-panels/frames/<набор>/save.tsg`, под манифестом) — состояние порта для сверки. Выделение порта — по признакам
(каста, отряд, полные HP/ST); живой сеанс разведки — `work/0-oracle/runs/s14a5-new-1` (не под манифестом).
Тест — `port/tests/panels-a5-frames.test.ts`, область — боковая панель; Province Info — весь экран вне полей чисел правил.

| Панель / кадр | a5-new | a5-s6-year | Что видно |
|---|---|---|---|
| группа `grp3` (Comm1 + 2 лучника + 2 мечника) | 0 | 0 | GROUP (SelectedMen_CanFormSquad); ползунка нет (снят историей, см. ниже) |
| `lead-sq` — после GROUP выделен один ведущий | 0 | 0 | панель строя FUN_080de8d0 (fker, j/b, 1…4gomb), UNGROUP одного (0xd, 0xad) |
| `grp-sq` — рамка вокруг отряда + 2 новые касты | 0 | 0 | рамка выделяет только ведущего (члены отряда — нет) ✅; UNGROUP (лидер с подчинёнными) |
| `grp5` — пять каст | 0 | 0 | ползунок eps + бегунок gomboc у левого края, ширина бегунка = gomboc (+0xff = 0), стрелок epsj/epsb нет (не в дереве) |
| `priest` — жрец (Moon / Star) | 0 | 0 | vker + 4 кнопки сферы, нажата 0 (spellNo по умолчанию) |
| `drv-grp` — погонщик + 2 ламы | 0 | 0 | 2 касты + **пустой значок** (хвост очереди FUN_080cb910: фон, «−», 0) |
| `driver` — погонщик с ламами | 0 | 0 | cVOLamaDriverPanel: 6 чисел груза (Σ подчинённых), UNGROUP |
| `items` — Comm1 с предметами | 0 (2 предмета) | 0 (1) | mibor + картинка предмета (без флага — Alfa), строй |
| `gov-info` / `gov-on` — Province Info с наместником | 0 / 0 | 0 / 0 | кнопка наместника (отпущена / нажата), окно работ cVOJobWindow: ползунки включённых работ, бегунок по keepSum |
| пробы `men-0`, `only-archer`, `only-comm`, `only-sword` (рамка men + щелчок по портрету касты) | — | 0 / 0 / **3** / **15** | портрет снимает касту (труба 0x10); после снятия Comm1 появляется GROUP (лидер — герой) |

Остатки проб `only-comm` 3, `only-sword` 15 — конец полосы HP: эталон 137 / 139 пикс., порт 138 / 144; `men-0` (тот же набор,
что men) и `only-archer` — точно. Ни один набор целых HP при знаменателе Σ +0x70 (FUN_081c4190 → FUN_08093c50) не даёт
четыре длины сразу; времени между кадрами нет влияния (men-1, men-2 через 4 и 8 с — та же длина) ❓.

Находки А5:
- **s6-year/men без GROUP** — в выделении 5 каст, видно 3: Spy и Spearman_Hero за краем блока; два лидера (Comm1 и герой) —
  SelectedMen_CanFormSquad = 0, FUN_081c4bb0 = 0 ✅. Порт рисовал GROUP, потому что знал только видимые касты.
- **Портрет касты снимает касту** (обычный щелчок, cVOManBar::Notify 0x80cc880 → труба 0x10 (каста, 0)); «оставить касту» —
  другой параметр сообщения (не обычный щелчок); «−» — снять одного (0x10 (каста, 1)). Было наоборот.
- **Рамка вокруг отряда выделяет только ведущего** ✅ (grp-sq).
- **Ползунок блока значков при ≤ 3 кастах**: виден в кадрах men наборов panels-* (сразу после входа), не виден в кадрах А5 и
  живого сеанса (после консоли или Province Info) — снимается историей интерфейса (`PanelUi.menSliderGone`), см. assumptions.md.
- Province Info: значки, люди и числа списков отсекаются областью (четвёртый ряд виден частично) — у порта рисовались целиком.
- Новый жрец — нажата кнопка 0 (spellNo не сохраняется); предмет без флага рисуется Alfa ✅.

## 4. Панели Realm (кусок Б)
Кадры — набор `work/14-panels/frames/<набор>/`, манифест `manifest-frames-realm.sha256`. Проверка — `realm-panels-frames`, `realm-panels-lab`, `realm-trade`.

**Как сверяем.** Сценарий съёмки набора (`run.json`: клики, клавиши, «shot») прогоняется на `AppSession` порта с того же старта
(Load сохранения каталога `oracle/<s>@X` из слота 0, `.gamesettings` набора) — и кадр порта в каждой точке «shot» сравнивается
с кадром эталона (`tests/lib/realm-replay.ts`). Область — экран без нижней полосы (y < 576): подсказки строки состояния
не реализованы видом этапа 6. Каждая маска объяснена; всё остальное — 100 % пикселей.

| Набор (состояние) | Кадры | Результат |
|---|---|---|
| realm-s3-built (oracle/s3-built) | realm, settings, settings-hover-ok, settings-closed, diplomacy, info-mode, info-closed, info-foreign, info-foreign-then-own-hover, storage-mode, storage, storage-closed | 100 %; info-mode, info-foreign-then-own-hover, storage-mode — маска 69×42 «подсветка провинции под курсором» |
| realm-s6-year (oracle/s6-year) | то же | то же |
| hotkeys-s2-days (oracle/s2-days) | realm, key-o, key-d, key-i, key-p, key-p-storage | 100 %; key-p — та же маска |
| settings-s3-built (oracle/s3-built) | settings, settings-changed, settings-reopen | 100 %; `.gamesettings` порта после тех же кликов = файл эталона байт в байт |
| dip-s3-built (oracle/s3-built) | realm, dip, dip-sel, dip-sure, dip-sure-no, dip-jewel, dip-jewel-3, dip-jewel-cancel, dip-unsel, dip-closed | 100 %; dip-jewel-3 — маска поля суммы 44×20 (эталон: 81 за три клика — разгон за время удержания, cViewedSlider::Process на каждое событие ввода) |
| dipwar-s3-built (save02.tsg — война с Axocopan) | dip-answer, dip-war, dip-peace, dip-war-reopen — вид на сохранении эталона | 100 % (второе состояние Diplomacy: «Wary», Request Peace, JewelBox мира, ответ cDipTextBox с переносом строк) |

`info-limit` — окно Storage поверх Province Info: 100 % окна (маска — 1 прозрачный пиксель pricea.raw, под ним Info куска А).

Не сверяются (не этот кусок или от времени): Province Info (`info`, `info-after-limit`, `key-i-info` —
построитель куска А, его сверка — `tests/panels-frames.test.ts`), список Save (`key-f5`) — этап 6; окно выхода (`quit`, `quit-closed`, `key-escape`, `realm-end`) сверяется здесь же
с куска В — 100 % (§5); `run-*`,
`after-*` — время шло по настоящим секундам (это проверка запирания, ниже).

**Время после окон** (тест «время после окон»): `dip-s3-built` — за 2 с хода дата меняется (49 пикс.), после закрытия
Diplomacy за 3 с — нет (0), кнопка Pause — как на паузе ✅. `dipwar-s3-built/after-info-0/3` — то же после Province Info ✅.

**Лаборатория** (`tests/realm-panels-lab.test.ts`): кадр видов `realm-settings`, `realm-storage`, `realm-diplomacy` на
oracle/s3-built и s6-year — окно 100 % против кадров эталона.

### Торговля
`dipwar-s3-built`: консолью Realm `tribe 5` игрок — Teotitlan (отряд на карте (240, 112) — его), два левых клика по отряду
→ **Transportation Panel** (режим Tharm0 — лам нет): кадры `unit-click2`, `unit-click3` — окно 656×509 в (72, 46) **100 %**
без масок (`tests/realm-trade.test.ts`, состояние — save02.tsg того же прогона, отряд 0). Tharm1/Tharm2 (ламы, торговля с провинцией) — кадров нет (нужен отряд с ламами; рецепт —
`src/notes/realm-trade.md`).

**Второе состояние (кусок В):** набор `trade-s5-days` — oracle/s5-days@X (дата 1419/14/18, отряд сдвинут: поля (243, 87),
поле 8 = 75 вместо 78, провинция-адресат «Halls of Souls»); Load → консоль `tribe 5` → два клика по отряду (243, 110) — кадр
`unit-click2`: окно **100 %** (`tests/realm-trade.test.ts`, состояние — X.tsg каталога: Realm после Load на паузе).
Отряд с ламами (Tharm1/2) — не снят: в сохранениях каталога лам нет, рецепт (лагерь, ламы консолью, отправка) дороже часа —
предложение в «Предложенные этапы».

## 5. Окна (кусок В)
Кадры — манифест `manifest-frames-realm.sha256`. Проверка — `windows-exit`, `windows-editrow`, `windows-cursors`, `windows-lab`, `realm-panels-frames`, `realm-trade`, `saveload-view`.

| Окно | Набор (состояние) | Как сверяется | Результат |
|---|---|---|---|
| cVOExit | realm-s3-built, realm-s6-year, hotkeys-s2-days | сценарий на AppSession кадр в кадр (`realm-panels-frames`): quit, quit-closed, key-escape, realm-end | 100 % (экран без нижней полосы) |
| cConfirmVO меню | menu-exit | AppSession: Exit → курсор (760, 560) — весь экран | 100 % |
| cVOProvExit + cConfirmVO | provexit-new (новая партия), provexit-s3-built (s3-built), provexit-btn-new (кнопка map.raw) | провинция живая (Д-39): фон — кадр эталона, поверх — окна порта (+ курсор у provexit-hover); сверка прямоугольников окон | 8 кадров — 100 %; provexit-cancelled — окна нет ✅ |
| cVOEditRow | editrow-s3-built, editrow-s6-year | сценарий на AppSession (Home, End, ←, BackSpace ×14, набор «Panels 14», вставка «x», 16 кадров мигания) — весь экран | 24 × 2 кадра — 100 %; яркость курсора — из кадра (в ряду 0…155, разная на кадрах ✅) |
| окно имени (этап 6) | realm-s0-start/save-name | `saveload-view` | 100 %, кроме ленты слота 2 под окном (застывший фокус, ❓) |
| рамка выделения | drag-new, drag-s3-built | сценарий на AppSession: пиксели цвета SELECTBOX в окне карты — то же множество (drag-a 584, drag-b 1144, drag-small 64, drag-back 684, far-drag 704; released — 0) | 100 % |
| указатель move | drag-new, drag-s3-built | непрозрачные пиксели указателя (вид и кадр анимации нажатия) на всех кадрах набора | 100 % |
| указатели no, attack, lens | cursors-new (новая партия: мечник выбран, 100 копейщиков племени 1 консолью, дальний вид → w1) | непрозрачные пиксели спрайта в точке мыши; cur-no — весь путь на AppSession (порт сам выбрал no) | 100 %; spellcast не воспроизвёлся (cur-spell — move) |
| Transportation Panel | trade-s5-days (oracle/s5-days) | окно 656×509 | 100 % (второе состояние; первое — dipwar-s3-built) |

**Лаборатория** (`windows-lab`): win-exit-realm на s3-built и s6-year — окно = кадр quit; win-exit-menu = menu-exit целиком;
win-editrow на s0-start = окно имени кадра save-name этапа 6; все 5 видов × все состояния каталога — кадр в node.
