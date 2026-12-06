# Этап 54, кусок В: `Resources.load`, конфиги, `feedback-38b`, гонка слота и вход без ожидания

Нагрузка — `stages/54-e2e-stable/src/under-load.sh` (4 цикла `node -e 'for(;;){}'`) плюс то, что шло рядом (этап 53).
Конфиг — `port/playwright.s54.config.ts` (порт 5188, классика). Логи — `~/workspace/theocracy/work/54-e2e-stable/v*-*.log`
(не в git). Пометки: ✅ замер, 📖 по коду.

## В1. Шторм запросов `Resources.load` (критерий 7)

### Правка — `port/src/view/resources.ts` (коммит `ed316941`)
`load(paths)` держит карту загрузок в полёте `inflight: Map<путь, Promise<void>>`: путь не в кэше и уже грузится — `load`
ждёт тот же промис, в источник файлов не идёт. Запись снимается в `finally` — и после успеха, и после ошибки, поэтому
неудача не залипает: следующий `load` читает снова (так было и прежде: при ошибке кэш не пишется). Разбор (`decode`) и
правило необязательного `.anim` (нет файла → `null`) не тронуты, вынесены в `private fetch(p)` без изменений.
Ошибка общей загрузки достаётся всем ждущим (прежде каждый ждущий получал свою ошибку своего запроса — то же поведение).
Остальное в `port/src` не менялось.

### Тест — `port/tests/view-resources-inflight.test.ts`
Источник с «воротами» (ответ — по `release()`), чтения считаются:
1. два одновременных `load` одного пути (второй — с путём дважды) — **один** запрос к источнику; до ответа ресурса нет; после —
   оба `load` завершились, строки `.sdb` равны обычной загрузке, повторный `load` в источник не идёт;
2. первое чтение бросает — **оба** ждущих получают ошибку, ресурса нет; следующий `load` читает снова (второй запрос) и
   загружает;
3. необязательный `.anim`, которого нет: два одновременных `load` — один запрос, результат `null`.

**Откат:** тест написан до правки — без неё **3 из 3 красные** (в каждом — второй запрос к источнику:
`expected ['…','…'] to deeply equal ['…']`). С правкой — зелёный. Соседние: `view-frame`, `view-menu`, `view-intro`,
`province-view`, `realm-view`, `saveload-view`, `terrain-cache`, `lab-frame-views`, `anim-map`, `boundaries` — 11 файлов,
160 из 160; `npx tsc` — чисто.

### Замер до/после (`playthrough-lab:24`, вид `play`, «пуск»; временный спек `work/…/zz-s54-pt-measure.spec.ts`)
| | до (кусок А, `a-pt-measure-load.log`) | после (`v1-pt-measure-load.log`, 3 прогона) |
|---|---|---|
| нагрузка | 4 цикла, loadavg 8–11 | 4 цикла, loadavg 4,6 → 8,2 |
| `fetch` в полёте, максимум | 8 525–11 594 | **462** (во всех трёх) |
| `fetch` всего | 15 695–18 633 | 1 720–1 732 |
| `ERR_INSUFFICIENT_RESOURCES` | 6 565–9 423 | **0** |
| провинция открыта (от `goto`) | — | 3,1–3,9 с |
| куча JS, пик | 111–121 МБ | 100 МБ |

### Фильтр `ERR_INSUFFICIENT_RESOURCES` снят (коммит `b17a1e74`)
`playthrough-lab.spec.ts` (тест «pt-gates + вход в 31 — пуск» и «все виды реестра») и `ai-tactics-lab.spec.ts` («ai-small —
пуск»): `expect(errors.filter(e => !e.includes('ERR_INSUFFICIENT_RESOURCES'))).toEqual([])` → `expect(errors).toEqual([])`.
Строже: та же проверка без исключения.
Прогон после правки: `playthrough-lab.spec.ts` + `ai-tactics-lab.spec.ts`, `--repeat-each=20 --workers=2` под нагрузкой —
**200 из 200** (10 тестов × 20, в том числе «все виды реестра» и оба «пуска» без фильтра), 1,0 ч; loadavg 7,3 → 13–15 (рядом
шёл этап 53); `ERR_INSUFFICIENT_RESOURCES` — ни одного (иначе `expect(errors).toEqual([])` был бы красным). Лог `v1-lab-20.log`.

Ещё с тем же фильтром (не трогал — вне задания, ужесточить можно отдельно): `ai-battle-game.spec.ts:65`,
`soak-game.spec.ts:35` (счётчик `resourceErrors`).

## В2. Конфиги e2e (критерий 6)

### Как сопоставляет Playwright
RegExp `testMatch`/`testIgnore` проверяется против **абсолютного** пути (`node_modules/playwright/lib/common/index.js`
`createFileMatcher`: `re.test(filePath)`); `testMatch`/`testIgnore` проекта заменяют верхние (`takeFirst`). Шаблон без
якоря совпадает с любой подстрокой пути, в том числе с именем каталога worktree (ошибка этапа 53: `wide-` ↔ `…/53-wide-screen/…`).

### Шаблоны до/после (коммит `a2d2a852`)
Якорь — `[\\/]tests[\\/]e2e[\\/]` перед именем файла и `$` в конце: шаблон видит только имя файла в `tests/e2e/`.

| конфиг · проект | было | стало |
|---|---|---|
| `playwright.config.ts` верхний | `/.*\.spec\.ts/` | `/[\\/]tests[\\/]e2e[\\/][^\\/]+\.spec\.ts$/` (перекрыт проектами — для ясности) |
| ` · dev` | `/(smoke\|lab\|game\|realm\|province\|flow\|windows)\.spec\.ts/` | `/[\\/]tests[\\/]e2e[\\/][^\\/]*(smoke\|…\|windows)\.spec\.ts$/` + `testIgnore: /[\\/]tests[\\/]e2e[\\/](wide[^\\/]*\|[^\\/]*-timing\|[^\\/]*-perf)\.spec\.ts$/` |
| ` · build-server` | `/build-server\.spec\.ts/` | `/[\\/]tests[\\/]e2e[\\/]build-server\.spec\.ts$/` |
| ` · build-user` | `/(build-user\|music-user)\.spec\.ts/` | `/[\\/]tests[\\/]e2e[\\/](build-user\|music-user)\.spec\.ts$/` |
| `playwright.s54.config.ts` | `…(?!build-\|music-user)[^\\/]*(?<!-timing)\.spec\.ts$/` | `…(?!build-\|music-user\|wide)[^\\/]*(?<!-timing\|-perf)\.spec\.ts$/` |
| `playwright.k50.config.ts` | `/feedback-50-(game\|n-game\|t-game)\.spec\.ts/`, **без** `VITE_PLAY_MODE` | якорь `[\\/]tests[\\/]e2e[\\/]…$`; `env: { VITE_PLAY_MODE: 'classic' }` — строка и комментарий **дословно** как в `stage/53-wide-screen` |
| `playwright.c39` / `timing` / `anim-timing` / `scroll52` | `/<имя>\.spec\.ts/` | `/[\\/]tests[\\/]e2e[\\/]<имя>\.spec\.ts$/` |

`scroll52` без `VITE_PLAY_MODE` оставлен (замер «до/после» этапа 52 — веб-режим, по аудиту намеренно).

### Состав не изменился — `npx playwright test -c <конфиг> --list`
Списки до и после (`work/…/v2-list-{before,after}-<конфиг>.txt`) **равны** (`diff` пуст) для всех семи конфигов:

| конфиг | тестов | файлов |
|---|---|---|
| `playwright.config.ts` | 161 | 70: dev 67, build-server 1, build-user 2 |
| `playwright.s54.config.ts` | 155 | 67 |
| `playwright.k50.config.ts` | 3 | 3 |
| `playwright.c39.config.ts` | 3 | 1 |
| `playwright.timing.config.ts` | 2 | 1 |
| `playwright.anim-timing.config.ts` | 2 | 1 |
| `playwright.scroll52.config.ts` | 2 | 1 |

### Тест — `port/tests/e2e-configs.test.ts` (входит в `npm run check`: `vitest` берёт `tests/**/*.test.ts`)
Берёт сопоставитель самого Playwright (`playwright/lib/util` `createFileMatcher`) и правило `takeFirst` (проект заменяет
верхние `testMatch`/`testIgnore`); спеки — все `tests/e2e/*.spec.ts` плюс имена, которые придут с этапом 53
(`wide-province`, `wide-layout`, `wide-matrix`, `wide-fullscreen`, `wide53-perf`). 10 проверок:
- для каждого из 7 конфигов: при «злых» корнях (`/x/theocracy-worktrees/53-wide-screen/port`, `/x/game-lab-realm.spec.ts-dir/port`,
  `/x/theocracy-worktrees/54-e2e-stable/port`, `/x/39-province-enter/port`, `/x/tests/e2e/wide-flow.spec.ts/port`,
  `/x/build-user.spec.ts/feedback-timing.spec.ts/port`) состав каждого проекта тот же, что при `/home/vscode/workspace/theocracy/port`;
- общий конфиг: каждый спек — не больше чем в одном проекте; ни в одном — ровно замеры (`*-timing`, `*-perf`) и `wide*`;
  `build-server` = 1 файл, `build-user` = 2, `dev` = все прочие;
- `s54` = все, кроме `build-*`, `music-user`, `*-timing`, `*-perf`, `wide*`;
- однофайловые конфиги — ровно свой спек; `k50` — три спека этапа 50 и `VITE_PLAY_MODE=classic`.

Мутации (лог `v2-mut.log`), каждая — красный:
| мутация | краснеет |
|---|---|
| `dev` — прежний шаблон без якоря | «playwright.config.ts: при злых корнях…» (корень `game-lab-realm.spec.ts-dir` тянет в dev всё) |
| `dev` без `testIgnore` | «каждый спек — ровно в одном…» (`wide-province.spec.ts` попадает в dev) |
| `s54` без якоря `[\\/]tests[\\/]e2e[\\/]` и `$` | «s54: при злых корнях…» и «s54: все, кроме…» |
| `s54` — прежний шаблон (без `wide`, `-perf`) | «s54: все, кроме…» (`wide*`, `wide53-perf` попадают) |

### Что проверить при слиянии этапа 53 (менеджеру спринта)
`git merge-tree --write-tree HEAD stage/53-wide-screen` (на `a2d2a852`): **конфликт только в `port/playwright.config.ts`**,
строка проекта `dev` — обе ветки её меняют. Разрешение: взять строку этапа 54 (якорь + `testIgnore` `wide*`, `*-timing`,
`*-perf` — по смыслу надмножество правки 53 `testIgnore: /[\\/]wide[^\\/]*\.spec\.ts$/`), комментарий этапа 53 можно оставить.
`playwright.k50.config.ts` сливается без конфликта (строка `env` дословно та же). После слияния:
1. `cd port && npx vitest run tests/e2e-configs.test.ts` — зелёный (теперь `wide-*.spec.ts` настоящие, проверка та же);
2. добавить в `CONFIGS` теста конфиги этапа 53 (`playwright.wide53.config.ts`, `playwright.perf53.config.ts`) — их шаблоны уже
   заякорены (`[\\/](wide-[^\\/]*|scroll-web-game)\.spec\.ts$`, `[\\/]wide53-perf\.spec\.ts$`);
3. `npx playwright test -c playwright.config.ts --list` — `wide-*` нет в `dev`; `-c playwright.s54.config.ts --list` — нет `wide*`, `wide53-perf`.

## В3. `feedback-38b-game.spec.ts` (М1 и М2; коммит `2ad4e6e4`)

### Воспроизведение (до правки)
`--repeat-each=10 --workers=1` под нагрузкой (loadavg 7,2 → 8,8; рядом этап 53): **М1 — 9 из 10 красные**, все на одной строке;
М2 — 10 из 10 зелёные (`v3-38b-before.log`):
```
Error: expect(received).toBe(expected)   Expected: 629   Received: null
Timeout 5000ms exceeded while waiting on the predicate
>  98 |   await expect.poll(async () => (await school(page)).sel).toBe(s.index);
```

### Причина — щелчок по школе до входа ядра в провинцию ✅
Замер (временная копия спека с печатью состояния в момент чтения `school()` на `:94`, 6 прогонов М1 под нагрузкой,
`v3-38b-diag.log`): в **3 из 6** через 1500 мс после `data-screen=game` ядро ещё в Realm (`screen.kind = 'realm'`),
`theo.shell.prov = null` → `school()` отдаёт `view = {0,0}` (запасное значение `?? { x: 0, y: 0 }`, `:58`), щелчок уходит на
x ≈ 3700 пикс. (настоящий вид — `{5872, 3234}`), выбора нет — все три красные; в остальных трёх ядро уже в 25 (кадр 2) и вид
`{3549, 1978}` — зелёные. Механизм тот же, что в 41a у куска Б: `data-screen=game` ставит оболочка, вход ядра — в очереди
страницы после загрузки файлов карты (`port/src/app/session.ts` `enterScreen`) 📖.
Прочие места теста по часам (по коду 📖, при этой нагрузке не проявились): выезд панели — пауза 1200 мс (выезд — 11 кадров
провинции); «сообщение при нажатии» читалось через 170 мс (труба исполняется в начале следующего кадра — под провалом темпа
кадра могло не быть); удержание «1000 мс» и `expect(F).toBeGreaterThanOrEqual(10)` — число кадров за секунду под нагрузкой
меньше (у куска Б провал до 3,7 к/с → F ≈ 4 → красный); «4000 мс — назначенные входят» → `workers.length > 0`; М2 —
удержание 1000 мс и `F > 5` кадров оболочки (rAF под нагрузкой реже).

### Что сделано
- `loadToRealm` (оба теста): `settled` между `Load` и щелчком по слоту (гонка слота, кусок Б);
- М1: после `data-screen=game` — `entered(page, 25)` и `untilFrames(18)` (прежние 1500 мс); выбор школы — `pollFrames` ≤ 60
  кадров (прежние 5 с × 12); выезд — `slid`; «при нажатии» — чтение через `untilFrames(2)` после нажатия (было 170 мс);
  «не прибавилось» — через `untilFrames(12)` (было 1000 мс); удержание «~1 с» — `holdFrames(12)`: мышь отпускается, когда с
  нажатия прошло 12 кадров провинции (1 с × 12), после — 5 кадров (прежние 400 мс) и 6 (прежние 500 мс); «назначенные
  входят» — `untilFrames(48)` (прежние 4 с);
- М2: удержание — `holdTicks(60)`: мышь отпускается через 60 кадров оболочки (тактов `app.tick` = вызовов rAF; ~1 с при
  60 Гц, как задумано тестом: «rAF ≈ 60 Гц»).

### Строки-утверждения
| было | стало | почему не слабее |
|---|---|---|
| `await expect.poll(sel).toBe(s.index)` (5 с) | `expect(await pollFrames(sel, v => v === s.index, 60 кадров)).toBe(s.index)` | тот же матчер того же поля; предел — 5 с × 12 кадров |
| `expect(atPress).toBe(1)` после 170 мс | то же после `untilFrames(2)` | то же значение; «при нажатии» — кнопка ещё зажата (отпускание после) |
| `expect(F).toBeGreaterThanOrEqual(10)`; `expect(got).toBe(m1(F))` | без изменений | удержание теперь 12 кадров — F = 12–13 всегда; формула сверяется с измеренным F, как прежде |
| `expect(s0.workers.length).toBeGreaterThan(0)`, «−»: `s1.assigned`, «вышли первые n» | без изменений | — |
| М2: `expect(F).toBeGreaterThan(5)`; `expect(got).toBe(m2(F))` | без изменений | F = 60 по построению; разгон сверяется с измеренным F |
| `expect.poll(assigned, 10 с).toBe(1)`, `expect(s.assigned).toBe(0)`, `errors == []`, М2 короткий щелчок | без изменений | — |

### После правки
`--repeat-each=20 --workers=1` (оба теста): **40 из 40**, loadavg 6,6 → 7,5 (`v3-38b-20.log`, 11,5 мин).

### Мутации (`work/…/mutv.py`, логи `v-mut-38b-*.log`)
| тест | что сломано | краснеет |
|---|---|---|
| М1 | `src/input/repeat.ts` `ABUTTON_BLD.a: 5 → 6` (повтор с 6-го кадра) | `:139 expect(got).toBe(m1(F))` — Expected 8, Received 7 |
| М2 | `src/input/repeat.ts` `valueBoxIdle` `w: 4 → 3` | `:176 expect(got).toBe(m2(F))` — Expected 281, Received 292 |

## В4. Гонка слота и вход без ожидания (группы 6 и 7 аудита; коммит `91e8533a`)

### Две болезни
1. **Гонка слота** (кусок Б, ✅ CPU ×8): после щелчка `Load` подписи слотов читаются из IndexedDB в очереди страницы
   (`port/src/app/session.ts:557–560`, `listSlots`); щелчок по слоту, пока `slots[i] === null`, молча пропадает
   (`port/src/app/shell.ts:432`) — тест ждёт `realm` и падает («Received: load»). Сразу после `realm` партия из слота ещё может
   грузиться в той же очереди — правый щелчок по карте Realm до неё 📖.
2. **`data-screen=game` ≠ вход ядра** (✅ 41a у куска Б, 38b выше): оболочка ставит экран `game` сразу, вход ядра — в очереди
   после загрузки файлов карты (`session.ts` `enterScreen`); `theo.shell.prov` появляется раньше, чем ядро в провинции.
   Тест, читающий `view`/людей/`theo.game` или нажимающий Escape в этот промежуток, видит `{0,0}`, Realm или `null`.

### Воспроизведение (до правки) — CPU страницы ×8
Копии исходных спеков с `Emulation.setCPUThrottlingRate = 8` (`work/…/mkthr.py`), `--repeat-each=2`, `v4-before-cpu8.log`:
| тест | красных | где |
|---|---|---|
| `feedback-50-n-game` п. 16 | **2 из 2** | 1-й: `:42` `data-screen` = `load`, а не `realm` (слот); 2-й: `:62` `expect(sel).toBe(s.index)` (щелчок по школе до входа) |
| `feedback-50-t-game` п. 12 | **2 из 2** | 1-й: `:46` `load` вместо `realm` (слот); 2-й: `:66` `sel` (до входа) |
| `feedback-hit-game`, `feedback-50-game`, `fog-game`, `realm.spec`, `flow.spec`, `windows.spec` | 0 из 2 | не воспроизвелось за 2 прогона; места те же по коду (ниже) |
(номера строк — исходного файла; в копии +2.)

### Что сделано — по тестам
| тест | правка (строки после правки) | болезнь, место по коду |
|---|---|---|
| `feedback-hit-game` «замечания 11, 12» | `:56` `settled` перед слотом; `:59` `settled` после `realm`; `:62–63` `entered(25)` + `untilFrames(6)` вместо «`shell.prov` есть» + 500 мс | 1, 2: дальше `look()` читает `theo.game.state…items[25]` и `prov.view` |
| `feedback-50-game` п. 10 | `:67` `settled` перед слотом; `:70` после `realm`; `:75–76` `entered(25)` + `untilFrames(18)` вместо 1500 мс (после прежнего `inGame` — `shell.prov`) | 1, 2 |
| `feedback-50-n-game` п. 16 | `:42`, `:45` `settled`; `:49–50` `entered(25)` + `untilFrames(18)` вместо 1500 мс | 1, 2 — воспроизведено |
| `feedback-50-t-game` п. 12 | `:46`, `:49` `settled`; `:53–54` `entered(25)` + `untilFrames(18)`; `:87` `entered(25)` перед опросом «назначен в первом кадре входа» (повторный вход) | 1, 2 — воспроизведено |
| `fog-game` | `:59` `settled` перед слотом 10 (прежние 800 мс оставлены); `:63` после `realm`; `:66–67` `entered(32)` + `untilFrames(12)` вместо «`shell.prov`» + 1000 мс | 1, 2 |
| `realm.spec` «Realm: вход…» | `:27` `entered(25)` перед Escape после Prophecy → Ok; `:32` то же после правого щелчка; `:45` `settled` перед слотом | 2 (Escape до входа ядра), 1 |
| `flow.spec` «старт → … → Load» | `:104`, `:115` `settled` перед слотом 4 (оба Load) | 1 |
| `windows.spec` «окна выхода…» | `:45` `entered(25)` перед подкладкой чужих в `theo.game.state` | 2: сразу после `game` `theo.game` может быть `null` (TypeError) или ядро ещё не вошло (Escape уйдёт до входа) |

Паузы вида «`N` мс после входа» заменены на `untilFrames(N/1000 × 12)` — то же число кадров провинции, что без нагрузки.

### Строки-утверждения
Ни одно утверждение (`expect…`) в этих восьми тестах не изменено и не удалено: правка только добавляет ожидания перед ними
(`settled`, `entered`) и меняет паузу в мс на паузу в кадрах той же длины без нагрузки. Удалены две строки-ожидания
`page.waitForFunction(() => !!theo.shell.prov …)` (`feedback-hit`, `fog`) — их условие входит в `entered` (он ждёт `shell.prov`
**и** ядро в провинции). Утверждение `expect(...).toHaveAttribute('data-screen', 'game'|'realm')` везде на месте.

### После правки
8 файлов целиком (10 тестов: 8 изменённых + лабораторные `realm.spec:51`, `windows.spec:112`), `--repeat-each=20 --workers=1`
под нагрузкой: **200 из 200**, 1,2 ч, loadavg 5,4 → 10,5 (`v4-20.log`). Без нагрузки до прогона — 10 из 10 (`v4-smoke.log`).

### Мутации (`work/…/mutv.py`, логи `v-mut-<id>.log`; после — `git diff main -- port/src` только `view/resources.ts`)
Без нагрузки, по одному тесту (`-g`). **8 из 8 пойманы** (+ 2 в В3 — 10 из 10):
| тест | что сломано в `port/src` | краснеет |
|---|---|---|
| `feedback-hit` | `app/combat-orders.ts` `ordersAt`: `if (t) return manOrder(…)` → `if (false && t)` (правый по врагу — «идти») | `:78 cmdsSince toEqual(['manAttack'])` |
| `feedback-50-game` п. 10 | `economy/work.ts leavingCell`: предпочтение `{ x: m.x + 1, y: m.y }` (не клетка до входа) | `:106 [man.x, man.y] toEqual [door]` |
| `feedback-50-n` п. 16 | `core/slots.ts removeFromSlots`: `workers[i] = 0` → `splice(i, 1)` (слот не дыра) | `:87 workers[0] toBe(0)` — Received 835 |
| `feedback-50-t` п. 12 | `app/session.ts`: остаток трубы при входе отброшен (`this.pipe = []`) | `:88 expect.poll(assigned).toBe(a0 + 1)` — Received 0 |
| `fog-game` | `core/fog.ts manSight`: чужие вне видимости — `SIGHT_SEEN` | `:75 axoCount(before) toBe(0)` — Received 194 |
| `realm.spec` | `app/session.ts listSlots`: все подписи `null` (слоты «пусты») | `:47 data-screen = realm` — Received load |
| `flow.spec` | то же | `:106 data-screen = realm` — Received load |
| `windows.spec` | `app/shell.ts provExit`: окно не открывается (`if (true) return leave()`) | `:52 provExit.confirm toBeNull()` — Received undefined |

## Что оставлено и почему
- **Группы 8–19 аудита** (выезд панели по часам, вход без ожидания в других спеках, удержание по часам, приказ трубой до
  Escape, запись IndexedDB по часам, `fog-game:77/:86` — ходьба 10 и 12 с, `feedback-35a`, `verify-51k`, `feedback-50-game:83`
  «камера встала», `landing-game` — темп в `expect`) и «сомнительные» — не трогал по заданию куска (в записанных прогонах не
  падали; на каждую правку кр. 4 требует 20 прогонов под нагрузкой и мутацию). В изменённых тестах этого куска из них
  остались по месту: `feedback-50-n-game:63`, `feedback-50-t-game:67` — выезд панели 1200 мс (группа 8; `slid`);
  `feedback-hit-game` — 1500 мс ходьбы перед «пошёл» (нужен 1 шаг — запас большой); `fog-game:77`, `:86` (группа 13 —
  10 и 12 с ходьбы перед подсчётом пикселей / флажков; второе уже опросом 60 с); `feedback-50-n-game:64` «+» ×3 через 0,3 с
  (сомнительное). Все — в остаток для `out/report.md`.
- **Фильтр `ERR_INSUFFICIENT_RESOURCES`** остался в `ai-battle-game.spec.ts:65` и `soak-game.spec.ts:35` — после В1 его можно
  снять (не в задании куска).
- **Ошибок порта не найдено** (кроме В1). Наблюдение для 6-shell (не ошибка, по смыслу оригинала): щелчок по слоту Load до
  чтения подписей молча теряется — человек этого не заметит (подписи читаются за доли секунды), тесты теперь ждут `settled`.

## Коммиты
`ed316941` (В1: `Resources.load` + тест), `b17a1e74` (В1: фильтр снят), `a2d2a852` (В2: конфиги + тест), `2ad4e6e4` (В3: 38b),
`91e8533a` (В4), отчёт — следующий. `git diff main -- port/src` — только `view/resources.ts`; временных спеков нет.
