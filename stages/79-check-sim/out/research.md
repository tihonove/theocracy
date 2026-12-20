# Этап 79 — набор `npm run check:sim`: признак, состав, времена

## Коротко
- `npm run check:sim` — быстрые сверки: **все** файлы тестов с признаком сверки (записи эталона и `work/`, снимки,
  симуляция или вся игра через `AppSession` на файлах игры, тесты под `skipIf`/`runIf`), **в том числе файлы `check:ci`**:
  там файлы игры и `work/` спрятаны, и сверки этих файлов пропускаются (заход 2, вердикт валидатора: 150 пропусков в 30
  файлах `CI_SET`). Кроме долгих (`SLOW`); два воркера, ≤ 15 мин (замеры ниже). `npm run check:sim:all` — долгая часть
  (`SLOW`). Набор перед досрочной сдачей правки симуляции = `check:ci` (там tsc) + `check:sim`; `check:sim:all` и полный
  `check` — перед валидатором.
- Набор **вычисляется на лету** по тексту тестов (`port/tests/sim-set.ts`) — новый файл сверки сам попадает в
  `check:sim` (по умолчанию — в быструю часть). Сторож — `port/tests/sim-set.test.ts` (в `check:ci`).
- Вне обоих наборов — 5 файлов платформы и вида без признака (таблица в конце); идут только в полном check.
- Состав в таблицах ниже — на дату пересоздания (`src/report.ts`); актуальный — `npm run check:sim -- --list`. Точные
  числа сторож не сверяет: новый тест соседнего этапа не должен ронять `check:ci` из-за этой таблицы.
- Код игры и сверки не менялись.

## Признак (критерий 1)
Файл `port/tests/**/*.test.ts` (кроме `tests/full/` — живой эталон) входит в набор, если **код** файла (без комментариев:
лексер `tests/lib/scan.ts` — строки, имена, импорты) или код его локальных библиотек (относительные импорты внутри
`tests/`, транзитивно) несёт хоть один признак из `SIGNS`. Есть ли файл в `CI_SET`, не важно (заход 2): файл `check:ci` с
признаком идёт и в `check:sim` — дублирование дёшево (весь CI-набор ~35 с), а угадывать по тексту, какие тесты в CI
пропускаются, ненадёжно. Признаки — таблица в блоке ниже; по смыслу три вида:

1. **Записи эталона и снимки** (`work`, `records`, `manifest`, `oracle-states`, `data`, `snapshot`): тест читает общий
   `work/` (всё в нём снято с эталона: сохранения, прогоны, кадры), записи `stages/*/out/records*`, манифесты записей и
   кадров (`manifest-*.sha256`, `refs`), состояния эталона `port/states/oracle`, выжимки записей `tests/data/*.json`, снимки
   (`toMatchSnapshot`, `__snapshots__`). Хэши состояний в порте сверяются через эти же записи и манифесты.
2. **Симуляция** (`sim`, `app`): тест импортирует модуль слоя `sim` из таблицы `src/modules.ts` (core, states, economy,
   combat, magic, realm, ai, ai-tactics, missions) или гоняет всю игру через `AppSession` (новая партия, такты, миссии — на
   файлах игры). Числа таких тестов по правилу «Тесты» корневого `CLAUDE.md` — сверенные в эталоне (таблицы `verified.md`,
   ✅) или по коду оригинала; правка симуляции сдвигает их. Без `sim` набор не покрывал бы набор-шаблон sprint-8 (`combat*`,
   `economy*`, `magic*`, `ai*` — в основном юниты формул на данных игры). `app` добавлен в заходе 2 (замечание валидатора):
   11 файлов на `AppSession` + `diskFiles()` были вне наборов, хотя правка симуляции их сдвигает (`feedback-38a` — по сути
   сверка с числами эталона e38-slider). Решено без человека: признак шире буквы «читает записи», но это ровно то, что
   ломали правки симуляции в спринте 7.
3. **Условный пропуск** (`skipif`): в коде есть `skipIf`/`runIf` (обычно по наличию файлов игры или `work/`). В `check:ci`
   такой тест молча пропускается; в `check:sim` он идёт с файлами. Так в набор попали и 4 файла платформы (`music-*`,
   `video61`: сверки с настоящими образами диска и дорожками) — иначе их пропуски не шли бы нигде, кроме полного check.
   Это же закрывает пробу валидатора «сверка под `skipIf` добавлена в `ci-set.ts`» статически.

Исключение из переноса признака (`NO_PROPAGATE`) одно: `tests/lib/data.ts` — словарь путей (`workDir`/`workFile` рядом с
`gameFile`); импортёр получает признак `work` только по именам, которые сам из него берёт. Иначе любой тест, читающий только
файл игры через `gameFile`, считался бы читающим `work/`.

**Чего признак не видит** (известное ограничение, записано и в `assumptions.md`): путь к записи, собранный по кускам так, что
в коде нет ни строки пути, ни признакового имени (например `join(dir, 'da' + 'ta')` или
`join(homedir(), 'workspace', 'theocracy', 'wo' + 'rk')`). Для `tests/data/*.json` и `tests/__snapshots__/*` сторож ловит это
с другой стороны: каждая запись и каждый снимок должны читаться хоть одним файлом наборов (проба ниже). Для `work/` и
`records` такой обратной проверки нет (их не перечислить из git: `work/` вне git, записей — тысячи); такой тест попадёт в
набор, только если у него есть другой признак (`sim`, `app`, `skipif`). Дёшево не закрывается — оставлено ограничением.

## Деление (критерий 3)
Сумма времён файлов набора в полном прогоне (два воркера) — 3157 с; стена ≈ 0,57 × сумма (полный прогон: 1842 с стены на
3360 с суммы; первый замер check:sim — 921 с на 1552 с) ≈ 30 мин: в 15 мин не укладывается. Деление:
- **`check:sim`** — всё с признаком, кроме `SLOW`: сверки с записями эталона (`*-oracle*`, `verify-*`, `feedback-*`,
  `realm-oracle-*`, `missions-records*`, `team-*`, `tails3-*`), сквозные партии (`playthrough/` — цепочки, куски, b32,
  port-save, soak), снимки лабораторий аспектов (`combat-lab`, `magic-lab`, `anim-lab`, …), юниты симуляции на данных игры.
  Сумма ≈ 1167 с; замеры — 10,9 и 11,5 мин стены.
- **`check:sim:all`** — `SLOW` (28 файлов, сумма ≈ 1990 с; замер — 15,4 мин стены): самые долгие файлы, ловящие в основном поломки
  **вида, ввода, звука, платформы**, а не правил: матрицы «вид × состояние каталога» (`shell-lab-matrix`, `panels-lab`,
  `realm-panels-lab`, `windows-lab`, `lab-catalog`, `playthrough/lab-smoke`), равенство кэшей (`combat-grid-cache`,
  `terrain-cache`), счётчики скорости (`perf72-guard`), кадры вида (`province-view`, `feedback-69-circles-frames`,
  `wide-*`, `view-intro`, `app-frame-version`, `lab-frame-views`), ввод (`hotkeys-69-web`, `input-province`), звук
  (`p2-sound`, `p3-sound`, `sound/scenarios`, `sound/lab`), образы диска (`platform/disc-real`), виды лабораторий
  (`economy-lab`, `magic-exact-lab`, `playthrough-lab`) и перебор назначений `pyramid-priest-76-assign` (85 с; ту же правку
  ловят `pyramid-priest-76-oracle`/`-game` в быстрой части). Причина и время — у каждой строки `SLOW`.
- Первый вариант (15 файлов в `SLOW`) дал 921 с стены под чужой нагрузкой (load average до 7,8) — больше 15 мин; в `SLOW`
  добавлены 13 файлов вида/ввода/звука (≈ 211 с суммы).
- Новый файл сверки в `SLOW` сам не попадает: по умолчанию он в быстрой части. Решено без человека: `check:sim:all` —
  «остальное», а не «всё»; всё вместе — `check:sim` и затем `check:sim:all` (или полный `check`).
- tsc в `check:sim` нет — он в `check:ci`, который идёт первым (набор перед досрочной сдачей = `check:ci` + `check:sim`).

## Замеры `check:sim` (критерий 3)
<!-- замеры:begin -->
Все замеры — под блокировкой эталона, `npm run check:sim` (два воркера), стена — `date` до и после; итог — vitest.

| № | дата, время (UTC) | набор | стена | итог | нагрузка (load average) до → после; память |
|---|---|---|---|---|---|
| 0 | 2026-12-20 03:32–04:03 | полный прогон всех 547 файлов (не check:sim; источник времён по файлам) | 1842 с | 546 ✅, 1 пропуск | — |
| 1 | 2026-12-20 04:11:35–04:26:59 | check:sim, первый вариант (410 файлов, `SLOW` из 15) | 924 с (15,4 мин) | 409 ✅, 1 пропуск | 0,99 → 7,8 (чужие tsc и check:ci основного каталога шли параллельно); свободно 6078 МБ |
| 2 | 2026-12-20 05:58:15–06:09:08 | check:sim, итоговый (397 файлов, `SLOW` из 28) | 653 с (10,9 мин) | 396 ✅, 1 пропуск | 1,41 → 4,86 (свои два воркера; соседних прогонов нет); свободно 6126 МБ |
| 3 | 2026-12-20 06:40:27–06:51:59 | check:sim, итоговый (397 файлов) | 692 с (11,5 мин) | 396 ✅, 1 пропуск | 2,99 → 6,01 (под конец шёл vitest этапа 80 без блокировки); свободно 6012 МБ |
| 4 | 2026-12-20 06:51:59–07:07:20 | check:sim:all (28 файлов) | 921 с (15,4 мин) | 28 ✅ | 6,01 → 3,05 (в начале — тот же vitest этапа 80); свободно 5377 МБ |

Пропуск — `tests/playthrough/soak-dump.test.ts` (выгрузка по переменной окружения, пропускается и в полном прогоне).
Итог: `check:sim` — 10,9 и 11,5 мин (≤ 15 мин, запас ≥ 3,5 мин), `check:sim:all` — 15,4 мин; вместе ≈ 27 мин против
≈ 60 мин полного check с покрытием.
<!-- замеры:end -->

## Проба сторожа (критерий 2)
Пробные файлы создавались в рабочем дереве и удалены (в git их нет). Сторож прогонялся тем же кодом, что
`tests/sim-set.test.ts`.

| проба | что сделано | итог |
|---|---|---|
| 1. новая сверка | `tests/zz-probe-oracle.test.ts` читает `../stages/9-magic/out/records/x.json` | сам попал в `npm run check:sim -- --list`; сторож зелёный (дописывать ничего не надо) |
| 2. сверка, которую признак не видит | `tests/data/zz-probe.json` + `tests/zz-probe-hidden.test.ts` читает её через `join(import.meta.dirname, 'da' + 'ta')` | файла нет в `--list`; сторож **красный**: «запись tests/data/<файл> не читает ни один файл check:ci / check:sim … — назвать файл записи строкой в коде теста или дополнить SIGNS», `got ["zz-probe.json"]` |
| 3. снимок без файла в наборах | каталог `tests/__snapshots__/zz-probe/` | сторож **красный**: «снимок tests/__snapshots__/<имя> без файла в check:ci / check:sim», `got ["zz-probe"]` |
| 4. испорченный `SLOW` | строки `tests/zz-none.test.ts` (нет файла), `tests/zz-noreason.test.ts` с пустой причиной, `tests/random.test.ts` (уже в check:ci) | сторож **красный**: «SLOW: нет файла …», «… — нет причины», «SLOW: tests/random.test.ts уже в check:ci (tests/ci-set.ts) — убрать из SLOW» |

Ещё сторож проверяет: разбиение (каждый файл тестов — ровно в одном из check:ci / check:sim / check:sim:all / вне
наборов), файл с признаком не может оказаться вне наборов, набор-шаблон sprint-8 целиком в наборах, команды в
`package.json`, `vitest.sim.config.ts` берёт набор из `tests/sim-set.ts`, признак на своих примерах (в том числе:
путь записи только в комментарии — не признак).

## Набор-шаблон sprint-8 → check:sim
Шаблон (`tests/playthrough/ late-* b41-* r51-* *-lab lab-catalog perf72-states combat* economy* magic* ai* save.test.ts`) —
172 файла; все в `check:ci` ∪ `check:sim` ∪ `check:sim:all` (проверяет сторож). Что шаблон пропускал и теперь в наборе (по
факту): `*-oracle*` (`realm-oracle-*`, `missions-oracle`, `newgame-oracle`, `scenario-oracle`, `save-oracle`, `punt-oracle`,
`wonderbow-oracle`, `group-g-oracle`, `promote-46-oracle`, `slaves-attack-oracle`, `commanders-77-oracle`,
`pyramid-priest-76-oracle`, `feedback-*-oracle`, `hotkeys-69-*-oracle`), кадры (`*-frames`, `province-view`,
`panels-build`, `help-frames`), `missions-records*`, `team-*`, `tails3-*`, `verify-*`, `feedback-*`, `realm-*`, `panels-*`,
`sound/*`, `platform/disc-real` и др. — полный перечень в таблице ниже.

## Образец блока «Человек ждёт исправления» для промпта менеджера этапа
Вставлен в `sprints/stage-prompt-template.md`; для `stages/80-feedback-17/manager-prompt.md` (файл этапа 80 не трогали) —
готовый текст:

```
- **Человек ждёт исправления.** Как только правка готова, а её тесты и быстрый набор
  `cd port && npm run check:ci -- --maxWorkers=2` (tsc + CI-набор, ~40 с; перед ним `npm run gen:assumptions` и
  `node stages/49-playthrough-3/src/gen-assumptions-all.ts` из корня, если менялись допущения) зелёные, а для правки
  симуляции ещё и сверки с файлами игры (записи эталона, снимки, симуляция; в том числе пропускаемые в check:ci) — `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock
  sh -c "cd port && npm run check:sim"` (два воркера, ≤ 15 мин; правка только вида/ввода/страницы — без него) — **на дереве со
  слитым `main`**, не дожидаясь полного check и валидатора, закоммить и сообщи в sprint-8 строкой «Этап 80: правка <что>
  готова к досрочному слиянию, коммит <хеш>, что проверено, что нет» (хеш проверь `git rev-parse --short HEAD`). Красная
  сверка в `check:sim` — назвать её и правку-виновника; сдвиг «числа известного расхождения» — сказать, ближе к эталону
  или дальше. Менеджер спринта вольёт в `main` и выложит на сайт. Дальше — обычным порядком: влить `main`, полный check,
  e2e, валидатор. Если добавляешь playwright-конфиг — допиши его последним в `port/tests/e2e-configs.test.ts`.
```

## Перечень (генерируется: `node stages/79-check-sim/src/report.ts`)
<!-- sets:begin -->
<!-- Блок пересоздаёт stages/79-check-sim/src/report.ts — руками не править. -->
### Признаки (`port/tests/sim-set.ts`, `SIGNS`)
| признак | что значит | как узнаётся в коде (строки и имена, без комментариев) |
|---|---|---|
| `work` | читает общий work/ — записи, сохранения и кадры, снятые с эталона | строка ~ `THEO_WORK\|workspace\/theocracy\/work(\/\|$)`; имя ~ `^(workDir\|workFile\|workFileStatus\|listedWorkFiles\|readOracleDescs)$` |
| `records` | читает записи эталона stages/*/out/records* | строка ~ `(^\|\/)records(-[\w-]+)?(\/\|$)` |
| `manifest` | сверяет с манифестом записей или кадров эталона (manifest-*.sha256, refs) | строка ~ `manifest-[\w-]+\.sha256\|(^\|\/)refs(\.sha256\|\/\|$)` |
| `oracle-states` | состояния эталона port/states/oracle (файлы — в work/, со сверкой sha256) | строка ~ `states\/oracle`; имя ~ `^(oracleStates\|stateFile\|STATES_DIR)$` |
| `data` | записи, снятые с эталона и сохранённые в tests/data/*.json | строка ~ `(^\|\/)data\/[\w.-]+\.json$` |
| `snapshot` | снимок (регрессия картинки или чисел): toMatchSnapshot / __snapshots__ | строка ~ `__snapshots__`; имя ~ `^(toMatchSnapshot\|toMatchFileSnapshot\|toMatchInlineSnapshot)$` |
| `sim` | гоняет модуль симуляции (src/modules.ts, слой sim) на данных игры: числа — сверенные в эталоне (verified.md, записи) или по коду оригинала | импорт ~ `^(src/core\|states\|src/economy\|src/combat\|src/magic\|src/realm\|src/ai\|src/ai/tactics\|src/missions)/` |

Признак библиотеки (`tests/**/*.ts`, относительный импорт, транзитивно) переходит на импортёра; исключения (`NO_PROPAGATE`):
- `tests/lib/data.ts` — словарь путей: workDir/workFile (work/) рядом с gameFile (только файлы игры); признак — по именам, которые файл из него берёт

### Состав
Всего файлов тестов vitest вне `tests/full/`: **548**. `check:ci`: **106**; `check:sim`: **397**;
`check:sim:all`: **28**; вне наборов: **17**. Из файлов check:sim/check:sim:all только с признаком
`sim` (без записей и снимков) — 108.

Время по файлам — полный прогон vitest (2026-12-20 03:32–04:03, все 547 файлов вне tests/full/, vitest run --maxWorkers=2, стена 1842 с); сумма времён файлов (стена при двух воркерах ≈ 0,57 × сумма):
check:sim — 19.5 мин, check:sim:all — 33.2 мин, check:ci — 2.8 мин, вне наборов — 0.6 мин.
Красные файлы полного прогона: нет.

### check:sim (397 файлов, сумма 19.5 мин)
| файл | признаки (почему в наборе) | время, с | итог полного прогона |
|---|---|---|---|
| `tests/ai-commands.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/ai-empire.test.ts` | sim, work (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 0.7 | ✅ |
| `tests/ai-formulas.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 0.1 | ✅ |
| `tests/ai-lab.test.ts` | sim, snapshot, work (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 5.8 | ✅ |
| `tests/ai-men.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 0.8 | ✅ |
| `tests/ai-oracle-enter.test.ts` | records, sim, work (через lib/ai-e1.ts, lib/ai-oracle.ts, lib/ai.ts, lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.7 | ✅ |
| `tests/ai-oracle-records.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai.ts, lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.7 | ✅ |
| `tests/ai-oracle-trace.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 4.3 | ✅ |
| `tests/ai-tactics-attack-oracle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics-replay.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 7.8 | ✅ |
| `tests/ai-tactics-clusters-oracle.test.ts` | records, sim, work | 1.2 | ✅ |
| `tests/ai-tactics-enter-oracle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 1.4 | ✅ |
| `tests/ai-tactics-enter-rng.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai.ts, lib/economy.ts, lib/enter-rng.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/ai-tactics-lab.test.ts` | sim, work | 6.0 | ✅ |
| `tests/ai-tactics-patrol-demote.test.ts` | sim, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/ai-tactics-patrol.test.ts` | records, sim, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.2 | ✅ |
| `tests/ai-tactics-play.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 3.6 | ✅ |
| `tests/ai-tactics-process-oracle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics-replay.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 4.5 | ✅ |
| `tests/ai-toy.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 2.3 | ✅ |
| `tests/anim-birds.test.ts` | sim | 3.7 | ✅ |
| `tests/anim-lab.test.ts` | sim, snapshot, work | 8.3 | ✅ |
| `tests/anim-map.test.ts` | sim | 0.3 | ✅ |
| `tests/anim-oracle.test.ts` | sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 6.9 | ✅ |
| `tests/anim-priest.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.6 | ✅ |
| `tests/anim-ufo-wire.test.ts` | sim | 0.0 | ✅ |
| `tests/anim-ufo.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.5 | ✅ |
| `tests/app-flow.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 4.1 | ✅ |
| `tests/app-pause-race.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/app-shell.test.ts` | work (через lib/shell-frames.ts) | 0.9 | ✅ |
| `tests/app-slots-race.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/armoury-daysleft-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/b41-lab.test.ts` | manifest, work | 0.3 | ✅ |
| `tests/b41-missions.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/b41.ts, lib/economy.ts, lib/late.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 7.3 | ✅ |
| `tests/battle-exact-lab.test.ts` | manifest, sim, snapshot, work | 11.2 | ✅ |
| `tests/bldsel.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.0 | ✅ |
| `tests/camp.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.3 | ✅ |
| `tests/combat-appear-forest.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.1 | ✅ |
| `tests/combat-battles-oracle.test.ts` | sim, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 7.5 | ✅ |
| `tests/combat-battlestat-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.9 | ✅ |
| `tests/combat-capture-oracle.test.ts` | sim, work (через lib/battles.ts, lib/capture-oracle.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 16.9 | ✅ |
| `tests/combat-capture.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.7 | ✅ |
| `tests/combat-dragon-oracle.test.ts` | records, sim, work (через lib/dragon-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/combat-dragon.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.1 | ✅ |
| `tests/combat-economy-route.test.ts` | sim, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.5 | ✅ |
| `tests/combat-end.test.ts` | sim, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 6.3 | ✅ |
| `tests/combat-fight.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/combat-formulas.test.ts` | sim (через lib/combat.ts, lib/economy.ts) | 1.0 | ✅ |
| `tests/combat-game.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.0 | ✅ |
| `tests/combat-gameover-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.6 | ✅ |
| `tests/combat-heroes-items.test.ts` | sim (через lib/combat.ts, lib/economy.ts) | 1.2 | ✅ |
| `tests/combat-lab.test.ts` | sim, snapshot, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 11.8 | ✅ |
| `tests/combat-leave.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.0 | ✅ |
| `tests/combat-lightning.test.ts` | sim (через lib/combat.ts, lib/economy.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/combat-manifests.test.ts` | manifest, work | 1.2 | ✅ |
| `tests/combat-manrefs.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.6 | ✅ |
| `tests/combat-move.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.9 | ✅ |
| `tests/combat-orders-oracle.test.ts` | sim, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/orders-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.0 | ✅ |
| `tests/combat-owner-oracle.test.ts` | sim, work (через lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/combat-panels-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/combat-rng-sources.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/combat-route.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.5 | ✅ |
| `tests/combat-routes-oracle.test.ts` | sim, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 5.4 | ✅ |
| `tests/combat-squad.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 9.9 | ✅ |
| `tests/combat-verified.test.ts` | sim (через lib/combat.ts, lib/economy.ts) | 0.1 | ✅ |
| `tests/combat-walk-exact.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.0 | ✅ |
| `tests/command-augment.test.ts` | sim | 0.1 | ✅ |
| `tests/commanders-77-castes.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.1 | ✅ |
| `tests/commanders-77-fight.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/commanders-77-oracle.test.ts` | data, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 29.0 | ✅ |
| `tests/commanders-77.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.4 | ✅ |
| `tests/credits.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.7 | ✅ |
| `tests/dragon-lab.test.ts` | sim, snapshot, work | 4.3 | ✅ |
| `tests/economy-armoury.test.ts` | sim (через lib/economy.ts) | 0.3 | ✅ |
| `tests/economy-buildings.test.ts` | sim (через lib/economy.ts) | 0.1 | ✅ |
| `tests/economy-commands.test.ts` | sim (через lib/economy.ts) | 0.5 | ✅ |
| `tests/economy-food-window.test.ts` | sim (через lib/economy.ts) | 0.2 | ✅ |
| `tests/economy-formulas.test.ts` | sim (через lib/economy.ts) | 0.0 | ✅ |
| `tests/economy-frame.test.ts` | sim (через lib/economy.ts) | 0.5 | ✅ |
| `tests/economy-governor.test.ts` | sim (через lib/economy.ts) | 0.4 | ✅ |
| `tests/economy-job-slider.test.ts` | sim | 1.2 | ✅ |
| `tests/economy-manifests.test.ts` | manifest, work | 0.4 | ✅ |
| `tests/economy-men.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/oracle.ts) | 1.3 | ✅ |
| `tests/economy-oracle-b3.test.ts` | sim, work (через lib/economy-oracle.ts) | 5.0 | ✅ |
| `tests/economy-oracle.test.ts` | manifest, sim, work (через lib/economy-oracle.ts) | 4.8 | ✅ |
| `tests/economy-panels-frames.test.ts` | manifest, sim, work (через lib/bld-sets.ts, lib/panel-cases.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 7.6 | ✅ |
| `tests/economy-panels-play.test.ts` | sim | 0.6 | ✅ |
| `tests/economy-panels.test.ts` | sim, work | 7.2 | ✅ |
| `tests/economy-place.test.ts` | oracle-states, sim, snapshot, work (через lib/province-frames.ts, lib/save-manifest.ts, lib/shell-frames.ts) | 6.2 | ✅ |
| `tests/economy-play.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.3 | ✅ |
| `tests/economy-province-rate.test.ts` | sim (через lib/economy.ts) | 0.2 | ✅ |
| `tests/economy-sim.test.ts` | sim (через lib/economy.ts) | 0.8 | ✅ |
| `tests/economy-verified.test.ts` | sim (через lib/economy.ts) | 0.9 | ✅ |
| `tests/far-order-e2.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/far-orders-lab.test.ts` | sim, work | 1.1 | ✅ |
| `tests/far-select.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.1 | ✅ |
| `tests/feedback-34b.test.ts` | sim, work | 2.1 | ✅ |
| `tests/feedback-35a.test.ts` | sim, work | 2.6 | ✅ |
| `tests/feedback-35b-place.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.7 | ✅ |
| `tests/feedback-35b.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 3.5 | ✅ |
| `tests/feedback-36a.test.ts` | oracle-states, records, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 7.7 | ✅ |
| `tests/feedback-36b.test.ts` | oracle-states, sim, work (через lib/newgame-oracle.ts, lib/oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 4.1 | ✅ |
| `tests/feedback-37.test.ts` | sim, work | 9.0 | ✅ |
| `tests/feedback-38a-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.5 | ✅ |
| `tests/feedback-38b.test.ts` | sim, work | 3.5 | ✅ |
| `tests/feedback-39a-branches.test.ts` | sim, work (через lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.9 | ✅ |
| `tests/feedback-39a-reach.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/newgame-oracle.ts, lib/oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.2 | ✅ |
| `tests/feedback-39a-school.test.ts` | sim, work | 3.9 | ✅ |
| `tests/feedback-39a-states.test.ts` | sim, work | 3.9 | ✅ |
| `tests/feedback-39a.test.ts` | oracle-states, sim, work (через lib/newgame-oracle.ts, lib/oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 5.0 | ✅ |
| `tests/feedback-39b.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 9.9 | ✅ |
| `tests/feedback-39c-oracle.test.ts` | sim, work | 11.8 | ✅ |
| `tests/feedback-39c-pipe.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 5.5 | ✅ |
| `tests/feedback-39c-states.test.ts` | sim, work | 1.4 | ✅ |
| `tests/feedback-39c.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.8 | ✅ |
| `tests/feedback-47-lair.test.ts` | sim (через lib/economy.ts) | 1.0 | ✅ |
| `tests/feedback-47-oracle.test.ts` | oracle-states, sim, work (через lib/economy-oracle.ts, lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 27.7 | ✅ |
| `tests/feedback-47-states.test.ts` | sim, work (через lib/economy-oracle.ts) | 3.1 | ✅ |
| `tests/feedback-48-states.test.ts` | sim, work (через lib/economy-oracle.ts) | 3.0 | ✅ |
| `tests/feedback-48.test.ts` | sim (через lib/economy.ts) | 0.2 | ✅ |
| `tests/feedback-50-hutwait.test.ts` | sim, work | 5.1 | ✅ |
| `tests/feedback-50-k-tail.test.ts` | sim (через lib/economy.ts) | 0.0 | ✅ |
| `tests/feedback-50-k-wave.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.1 | ✅ |
| `tests/feedback-50-k.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.7 | ✅ |
| `tests/feedback-50-k11.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.3 | ✅ |
| `tests/feedback-50-mut-enter.test.ts` | sim, work (через lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.7 | ✅ |
| `tests/feedback-50-mut-exit.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/feedback-50-mut-orders.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/feedback-50-mut-seams.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.3 | ✅ |
| `tests/feedback-50-mut-work.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/feedback-50-n.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.5 | ✅ |
| `tests/feedback-50-n13.test.ts` | sim, work | 2.0 | ✅ |
| `tests/feedback-50-n16.test.ts` | sim, work (через lib/economy.ts) | 2.1 | ✅ |
| `tests/feedback-50-ranchfull.test.ts` | sim | 7.7 | ✅ |
| `tests/feedback-50-squad.test.ts` | sim, work | 1.3 | ✅ |
| `tests/feedback-50-states.test.ts` | sim, work | 3.2 | ✅ |
| `tests/feedback-50-t12.test.ts` | sim, work | 4.8 | ✅ |
| `tests/feedback-60-27-screens.test.ts` | sim | 4.7 | ✅ |
| `tests/feedback-62-30.test.ts` | work | 0.5 | ✅ |
| `tests/feedback-66-33.test.ts` | data, oracle-states, sim, work (через lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/realm.ts, lib/shell-frames.ts) | 2.3 | ✅ |
| `tests/feedback-66-34.test.ts` | data, sim, work (через lib/economy.ts, lib/move.ts) | 5.0 | ✅ |
| `tests/feedback-69-circles.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.4 | ✅ |
| `tests/feedback-71-jeweler.test.ts` | sim, work | 13.4 | ✅ |
| `tests/feedback-71-mitem-game.test.ts` | sim, work | 3.1 | ✅ |
| `tests/feedback-71-spells-fx-lab.test.ts` | sim, snapshot, work (через lib/economy-oracle.ts) | 6.7 | ✅ |
| `tests/feedback-71-spells-fx-oracle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 8.4 | ✅ |
| `tests/feedback-71-spells-fx-sim.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.5 | ✅ |
| `tests/feedback-71-spells-men-lab.test.ts` | sim, snapshot, work (через lib/economy-oracle.ts) | 7.6 | ✅ |
| `tests/feedback-71-spells-men-oracle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 9.4 | ✅ |
| `tests/feedback-71-spells-s-lab.test.ts` | sim, snapshot, work | 9.8 | ✅ |
| `tests/feedback-71-stars1-lab.test.ts` | sim, snapshot, work | 3.4 | ✅ |
| `tests/feedback-71-stars1-oracle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 13.2 | ✅ |
| `tests/feedback-78-48-frames.test.ts` | sim, work (через lib/economy.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/feedback-78-48.test.ts` | sim (через lib/economy.ts) | 0.3 | ✅ |
| `tests/feedback-78-49-oracle.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.1 | ✅ |
| `tests/feedback-78-49.test.ts` | sim, work | 3.3 | ✅ |
| `tests/feedback-fog.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts) | 7.0 | ✅ |
| `tests/feedback-hit.test.ts` | oracle-states, records, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 3.5 | ✅ |
| `tests/feedback-landing.test.ts` | oracle-states, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.1 | ✅ |
| `tests/files.test.ts` | sim | 0.8 | ✅ |
| `tests/food-70.test.ts` | manifest, sim, work (через lib/economy-oracle.ts) | 2.6 | ✅ |
| `tests/food-window-lab.test.ts` | sim, snapshot, work | 1.6 | ✅ |
| `tests/gameend.test.ts` | sim, work (через lib/economy.ts) | 0.3 | ✅ |
| `tests/group-g-oracle.test.ts` | data, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.0 | ✅ |
| `tests/group-g.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.6 | ✅ |
| `tests/help-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.5 | ✅ |
| `tests/help-panels-keys.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/help-spells.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.2 | ✅ |
| `tests/hotkeys-69-keys.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 3.1 | ✅ |
| `tests/hotkeys-69-keys2.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 3.4 | ✅ |
| `tests/hotkeys-69-pause-frame.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/hotkeys-69-spread-oracle.test.ts` | data, sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/hotkeys-69-tab-oracle.test.ts` | data, sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/hover-help.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 3.8 | ✅ |
| `tests/info-help.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.7 | ✅ |
| `tests/keys-layout.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.3 | ✅ |
| `tests/keysel.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 1.5 | ✅ |
| `tests/late-fixes.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/late-lab.test.ts` | manifest, work | 0.5 | ✅ |
| `tests/lightning-lab.test.ts` | sim, snapshot, work | 4.0 | ✅ |
| `tests/magic-cast.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/magic-exact-rules.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/magic-exact.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 41.2 | ✅ |
| `tests/magic-lab.test.ts` | oracle-states, sim, snapshot, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 11.0 | ✅ |
| `tests/magic-mana.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/magic-moon.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/magic-nature.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/magic-oracle-mana.test.ts` | records, sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/magic-oracle-nature-soul.test.ts` | records, sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.9 | ✅ |
| `tests/magic-oracle-stars.test.ts` | records, sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.7 | ✅ |
| `tests/magic-oracle.test.ts` | records, sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 1.2 | ✅ |
| `tests/magic-pyramid.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/magic-soul.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/magic-stars.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 1.0 | ✅ |
| `tests/magic-sun.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.9 | ✅ |
| `tests/magic-vampire.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.9 | ✅ |
| `tests/manifests.test.ts` | manifest, oracle-states, work (через lib/oracle.ts) | 0.2 | ✅ |
| `tests/missions-app.test.ts` | sim | 1.9 | ✅ |
| `tests/missions-body.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/missions-daily.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.6 | ✅ |
| `tests/missions-dragon.test.ts` | sim, work (через lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/missions-lab.test.ts` | sim, snapshot, work | 2.2 | ✅ |
| `tests/missions-machine.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.9 | ✅ |
| `tests/missions-oracle.test.ts` | sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/missions-province.test.ts` | records, sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.9 | ✅ |
| `tests/missions-records-province.test.ts` | records, sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/missions-records.test.ts` | records, sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.5 | ✅ |
| `tests/missions-spain.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/missions-windows-layout.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/msgbar-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.3 | ✅ |
| `tests/msgbar-lab.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.6 | ✅ |
| `tests/msgbar-session.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 1.6 | ✅ |
| `tests/msgbar.test.ts` | sim | 0.1 | ✅ |
| `tests/newgame-oracle.test.ts` | oracle-states, sim, work (через lib/newgame-oracle.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts) | 19.4 | ✅ |
| `tests/newgame.test.ts` | oracle-states, sim, work (через lib/oracle.ts) | 1.1 | ✅ |
| `tests/oracle-fields.test.ts` | oracle-states, sim, work (через lib/oracle.ts) | 1.2 | ✅ |
| `tests/panels-a5-commands.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.9 | ✅ |
| `tests/panels-a5-frames.test.ts` | sim, work (через lib/panel-cases.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, panels-frames.test.ts) | 4.7 | ✅ |
| `tests/panels-bld-classes.test.ts` | sim | 0.8 | ✅ |
| `tests/panels-bld-frames.test.ts` | sim, work (через lib/bld-sets.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.1 | ✅ |
| `tests/panels-build.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/panels-building.test.ts` | sim | 0.7 | ✅ |
| `tests/panels-buttons.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.8 | ✅ |
| `tests/panels-commands.test.ts` | sim | 1.5 | ✅ |
| `tests/panels-frames.test.ts` | sim, work (через lib/panel-cases.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.7 | ✅ |
| `tests/panels-group.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/panels-info-windows.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.7 | ✅ |
| `tests/panels-info.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.0 | ✅ |
| `tests/panels-man.test.ts` | sim | 0.6 | ✅ |
| `tests/panels-manifests.test.ts` | manifest, work | 0.6 | ✅ |
| `tests/panels-special.test.ts` | sim, work (через lib/economy.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.5 | ✅ |
| `tests/panels-targets.test.ts` | sim, work (через lib/panel-cases.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 5.5 | ✅ |
| `tests/panels-v1-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/v1.ts) | 2.7 | ✅ |
| `tests/panels-v1.test.ts` | sim | 2.4 | ✅ |
| `tests/panels-v2-ceremony.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/panels-v2-trash.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/trade-replay.ts) | 1.7 | ✅ |
| `tests/params.test.ts` | sim | 0.1 | ✅ |
| `tests/perf72-states.test.ts` | data, sim, work (через lib/perf72.ts) | 29.0 | ✅ |
| `tests/placemen.test.ts` | oracle-states, sim, work (через lib/newgame-oracle.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-cases.ts, lib/province-frames.ts, lib/shell-frames.ts) | 5.3 | ✅ |
| `tests/playthrough/c0-start.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.1 | ✅ |
| `tests/playthrough/c1-march.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.2 | ✅ |
| `tests/playthrough/c2-battle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.9 | ✅ |
| `tests/playthrough/c3-spell.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.7 | ✅ |
| `tests/playthrough/c4-year.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.3 | ✅ |
| `tests/playthrough/c5-port-save.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.4 | ✅ |
| `tests/playthrough/c6-years.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.3 | ✅ |
| `tests/playthrough/p2-b32.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 22.9 | ✅ |
| `tests/playthrough/p2-c5-port-save.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.4 | ✅ |
| `tests/playthrough/p2-chain.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 3.8 | ✅ |
| `tests/playthrough/p2-chunks.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 2.8 | ✅ |
| `tests/playthrough/p2-fixes.test.ts` | oracle-states, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.0 | ✅ |
| `tests/playthrough/p3-b32.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 20.2 | ✅ |
| `tests/playthrough/p3-c5-port-save.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.3 | ✅ |
| `tests/playthrough/p3-chain.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 4.1 | ✅ |
| `tests/playthrough/p3-chunks.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 3.8 | ✅ |
| `tests/playthrough/p3-enter.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.2 | ✅ |
| `tests/playthrough/play-chain.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.7 | ✅ |
| `tests/playthrough/soak-browser-known.test.ts` | oracle-states, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 12.4 | ✅ |
| `tests/playthrough/soak-dump.test.ts` | sim, work (через playthrough/lib/soak-gen.ts, playthrough/lib/soak-run.ts, playthrough/lib/soak-world.ts) | 0.0 | ✅ |
| `tests/playthrough/soak-known.test.ts` | manifest, sim, work (через playthrough/lib/soak-world.ts) | 0.8 | ✅ |
| `tests/playthrough/soak.test.ts` | sim (через playthrough/lib/soak-gen.ts, playthrough/lib/soak-run.ts, playthrough/lib/soak-world.ts) | 20.5 | ✅ |
| `tests/playthrough/win-path.test.ts` | oracle-states, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/late.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.1 | ✅ |
| `tests/plugins.test.ts` | work | 0.9 | ✅ |
| `tests/port-saves.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/promote-46-oracle.test.ts` | sim, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.9 | ✅ |
| `tests/promote-46.test.ts` | sim, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.2 | ✅ |
| `tests/province-fog.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/province-frame-pace.test.ts` | sim | 1.2 | ✅ |
| `tests/province-panel.test.ts` | sim, work (через lib/province-cases.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/province-radar.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 2.3 | ✅ |
| `tests/province-unit.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 1.8 | ✅ |
| `tests/province-walk.test.ts` | records, sim, work (через lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/shell-frames.ts) | 7.1 | ✅ |
| `tests/punt-lab.test.ts` | sim, snapshot, work | 3.8 | ✅ |
| `tests/punt-oracle.test.ts` | manifest, sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 4.2 | ✅ |
| `tests/punt.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/pyramid-priest-76-game.test.ts` | sim, work (через lib/economy.ts) | 23.6 | ✅ |
| `tests/pyramid-priest-76-oracle.test.ts` | data, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/slaves-attack.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.2 | ✅ |
| `tests/pyramid-priest-76.test.ts` | sim (через lib/economy.ts) | 1.3 | ✅ |
| `tests/r51-frame.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/b41.ts, lib/economy.ts, lib/late.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.6 | ✅ |
| `tests/realm-app.test.ts` | sim | 0.1 | ✅ |
| `tests/realm-autobattle.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/realm-cargo.test.ts` | sim, work (через lib/economy.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/realm-commands.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/realm-diplomacy.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/realm-events.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 6.3 | ✅ |
| `tests/realm-lab.test.ts` | sim, work (через lib/realm-data.ts, lib/shell-frames.ts) | 0.6 | ✅ |
| `tests/realm-move.test.ts` | sim, work (через lib/economy.ts, lib/realm-data.ts, lib/realm.ts) | 0.6 | ✅ |
| `tests/realm-oracle-battles.test.ts` | records, sim, work (через lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.9 | ✅ |
| `tests/realm-oracle-diplomacy.test.ts` | records, sim, work (через lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/realm-oracle-routes.test.ts` | manifest, records, sim, work (через lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 2.2 | ✅ |
| `tests/realm-oracle-time.test.ts` | records, sim, work (через lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/realm-panels-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts) | 4.4 | ✅ |
| `tests/realm-panels.test.ts` | sim, work (через lib/realm-data.ts) | 1.9 | ✅ |
| `tests/realm-states.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 2.3 | ✅ |
| `tests/realm-trade-flow.test.ts` | sim, work | 1.2 | ✅ |
| `tests/realm-trade-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/shell-frames.ts, lib/trade-replay.ts) | 3.7 | ✅ |
| `tests/realm-trade-lab.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/trade-replay.ts) | 1.4 | ✅ |
| `tests/realm-unit-marks.test.ts` | records, sim, work (через lib/economy.ts, lib/realm-data.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 1.6 | ✅ |
| `tests/realm-view.test.ts` | sim, work (через lib/realm-data.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/realm75-pace-state.test.ts` | sim | 0.5 | ✅ |
| `tests/save-normalize.test.ts` | sim | 0.3 | ✅ |
| `tests/save-oracle.test.ts` | oracle-states, sim, work (через lib/oracle.ts) | 1.4 | ✅ |
| `tests/save.test.ts` | sim, snapshot, work (через lib/save-manifest.ts) | 12.7 | ✅ |
| `tests/saveload-view.test.ts` | sim, work (через lib/shell-frames.ts) | 2.4 | ✅ |
| `tests/scenario-oracle.test.ts` | oracle-states, sim, work (через lib/oracle.ts) | 2.5 | ✅ |
| `tests/seams.test.ts` | sim | 0.3 | ✅ |
| `tests/selbit.test.ts` | sim, work | 0.1 | ✅ |
| `tests/shell-manifests.test.ts` | manifest, work | 0.3 | ✅ |
| `tests/side-slide-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.3 | ✅ |
| `tests/side-slide-lab.test.ts` | sim | 1.7 | ✅ |
| `tests/slaves-attack-oracle.test.ts` | data, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/slaves-attack.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 15.6 | ✅ |
| `tests/slaves-attack-states.test.ts` | sim, work | 4.6 | ✅ |
| `tests/slaves-attack.test.ts` | data, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/slaves-attack.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.1 | ✅ |
| `tests/smooth-camera-sim.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 4.5 | ✅ |
| `tests/smooth-camera.test.ts` | sim | 1.7 | ✅ |
| `tests/smooth-scroll-mut53.test.ts` | sim | 5.5 | ✅ |
| `tests/sound/buildings.test.ts` | sim | 0.1 | ✅ |
| `tests/sound/channels.test.ts` | records (через sound/lib.ts) | 0.0 | ✅ |
| `tests/sound/dragon.test.ts` | sim, work | 1.0 | ✅ |
| `tests/sound/extract-sync.test.ts` | records (через sound/lib.ts) | 4.3 | ✅ |
| `tests/sound/module.test.ts` | records, sim (через sound/lib.ts) | 2.2 | ✅ |
| `tests/sound/music-app.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.4 | ✅ |
| `tests/sound/music-lab.test.ts` | sim, snapshot, work | 4.2 | ✅ |
| `tests/sound/page-ui.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.8 | ✅ |
| `tests/sound/shell-sounds-40.test.ts` | records, sim, work (через lib/economy-oracle.ts, lib/economy.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 3.0 | ✅ |
| `tests/sound/sound-40-lab.test.ts` | sim, work | 1.1 | ✅ |
| `tests/sound/webaudio.test.ts` | sim | 0.4 | ✅ |
| `tests/state.test.ts` | sim, work | 0.5 | ✅ |
| `tests/step.test.ts` | sim | 5.5 | ✅ |
| `tests/tails-74-lab.test.ts` | sim, snapshot, work | 1.8 | ✅ |
| `tests/tails-74-mitem.test.ts` | sim, work | 6.8 | ✅ |
| `tests/tails-saves.test.ts` | sim, work | 0.6 | ✅ |
| `tests/tails3-catalog.test.ts` | work | 0.8 | ✅ |
| `tests/tails3-far-spell.test.ts` | data, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/tails3.ts) | 4.3 | ✅ |
| `tests/tails3-lab.test.ts` | sim, snapshot | 0.7 | ✅ |
| `tests/tails3-men-scroll.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/tails3.ts) | 0.3 | ✅ |
| `tests/tails3-realm-help.test.ts` | work (через lib/tails3-realm.ts, lib/tails3.ts) | 1.3 | ✅ |
| `tests/tails3-realm-lab.test.ts` | sim | 1.3 | ✅ |
| `tests/tails3-trade-index.test.ts` | sim | 0.2 | ✅ |
| `tests/team-lab.test.ts` | sim, snapshot | 1.2 | ✅ |
| `tests/team-window.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts) | 8.2 | ✅ |
| `tests/team.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 1.6 | ✅ |
| `tests/tent-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/tent-hand.test.ts` | sim | 2.2 | ✅ |
| `tests/tent-lab.test.ts` | sim, work | 0.9 | ✅ |
| `tests/upload.test.ts` | sim | 1.6 | ✅ |
| `tests/verify-41a-annex.test.ts` | manifest, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/late.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.1 | ✅ |
| `tests/verify-41a.test.ts` | sim (через lib/economy.ts) | 0.2 | ✅ |
| `tests/verify-41d-lab.test.ts` | manifest, work | 0.7 | ✅ |
| `tests/verify-41d-units.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/d41.ts, lib/economy.ts, lib/late.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.7 | ✅ |
| `tests/verify-41g-fog.test.ts` | records, sim, work (через lib/g41-fog.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/verify-41g-lab.test.ts` | manifest, sim, work | 0.5 | ✅ |
| `tests/verify-41g-m11.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.1 | ✅ |
| `tests/verify-41g-m3.test.ts` | records, sim, work (через lib/ai.ts, lib/economy.ts, lib/g41-fog.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/verify-41g-rclick-grid.test.ts` | oracle-states, records, sim, work (через lib/g41-fog.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/verify-41g-rclick.test.ts` | oracle-states, records, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/verify-41m-gate.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/verify-41m-realm.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/verify-41m-view.test.ts` | sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/verify-41m.test.ts` | oracle-states, sim, work (через lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/missions.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/realm.ts, lib/shell-frames.ts) | 1.6 | ✅ |
| `tests/verify-41v-jaguar.test.ts` | sim, work (через lib/economy-oracle.ts) | 0.0 | ✅ |
| `tests/verify-41v-lab.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/v41-magic.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 9.5 | ✅ |
| `tests/verify-41v-magic.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/v41-magic.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 23.1 | ✅ |
| `tests/verify-41v-spellsel.test.ts` | records, sim, work (через lib/economy-oracle.ts) | 0.0 | ✅ |
| `tests/verify-51-merge52.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 1.3 | ✅ |
| `tests/verify-51-mut-app.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 0.9 | ✅ |
| `tests/verify-51-mut.test.ts` | sim, work (через lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/verify-51-mut2.test.ts` | sim, work (через lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/missions.ts, lib/move.ts, lib/realm.ts) | 0.5 | ✅ |
| `tests/verify-51-mut3-app.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.0 | ✅ |
| `tests/verify-51-mut3.test.ts` | sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/verify-51-mut4.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/verify-51e-emulate.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/e51.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.0 | ✅ |
| `tests/verify-51e-lab.test.ts` | manifest, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/e51.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.5 | ✅ |
| `tests/verify-51k-ghost.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/verify-51k-lab.test.ts` | manifest, sim, work | 1.0 | ✅ |
| `tests/verify-51k-wall.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/k51.ts, lib/late.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 5.3 | ✅ |
| `tests/verify-51t-fog.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/t51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.7 | ✅ |
| `tests/verify-51t-hover.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/t51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.0 | ✅ |
| `tests/verify-51t-lab.test.ts` | manifest, work | 1.5 | ✅ |
| `tests/verify-51t-livefog.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.9 | ✅ |
| `tests/verify-51t-nodes.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/t51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.3 | ✅ |
| `tests/verify-51t-order.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.0 | ✅ |
| `tests/verify-51ya-fog.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/t51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 19.6 | ✅ |
| `tests/verify-51ya-jaguars.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/ya51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 9.1 | ✅ |
| `tests/verify-51ya-lab.test.ts` | manifest, work | 0.3 | ✅ |
| `tests/video61-cues.test.ts` | sim | 0.0 | ✅ |
| `tests/video61-session.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 2.8 | ✅ |
| `tests/view-menu.test.ts` | manifest, work (через lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/warn-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.5 | ✅ |
| `tests/warn-session.test.ts` | sim, work (через lib/oracle-replay.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 4.8 | ✅ |
| `tests/web-mode.test.ts` | sim | 0.2 | ✅ |
| `tests/wide-layout.test.ts` | sim | 3.2 | ✅ |
| `tests/wide-merge51.test.ts` | sim | 2.4 | ✅ |
| `tests/wide-sim.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 3.7 | ✅ |
| `tests/windows-cursors.test.ts` | sim, work (через lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts, lib/windows.ts) | 3.9 | ✅ |
| `tests/windows-editrow.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts) | 2.5 | ✅ |
| `tests/windows-exit.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts, lib/windows.ts) | 3.9 | ✅ |
| `tests/wonderbow-lab.test.ts` | sim, snapshot, work | 1.8 | ✅ |
| `tests/wonderbow-oracle.test.ts` | manifest, sim, work (через lib/economy-oracle.ts, lib/wonderbow-oracle.ts) | 1.9 | ✅ |

### check:sim:all (28 файлов, сумма 33.2 мин) — список `SLOW`
| файл | признаки (почему в наборе) | время, с | итог полного прогона | почему в :all |
|---|---|---|---|---|
| `tests/app-frame-version.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 15.4 | ✅ | версия кадра AppSession (когда перерисовывать — вид), 15 с |
| `tests/combat-grid-cache.test.ts` | sim, work (через lib/economy.ts) | 243.5 | ✅ | кэш сетки = построенной заново (оптимизация, не правило), 244 с |
| `tests/economy-lab.test.ts` | sim, snapshot, work | 26.4 | ✅ | вид лаборатории экономики и снимки таблиц; правила ловят economy-* и сверки в быстром наборе, 26 с |
| `tests/feedback-69-circles-frames.test.ts` | data, sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 51.0 | ✅ | кадры кружков отряда против эталона (вид), 51 с |
| `tests/hotkeys-69-web.test.ts` | oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts) | 37.7 | ✅ | клавиши в классике и веб-режиме (ввод), 38 с |
| `tests/input-province.test.ts` | sim | 7.3 | ✅ | ввод провинции → камера и выделение (ввод), 7 с |
| `tests/lab-catalog.test.ts` | sim, work | 260.9 | ✅ | каталог состояний и сессия лаборатории по всем состояниям, 261 с |
| `tests/lab-frame-views.test.ts` | sim | 7.0 | ✅ | виды-кадры лаборатории на подставном canvas (вид), 7 с |
| `tests/magic-exact-lab.test.ts` | manifest, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 23.6 | ✅ | вид лаборатории «заклинание кадр в кадр»; сама сверка — magic-exact в быстром наборе, 24 с |
| `tests/panels-lab.test.ts` | sim, work | 178.4 | ✅ | матрица «вид панели × состояние каталога» (вид), 178 с |
| `tests/perf72-guard.test.ts` | sim, work (через lib/perf72.ts) | 60.1 | ✅ | счётчики операций на кадр (скорость, не правило), 60 с |
| `tests/platform/disc-real.test.ts` | manifest | 18.8 | ✅ | чтение настоящих образов диска (платформа), 19 с |
| `tests/playthrough-lab.test.ts` | sim, snapshot, work (через playthrough/lib/soak-world.ts) | 15.0 | ✅ | вид лаборатории play на состояниях партии (снимки), 15 с |
| `tests/playthrough/lab-smoke.test.ts` | work | 53.4 | ✅ | дымовой прогон каждого вида лаборатории, 53 с |
| `tests/playthrough/p2-sound.test.ts` | records, sim, work (через lib/economy-oracle.ts, lib/economy.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 27.8 | ✅ | журнал звуков и CD сквозной партии (слой звука), 28 с |
| `tests/playthrough/p3-sound.test.ts` | records, sim, work (через lib/economy-oracle.ts, lib/economy.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 30.2 | ✅ | журнал звуков и CD сквозной партии 3 (слой звука), 30 с |
| `tests/province-view.test.ts` | sim, work (через lib/province-cases.ts, lib/province-frames.ts, lib/shell-frames.ts) | 72.0 | ✅ | экран провинции против кадров эталона (вид), 72 с |
| `tests/pyramid-priest-76-assign.test.ts` | sim (через lib/economy.ts) | 85.4 | ✅ | перебор назначений жрецов по таблице из кода оригинала, 85 с; правку ловят pyramid-priest-76-oracle/-game в быстром наборе |
| `tests/realm-panels-lab.test.ts` | sim, work (через lib/realm-panel-frames.ts, lib/shell-frames.ts) | 195.2 | ✅ | матрица «окно Realm × состояние каталога» (вид), 195 с |
| `tests/shell-lab-matrix.test.ts` | sim, work | 269.0 | ✅ | матрица «вид этапа 6 × состояние каталога» (вид), 269 с |
| `tests/sound/lab.test.ts` | sim, snapshot, work | 12.0 | ✅ | вид лаборатории звука (слой звука), 12 с |
| `tests/sound/scenarios.test.ts` | records, sim, work (через lib/economy-oracle.ts, lib/economy.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 14.3 | ✅ | сценарии звука против эталона (слой звука), 14 с |
| `tests/terrain-cache.test.ts` | sim, work | 69.4 | ✅ | кэш земли = рисованию с нуля (оптимизация вида), 69 с |
| `tests/view-intro.test.ts` | work (через lib/shell-frames.ts) | 8.3 | ✅ | заставка Prophecy (вид), 8 с |
| `tests/wide-province.test.ts` | sim, work | 18.0 | ✅ | широкая провинция веб-режима (вид), 18 с |
| `tests/wide-realm-compose.test.ts` | sim, work (через lib/realm-replay.ts, lib/trade-replay.ts) | 34.0 | ✅ | перенос кадра широкого Realm (вид веб-режима), 34 с |
| `tests/wide-screens.test.ts` | sim, work | 7.7 | ✅ | экраны веб-режима при двух ширинах (вид), 8 с |
| `tests/windows-lab.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/shell-frames.ts, lib/v1.ts) | 147.8 | ✅ | матрица «окно × состояние каталога» (вид), 148 с |

### Вне наборов (17) — признака сверки нет: модулей симуляции не импортируют, записей и снимков не читают
| файл | что импортирует из порта | время, с |
|---|---|---|
| `tests/feedback-38a.test.ts` | src/app, src/platform, src/registry.ts, src/view, tests/lib | 1.3 |
| `tests/feedback-60-26.test.ts` | src/app, src/platform, src/registry.ts, src/sound, src/view | 1.1 |
| `tests/feedback-60-27.test.ts` | src/app, src/platform, src/view | 2.1 |
| `tests/feedback-60-28.test.ts` | src/app, src/input, src/platform, src/registry.ts, src/sound, src/view | 1.9 |
| `tests/feedback-62-29.test.ts` | src/app, src/platform | 0.2 |
| `tests/feedback-63-31.test.ts` | src/app, src/view | 0.0 |
| `tests/file-cache.test.ts` | src/platform | 0.2 |
| `tests/platform/video/video-platform.test.ts` | src/platform, tests/lib | 0.3 |
| `tests/platform/video/video61.test.ts` | src/platform | 0.5 |
| `tests/save-download.test.ts` | src/app, src/platform, src/view | 0.0 |
| `tests/view-resources-inflight.test.ts` | src/platform, src/view | 0.1 |
| `tests/wide-edges.test.ts` | src/app, src/platform, src/view | 5.4 |
| `tests/wide-pointer-lock.test.ts` | src/app, src/platform | 0.5 |
| `tests/wide-realm-fill.test.ts` | src/app, src/platform, src/view | 6.1 |
| `tests/wide-realm-quilt.test.ts` | src/app, src/platform, src/view | 2.5 |
| `tests/wide-realm-windows.test.ts` | src/app, src/input, src/platform, src/view | 5.1 |
| `tests/wide-slide-input.test.ts` | src/app, src/platform | 7.0 |
<!-- sets:end -->
