# Этап 51 — аудит мутаций правок `port/src` (куски Р, Т, К, Э)

Критерий 3: на каждую правку поведения — тест, краснеющий при её откате. Аудитор (свежий контекст, без таблиц реализаторов)
придумал **свои** 84 мутации (аудит 1; аудит 2 — ещё 40, раздел ниже) к правкам `git diff 9b85d1d9..875ce0f6 -- port/src` (все 30 файлов: каждая изменённая функция).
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
| Я и доводка (аудит 2) | core/fog.ts, combat/{jaguar,fog,move,battle,frame,tactics-ops}.ts, realm/autobattle.ts, missions/descr/m03.ts | 40 | 17 | 18 | 5 |
| Заход 2: проводка (раздел ниже) | app/*, view/*, registry.ts, sound, economy/index, combat/{index,frame,tactics-ops,fog,battle,jaguar}, core/{step,fog}, missions, realm | 56 | 46 | 6 (W18, W19, W35, W49, W54, W55) | 4 (W17, W27, W29, W56) |
| **всего** | | **180** | **116** | **46** | **18** |

Дыры валидатора №1 V1, V2, V16 (`validation.md`) закрыты тестами захода 2 — раздел «Заход 2» в конце.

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

## Аудит 2: кусок Я и доводка

Правки `git diff 875ce0f6..21a8eb03 -- port/src` (кусок Я: `core/fog.ts fogNow`, `combat/fog.ts fogInput / frameOrder`,
`combat/jaguar.ts jaguarUnseen`, `combat/move.ts tryStep → setInForest`, `missions/descr/m03.ts m3Unseen`; доводка Emulate:
`core/seams.ts endFlag`, `combat/battle.ts battleLeaveEarly / battleEndFlag / statWindow`, `combat/frame.ts`, `combat/tactics-ops.ts`,
`realm/autobattle.ts endFlag`). `dragonFoe` / правило 0x2b после 875ce0f6 не менялись; `core/placemen.ts`,
`view/panels/province/hostiles.ts` — только комментарии. Аудитор — свежий контекст; таблицы реализаторов (Y1–Y15
[part-ya-jaguars.md](part-ya-jaguars.md), M1–M8 [part-fix-e2e.md](part-fix-e2e.md)) не повторены.

Как: временный worktree на 21a8eb03, мутант — замена строки (скрипт аудитора, вне репозитория), прогон относящихся тестов
в **один** воркер (`verify-51ya-*`, `verify-41v-jaguar`, `verify-41g-m3`, `verify-41m`, `verify-51t-fog/livefog/readers`,
`verify-51-mut`, `verify-41g-fog`, `province-fog`, `combat-move/formulas/fight` — для тумана и шага; `verify-51e-*`,
`combat-capture`, `realm-autobattle`, `r51-frame`, `verify-51-mut`, `combat-fight`, `verify-41m` — для доводки), откат
`git checkout`. Убийцы выживших — `port/tests/verify-51-mut2.test.ts`: зелёный без мутанта, красный на каждом своём (проверено
поимённо); `tsc` чистый. Номера — Q (чтобы не путать с аудитом 1).

| № | файл:строка (21a8eb03) | что изменено | тесты | итог |
|---|---|---|---|---|
| Q1 | `core/fog.ts:378` | fogNow: «сверен в этом кадре» `===` → `>=` (туман с кадром больше текущего — как есть) | туман, шаг | выжил → **дыра**: живой туман прошлого посещения (кадры с входа заново, `fogLive` не сбрасывается) читался бы как есть; убит: mut2 «fogNow: туман «из будущего»…» |
| Q2 | `core/fog.ts:379` | fogNow: догонка `=== frame − 1` → `<=` | туман, шаг | выжил → **эквивалентен**: `fogSync` сам проверяет `prev.frame !== frame − 1` и тогда считает с нуля (`liveFogNew` с тем же порядком) — итог тот же |
| Q3 | `core/fog.ts:379` | fogNow: догонка без порядка кадра (`allMen`) | туман, шаг | выжил → **дыра**: убит mut2 «fogNow(прошлый кадр, порядок кадра) = fogSync в порядке кадра; в порядке списков — иначе» (сцена трёх Store1 аудита 1, кадр 4: клетка 497 — 0 против 1) |
| Q4 | `core/fog.ts:381` | fogNow: счёт с нуля без порядка кадра | туман, шаг | выжил → **эквивалентен**: при счёте с нуля только +1 (`place`, `see(…, 1)`, круги Nature1 n > 0) — засветка кольца включается один раз при первом касании и не гаснет, итог от порядка не зависит (порядок важен только при −1 — догонке) |
| Q5 | `core/fog.ts:379` | fogNow: прошлый кадр — как есть, без догонки | туман, шаг | красный: verify-51ya-fog «t-fogwalk: fogNow посреди кадра догоняет…» |
| Q6 | `combat/jaguar.ts:44` | jaguarUnseen: без проверки `kind === 'province'` | туман, шаг | красный: verify-41m «M39: … Man_Die» |
| Q7 | `combat/jaguar.ts:44` | jaguarUnseen: кадр − 1 | туман, шаг | красный: verify-51ya-fog «сверен в этом же кадре — он; …» |
| Q8 | `combat/jaguar.ts:45` | jaguarUnseen: сетка W ↔ H | туман, шаг | красный: verify-51ya-fog «живой туман прошлого кадра видит клетку ягуара…» |
| Q9 | `combat/jaguar.ts:45` | jaguarUnseen: флаги карты → типы клеток людей (`c.g.type`) | туман, шаг | красный: verify-51ya-fog «маска следа — шов экономики…» |
| Q10 | `combat/jaguar.ts:45` | jaguarUnseen: без `frameOrder(p)` | туман, шаг | выжил → **дыра**: убит mut2 «jaguarUnseen: дикий ягуар в клетке, которую порядок списков засветил бы, — не видит» |
| Q11 | `combat/jaguar.ts:47` | jaguarUnseen: `=== SIGHT_NONE` → `!== SIGHT_SEEN` (засада = «не видит») | туман, шаг | выжил → **дыра**: убит mut2 «клетка видна, ягуар в засаде … код 1: жив» |
| Q12 | `combat/jaguar.ts:45` | jaguarUnseen: игрок fogInput — 1 вместо `env.playerTribe` | туман, шаг | красный: verify-51ya-fog «живой туман прошлого кадра видит клетку ягуара…» |
| Q13 | `combat/fog.ts:34` | fogInput: без кругов Nature1 | туман, шаг | красный: verify-41m «M46: … круг Nature1 … Man_Die нет» |
| Q14 | `combat/fog.ts:29` | fogInput: лес — без `+ (c.y & 1)` | туман, шаг | красный: verify-51-mut «лес в последней клетке нечётной строки…» |
| Q15 | `combat/fog.ts:30` | fogInput: радиус в лесу не меньше 0 | туман, шаг | красный: verify-51-mut «в лесу: trunc(обзор·40/100), не меньше 1…» |
| Q16 | `combat/fog.ts:34` | fogInput: `FOG_BUILDING_VISION + 1` | туман, шаг | выжил → **дыра** (в тестах этапа свои постройки в живом тумане не светили): убит mut2 «fogFrame без людей = countFog с FOG_BUILDING_VISION» |
| Q17 | `combat/fog.ts:27` | fogInput: без `CAP_VISION` | туман, шаг | красный: verify-51-mut «в лесу: trunc…; вне леса — обзор» |
| Q18 | `combat/move.ts:209` | tryStep: `setInForest` и при `move = false` (проба шага) | туман, шаг | выжил → **дыра**: убит mut2 «лес впереди, проба: … в лесу 0, hideTime 0» |
| Q19 | `combat/move.ts:212` | tryStep: `=== CELL_FOREST` → `>=` (болото 6, пустыня 7) | туман, шаг | выжил → **дыра**: убит mut2 «Step: «в лесу» — только клетка == 3» |
| Q20 | `combat/move.ts:209` | tryStep: лес по клетке, которую человек покидает (до `moveInGrid`) | туман, шаг | красный: verify-51ya-jaguars ya-m2 |
| Q21 | `combat/battle.ts:137` | battleLeaveEarly: племя 9 не пропускается | доводка | выжил → **дыра**: убит mut2 «племя 9 (предметы на карте) — не враг; племя 10 — враг» |
| Q22 | `combat/battle.ts:140` | battleLeaveEarly: `statWindow(…, foes, mine)` | доводка | выжил → **дыра**: убит mut2 «враг погиб, счётчик боя не дошёл: игрок жив, врагов нет» |
| Q23 | `combat/battle.ts:141` | battleLeaveEarly: без `statFrames := 50` | доводка | выжил (тест этапа звал его при счётчике 50) → в игре **эквивалентен** (выход в том же кадре, вход заново сбрасывает `pc.battle`), но FUN_081d85d0 ставит 50 — закреплено: mut2 «счётчик боя уже шёл (20) — снова 50» |
| Q24 | `combat/battle.ts:141` | battleLeaveEarly: без `ending := 1` | доводка | красный: combat-capture «бой идёт: пересчёт владельца…, ending, счётчик 50, флаг выхода» |
| Q25 | `combat/battle.ts:134` | battleLeaveEarly: без `recountOwner` | доводка | красный: то же (повтор M8 реализатора — замена вышла удалением) |
| Q26 | `combat/battle.ts:137` | battleLeaveEarly: `anyAlive(list)` → `list` (мёртвые считаются) | доводка | выжил → **дыра**: убит mut2 «враг погиб…» |
| Q27 | `combat/battle.ts:136` | battleLeaveEarly: без племени 10 | доводка | выжил → **дыра**: убит mut2 «племя 9 … — не враг; племя 10 — враг» |
| Q28 | `combat/battle.ts:141` | battleLeaveEarly: без `endFlag := 1` | доводка | красный: combat-capture «бой идёт: …флаг выхода» |
| Q29 | `combat/battle.ts:146` | battleEndFlag: нет состояния боя — флаг не ставить | доводка | выжил → в игре **эквивалентен** (к кнопкам окна выхода кадр боя уже был — состояние есть), но +0x40aad — поле cProvince, есть всегда — закреплено: mut2 «battleEndFlag до первого кадра…» |
| Q30 | `combat/frame.ts:449` | frame: `leaveProvince` до `battleLeaveEarly` | доводка | выжил → **дыра**: уход (vslot2: AIMenToArmy и пр.) раньше окна итогов меняет «живые стороны» и счёт «после»; у FUN_080bb590 FUN_081d85d0 (0x80bbf4e) — до vslot +0x10; убит mut2 «окно итогов считается ДО ухода из провинции» |
| Q31 | `combat/frame.ts:448` | frame: `battleLeaveEarly` и для не открытой провинции | доводка | выжил → **эквивалентен**: `combatFrame` зовёт только `core/step.ts` для открытой провинции (`sc.province`) — условие всегда истинно |
| Q32 | `combat/tactics-ops.ts:124` | шов endFlag: ещё и `battleLeaveEarly` сразу (в Realm) | доводка | красный: verify-51e-emulate «e-lose, Emulate: команда — провинция ещё открыта; следующий кадр…» |
| Q33 | `realm/autobattle.ts:256` | emulatedEscape: флаг только при отряде | доводка | выжил → **дыра**: убит mut2 «Escape: живых людей игрока нет (отряда нет) — флаг всё равно» |
| Q34 | `realm/autobattle.ts:256` | emulatedEscape: флаг только при сильнейшем враге | доводка | выжил → **дыра**: убит mut2 «Escape: врагов-бойцов нет … — флаг всё равно» |
| Q35 | `realm/autobattle.ts:208` | emulatedBattle: флаг только в ветке «отряд в город» | доводка | красный: verify-51e-emulate «e-lose, Emulate…» (mut2 «особая клетка / нет карты» — тоже) |
| Q36 | `realm/autobattle.ts:210` | emulatedBattle: флаг только если кто-то выжил | доводка | выжил → **дыра**: убит mut2 «Emulate: бойцов нет ни у кого — флаг всё равно» |
| Q37 | `missions/descr/m03.ts:39` | m3Unseen: кадр и при открытой другой провинции | туман, шаг | выжил → **эквивалентен**: `bodyOf` (missions/body.ts) — `null`, если провинция миссии не открыта, и m3Unseen возвращает «невидим» раньше тумана; ветка `Number.NaN` недостижима |
| Q38 | `missions/descr/m03.ts:39` | m3Unseen: не открыта — кадр 0 вместо NaN | туман, шаг | выжил → **эквивалентен**: то же |
| Q39 | `missions/descr/m03.ts:41` | m3Unseen: без кругов Nature1 | туман, шаг | красный: verify-41m «M66: враг … в круге Nature1 — видим» |
| Q40 | `combat/battle.ts:134` | battleLeaveEarly: `recountOwner` после окна итогов (порядок) | доводка | выжил → **дыра**: убит mut2 «людей игрока нет: победа считается по владельцу ПОСЛЕ пересчёта» |

Итог аудита 2: 40 мутаций, 17 красные сразу, 18 выживших — дыры, закрыты (`verify-51-mut2.test.ts`, 18 тестов; из них Q23 и Q29 —
эквивалентны в игре, закреплены контрактом оригинала), 5 эквивалентны (Q2, Q4, Q31, Q37, Q38).

### Замечания о порте (аудит 2)

- 📖 Порядок в FUN_080bb590 (`_other/080b0000-080bffff.c`, после цикла кадров): `MissionList_OnLeaveProvince` (0x80bbedd) и
  `MissionList_FinishDecided` (0x80bbef3) — **до** FUN_081ecab0 / FUN_081d85d0 (0x80bbeff / 0x80bbf4e), затем vslot +0x10.
  Порт (`combat/frame.ts`) зовёт `battleLeaveEarly` до `leaveProvince`, а `missions.provinceLeave` — внутри него: окно итогов
  считается **до** ухода миссий. Расходится, только если FinishDecided меняет людей / владельца открытой провинции в кадре
  выхода по флагу; тестом не закреплено (поведение оригинала тут — по коду, не эталон) ❓.
- ❓ Выход по флагу у порта — внутри кадра боя (`combat.provinceFrame`), до `magic.provinceFrame` / `missions.provinceFrame`
  того же такта (`core/step.ts:311–313`); у оригинала флаг смотрится после всего `cProvince::Do`. Не правка этапа 51 (так с
  этапа 26), отмечено для полноты.
- ❓ `Province.fogLive` после выхода не сбрасывается, кадры при входе считаются с 0: если последний кадр прошлого посещения
  совпадёт с кадром нового (0/1), `fogSync` / `fogNow` догонят старый туман вместо счёта с нуля. Догонка по номерам людей
  сама выправляет круги, а постройки / сетка меняют `base` — практического расхождения не найдено.
- Ветка `Number.NaN` в `m3Unseen` недостижима (Q37, Q38): мёртвый код, безвреден.

## Замечания о порте

- Нет найденных ошибок порта против оригинала; все дыры — непокрытые ветви, а не неверное поведение.
- Ветви-заглушки (`allDone`/`keepsBattle` без шва, проверка сетки живого тумана в виде) в настоящей сборке не срабатывают:
  тесты держат контракт швов, а не сцену эталона. A2 достижим в лаборатории (`modules=…missions=stub`, провинция 43): мутант
  дал бы вход без рамки и бой с первого кадра без миссий.
- После 875ce0f6 кусок Я добавил `fogNow` (М3, ягуар читают живой туман) — A4 перепроверен на 08a1c1ac: по-прежнему
  эквивалентен (fogNow догоняет живой туман сам).

## Заход 2: дыры валидатора №1 и проход по проводке

Временный worktree на `f76e1248` (`51-mut3`, удалён), мутант — замена строки скриптом вне репозитория, прогон относящихся тестов
(`npx vitest run … --maxWorkers=2 --bail=1`), откат. Убийцы — `port/tests/verify-51-mut3.test.ts` (туман, швы) и
`port/tests/verify-51-mut3-app.test.ts` (сеанс игры, лаборатория); каждый проверен: красный на своём мутанте, зелёный без него;
`tsc` чистый, `boundaries` и `balance-constants` зелёные.

### Дыры валидатора

| № | файл:строка | мутант | тест-убийца | на мутанте |
|---|---|---|---|---|
| V1 | `app/session.ts:1033` | `ghostFiles(pl)` (стадия 0) вместо `ghostFiles(pl, ghostStage(pl))` | mut3-app «V1: сеанс игры — постройка, которой нет в провинции, взята кнопкой стройки…»: новая партия, `b`, кнопки Goldsmith1, Blacksmith, Store2 (в провинции 25 их нет; файлы стадии 2 до кнопки не загружены) → в руке, курсор в окне карты: файлы стадии 2 загружены, `ghost.stage` = 2, кадр с призраком ≠ кадру без него (> 1000 пикселей) | красный (только V1) |
| V2 | `app/tent-lab.ts:36` | `ghostFiles(type)` (стадия 0) | mut3-app «V2: лаборатория tent-hand…»: `tentLabRun` по тем же трём типам — призрак > 1000 пикселей | красный (только V2) |
| V16 | `core/fog.ts:339` | `ops.neighbor(ca, cb)` → `true` (перенос — дельтой) | mut3 «V16: шаг глаза не в соседнюю клетку карты…» (3 теста): чужие Store1 у (3,9) и (3,11), R = 2, клетки (5,11) → (3,11) → (5,11): засветка 11, 11, **00** (дельта — 11); то же до 6 кадров; R = 3, Store1 у (17,9), (19,11), (18,12) → (17,10) → (15,12): 11, 11, **00** (дельта — 10). Ожидание — порядок событий FUN_08075270 (не сосед — FUN_080759b0 −1, затем +1) 📖, сцены — перебор мутант-против-порта (200 000 путей одного глаза) | красный |

### Проход по проводке (W)

`git diff 9b85d1d9..HEAD -- port/src`: места вызова (аргумент потерян / старый / вызов убран / шов не подключён / умолчание) и
условия (всегда true / false / другая ветка). Таблицы аудитов 1, 2, валидатора и `part-*.md` не повторены.

| № | файл:строка (f76e1248) | что изменено | итог (тест) |
|---|---|---|---|
| W1 | `app/session.ts:1033` | `provinceFiles`: файлы стадии 2 и для лагеря | красный: tent-frames «метки: в руке после отказа…» |
| W2 | `app/session.ts:1060` | `ghostOf`: стадия не передана (0) | красный: verify-51k-ghost |
| W3 | `app/session.ts:1060` | `ghostOf`: стадия 2 и у лагеря | красный: tent-frames |
| W4 | `app/tent-lab.ts:44` | `tentLabRun`: стадия призрака не передана | красный: mut3-app V2 |
| W5 | `app/tent-lab.ts:36` | `tentLabRun`: файлы стадии 2 и у лагеря | красный: tent-lab «кадр вида = кадр эталона…» |
| W6 | `app/panels/input.ts:216` | `ghostStage`: лагерь — тоже 2 | красный: tent-lab |
| W7 | `app/panels/input.ts:216` | `ghostStage`: ветки перепутаны | красный: tent-lab |
| W8 | `view/province/buildings.ts:133` | `ghostFiles`: умолчание стадии 2 | красный: tent-hand «файлы — стадия 0…» |
| W9 | `view/province/buildings.ts:157` | `ghostPlace`: нет `stage` — 2 | красный: tent-hand |
| W10 | `app/combat-view.ts:80` | `combatFiles`: walldestruct.sp0 не грузится | красный: verify-51k-wall (и mut3 «combatFiles … с walldestruct.sp0») |
| W11 | `app/wall-view.ts:17` | `wallSprites`: вывод key вместо сложения | красный: verify-51k-wall |
| W12 | `app/wall-view.ts:17` | `wallSprites`: x и y перепутаны | красный: verify-51k-wall |
| W13 | `app/magic-view.ts:123` | `ufoSprites`: видимость жреца — у всех классов | красный: verify-51t-readers «прочие классы (Stars1)…» |
| W14 | `app/magic-view.ts:124` | `ufoSprites`: Soul6 — обычный спрайт, не узлы | красный: verify-51t-readers |
| W15 | `app/magic-view.ts:96` | `nodeSprites`: узлы во всех фазах | красный: verify-51t-readers «только фазы 2–3» |
| W16 | `app/magic-view.ts:104` | `nodeSprites`: призрак (doing 10) рисуется | красный: verify-51t-readers |
| W17 | `app/magic-view.ts:102` | `nodeSprites`: без `i < nx.length` | выжил → **эквивалентен**: `victims` непуст только из `nodesInit` (nature4.ts:27, soul6.ts:23 — сразу после `selectVictims`), который ставит `nx`, `ny`, `nf` той же длины (`victims.map`); других писателей `data.victims` / `data.nx` нет; до этого `victims = []` — цикл пуст |
| W18 | `app/lab-views.ts:108` | `provinceLabScreen`: снаряды/заклинания не заполняются | выжил → **дыра** (убийца J4 сравнивал с нулём), убит: mut3-app «лаборатория (provinceLabScreen): … Stars2 видимого жреца рисуется» |
| W19 | `app/session.ts:848` | `charinfoFrame`: человек под курсором без видимости | выжил → **дыра**, убит: mut3-app «портрет (cVOManPanel::vslot2, charinfo): … враг в тумане — не он; свой видимый — он» (built/land-gates-32) |
| W20 | `app/hover-help.ts:136` | `mapHelp`: в ближнем виде человек не ищется | красный: hover-help «карта: Circle of Birth…» |
| W21 | `combat/frame.ts:69` | `moveCtx`: `buildingMask` не передан | красный: verify-51ya-fog «маска следа — шов экономики…» (и mut3 «ягуар: moveCtx передаёт шов…») |
| W22 | `combat/frame.ts:449` | выход по флагу без `battleLeaveEarly` | красный: verify-51e-emulate |
| W23 | `combat/index.ts:18` | шов `fogFrame` не подключён | красный: verify-51ya-fog «t-fogwalk: fogNow…» |
| W24 | `combat/tactics-ops.ts:124` | шов `endFlag` не подключён | красный: verify-51e-emulate |
| W25 | `combat/tactics-ops.ts:123` | шов `transferTribeMen` не подключён | красный: verify-51e-lab «вход в 25 → Emulate…» |
| W26 | `combat/fog.ts:44` | `fogFrame`: маска шва не передана (по флагам) | красный: verify-51-mut2 «своя постройка светит…» (и mut3 «fogFrame ведёт живой туман маской экономики») |
| W27 | `combat/fog.ts:40` | `fogFrame`: без проверки «открыта эта провинция» | выжил → **эквивалентен**: единственный вызов — `core/step.ts:315` `fogFrame(s, sc.province, …)`, где `sc = s.screen` открытой провинции — условие всегда ложно |
| W28 | `combat/jaguar.ts:45` | `jaguarUnseen`: маска по флагам, не `c.buildingMask` | красный: verify-51ya-fog «маска следа…» |
| W29 | `combat/battle.ts:133` | `battleLeaveEarly`: и при `ending` | выжил → **эквивалентен**: `ending := 1` ставят только конец боя в `battleFrame` (там же `situation := 0` — мутант выходит на `!situation`) и сам `battleLeaveEarly`, за которым в том же кадре `leaveProvince` (frame.ts:449–450), а вход заново сбрасывает состояние боя; состояния `ending ∧ situation` к вызову не бывает |
| W30 | `combat/battle.ts:133` | `battleLeaveEarly`: и без боя | красный: combat-capture «… боя нет (своя провинция)…» |
| W31 | `combat/battle.ts:90` | `battleFrame`: без `keepsBattle` | красный: b41-missions b-m7, late-missions m11 |
| W32 | `combat/battle.ts:90` | `battleFrame`: без дракона 0x2b | красный: r51-frame «провинция 0x2b: нерешённая миссия…» |
| W33 | `registry.ts:19` | реестр: `keepsBattle` не подключён | красный: late-missions m11, r51-frame |
| W34 | `registry.ts:19` | реестр: `allDone` не подключён | красный: r51-frame «реестр: бой спрашивает миссии» |
| W35 | `economy/index.ts:29` | экономика `withPeople`: шов `buildingMask` не отдан | выжил → **дыра**, убит: mut3 «экономика с людьми ИИ (withPeople) тоже отдаёт шов маски» |
| W36 | `core/step.ts:169` | вход: `hostilesAtEntry` без модуля миссий | красный: r51-frame b-m8 |
| W37 | `core/step.ts:315` | `fogFrame` не зовётся | красный: verify-51-mut «шов SimContext.buildingMask…», verify-51t-fog |
| W38 | `core/step.ts:242` | `hostilesAtEntry`: без `keepsBattle` | красный: r51-frame «MissionList_AnyKeepsBattle — ИЛИ» |
| W39 | `sound/index.ts:384` | `wallUfoCreated` без звука | красный: verify-51k-wall «звук 0x1c…» |
| W40 | `sound/index.ts:385` | звук и при тайлах анимации | красный: verify-51k-wall «звук 0x1c…» |
| W41 | `missions/index.ts:56` | `keepsBattle` без проверки Prophecy | красный: r51-frame «вопросы только в Prophecy» |
| W42 | `missions/descr/m11.ts:82` | `wallUfoFrame`: `< 32` вместо `< 31` (живёт кадр лишний) | красный: verify-51k-wall «жизнь объекта: кадры 0…31» |
| W43 | `missions/descr/m11.ts:95` | `wallUfoCreate`: событие не шлётся | красный: verify-51k-wall |
| W44 | `missions/descr/m03.ts:40` | `m3Unseen`: маска по флагам, не шов | красный: verify-51ya-fog «Finish М3: маска следа…» (и mut3 «М3 Finish: m3Unseen считает маской шва») |
| W45 | `realm/province.ts:172` | шов боя и для закрытой провинции | красный: verify-51e-emulate «закрытая: шов не спрашивается» |
| W46 | `realm/autobattle.ts:256` | `emulatedEscape`: флаг не ставится | красный: verify-51-mut2 «+0x40aad := 1 в конце автобоя…» |
| W47 | `core/fog.ts:338` | `fogSync`: шаг по строке карты (тот же x) не ведётся | красный: verify-51-mut «порядок кадра» |
| W48 | `core/fog.ts:342` | `fogSync`: смена радиуса не ведётся | красный: verify-51t-fog (t-fogwalk) |
| W49 | `core/fog.ts:353` | круг Nature1: без сравнения `y` | выжил → **дыра** (круг на том же месте списка с тем же x, другой y — оставался на старом месте), убит: mut3 «Nature1 (60,60) → (60,90): счётчики = сумме кругов нового места» |
| W50 | `core/fog.ts:377` | `fogNow`: без сверки `base` | красный: verify-51ya-fog «сверен в этом же кадре…» (и mut3 «постройка сменила хозяина после сверки кадра — fogNow = liveFogNew») |
| W51 | `core/fog.ts:312` | `liveFogNew`: глаза людей не запоминаются | красный: verify-51-mut «радиус глаза…» |
| W52 | `core/fog.ts:331` | `fogSync`: смена построек — без счёта заново | красный: verify-51-mut «союз с хозяином чужой постройки…» |
| W53 | `core/fog.ts:214` | `neighbor`: инверсия | красный: verify-51t-fog |
| W54 | `core/fog.ts:340` | перенос: постановка новым радиусом | выжил → **дыра** (прыжок со сменой обзора: круг нового радиуса ставился дважды), убит: mut3 «перенос со сменой радиуса… счётчики = кругу нового места новым радиусом» (Man_UpdateVision после шага — снятие прежним, постановка новым) |
| W55 | `view/province/screen.ts:154` | кэш живого — без `c.live === lf` | выжил → **дыра** (новый объект живого тумана с тем же кадром и ключом — вход заново — брался из кэша старого), убит: mut3 «вид (screenVisibility): … новый объект с тем же кадром и ключом — заново» |
| W56 | `view/province/screen.ts:156` | живой туман не кэшируется | выжил → **эквивалентен**: кэш — память чистой функции (`liveVisibility(lf, grid)` детерминирована по `lf` и сетке); без записи остаётся прежняя запись, а её путь «не живой» отдаёт `computeVisibility` тех же ключа, контекста и карты, что и пересчёт |

Итог захода 2: 56 мутаций, 46 красные сразу, 6 выживших — дыры, закрыты (W18, W19, W35, W49, W54, W55), 4 эквивалентны (W17,
W27, W29, W56). Дыры валидатора V1, V2, V16 закрыты.

### Замечания о порте (заход 2)

- Ошибок порта против оригинала не найдено: все дыры — непроверенные места вызова и ветки.
- W49, W54, W55 в игре редки (круг Nature1, сдвинувшийся по одной строке на том же месте списка; прыжок с одновременной
  сменой обзора; повторный вход с тем же номером кадра), но поведение порта в них — по коду оригинала; тесты закрепляют его.
- Сцены V16 и W54 — без эталона (перебор мутант-против-порта); ожидание — порядок событий по коду оригинала 📖 ❓ (как сцены
  «перенос» аудита 1).
