# Этап 51 — аудит мутаций правок `port/src` (куски Р, Т, К, Э)

Критерий 3: на каждую правку поведения — тест, краснеющий при её откате. Аудитор (свежий контекст, без таблиц реализаторов)
придумал **свои** 84 мутации к правкам `git diff 9b85d1d9..875ce0f6 -- port/src` (все 30 файлов: каждая изменённая функция).
Таблицы реализаторов — не повторены: [part-r-frame.md](part-r-frame.md) (M1–M17), [part-t-fog.md](part-t-fog.md),
[part-k-frames.md](part-k-frames.md) (K1–K17), [part-e-emulate.md](part-e-emulate.md) (E1–E10). Кусок Я — вне аудита.

Как: временный worktree на 875ce0f6, мутант — замена строки (скрипт аудитора, вне репозитория), прогон только относящихся
тестов (`npx vitest run … --maxWorkers=2`), откат `git checkout`. Выжившие — разбор: эквивалентен (почему) или дыра →
тест-убийца в `port/tests/verify-51-mut.test.ts` / `verify-51-mut-app.test.ts` (коммит ebdb483b), проверен: красный на
мутанте, зелёный без него (и на 875ce0f6, и на 08a1c1ac); `tsc` чистый.

## Сводка

| кусок | файлы | мутаций | красные сразу | дыры → убиты | эквивалентны |
|---|---|---|---|---|---|
| Р | core/step.ts (hostilesAtEntry), combat/battle.ts, combat/index.ts, missions/index.ts | 10 | 7 | 3 (A2, B4, B5) | 0 |
| Т | core/step.ts (fogFrame, buildingMask), combat/fog.ts, core/fog.ts, economy/index.ts, view/province/screen.ts, magic/spells/*, app/magic-view.ts, app/hover-help.ts, app/session.ts, app/lab-views.ts | 58 | 32 | 18 (A6, C2–C6, D2, D6, D11–D13, V2, V3, F2, J1–J4) | 8 (A4, C7, D1, D3, D4, D14, D15, G12) |
| К | missions/descr/m11.ts, missions/index.ts, sound/index.ts, app/magic-view.ts (стена), view/province/buildings.ts, app/panels/input.ts | 12 | 11 | 1 (L1) | 0 |
| Э | realm/province.ts, combat/tactics-ops.ts | 4 | 3 | 0 | 1 (E4) |
| **всего** | | **84** | **53** | **22** | **9** |

Ожидания тестов-убийц — из кода оригинала и контрактов швов (`core/seams.ts`: «нет — true/false»), эталонных записей для
них нет. Три сцены живого тумана (порядок кадра, край карты, перенос) найдены перебором мутант-против-порта; ожидаемая засветка
в них — то, что даёт порядок событий по коду оригинала (vslot33 → vslot32; дельта FUN_08075140 только при обоих кругах внутри
FUN_080750e0), а не эталон ❓.

## Таблица

| № | файл:строка (875ce0f6) | что изменено | тесты | итог |
|---|---|---|---|---|
| A1 | `core/step.ts:241` | hostilesAtEntry: 0x2b ставит mine вместо foe | r51-frame, b41-missions, late-missions, verify-41m, verify-41m-gate | красный: «провинция 0x2b с нерешённой миссией — «враг» (только вместе со своим)» |
| A2 | `core/step.ts:241` | hostilesAtEntry: === false → ! (нет allDone — враг) | r51-frame, b41-missions, late-missions, verify-41m, verify-41m-gate | выжил → **дыра**, убит: verify-51-mut «при входе: провинция 0x2b … заглушка» |
| A3 | `core/step.ts:245` | step.ts DRAGON_PROVINCE 0x2b → 0x2a | r51-frame, b41-missions, late-missions, verify-41m, verify-41m-gate | красный: «провинция 0x2b с нерешённой миссией — «враг» (только вместе со своим)» |
| A4 | `core/step.ts:315` | provinceTick: fogFrame после миссий | verify-51t-fog, verify-51t-livefog, verify-51t-order, verify-41g-m3, b41-missions, late-missions | выжил → эквивалентен: туман симуляции читают М3 и ягуар через fogNow (после 875ce0f6, кусок Я) — он сам догоняет живой туман до мест людей кадра, если fogFrame ещё не был; до куска Я читатели считали с нуля (countFog), а счётчики клеток от порядка не зависят. Проверено и на 08a1c1ac (verify-51ya-fog, verify-41g-m3 — зелёные) |
| A5 | `core/step.ts:313` | provinceTick: fogFrame до магии (лишний вызов перед магией) | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр» |
| A6 | `core/step.ts:76` | ctx.buildingMask не подключён (маска по флагам карты) | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «шов SimContext.buildingMask» |
| A7 | `core/step.ts:76` | ctx.buildingMask: тип + 1 | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр» |
| B1 | `combat/battle.ts:27` | battle.ts DRAGON_PROVINCE 0x2b → 0x2c | r51-frame, b41-missions, late-missions, verify-41m, verify-41m-gate | красный: «провинция 0x2b: нерешённая миссия — «враг» при своих; решена или не 0x2b — нет» |
| B2 | `combat/battle.ts:89` | battleFrame: allDone === false → !== true (нет шва — враг) | r51-frame, b41-missions, late-missions, combat-dragon, combat-dragon-oracle, dragon-lab, combat-battles-oracle | красный: «кадры вида dragon (sha256 пикселей): появился, летит, атака, взрыв, смерть» |
| B3 | `combat/battle.ts:90` | battleFrame: keepsBattle под && с (foes||dragon) | r51-frame, b41-missions, late-missions, verify-41m, verify-41m-gate | красный: «порт = эталон: сутки, вход, развязка, награды, выход» |
| B4 | `combat/index.ts:17` | combat/index: умолчание keepsBattle true | r51-frame, b41-missions, verify-41m-gate, combat-game, combat-end | выжил → **дыра**, убит: verify-51-mut «модуль боя: шлюз миссий без keepsBattle / allDone» |
| B5 | `combat/index.ts:17` | combat/index: умолчание allDone false | r51-frame, b41-missions, verify-41m-gate, combat-game, combat-end | выжил → **дыра**, убит: verify-51-mut «модуль боя: шлюз миссий без keepsBattle / allDone» |
| B6 | `combat/index.ts:17` | combat/index: keepsBattle и allDone перепутаны | r51-frame, b41-missions, late-missions, verify-41m, verify-41m-gate | красный: «порт = эталон: сутки, вход, развязка, награды, выход» |
| C1 | `combat/fog.ts:13` | fogFrame: лес — тип 2 | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «(2) туман идёт со своими: за ними клетки закрываются, впереди открываются; (9) враги в тум» |
| C2 | `combat/fog.ts:28` | fogFrame: радиус в лесу не меньше 0 | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «в лесу: trunc…, не меньше 1» |
| C3 | `combat/fog.ts:27` | fogFrame: граница x без (y & 1) | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «лес в последней клетке нечётной строки» |
| C4 | `combat/fog.ts:28` | fogFrame: trunc → round | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «в лесу: trunc…» |
| C5 | `combat/fog.ts:33` | fogFrame: круги Nature1 не передаются | verify-51t-fog, verify-51t-livefog, verify-51t-order, verify-51t-lab, magic-nature, verify-41v-magic, province-fog | выжил → **дыра**, убит: verify-51-mut «круги Nature1 провинции ведутся живым туманом» |
| C6 | `combat/fog.ts:35` | fogFrame: порядок людей — списки, не кадр | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «люди — в порядке кадра cManList::Do» |
| C7 | `combat/fog.ts:35` | fogFrame: кадр − 1 (всегда пересчёт) | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → эквивалентен: кадр сдвинут на −1 и в записи (lf.frame), и в сравнении (prev.frame !== frame − 1) — сдвиг согласован; lf.frame больше никто не сравнивает со screen.frames (кэш вида — только на равенство с собой) |
| D1 | `core/fog.ts:172` | fastAt: 0 < x−r → <= | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → эквивалентен (перебором не найдено — 20 000 сцен × 12 шагов): при x − r = 0 все клетки круга остаются x ≥ 0, медленный путь пропустил бы те же клетки, что быстрый |
| D2 | `core/fog.ts:172` | fastAt: x+r+1<W → x+r<W | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «шаг у правого края» |
| D3 | `core/fog.ts:204` | move: дельта, если хоть один круг внутри | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → эквивалентен (перебором не найдено): FUN_080750e0 держит запас 1–2 клетки, круг на шаг от «целиком внутри» ещё в границах FUN_08075620 — разность кругов = снятие и постановка по клеткам; расхождение засветки не воспроизвелось |
| D4 | `core/fog.ts:187` | seeCell: убрать быстрый путь (обход с проверкой границ) | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → эквивалентен: быстрый путь seeCell — оптимизация (те же клетки таблицы в том же порядке, без проверки границ, которая внутри круга всегда истинна) |
| D5 | `core/fog.ts:331` | fogSync: без проверки пропуска кадра | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «пропуск кадра или смена построек — счёт заново» |
| D6 | `core/fog.ts:340` | fogSync: перенос — постановка до снятия | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «перенос (не соседняя клетка)» |
| D7 | `core/fog.ts:342` | fogSync: смена радиуса снимает в старой клетке | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «(2) туман идёт со своими: за ними клетки закрываются, впереди открываются; (9) враги в тум» |
| D8 | `core/fog.ts:346` | fogSync: ушёл с карты (в списке) — круг не снимается | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «ушёл с карты (в постройку) — круг снят; ушёл из списков — тоже» |
| D9 | `core/fog.ts:353` | fogSync: круг Nature1 — не сравнивать n | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «круги Nature1: поставлен, сменился, снят» |
| D10 | `core/fog.ts:354` | fogSync: снятие круга Nature1 −1 вместо −n | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «круги Nature1: поставлен, сменился, снят» |
| D11 | `core/fog.ts:359` | fogSync: ключ не обновляется | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «после шага ключ живого тумана — текущий» |
| D12 | `core/fog.ts:303` | baseKey: без «своей стороны» постройки | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «союз с хозяином чужой постройки» |
| D13 | `core/fog.ts:314` | liveFogNew: круги Nature1 не запоминаются | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «круг Nature1, поставленный с нуля…» |
| D14 | `core/fog.ts:303` | baseKey: без размеров постройки | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → эквивалентен: w, h постройки определены типом (FOOTPRINTS / BUILDING_GFX), тип и маска уже в ключе |
| D15 | `core/fog.ts:302` | baseKey: без игрока | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → эквивалентен: игрок влияет на постановку построек только через «свою сторону» (sameSide в ключе каждой постройки); люди сверяются по глазам в fogSync |
| D16 | `core/fog.ts:349` | fogSync: ушедшие из списков не снимаются | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «ушёл с карты (в постройку) — круг снят; ушёл из списков — тоже» |
| V1 | `view/province/screen.ts:153` | screenVisibility: живой туман без сверки ключа | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «вид берёт живой туман, если ключ совпал; иначе — сумма кругов» |
| V2 | `view/province/screen.ts:153` | screenVisibility: без проверки сетки | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «вид: живой туман ведётся на месте… чужой сетки» |
| V3 | `view/province/screen.ts:154` | screenVisibility: кэш живого — без кадра | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «вид: живой туман ведётся на месте…» |
| V4 | `view/province/screen.ts:159` | screenVisibility: счёт с нуля берёт кэш живого | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «вид берёт живой туман, если ключ совпал; иначе — сумма кругов» |
| G1 | `magic/spells/betray.ts:41` | nodesInit: шаг 0 | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «t-nature4-fog: номер, кадр, пиксель узлов и шаг — каждый кадр» |
| G2 | `magic/spells/betray.ts:53` | nodesFly: trunc → floor по x | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «деление — к нулю (C), а не вниз» |
| G3 | `magic/spells/betray.ts:54` | nodesFly: по y делитель k+1 | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «SelectVictim: узлы в пикселе жреца, кадр 0, шаг 1; фаза 2: к жертве за (цель − узел)/(21 −» |
| G4 | `magic/spells/betray.ts:37` | nodesInit: точка — клетка жреца без сдвига в пиксель | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «SelectVictim: узлы в пикселе жреца, кадр 0, шаг 1; фаза 2: к жертве за (цель − узел)/(21 −» |
| G5 | `magic/spells/nature4.ts:33` | Nature4: разворот шага на кадр позже | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «Nature4 фаза 3: кадр узла +1 до animFrames + 19, затем −1; на 2·animFrames + 19 — −1 (пога» |
| G6 | `magic/spells/nature4.ts:42` | Nature4: nodesStep убран | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «Nature4 фаза 3: кадр узла +1 до animFrames + 19, затем −1; на 2·animFrames + 19 — −1 (пога» |
| G7 | `magic/spells/nature4.ts:16` | Nature4: LAST 19 → 20 | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «Nature4 фаза 3: кадр узла +1 до animFrames + 19, затем −1; на 2·animFrames + 19 — −1 (пога» |
| G8 | `magic/spells/nature4.ts:30` | Nature4: без полёта узлов | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «Nature4/Soul6 фаза 2 (tick): узлы летят к жертве и на кадре 20 — в её пикселе; фаза 3» |
| G9 | `magic/spells/soul6.ts:28` | Soul6: >= → > | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «Soul6 фаза 3: тот же ход кадра (шаг −1 с animFrames + 20), переход на 2·animFrames + 19» |
| G10 | `magic/spells/soul6.ts:29` | Soul6: nodesStep убран | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «Soul6 фаза 3: тот же ход кадра (шаг −1 с animFrames + 20), переход на 2·animFrames + 19» |
| G11 | `magic/spells/soul6.ts:26` | Soul6: без полёта узлов | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «Nature4/Soul6 фаза 2 (tick): узлы летят к жертве и на кадре 20 — в её пикселе; фаза 3» |
| G12 | `magic/spells/nature4.ts:43` | Nature4: узлы не гаснут (кадр не −1) | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | выжил → эквивалентен: кадр узла и так доходит до −1 ровно на 2·animFrames + 19 (вверх до animFrames + 19, затем шаг −1 от animFrames − 1 за animFrames кадров), а шаг 0 после этого держит −1 |
| G13 | `magic/spells/soul6.ts:23` | Soul6: узлы не заводятся | verify-51t-nodes/readers/lab, magic-exact, magic-nature, magic-soul, magic-oracle-nature-soul, verify-41v-magic | красный: «t-soul6-fog: номер, кадр, пиксель узлов и шаг — каждый кадр» |
| H1 | `app/magic-view.ts:81` | casterShown: жрец в постройке рисуется | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | красный: «класс 14: виден (0) — рисуется; в засаде (1), в тумане (2), в постройке — нет» |
| H2 | `app/magic-view.ts:80` | casterShown: нет жреца — не рисовать | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | красный: «жреца нет в провинции — рисуется (как до этапа)» |
| H3 | `app/magic-view.ts:73` | CASTER_SEEN без Sun2 | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | красный: «класс 2: виден (0) — рисуется; в засаде (1), в тумане (2), в постройке — нет» |
| H4 | `app/magic-view.ts:96` | nodeSprites: фаза 2 (полёт) не рисуется | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | красный: «узел видимой жертвы — спрайт soul6 в пикселе узла с кадром узла; жертва в тумане — нет» |
| H5 | `app/magic-view.ts:104` | nodeSprites: умирающая жертва рисуется | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | красный: «мёртвый, умирающий, призрак — нет» |
| H6 | `app/magic-view.ts:105` | nodeSprites: проверки Nature4 и для Soul6 | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | красный: «Nature4: погашенный узел (−1) и жертва в постройке — нет; у Soul6 оба рисуются» |
| H7 | `app/magic-view.ts:106` | nodeSprites: «скрытая» (1) жертва не рисуется | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | красный: «узел видимой жертвы — спрайт soul6 в пикселе узла с кадром узла; жертва в тумане — нет» |
| H8 | `app/magic-view.ts:117` | ufoSprites: стена не рисуется | verify-51k-wall, verify-51k-lab | красный: «спрайт вида: файл, кадр = счётчик, точка объекта, сложение (+0x40); нет объекта — пусто; в» |
| H9 | `app/magic-view.ts:104` | nodeSprites: HP 0 рисуется | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | красный: «мёртвый, умирающий, призрак — нет» |
| K1 | `missions/descr/m11.ts:81` | wallUfoFrame: тайлы на каждом кадре от 10 | verify-51k-wall/lab, b41-missions, verify-41g-m11, verify-41d-wall, sound/lab, sound/scenarios, sound/module | красный: «создан со счётчиком 0 → шаги: 1…31; FUN_08215c30 — в 11-м шаге; 32-й шаг снимает» |
| K2 | `missions/descr/m11.ts:94` | wallUfoCreate: счётчик 1 | verify-51k-wall/lab, b41-missions, verify-41g-m11, verify-41d-wall, sound/lab, sound/scenarios, sound/module | красный: «объект со счётчиком 0 в точке и одно событие такта wallUfoCreated (звук конструктора 0x821» |
| K3 | `missions/descr/m11.ts:94` | wallUfoCreate: x и y перепутаны | verify-51k-wall/lab, b41-missions, verify-41g-m11, verify-41d-wall, sound/lab, sound/scenarios, sound/module | красный: «объект со счётчиком 0 в точке и одно событие такта wallUfoCreated (звук конструктора 0x821» |
| K4 | `missions/descr/m11.ts:131` | Check: объект пересоздаётся после снятия, пока ключ у стены | verify-51k-wall/lab, b41-missions, verify-41g-m11, verify-41d-wall, sound/lab, sound/scenarios, sound/module | красный: «путь носителя к ключу = эталону; объект: кадр создания и счётчик в каждом стоп-кадре = эта» |
| K5 | `sound/index.ts:385` | звук: М12 Start (animated=false) без звука | verify-51k-wall/lab, b41-missions, verify-41g-m11, verify-41d-wall, sound/lab, sound/scenarios, sound/module | красный: «wallUfoCreated — звук; wallDestroyed animated (FUN_08215c30 из vslot2) — нет; animated = f» |
| K6 | `missions/index.ts:53` | provinceLeave: стена не снимается | verify-51k-wall/lab, b41-missions, verify-41g-m11, verify-41d-wall, sound/lab, sound/scenarios, sound/module | красный: «provinceLeave модуля миссий удаляет Province.wallUfo (ufoList освобождается), тайлы остают» |
| K7 | `missions/descr/m11.ts:68` | WALL_UFO_AT x+1 | verify-51k-wall/lab, b41-missions, verify-41g-m11, verify-41d-wall, sound/lab, sound/scenarios, sound/module | красный: «DAT_08662f78 = число кадров data/8/walldestruct.sp0 (cAnimBitmap +0x38) = WALL_UFO_FRAMES;» |
| L1 | `view/province/buildings.ts:135` | ghostFiles: дальний — стадии 0 | verify-51k-ghost/lab, tent-frames, tent-lab, tent-hand, panels-v2-tent | выжил → **дыра**, убит: verify-51-mut «ghostFiles(тип, 2)» |
| L2 | `view/province/buildings.ts:157` | ghostPlace: ближний/дальний перепутаны | verify-51k-ghost/lab, tent-frames, tent-lab, tent-hand, panels-v2-tent | красный: «метки: в руке после отказа, клетка FUN_081dcb50 = порт, призрак 100 % (без курсора)» |
| L3 | `app/panels/input.ts:216` | ghostStage: 2 → 1 | verify-51k-ghost/lab, tent-frames, tent-lab, tent-hand, panels-v2-tent | красный: «метки: в руке, тип, клетка FUN_081dcb50 = порт, камера, вид; картинка призрака 100 % (без » |
| L4 | `view/province/buildings.ts:157` | ghostPlace: стадия без ·2 | verify-51k-ghost/lab, tent-frames, tent-lab, tent-hand, panels-v2-tent | красный: «метки: в руке, тип, клетка FUN_081dcb50 = порт, камера, вид; картинка призрака 100 % (без » |
| E1 | `realm/province.ts:173` | transferTribeFlag: from/to перепутаны в шве | verify-51e-emulate/lab, realm-autobattle, verify-41d-units, verify-41m-realm | красный: «открывается в лаборатории: вход в 25 → Emulate — владелец и живые «племя:каста» = after.ts» |
| E2 | `realm/province.ts:174` | transferTribeFlag: открытая без шва — цепочка закрытой | verify-51e-emulate, verify-51e-lab, realm-autobattle, verify-41d-units, verify-41m-realm, realm-lab, realm-commands | красный: «открытая, шва нет (бой — заглушка): перенос Realm без понижения» |
| E3 | `realm/province.ts:172` | transferTribeFlag: после шва ещё и перенос списка | verify-51e-emulate/lab, realm-autobattle, verify-41d-units, verify-41m-realm | красный: «открытая, шов есть: перенос — модулем боя с тем же флагом (и флаг 0), Realm список не трог» |
| E4 | `combat/tactics-ops.ts:122` | tactics-ops: флаг всегда 1 | verify-51e-emulate/lab, realm-autobattle, verify-41d-units, verify-41m-realm | выжил → эквивалентен: все вызовы transferTribeFlag (realm/autobattle.ts:194, 199, 254) — с CHAIN = true; флаг 0 в шов не приходит (мутант «флаг 0» куска Э — E4 — ловится e-win/e-lose) |
| F1 | `economy/index.ts:18` | economy.buildingMask → null (пустая маска) | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | красный: «t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр» |
| F2 | `economy/index.ts:27` | economy (playerOnly): шов buildingMask не отдан | verify-51t-fog/livefog/order/readers/lab, verify-41g-fog, province-fog, feedback-fog | выжил → **дыра**, убит: verify-51-mut «шов SimContext.buildingMask» |
| I1 | `missions/index.ts:57` | missions.allDone: без проверки Prophecy | r51-frame, b41-missions, late-missions, verify-41m, verify-41m-gate | красный: «модуль миссий: вопросы только в Prophecy (scenarioId 0)» |
| J1 | `app/hover-help.ts:136` | mapHelp: ближний без видимости | verify-51t-hover/readers, hover-help | выжил → **дыра**, убит: verify-51-mut «подсказка карты … только видимый» |
| J2 | `app/session.ts:859` | session.hoverHelp: без sight | verify-51t-hover, verify-51t-readers, hover-help, app-shell | выжил → **дыра**, убит: verify-51-mut-app (подсказка под курсором, AppSession.hoverHelp) |
| J3 | `app/session.ts:1078` | session.screen: ufoSprites без sight | verify-51t-readers, verify-51t-lab, verify-51t-hover, app-shell | выжил → **дыра**, убит: verify-51-mut-app (Stars2 в кадре игры) |
| J4 | `app/lab-views.ts:108` | lab-views: ufoSprites без sight | verify-51t-readers/lab/nodes, magic-stars, magic-sun, tails3-stars3 | выжил → **дыра**, убит: verify-51-mut-app (Stars2 в лаборатории) |

## Замечания о порте

- Нет найденных ошибок порта против оригинала; все дыры — непокрытые ветви, а не неверное поведение.
- Ветви-заглушки (`allDone`/`keepsBattle` без шва, проверка сетки живого тумана в виде) в настоящей сборке не срабатывают:
  тесты держат контракт швов, а не сцену эталона. A2 достижим в лаборатории (`modules=…missions=stub`, провинция 43): мутант
  дал бы вход без рамки и бой с первого кадра без миссий.
- После 875ce0f6 кусок Я добавил `fogNow` (М3, ягуар читают живой туман) — A4 перепроверен на 08a1c1ac: по-прежнему
  эквивалентен (fogNow догоняет живой туман сам).
