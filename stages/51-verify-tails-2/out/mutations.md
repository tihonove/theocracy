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

## Заход 2б: N11 и проход по туману

Временный worktree `51-mut4` на `399420ac` (удалён), мутант — замена строки скриптом вне репозитория. Прогон 1 — 20 файлов тумана
и шага (`verify-51t-{fog,livefog,order,readers,lab,nodes,hover}`, `verify-41g-{fog,m3}`, `province-fog`, `feedback-fog`,
`verify-51-mut{,2,3,3-app,4}`, `verify-51ya-{fog,jaguars}`, `verify-41m`, `verify-41v-jaguar`; `--maxWorkers=2 --bail=1`);
выжившие — прогон 2 против новых тестов `port/tests/verify-51-mut4.test.ts`. Каждый убийца: красный на мутанте, зелёный без него.
Ожидания — по коду оригинала 📖 (`work/4-balance/readable/theocracy.real`), не эталон; сцены у края найдены перебором
мутант-против-порта (копии модуля с мутантом рядом с чистой).

### N11 (прерванный валидатор) — дыра, закрыта

`fogSync`: `prev.frame !== frame − 1` → `prev.frame < frame − 1` выживал. Оригинал заводит карту тумана при входе 📖:
cProvince::vslot1 0x81c81d0 → FUN_08077ad0 (`cProvince.c:18878`, `5508–5606`: все 15 байт каждой клетки cMap := 0, в т. ч.
счётчик глаз), затем Place построек FUN_081b3850 → FUN_081b6100 (`cBuilding.c:653`, `2501`: +0x11 := 0, +0x15 := 0) и Appear
людей — счёт с нуля. Порт: вход ставит `screen.frames = 0`, `Province.fogLive` прошлого посещения остаётся, его кадр больше —
`fogSync` считает заново (так и было; поведение верное). Тесты (mut4, `describe N11`): юнит — путь V16 (засветка 00), затем
`fogSync` с кадром 1 и 2 (меньше прежнего 3) и с тем же кадром 3 — `lit` = 11 и счётчики = `countFog`; через игру
(`stepInPlace`, поле `lib/move.ts`, чужие Store1 у (3,9), (3,11)): мечник с обзором 2 идёт (5,33) → (12,30) командой `manMove`
(живая засветка 00, с нуля 11), `leaveProvince`, `enterProvince` — первый кадр нового посещения (кадр 1): `fogLive.lit` = 11,
счётчики = счёту с нуля. На N11 красные все три.

### N10 и мутанты аудита 1 D1, D3 — **не эквивалентны**, убиты

N10 (`move`: быстрый путь при `fastAt(b)` без `fastAt(a)`) валидатор признал «эквивалентным на практике ❓», аудит 1 — D1
(`0 ≤ x − r`) и D3 (дельта, если хоть один круг внутри) — эквивалентными по перебору. Это неверно: снятие и постановка
(FUN_08075620 −1, затем +1) проводят общие клетки двух кругов через 0, и счётчик +0x11 чужой постройки, засвеченной кольцом
соседа, теряется (FUN_081b6310 на время обхода ставит +0x16 := 0); разность кругов (FUN_08075140) общих клеток не трогает.
Разница видна на следующем шаге. Перебор аудитов ходил по случайным местам и не попадал в сцену: нужны две чужие постройки
вплотную в общей части кругов, и шаг через границу FUN_080750e0. Сцены (найдены перебором у края, затем сдвинуты к каждому краю):
- Boathouse (7) у (3,8) и Quarry (3) у (1,8), R = 2, клетки (2,12) → (3,12) → (2,12): порт 11, 11, **01** (+0x11 [2,9], [2,7],
  [0,9]); N10 и D3 — 11, 11, 11 (+0x11 [4,4] на втором кадре).
- «щуп» границы: Armourer (6) у (x0, y0 − 5) и Goldsmith1 (4) у (x0 + 2, y0 − 1), R = 2, три клетки вправо: второй шаг
  разностью — 11 11 01, снятием и постановкой — 11 11 11. Внутри (2,14) — 01; левый край (1,14) — 11 (D1, N10, D3); верх (2,6) —
  11 (X23); низ при H = 22 — 11, при H = 23 — 01 (X24, X26); правый край (25,14) — 11 (X43). Ожидание — FUN_08075270 проверяет оба
  круга (`cProvince.c:5020–5021`) 📖.

### Проход по `core/fog.ts`, `combat/fog.ts`, вызовам в `core/step.ts`

Каждое условие, сравнение, граница и раннее возвращение в `fogOps` (touch, touchBuilding, lightAround, inBounds, fastAt,
circle, seeCell, move, place), `fogSync`, `fogNow`, `liveFogNew`, `baseKey`, `fogInput`, `frameOrder`, `fogFrame`, вызовы
`fogFrame` в `provinceTick` — мутанты, которых нет в таблицах выше (номера X).

| № | файл | мутант | итог |
|---|---|---|---|
| X1 | `core/fog.ts` | touch: i ≤ 0 — клетка 0 не трогается | выжил → эквивалентен: клетка 0 не трогается — источники касаний: медленный путь Y ≥ 2, быстрый y − 2r > 2, кольцо y ≥ 2; индекс записи отходит от приближённой X не больше чем на клетку (минимум — (W,1) = 2W). Перебор: 34 074 глаза/радиуса на сетках 30×31, 30×30, 21×24 с дорогами и Store1 у краёв — живой туман мутанта = порту |
| X2 | `core/fog.ts` | touch: i > n (клетка n трогается) | выжил → эквивалентен: касание i = n недостижимо (строки касаний ≤ H − 3, индекс ≤ fogCell(W, H − 3) < n); тот же перебор — равно |
| X3 | `core/fog.ts` | touch: стороны тьмы при c ≤ 1 / ≤ 0 | выжил → эквивалентен при неотрицательных счётчиках клеток (c ≤ 1 / ≤ 0 отличается от == 1 / == 0 только при c ≤ 0 / < 0); тот же перебор — равно. ❓ Отрицательный счётчик клетки возможен лишь через кольцо −1 без +1 (+0x11 < 0, затем круг Nature1 n ≥ 2 — «стал d» не срабатывает) — сцену не строил; у оригинала проверка — `(ushort & 0x1fff) != 1`, как у порта |
| X4 | `core/fog.ts` | touch: снятие — стороны при c = 0 | выжил → **дыра**, убит: mut4 «стороны тьмы живого тумана после пути (V16 и сцена N10) = выводу из счётчиков: снятие гасит бит, если сосед ст» |
| X5 | `core/fog.ts` | touch: стороны всегда | выжил → **дыра**, убит: mut4 «два своих с общими клетками кругов: один уходит — у клеток, где счётчик 2 → 1, стороны тьмы соседей не гаснут» |
| X6 | `core/fog.ts` | touch: сосед j = n не пропускается | выжил → **дыра**, убит: mut4 «нечётная высота, глаз у правого нижнего края: массивы живого тумана — ровно на клетки сетки (сосед за последне» |
| X7 | `core/fog.ts` | touch: сосед 0 пропускается | выжил → **дыра**, убит: mut4 «клетка (0,2) видна — сосед «вверх на 2 строки» — клетка 0: у неё бит 4 (FUN_08074e40 соседей не отсекает; клет» |
| X8 | `core/fog.ts` | touch: сторона без ^4 | красный: start-0 |
| X9 | `core/fog.ts` | touch: постройка 0 не считается | красный: start-0 |
| X10 | `core/fog.ts` | touch: без placed (+0x16) | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X11 | `core/fog.ts` | touchBuilding: стал 1 (не d) | выжил → **дыра**, убит: mut4 «круг Nature1 с n = 2 над чужой Store1: +0x11 растёт по 2 — засветка при «стал d» (FUN_081b6540: +0x11 == d), а» |
| X12 | `core/fog.ts` | touchBuilding: ≥ d | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X13 | `core/fog.ts` | touchBuilding: ≤ 0 | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X14 | `core/fog.ts` | touchBuilding: без d > 0 | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X15 | `core/fog.ts` | lightAround: +0x16 не сбрасывается на обход | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X16 | `core/fog.ts` | lightAround: h+1 строк | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X17 | `core/fog.ts` | lightAround: lit при d ≥ 0 | выжил → эквивалентен строго: lightAround зовётся только с +1 / −1 (touchBuilding), d = 0 не бывает |
| X18 | `core/fog.ts` | lightAround: кольцо и бит 2 (свой след) | выжил → **дыра**, убит: mut4 «кольцо засветки — клетки бита 1 маски FUN_081aff40, не бит 2: у дороги 1×1 (клетка без занятых соседей) своя к» |
| X19 | `core/fog.ts` | inBounds: x > 0 | выжил → **дыра**, убит: mut4 «кольцо у края — клетки в рамке FUN_08078300 (x ∈ [0, W], y ∈ [2, H − 4]; FUN_080781d0: x0 = 0, y0 = 2, x1 = W,» |
| X20 | `core/fog.ts` | inBounds: x < W | выжил → **дыра**, убит: mut4 «кольцо у края — клетки в рамке FUN_08078300 (x ∈ [0, W], y ∈ [2, H − 4]; FUN_080781d0: x0 = 0, y0 = 2, x1 = W,» |
| X21 | `core/fog.ts` | inBounds: y > 2 | выжил → **дыра**, убит: mut4 «кольцо у края — клетки в рамке FUN_08078300 (x ∈ [0, W], y ∈ [2, H − 4]; FUN_080781d0: x0 = 0, y0 = 2, x1 = W,» |
| X22 | `core/fog.ts` | inBounds: y < H − 4 | выжил → **дыра**, убит: mut4 «кольцо у края — клетки в рамке FUN_08078300 (x ∈ [0, W], y ∈ [2, H − 4]; FUN_080781d0: x0 = 0, y0 = 2, x1 = W,» |
| X23 | `core/fog.ts` | fastAt: 2 ≤ y − 2r | выжил → **дыра**, убит: mut4 «верх (y − 2r = 2 — не внутри): 11 11 11 (FUN_080750e0: 2 < y − 2r)» |
| X24 | `core/fog.ts` | fastAt: низ ≤ | выжил → **дыра**, убит: mut4 «низ (H = 22: y + 2 + 2r = 20 = H − 2 — не внутри): 11 11 11 (FUN_080750e0: y + 2 + 2r < H − 2)» |
| X25 | `core/fog.ts` | fastAt: x + r + 1 ≤ W | красный: шаг у правого края (FUN_080750e0: запас x + r + 1 < W) — снятие и постановка, не дельта |
| X26 | `core/fog.ts` | fastAt: низ — запас 1 | выжил → **дыра**, убит: mut4 «низ (H = 22: y + 2 + 2r = 20 = H − 2 — не внутри): 11 11 11 (FUN_080750e0: y + 2 + 2r < H − 2)» |
| X27 | `core/fog.ts` | fastAt: x − r − 1 > 0 | выжил → **дыра**, убит: mut4 «внутри (x − r = 1 > 0): второй шаг — разность кругов: 11 11 01» |
| X28 | `core/fog.ts` | circle: dist < r | красный: сверен в этом кадре (fogFrame до миссий) — берётся как есть, без догонки: глаз своего, ушедшего после сверки,  |
| X29 | `core/fog.ts` | seeCell: радиус не меньше 0 | выжил → **дыра**, убит: mut4 «радиус 0 — как 1 (FUN_080759b0: param_4 == 0 → 1): клетка под глазом видна; шаг с радиусом 0 ведёт круг» |
| X30 | `core/fog.ts` | seeCell: r ≥ 32 — ничего | выжил → **дыра**, убит: mut4 «радиус 32 (MaxVisibleRadius, FUN_080759b0: Fatal только при > 0x20) — круг ставится» |
| X31 | `core/fog.ts` | seeCell: центр x ≤ W | выжил → **дыра**, убит: mut4 «центр: x = 0 — круг есть; x = W (последняя клетка нечётной строки) и y = H — ничего (проверка центра: 0 ≤ x < » |
| X32 | `core/fog.ts` | seeCell: центр x > 0 | красный: у края карты — медленный путь с границами (FUN_08075620): ничего не выходит за сетку |
| X33 | `core/fog.ts` | seeCell: центр y > 0 | выжил → **дыра**, убит: mut4 «центр: x = 0 — круг есть; x = W (последняя клетка нечётной строки) и y = H — ничего (проверка центра: 0 ≤ x < » |
| X34 | `core/fog.ts` | seeCell: центр y ≤ H | выжил → **дыра**, убит: mut4 «центр: x = 0 — круг есть; x = W (последняя клетка нечётной строки) и y = H — ничего (проверка центра: 0 ≤ x < » |
| X35 | `core/fog.ts` | seeCell: центр вне карты — не отсекается | выжил → **дыра**, убит: mut4 «центр: x = 0 — круг есть; x = W (последняя клетка нечётной строки) и y = H — ничего (проверка центра: 0 ≤ x < » |
| X36 | `core/fog.ts` | seeCell медл.: X > 0 | красный: (2) туман идёт со своими: за ними клетки закрываются, впереди открываются; (9) враги в тумане не рисуются |
| X37 | `core/fog.ts` | seeCell медл.: Y > 2 | выжил → **дыра**, убит: mut4 «клетка (0,2) видна — сосед «вверх на 2 строки» — клетка 0: у неё бит 4 (FUN_08074e40 соседей не отсекает; клет» |
| X38 | `core/fog.ts` | seeCell медл.: X < W | выжил → **дыра**, убит: mut4 «кольцо у края — клетки в рамке FUN_08078300 (x ∈ [0, W], y ∈ [2, H − 4]; FUN_080781d0: x0 = 0, y0 = 2, x1 = W,» |
| X39 | `core/fog.ts` | seeCell медл.: Y ≤ H − 2 | выжил → **дыра**, убит: mut4 «рамка: X = 0 и X = W берутся, Y = 2 берётся, Y = H − 2 — нет» |
| X40 | `core/fog.ts` | seeCell медл.: dist < r | красный: шаг у правого края (FUN_080750e0: запас x + r + 1 < W) — снятие и постановка, не дельта |
| X41 | `core/fog.ts` | seeCell медл.: circleX(i − j) | выжил → **дыра**, убит: mut4 «центр: x = 0 — круг есть; x = W (последняя клетка нечётной строки) и y = H — ничего (проверка центра: 0 ≤ x < » |
| X42 | `core/fog.ts` | move: радиус не меньше 0 | выжил → **дыра**, убит: mut4 «радиус 0 — как 1 (FUN_080759b0: param_4 == 0 → 1): клетка под глазом видна; шаг с радиусом 0 ведёт круг» |
| X43 | `core/fog.ts` | move: быстрый путь при fastAt(a) (без b) | выжил → **дыра**, убит: mut4 «правый край (шаг (26,14) → (27,14): x + r + 1 = 30 = W у новой — не внутри): 11 11 11 — проверяются обе клетки» |
| X44 | `core/fog.ts` | move: +1 новым до −1 ушедшим | красный: fogNow(прошлый кадр, порядок кадра) = fogSync в порядке кадра; в порядке списков — иначе |
| X45 | `core/fog.ts` | move медл.: постановка до снятия | красный: шаг у правого края (FUN_080750e0: запас x + r + 1 < W) — снятие и постановка, не дельта |
| X46 | `core/fog.ts` | move: дельта никогда (всегда снятие и постановка) | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X47 | `core/fog.ts` | move: r ≥ 32 — ничего | выжил → **дыра**, убит: mut4 «радиус 32 — шаг ведёт круг (move: > 0x20 — нет, 32 — есть)» |
| X48 | `core/fog.ts` | place: x < W без (y & 1) | выжил → **дыра**, убит: mut4 «кольцо у края — клетки в рамке FUN_08078300 (x ∈ [0, W], y ∈ [2, H − 4]; FUN_080781d0: x0 = 0, y0 = 2, x1 = W,» |
| X49 | `core/fog.ts` | place: x > 0 | выжил → **дыра**, убит: mut4 «Boathouse и Quarry у левого края, R = 2: (2,12) → (3,12) → (2,12) — засветка 11, 11, 01; +0x11 по кадрам» |
| X50 | `core/fog.ts` | place: без маски (весь прямоугольник) | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X51 | `core/fog.ts` | place: placed не ставится | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X52 | `core/fog.ts` | place: середина — w ↔ h | красный: start-0 |
| X53 | `core/fog.ts` | place: (y нечётная) вместо (y чётная) | выжил → эквивалентен строго: x·3 и x·3 + 1 при y·3 (y·3 % 6 ∈ {0, 3}) — одна клетка карты по таблице MAN_TO_CELL (перебор 200×200 клеток: 0 расхождений) |
| X54 | `core/fog.ts` | place: min(w, h) | красный: start-0 |
| X55 | `core/fog.ts` | place: обзор у чужих | красный: start-0 |
| X56 | `core/fog.ts` | fogSync: только кадр «назад» — заново (пропуск вперёд догоняется) | красный: пропуск кадра или смена построек — счёт заново |
| X57 | `core/fog.ts` | fogSync: тот же кадр — догонка | красный: юнит: тот же кадр (вход заново, номер совпал с последним кадром прошлого посещения) — тоже с нуля |
| X58 | `core/fog.ts` | fogSync: пропуск одного кадра догоняется | красный: пропуск кадра или смена построек — счёт заново |
| X59 | `core/fog.ts` | fogSync: шаг по строке (та же y, другой x) не ведётся | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X60 | `core/fog.ts` | fogSync: сосед — тоже снятие и постановка | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X61 | `core/fog.ts` | fogSync: радиус «сменился» всегда | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X62 | `core/fog.ts` | fogSync: без continue (снятие и постановка ещё раз) | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X63 | `core/fog.ts` | fogSync: круги Nature1 — min длины | красный: круги Nature1: поставлен, сменился, снят |
| X64 | `core/fog.ts` | fogSync: Nature1 без сравнения x | выжил → **дыра**, убит: mut4 «круг Nature1 на том же месте списка сдвинут только по x или сменил только радиус — снят и поставлен заново (сч» |
| X65 | `core/fog.ts` | fogSync: Nature1 без сравнения r | выжил → **дыра**, убит: mut4 «круг Nature1 на том же месте списка сдвинут только по x или сменил только радиус — снят и поставлен заново (сч» |
| X66 | `core/fog.ts` | fogSync: снятие Nature1 и при n = 0 | выжил → **дыра**, убит: mut4 «круги Nature1 с n = 0 (снятые) — не ставятся и не снимаются: стороны тьмы и счётчики = счёту без них (и при см» |
| X67 | `core/fog.ts` | fogSync: постановка Nature1 и при n = 0 | выжил → **дыра**, убит: mut4 «круги Nature1 с n = 0 (снятые) — не ставятся и не снимаются: стороны тьмы и счётчики = счёту без них (и при см» |
| X68 | `core/fog.ts` | fogSync: кадр не обновляется | красный: каждый кадр: fogNow(живой туман прошлого кадра) после шагов кадра = живой туман кадра; countFog ≠ в части кадр |
| X69 | `core/fog.ts` | fogSync: круги Nature1 не запоминаются | красный: круги Nature1: поставлен, сменился, снят |
| X70 | `core/fog.ts` | fogSync: смена радиуса — через снятие/постановку старого места | красный: t-fogwalk2: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X71 | `core/fog.ts` | fogNow: старый (≤ кадр − 2) — как есть | красный: сверен в этом же кадре — он; старше прошлого кадра / о другой провинции (base) / экран не эта провинция — счёт |
| X72 | `core/fog.ts` | fogNow: догонка на месте (без копии) | красный: догонка на копии: живой туман провинции не меняется |
| X73 | `core/fog.ts` | liveFogNew: круги Nature1 и при n = 0 | выжил → **дыра**, убит: mut4 «круги Nature1 с n = 0 (снятые) — не ставятся и не снимаются: стороны тьмы и счётчики = счёту без них (и при см» |
| X74 | `core/fog.ts` | liveFogNew: последняя постройка не ставится | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X75 | `core/fog.ts` | baseKey: без x | выжил → **дыра**, убит: mut4 «постройка сменила x или y (тот же тип), сетка — ширину или высоту, обзор построек — другой: счёт заново (владе» |
| X76 | `core/fog.ts` | baseKey: без y | выжил → **дыра**, убит: mut4 «постройка сменила x или y (тот же тип), сетка — ширину или высоту, обзор построек — другой: счёт заново (владе» |
| X77 | `core/fog.ts` | baseKey: без типа | выжил → эквивалентен строго: тип постройки в fogOps действует только через маску, w, h — все в ключе |
| X78 | `core/fog.ts` | baseKey: без племени | выжил → эквивалентен строго: племя постройки действует только через sameSide — флаг в ключе (как D12/D15) |
| X79 | `core/fog.ts` | baseKey: без маски | красный: маска следа — шов экономики (MoveCtx.buildingMask из SimContext.buildingMask, как у fogFrame): иначе живой тум |
| X80 | `core/fog.ts` | baseKey: без h сетки | выжил → **дыра**, убит: mut4 «постройка сменила x или y (тот же тип), сетка — ширину или высоту, обзор построек — другой: счёт заново (владе» |
| X81 | `core/fog.ts` | baseKey: без w сетки | выжил → **дыра**, убит: mut4 «постройка сменила x или y (тот же тип), сетка — ширину или высоту, обзор построек — другой: счёт заново (владе» |
| X82 | `core/fog.ts` | baseKey: без обзора построек | выжил → **дыра**, убит: mut4 «постройка сменила x или y (тот же тип), сетка — ширину или высоту, обзор построек — другой: счёт заново (владе» |
| X83 | `combat/fog.ts` | fogInput: max(обзор, CAP) | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X84 | `combat/fog.ts` | fogInput: лес — x > 0 | выжил → **дыра**, убит: mut4 «лес в клетке x = 0 и в строке y = 0 — радиус по лесу (Man_UpdateVision: клетка в сетке, байт [0] = 3)» |
| X85 | `combat/fog.ts` | fogInput: лес — y > 0 | выжил → **дыра**, убит: mut4 «лес в клетке x = 0 и в строке y = 0 — радиус по лесу (Man_UpdateVision: клетка в сетке, байт [0] = 3)» |
| X86 | `combat/fog.ts` | fogInput: лес — y ≤ h | выжил → эквивалентен в игре: клетка человека с y = h вне карты (люди стоят в сетке провинции; manToCell даёт y < h), флага леса там нет |
| X87 | `combat/fog.ts` | fogInput: не лес | красный: (2) туман идёт со своими: за ними клетки закрываются, впереди открываются; (9) враги в тумане не рисуются |
| X88 | `combat/fog.ts` | fogInput: шов маски не берётся | красный: маска следа — шов экономики (MoveCtx.buildingMask из SimContext.buildingMask, как у fogFrame): иначе живой тум |
| X89 | `combat/fog.ts` | fogInput: лес +1 | красный: t-fogwalk: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр |
| X90 | `combat/fog.ts` | frameOrder: обратный порядок | красный: засветка трёх чужих построек вплотную зависит от порядка — fogFrame ведёт порядок кадра |
| X91 | `combat/fog.ts` | fogFrame: нет карты — живой туман сбрасывается | выжил → эквивалентен в игре: у открытой провинции карта есть всегда (шов World; кадр провинции без карты не идёт); без карты на кадр — следующий кадр всё равно считает заново (кадр пропущен), читатели (fogNow) — тоже |
| X92 | `combat/fog.ts` | fogFrame: кадр + 1 | красный: каждый кадр: fogNow(живой туман прошлого кадра) после шагов кадра = живой туман кадра; countFog ≠ в части кадр |
| X93 | `core/step.ts` | provinceTick: fogFrame дважды | красный: каждый кадр: fogNow(живой туман прошлого кадра) после шагов кадра = живой туман кадра; countFog ≠ в части кадр |
| X94 | `core/step.ts` | provinceTick: fogFrame и до экономики (лишний) | красный: каждый кадр: fogNow(живой туман прошлого кадра) после шагов кадра = живой туман кадра; countFog ≠ в части кадр |
| N11 | `core/fog.ts` | fogSync: кадр «назад» — не счёт заново (валидатор) | **убит**: mut4 «юнит: путь V16 (засветка 00), затем fogSync с кадром меньше прежнего — lit и счётчики = countFog (11)» |
| N10 | `core/fog.ts` | move: быстрый путь при fastAt(b) (валидатор) | **убит**: mut4 «Boathouse и Quarry у левого края, R = 2: (2,12) → (3,12) → (2,12) — засветка 11, 11, 01; +0x11 по кадрам» |
| D1 | `core/fog.ts` | fastAt: 0 ≤ x − r (аудит 1) | **убит**: mut4 «через игру (stepInPlace): войти, пройти (5,33) → (12,30), выйти, войти — живой туман первого кадра нового посе» |
| D3 | `core/fog.ts` | move: дельта, если хоть один круг внутри (аудит 1) | **убит**: mut4 «Boathouse и Quarry у левого края, R = 2: (2,12) → (3,12) → (2,12) — засветка 11, 11, 01; +0x11 по кадрам» |

**Сводка захода 2б:** 94 мутанта X + 4 перепроверки (N11, N10, D1, D3). Красные сразу — 44. Выжили 50: 41 — дыры, убиты
тестами mut4 (26 тестов); 9 — эквивалентны (X1, X2, X3, X17, X53, X77, X78 — строго или перебором; X86, X91 — в игре
недостижимо). N11 — дыра, закрыта (3 теста). N10, D1, D3 — прежние «эквивалентны» опровергнуты сценами, убиты.

Тесты-убийцы (mut4) по группам: стороны тьмы — вывод из «счётчик > 0» после путей (V16, N10, пустое поле, два глаза с общими
клетками) и клетка 0 (бит 4 от (0,2): FUN_08074e40 соседей не отсекает); массивы ровно на n клеток при нечётной высоте (глаз R = 4
у (28,26) касается (W, H − 3)); круг Nature1 n = 2 — засветка при «+0x11 == d» (FUN_081b6540); кольцо — бит 1 маски (дорога 1×1:
своя клетка не считается); кольцо и медленный путь у каждого края (рамка FUN_080781d0 / FUN_08078300: x0 = 0, y0 = 2, x1 = W,
y1 = H − 4; медленный путь FUN_08075620: X ≤ x0 + x1, Y < y0 + y1); центр круга вне [0, W) × [0, H) — ничего; радиус 0 → 1,
радиус 32 — круг есть (Fatal только > 0x20); круги Nature1: n = 0 не ставятся и не снимаются, сдвиг только по x / смена только
радиуса — снятие и постановка; `baseKey`: место постройки, ширина и высота сетки, обзор построек; лес в клетке x = 0 и y = 0.

### Замечания о порте (заход 2б)

- Ошибок порта против кода оригинала не найдено. Найденные «эквивалентности» прежних аудитов (N10, D1, D3) были ложными —
  поведение порта при этом верное (проверяет оба круга, как FUN_08075270).
- Медленный путь FUN_08075620 отсекает запись по приближённой X, а клетку берёт по индексу записи — у края круг «переливается»
  через конец строки (глаз у (0,13): клетки (30,11), (30,13)); у дороги на чётной строке кольцо x = W — первая клетка
  следующей строки. Так у оригинала 📖; тесты закрепляют.
- Счётчик клетки у оригинала — 13 бит (`& 0x1fff`) и флаг 0x8000 «был виден» (FUN_08074e40); порт держит целое без флага.
  Флаг вид не читает (по найденному), отрицательные счётчики клеток не наблюдались (X3) ❓.
- Человек в последней клетке нечётной строки (x = W) не видит ничего: проверка центра FUN_08075620 — x < ширины 📖.

### После слияния `main` (этап 52) — стыки

- Прогон (`npx vitest run … --maxWorkers=2`, HEAD `399420ac` + тесты захода): все `verify-51*`, `r51-frame`, `b41-missions`,
  `late-missions`, `verify-41*`, `tests/sound/*`, `*frames*`, `smooth-camera*`, `web-mode`, `terrain-cache`, `boundaries`,
  `balance-constants`, `lab-catalog` — **92 файла, 1746 тестов, все зелёные**; `tsc` чистый. Красного из-за слияния нет, правок
  `port/src` не было.
- Кэш земли этапа 52 (`view/province/terrain-cache.ts`) сверяет видимость по объекту (`c.vis !== vis` → перерисовка клеток со
  сменившимся видом); `screenVisibility` отдаёт новый объект при новом объекте живого тумана, его кадре или ключе (кэш вида —
  `c.live === lf`, W55, тест mut3 зелёный) — вход заново и шаги тумана доходят до земли.
- Спрайт обрушения стены и призрак постройки рисуются в `paintProvince` от той же камеры `s.view`, что земля. Тест
  `port/tests/verify-51-merge52.test.ts` (сеанс игры, Goldsmith1 «в руке», объект обрушения у стены): та же камера и курсор —
  окно карты в классическом и веб-режиме одинаково; веб-камера сдвинута на (7, 5) пикселей, курсор назад — середина окна
  сдвинута ровно на (7, 5) (призрак > 1000 и спрайт > 100 пикселей — внутри сравниваемой области; углы окна и полосы низа
  рисуются по экрану — исключены отступом 80).
