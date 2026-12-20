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
Сумма времён всех файлов с признаком (два воркера) ≈ 3140 с (20,0 + 32,3 мин); стена ≈ 0,5–0,6 × сумма ≈ 28 мин: в 15 мин не укладывается. Деление:
- **`check:sim`** — всё с признаком, кроме `SLOW`: сверки с записями эталона (`*-oracle*`, `verify-*`, `feedback-*`,
  `realm-oracle-*`, `missions-records*`, `team-*`, `tails3-*`, `late-*`), сквозные партии (`playthrough/` — цепочки, куски,
  b32, port-save, soak), кадры и снимки, юниты симуляции на данных игры, тесты на `AppSession`, а с захода 2 — и 74 файла
  `CI_SET` с признаком (их сверки в `check:ci` пропускаются).
- **`check:sim:all`** — `SLOW` (57 файлов): самые долгие файлы и файлы, ловящие в основном поломки **вида, ввода, звука,
  платформы**, а не правил: матрицы «вид × состояние каталога» (`shell-lab-matrix`, `panels-lab`, `realm-panels-lab`,
  `windows-lab`, `lab-catalog`, `playthrough/lab-smoke`), равенство кэшей (`combat-grid-cache`, `terrain-cache`), счётчики
  скорости (`perf72-guard`), кадры вида (`province-view`, `feedback-69-circles-frames`, `wide-*`, `view-intro`,
  `app-frame-version`, `lab-frame-views`), ввод (`hotkeys-69-*`, `input-province`, `smooth-scroll-mut53`,
  `windows-cursors`), звук (`p2-sound`, `p3-sound`, `sound/*`), образы диска (`platform/disc-real`), виды лабораторий
  аспектов (`economy-lab`, `magic-lab`, `combat-lab`, `ai-lab`, `ai-tactics-lab`, `anim-lab`, `dragon-lab`, `lightning-lab`,
  `punt-lab`, `magic-exact-lab`, `playthrough-lab`, `feedback-71-*-lab`) и перебор `pyramid-priest-76-assign`. Причина и
  время — у каждой строки `SLOW`; у видов лабораторий — какая сверка того же аспекта остаётся в быстрой части.
- Заход 1: 15 → 28 файлов в `SLOW` (первый вариант — 924 с под чужой нагрузкой). Заход 2: файлы `CI_SET` с признаком и 11
  файлов на `AppSession` добавили к быстрой части ≈ 215 с суммы; замер — 887 с (14,8 мин, рядом шли e2e этапа 81 без
  блокировки), выше порога ~13 мин из поручения. Поэтому в `SLOW` ещё 29 файлов (≈ 180 с суммы): вид/ввод/звук веб-режима
  (`wide-*` на `AppSession`, `smooth-scroll-mut53`, `windows-cursors`, `hotkeys-69-keys*`, `sound/*` ≥ 2 с) и виды
  лабораторий аспектов (кадры/снимки на собранных состояниях; правила аспекта ловят `*-oracle`, `verify-*`, юниты в быстрой
  части). Решено без человека: файлы `CI_SET` в `SLOW` не переносятся (сторож: `SLOW` — только вне `check:ci`), поэтому
  `platform/cloud-sync` (13 с) остался в быстрой части.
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
| 5 | 2026-12-20 09:35:45–09:50:32 | check:sim, заход 2, первый вариант (486 файлов: + 74 из `CI_SET`, + 11 на `AppSession`; `SLOW` из 28) | 887 с (14,8 мин) | 485 ✅, 1 пропуск | 4,39 → 7,13 (рядом e2e playwright этапа 81 без блокировки); доступно 6138 МБ |
| 6 | 2026-12-20 09:53:53–10:06:35 | check:sim, заход 2, итоговый (457 файлов, `SLOW` из 57) | 762 с (12,7 мин) | 456 ✅, 1 пропуск; 5184 теста ✅, 4 пропуска | 3,02 → 5,85; доступно 5143 МБ |
| 7 | 2026-12-20 10:06:35–10:18:40 | check:sim, заход 2, итоговый (457 файлов) | 725 с (12,1 мин) | 456 ✅, 1 пропуск; 5184 ✅, 4 пропуска | 5,85 → 4,33 (часть времени — vitest этапа 81 без блокировки); доступно 5016 МБ |
| 8 | 2026-12-20 10:18:40–10:35:13 | check:sim:all, заход 2 (57 файлов) | 993 с (16,6 мин) | 57 ✅; 5373 теста ✅, пропусков нет | 4,33 → 5,09; доступно 5841 МБ |

Нагрузка — `uptime` до и после; память — `free -m`, столбец available. Замеры 1–4 — заход 1 (набор без файлов `CI_SET`).
Итог захода 2: `check:sim` — 12,7 и 12,1 мин (≤ 15 мин, оба под соседней нагрузкой), `check:sim:all` — 16,6 мин (порог
15 мин к долгой части не относится); вместе ≈ 29 мин против ≈ 90 мин полного check с покрытием.
<!-- замеры:end -->

## Пропуски (skip) — что не идёт и почему (заход 2)
JSON-репортёр vitest (`npm run check:sim -- --reporter=dot --reporter=json --outputFile=…`, замеры 7 и 8; CI-набор — в окружении
`scripts/check-ci.ts`: файлы игры, `work/` и `HOME` спрятаны).

**Пропуски в `check:sim`** (4 теста в 3 файлах; в `check:sim:all` пропусков нет) — все пропускаются и в полном check
(лог полного check: `11003 passed | 4 skipped`):
| файл | тест | причина |
|---|---|---|
| `tests/playthrough/soak-dump.test.ts` | «снять состояние перед тактом сид:такт» | выгрузка-инструмент, идёт только с переменной окружения (сид:такт), не сверка |
| `tests/save.test.ts` | «… все .tsg под work/ (SAVE_ALL=1)» | расширенный перебор по переменной `SAVE_ALL=1`; обычная часть (манифест сохранений) идёт |
| `tests/save.test.ts` | «… пересоздать tests/save-manifest.json (SAVE_MANIFEST=gen)» | генератор манифеста по переменной, не сверка |
| `tests/help-panels.test.ts` | «подсказки панелей провинции против памяти эталона (help_panels.py) нет записей — пропуск» | в `work/` нет записей `help_panels.py scan` (этап 24) — их нужно снять с живого эталона; сами подсказки сверяются остальными 29 тестами файла |

**Пропуски `check:ci` → где они идут.** В `check:ci` — `969 passed | 150 skipped` в 30 файлах. Каждый из этих файлов
теперь в `check:sim`, и там его тесты не пропущены (у `help-panels` — один пропуск, см. выше; в окружении check:ci у
файлов с перебором записей тестов меньше: тесты на записи создаются, только если записи есть):

| файл | пропущено в check:ci | где идёт с файлами игры | там: пройдено / пропущено / упало |
|---|---|---|---|
| `tests/bldsel-oracle.test.ts` | 1 из 2 | check:sim | 2 / 0 / 0 |
| `tests/ceremony-help-frames.test.ts` | 3 из 4 | check:sim | 4 / 0 / 0 |
| `tests/economy-panels-targets.test.ts` | 3 из 4 | check:sim | 4 / 0 / 0 |
| `tests/feedback-48-oracle.test.ts` | 7 из 8 | check:sim | 8 / 0 / 0 |
| `tests/feedback-71-save-io.test.ts` | 10 из 55 | check:sim | 55 / 0 / 0 |
| `tests/food-window-frames.test.ts` | 8 из 10 | check:sim | 10 / 0 / 0 |
| `tests/help-panels.test.ts` | 1 из 2 | check:sim | 29 / 1 / 0 |
| `tests/info-help-frames.test.ts` | 3 из 4 | check:sim | 29 / 0 / 0 |
| `tests/keysel-oracle.test.ts` | 2 из 3 | check:sim | 6 / 0 / 0 |
| `tests/late-end.test.ts` | 16 из 20 | check:sim | 20 / 0 / 0 |
| `tests/late-missions.test.ts` | 13 из 26 | check:sim | 26 / 0 / 0 |
| `tests/late-spain.test.ts` | 5 из 10 | check:sim | 10 / 0 / 0 |
| `tests/panels-bld-targets.test.ts` | 4 из 5 | check:sim | 5 / 0 / 0 |
| `tests/panels-special-frames.test.ts` | 22 из 23 | check:sim | 23 / 0 / 0 |
| `tests/panels-v2-nm.test.ts` | 9 из 10 | check:sim | 10 / 0 / 0 |
| `tests/panels-v2-settings.test.ts` | 2 из 4 | check:sim | 4 / 0 / 0 |
| `tests/panels-v2-tent.test.ts` | 4 из 5 | check:sim | 5 / 0 / 0 |
| `tests/platform/music-formats.test.ts` | 2 из 21 | check:sim | 21 / 0 / 0 |
| `tests/platform/music-import.test.ts` | 2 из 15 | check:sim | 15 / 0 / 0 |
| `tests/platform/music-server.test.ts` | 1 из 6 | check:sim | 6 / 0 / 0 |
| `tests/realm-trade.test.ts` | 4 из 5 | check:sim | 5 / 0 / 0 |
| `tests/tails3-realm-oracle.test.ts` | 6 из 8 | check:sim | 37 / 0 / 0 |
| `tests/tails3-stars3-oracle.test.ts` | 2 из 3 | check:sim | 3 / 0 / 0 |
| `tests/tails3-team.test.ts` | 1 из 2 | check:sim | 2 / 0 / 0 |
| `tests/tails3-unitreq.test.ts` | 1 из 2 | check:sim | 2 / 0 / 0 |
| `tests/team-fight-oracle.test.ts` | 3 из 4 | check:sim | 4 / 0 / 0 |
| `tests/team-help-oracle.test.ts` | 2 из 3 | check:sim | 3 / 0 / 0 |
| `tests/team-oracle.test.ts` | 4 из 5 | check:sim | 5 / 0 / 0 |
| `tests/team-window-oracle.test.ts` | 1 из 2 | check:sim | 2 / 0 / 0 |
| `tests/verify-41d-wall.test.ts` | 8 из 10 | check:sim | 10 / 0 / 0 |


Сторож проверяет это статически: файл `CI_SET`, в коде которого есть `skipIf`/`runIf`, обязан быть в
`check:sim(:all)` (признак `skipif`). Решено без человека: условие — именно `skipIf`/`runIf`, а не `existsSync`
(`existsSync` в 11 файлах `CI_SET` — проверки документов «файл на месте», не пропуски). Пропуск в стиле
`if (!existsSync(f)) return` / `ctx.skip()` признак не видит, но такие тесты в check:ci не «пропускаются», а проходят
пустыми — сейчас их нет среди 30 файлов с пропусками (все 150 пропусков — `skipIf`/`runIf`).

## Проба сторожа (критерий 2)
Пробные файлы создавались в рабочем дереве и удалены (в git их нет). Сторож прогонялся `npx vitest run tests/sim-set.test.ts`
под блокировкой (пробы 5–7 — заход 2).

| проба | что сделано | итог |
|---|---|---|
| 1. новая сверка | `tests/zz-probe-oracle.test.ts` читает `../stages/9-magic/out/records/x.json` | сам попал в `npm run check:sim -- --list`; сторож зелёный (дописывать ничего не надо) |
| 2. сверка, которую признак не видит | `tests/data/zz-probe.json` + `tests/zz-probe-hidden.test.ts` читает её через `join(import.meta.dirname, 'da' + 'ta', 'zz-' + 'probe.json')` | файла нет в `--list`; сторож **красный**: «запись tests/data/<файл> не читает ни один файл check:ci / check:sim … — назвать файл записи строкой в коде теста или дополнить SIGNS», `["zz-probe.json"]` (повторено в заходе 2) |
| 3. снимок без файла в наборах | каталог `tests/__snapshots__/zz-probe/` | сторож **красный**: «снимок tests/__snapshots__/<имя> без файла в check:ci / check:sim», `got ["zz-probe"]` |
| 4. испорченный `SLOW` | строки `tests/zz-none.test.ts` (нет файла), `tests/zz-noreason.test.ts` с пустой причиной, `tests/random.test.ts` (уже в check:ci) | сторож **красный**: «SLOW: нет файла …», «… — нет причины», «SLOW: tests/random.test.ts уже в check:ci (tests/ci-set.ts) — убрать из SLOW» |
| 5. сверка под `skipIf` в `ci-set.ts` (проба валидатора) | `tests/zz-probe-e.test.ts`: `it.skipIf(!existsSync(f))(…)`, строка добавлена в `tests/ci-set.ts` | файл **в** `npm run check:sim -- --list`; сторож зелёный (сверка не теряется) |
| 6. тест на `AppSession` | `tests/zz-probe-app.test.ts` импортирует `AppSession` | сам в `check:sim -- --list` |
| 7. признак `skipif` выключен (регулярка испорчена) | при пробе 5 | сторож **красный**: «файл CI_SET с skipIf/runIf не в check:sim — его пропущенные в check:ci сверки не идут нигде, кроме полного check», список: `zz-probe-e`, `platform/music-formats`, `music-import`, `music-server` |

Ещё сторож проверяет: разбиение (каждый файл тестов — ровно в одном из check:sim / check:sim:all / только check:ci / вне
наборов), файл с признаком — в check:sim ∪ check:sim:all (в том числе из `CI_SET`), набор-шаблон sprint-8 целиком в
наборах, команды в `package.json`, `vitest.sim.config.ts` берёт набор из `tests/sim-set.ts`, признак на своих примерах
(в том числе: путь записи только в комментарии — не признак; `AppSession`; `skipIf`/`runIf`). Точные числа состава сторож
не сверяет (решено без человека: таблица ниже — снимок на дату; иначе любой новый тест соседнего этапа ронял бы `check:ci`).

## Набор-шаблон sprint-8 → check:sim
Шаблон (`tests/playthrough/ late-* b41-* r51-* *-lab lab-catalog perf72-states combat* economy* magic* ai* save.test.ts`) —
все в `check:sim` ∪ `check:sim:all` ∪ `check:ci` (проверяет сторож; `late-*` и `economy-panels-targets` из `CI_SET` — теперь и в `check:sim`). Что шаблон пропускал и теперь в наборе (по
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
| `app` | гоняет всю игру через AppSession (src/app/session.ts) — симуляция на файлах игры (новая партия, такты, миссии) | имя ~ `^AppSession$` |
| `skipif` | тест под условием (skipIf/runIf — обычно по наличию файлов игры или work/): в check:ci он молча пропускается, здесь идёт с файлами | имя ~ `^(skipIf\|runIf)$` |

Признак библиотеки (`tests/**/*.ts`, относительный импорт, транзитивно) переходит на импортёра; исключения (`NO_PROPAGATE`):
- `tests/lib/data.ts` — словарь путей: workDir/workFile (work/) рядом с gameFile (только файлы игры); признак — по именам, которые файл из него берёт

### Состав (на 2026-12-20; актуальный — `npm run check:sim -- --list`, сторож чисел не сверяет)
Всего файлов тестов vitest вне `tests/full/`: **551**. `check:ci`: **106** (из них с признаком и потому
ещё и в check:sim/check:sim:all — **74**, только в check:ci — **32**); `check:sim`: **457**;
`check:sim:all`: **57**; вне наборов: **5**. Из файлов check:sim/check:sim:all только с признаком
`sim` (без записей и снимков) — 113.

Время по файлам — прогоны 2026-12-20 (два воркера): check:sim 10:06–10:18 и check:sim:all 10:18–10:35 (заход 2), файлы только check:ci — прогон CI-набора в окружении check:ci (около 09:30); файлы вне наборов — полный прогон 03:32–04:03; сумма времён файлов (стена при двух воркерах ≈ 0,57 × сумма):
check:sim — 20.0 мин, check:sim:all — 32.3 мин, check:ci — 2.9 мин, вне наборов — 0.0 мин.
Красные файлы в этих прогонах: нет.

### check:sim (457 файлов, сумма 20.0 мин)
| файл | признаки (почему в наборе) | время, с | итог прогона |
|---|---|---|---|
| `tests/ai-commands.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/ai-empire.test.ts` | sim, work (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 0.6 | ✅ |
| `tests/ai-formulas.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 0.1 | ✅ |
| `tests/ai-men.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 0.7 | ✅ |
| `tests/ai-oracle-enter.test.ts` | records, sim, skipif, work (через lib/ai-e1.ts, lib/ai-oracle.ts, lib/ai.ts, lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.6 | ✅ |
| `tests/ai-oracle-records.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai.ts, lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/ai-oracle-trace.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 4.5 | ✅ |
| `tests/ai-tactics-attack-oracle.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics-replay.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 6.8 | ✅ |
| `tests/ai-tactics-clusters-oracle.test.ts` | records, sim, work | 1.1 | ✅ |
| `tests/ai-tactics-enter-oracle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 1.2 | ✅ |
| `tests/ai-tactics-enter-rng.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai.ts, lib/economy.ts, lib/enter-rng.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/ai-tactics-formulas.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/ai-tactics-patrol-demote.test.ts` | sim, skipif, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/ai-tactics-patrol.test.ts` | records, sim, skipif, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/ai-tactics-play.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 4.2 | ✅ |
| `tests/ai-tactics-priests.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/ai-tactics-process-oracle.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics-replay.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 3.9 | ✅ |
| `tests/ai-tactics-rnd.test.ts` (и в check:ci) | records, skipif | 0.0 | ✅ |
| `tests/ai-tactics-surrender.test.ts` (и в check:ci) | records, sim, skipif, work (через lib/ai-surrender.ts, lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/ai-tactics-teams.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/ai-toy.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 2.9 | ✅ |
| `tests/anim-birds.test.ts` | sim | 3.7 | ✅ |
| `tests/anim-bld.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/anim-map.test.ts` | sim | 0.3 | ✅ |
| `tests/anim-oracle.test.ts` | app, sim, skipif, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 7.1 | ✅ |
| `tests/anim-priest.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.0 | ✅ |
| `tests/anim-ufo-wire.test.ts` | sim | 0.0 | ✅ |
| `tests/anim-ufo.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/app-flow.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.5 | ✅ |
| `tests/app-pause-race.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 0.6 | ✅ |
| `tests/app-shell.test.ts` | app, work (через lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/app-slots-race.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 0.2 | ✅ |
| `tests/armoury-daysleft-frames.test.ts` | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/b41-lab.test.ts` | manifest, skipif, work | 0.2 | ✅ |
| `tests/b41-missions.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/b41.ts, lib/economy.ts, lib/late.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 10.2 | ✅ |
| `tests/balance-constants.test.ts` (и в check:ci) | sim | 0.3 | ✅ |
| `tests/battle-exact-lab.test.ts` | manifest, sim, skipif, snapshot, work | 10.9 | ✅ |
| `tests/bldsel-oracle.test.ts` (и в check:ci) | app, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.1 | ✅ |
| `tests/bldsel.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 2.1 | ✅ |
| `tests/calendar.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/camp.test.ts` | app, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.1 | ✅ |
| `tests/ceremony-help-frames.test.ts` (и в check:ci) | manifest, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.3 | ✅ |
| `tests/combat-appear-forest.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.1 | ✅ |
| `tests/combat-battles-oracle.test.ts` | sim, skipif, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 6.8 | ✅ |
| `tests/combat-battlestat-frames.test.ts` | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/combat-capture-oracle.test.ts` | sim, skipif, work (через lib/battles.ts, lib/capture-oracle.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 15.6 | ✅ |
| `tests/combat-capture.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.7 | ✅ |
| `tests/combat-dragon-oracle.test.ts` | records, sim, skipif, work (через lib/dragon-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/combat-dragon.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.1 | ✅ |
| `tests/combat-economy-route.test.ts` | sim, skipif, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.1 | ✅ |
| `tests/combat-end.test.ts` | sim, skipif, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 4.2 | ✅ |
| `tests/combat-fight.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.7 | ✅ |
| `tests/combat-formulas.test.ts` | sim (через lib/combat.ts, lib/economy.ts) | 0.9 | ✅ |
| `tests/combat-game.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.7 | ✅ |
| `tests/combat-gameover-frames.test.ts` | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/combat-heroes-items.test.ts` | sim (через lib/combat.ts, lib/economy.ts) | 1.1 | ✅ |
| `tests/combat-leave.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.0 | ✅ |
| `tests/combat-lightning-oracle.test.ts` (и в check:ci) | records, sim, skipif, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/lightning-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.2 | ✅ |
| `tests/combat-lightning.test.ts` | sim (через lib/combat.ts, lib/economy.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/combat-manifests.test.ts` | manifest, skipif, work | 0.6 | ✅ |
| `tests/combat-manrefs.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.7 | ✅ |
| `tests/combat-move.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 1.0 | ✅ |
| `tests/combat-orders-oracle.test.ts` | sim, skipif, work (через lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/orders-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.2 | ✅ |
| `tests/combat-owner-oracle.test.ts` | sim, skipif, work (через lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/combat-panels-frames.test.ts` | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/combat-rng-exact.test.ts` (и в check:ci) | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 12.5 | ✅ |
| `tests/combat-rng-sources.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.1 | ✅ |
| `tests/combat-route.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.5 | ✅ |
| `tests/combat-routes-oracle.test.ts` | sim, skipif, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 5.3 | ✅ |
| `tests/combat-squad.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/battles.ts, lib/economy-oracle.ts, lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 11.2 | ✅ |
| `tests/combat-verified.test.ts` | sim (через lib/combat.ts, lib/economy.ts) | 0.1 | ✅ |
| `tests/combat-walk-exact.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.0 | ✅ |
| `tests/command-augment.test.ts` | sim | 0.1 | ✅ |
| `tests/commanders-77-castes.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.5 | ✅ |
| `tests/commanders-77-fight.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/commanders-77-oracle.test.ts` | data, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 31.1 | ✅ |
| `tests/commanders-77.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.3 | ✅ |
| `tests/credits.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.2 | ✅ |
| `tests/economy-armoury.test.ts` | sim (через lib/economy.ts) | 0.3 | ✅ |
| `tests/economy-buildings.test.ts` | sim (через lib/economy.ts) | 0.1 | ✅ |
| `tests/economy-commands.test.ts` | sim (через lib/economy.ts) | 0.5 | ✅ |
| `tests/economy-food-window.test.ts` | sim (через lib/economy.ts) | 0.1 | ✅ |
| `tests/economy-formulas.test.ts` | sim (через lib/economy.ts) | 0.0 | ✅ |
| `tests/economy-frame.test.ts` | sim (через lib/economy.ts) | 0.3 | ✅ |
| `tests/economy-governor.test.ts` | sim (через lib/economy.ts) | 0.4 | ✅ |
| `tests/economy-job-slider.test.ts` | app, sim (через lib/side-rest.ts) | 0.9 | ✅ |
| `tests/economy-manifests.test.ts` | manifest, work | 0.5 | ✅ |
| `tests/economy-men.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/oracle.ts) | 1.1 | ✅ |
| `tests/economy-oracle-b3.test.ts` | sim, work (через lib/economy-oracle.ts) | 5.3 | ✅ |
| `tests/economy-oracle.test.ts` | manifest, sim, work (через lib/economy-oracle.ts) | 4.7 | ✅ |
| `tests/economy-panels-frames.test.ts` | manifest, sim, skipif, work (через lib/bld-sets.ts, lib/panel-cases.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 10.4 | ✅ |
| `tests/economy-panels-play.test.ts` | app, sim (через lib/side-rest.ts) | 0.6 | ✅ |
| `tests/economy-panels-targets.test.ts` (и в check:ci) | sim, skipif, work (через lib/bld-sets.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/economy-panels.test.ts` | app, sim, work (через lib/side-rest.ts) | 7.4 | ✅ |
| `tests/economy-place.test.ts` | oracle-states, sim, snapshot, work (через lib/province-frames.ts, lib/save-manifest.ts, lib/shell-frames.ts) | 5.8 | ✅ |
| `tests/economy-play.test.ts` | app, oracle-states, sim, work (через lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.9 | ✅ |
| `tests/economy-province-rate.test.ts` | sim (через lib/economy.ts) | 0.1 | ✅ |
| `tests/economy-sim.test.ts` | sim (через lib/economy.ts) | 0.8 | ✅ |
| `tests/economy-verified.test.ts` | sim (через lib/economy.ts) | 0.8 | ✅ |
| `tests/far-order-e2.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/far-orders-lab.test.ts` | sim, work | 1.0 | ✅ |
| `tests/far-select.test.ts` | app, oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.5 | ✅ |
| `tests/feedback-34b.test.ts` | app, sim, work | 2.1 | ✅ |
| `tests/feedback-35a.test.ts` | app, sim, skipif, work | 3.6 | ✅ |
| `tests/feedback-35b-place.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.7 | ✅ |
| `tests/feedback-35b.test.ts` | app, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.4 | ✅ |
| `tests/feedback-36a.test.ts` | app, oracle-states, records, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 10.8 | ✅ |
| `tests/feedback-36b.test.ts` | app, oracle-states, sim, work (через lib/newgame-oracle.ts, lib/oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 4.1 | ✅ |
| `tests/feedback-37.test.ts` | app, sim, work (через lib/side-rest.ts) | 11.1 | ✅ |
| `tests/feedback-38a-frames.test.ts` | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.3 | ✅ |
| `tests/feedback-38a.test.ts` | app | 1.3 | ✅ |
| `tests/feedback-38b.test.ts` | app, sim, skipif, work (через lib/side-rest.ts) | 3.5 | ✅ |
| `tests/feedback-39a-branches.test.ts` | sim, work (через lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.0 | ✅ |
| `tests/feedback-39a-reach.test.ts` | oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/newgame-oracle.ts, lib/oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/feedback-39a-school.test.ts` | app, sim, work (через lib/side-rest.ts) | 3.9 | ✅ |
| `tests/feedback-39a-states.test.ts` | app, sim, work | 2.9 | ✅ |
| `tests/feedback-39a.test.ts` | app, oracle-states, sim, work (через lib/newgame-oracle.ts, lib/oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 4.8 | ✅ |
| `tests/feedback-39b.test.ts` | app, oracle-states, sim, skipif, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 10.0 | ✅ |
| `tests/feedback-39c-oracle.test.ts` | app, sim, work (через lib/side-rest.ts) | 11.8 | ✅ |
| `tests/feedback-39c-pipe.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 5.3 | ✅ |
| `tests/feedback-39c-states.test.ts` | sim, work | 1.1 | ✅ |
| `tests/feedback-39c.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.8 | ✅ |
| `tests/feedback-47-lair.test.ts` | sim (через lib/economy.ts) | 0.6 | ✅ |
| `tests/feedback-47-oracle.test.ts` | app, oracle-states, sim, skipif, work (через lib/economy-oracle.ts, lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 29.8 | ✅ |
| `tests/feedback-47-states.test.ts` | sim, work (через lib/economy-oracle.ts) | 3.0 | ✅ |
| `tests/feedback-48-oracle.test.ts` (и в check:ci) | app, oracle-states, records, sim, skipif, work (через lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts, lib/side-rest.ts) | 11.7 | ✅ |
| `tests/feedback-48-states.test.ts` | sim, work (через lib/economy-oracle.ts) | 2.6 | ✅ |
| `tests/feedback-48.test.ts` | sim (через lib/economy.ts) | 0.2 | ✅ |
| `tests/feedback-50-hutwait.test.ts` | app, sim, work | 4.7 | ✅ |
| `tests/feedback-50-k-tail.test.ts` | sim (через lib/economy.ts) | 0.1 | ✅ |
| `tests/feedback-50-k-wave.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.1 | ✅ |
| `tests/feedback-50-k.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/feedback-50-k11.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/feedback-50-mut-enter.test.ts` | sim, work (через lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.7 | ✅ |
| `tests/feedback-50-mut-exit.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.3 | ✅ |
| `tests/feedback-50-mut-orders.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/feedback-50-mut-place.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/feedback-50-mut-seams.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.3 | ✅ |
| `tests/feedback-50-mut-work.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/feedback-50-n.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/feedback-50-n13.test.ts` | app, sim, work | 1.5 | ✅ |
| `tests/feedback-50-n16.test.ts` | app, sim, skipif, work (через lib/economy.ts, lib/side-rest.ts) | 2.4 | ✅ |
| `tests/feedback-50-ranchfull.test.ts` | app, sim | 5.5 | ✅ |
| `tests/feedback-50-squad.test.ts` | app, sim, work | 1.1 | ✅ |
| `tests/feedback-50-states.test.ts` | app, sim, work (через lib/side-rest.ts) | 2.9 | ✅ |
| `tests/feedback-50-t12.test.ts` | app, sim, skipif, work (через lib/side-rest.ts) | 4.8 | ✅ |
| `tests/feedback-60-26.test.ts` | app | 1.0 | ✅ |
| `tests/feedback-60-27-screens.test.ts` | app, sim | 4.7 | ✅ |
| `tests/feedback-60-27.test.ts` | app | 2.9 | ✅ |
| `tests/feedback-60-28.test.ts` | app | 2.1 | ✅ |
| `tests/feedback-62-29.test.ts` | app | 0.2 | ✅ |
| `tests/feedback-62-30.test.ts` | app, work | 0.4 | ✅ |
| `tests/feedback-66-33.test.ts` | app, data, oracle-states, sim, skipif, work (через lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/realm.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.5 | ✅ |
| `tests/feedback-66-34.test.ts` | data, sim, work (через lib/economy.ts, lib/move.ts) | 4.4 | ✅ |
| `tests/feedback-69-circles.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.5 | ✅ |
| `tests/feedback-71-jeweler.test.ts` | sim, skipif, work | 13.5 | ✅ |
| `tests/feedback-71-mitem-game.test.ts` | app, sim, skipif, work | 3.5 | ✅ |
| `tests/feedback-71-mitem.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/feedback-71-save-io.test.ts` (и в check:ci) | sim, skipif, work | 1.9 | ✅ |
| `tests/feedback-71-spells-fx-oracle.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 7.4 | ✅ |
| `tests/feedback-71-spells-fx-sim.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/feedback-71-spells-fx.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/feedback-71-spells-men-oracle.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 11.6 | ✅ |
| `tests/feedback-71-spells-men.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/feedback-71-spells-s.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/feedback-71-stars1-oracle.test.ts` | app, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 12.1 | ✅ |
| `tests/feedback-71-stars1.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/feedback-78-48-frames.test.ts` | sim, skipif, work (через lib/economy.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/feedback-78-48.test.ts` | sim (через lib/economy.ts) | 0.2 | ✅ |
| `tests/feedback-78-49-oracle.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.8 | ✅ |
| `tests/feedback-78-49.test.ts` | app, sim, skipif, work | 3.2 | ✅ |
| `tests/feedback-80-50-oracle.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.3 | ✅ |
| `tests/feedback-80-50.test.ts` | app, sim, skipif, work | 1.4 | ✅ |
| `tests/feedback-80-lists.test.ts` | app, sim, work | 5.3 | ✅ |
| `tests/feedback-fog.test.ts` | app, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 6.6 | ✅ |
| `tests/feedback-hit.test.ts` | app, oracle-states, records, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.7 | ✅ |
| `tests/feedback-landing.test.ts` | app, oracle-states, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/side-rest.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.0 | ✅ |
| `tests/files.test.ts` | sim | 0.7 | ✅ |
| `tests/food-70.test.ts` | manifest, sim, skipif, work (через lib/economy-oracle.ts) | 2.7 | ✅ |
| `tests/food-window-frames.test.ts` (и в check:ci) | manifest, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/food-window-lab.test.ts` | sim, snapshot, work | 1.2 | ✅ |
| `tests/gameend.test.ts` | sim, skipif, work (через lib/economy.ts) | 0.2 | ✅ |
| `tests/group-g-oracle.test.ts` | app, data, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.5 | ✅ |
| `tests/group-g.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 2.6 | ✅ |
| `tests/help-frames.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/help-panels-keys.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/help-panels.test.ts` (и в check:ci) | app, sim, skipif, work (через lib/a5-picks.ts, lib/bld-sets.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.9 | ✅ |
| `tests/help-spells.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.4 | ✅ |
| `tests/hotkeys-69-pause-frame.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/hotkeys-69-spread-oracle.test.ts` | data, sim (через lib/economy.ts, lib/move.ts) | 0.1 | ✅ |
| `tests/hotkeys-69-tab-oracle.test.ts` | data, sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/hover-help.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.8 | ✅ |
| `tests/info-help-frames.test.ts` (и в check:ci) | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.7 | ✅ |
| `tests/info-help.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.7 | ✅ |
| `tests/keys-layout.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.9 | ✅ |
| `tests/keysel-oracle.test.ts` (и в check:ci) | app, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.4 | ✅ |
| `tests/keysel.test.ts` | app, oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.5 | ✅ |
| `tests/lab-address.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/late-end.test.ts` (и в check:ci) | app, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/late.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.0 | ✅ |
| `tests/late-fixes.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/late-lab.test.ts` | manifest, skipif, work | 0.4 | ✅ |
| `tests/late-missions.test.ts` (и в check:ci) | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/late.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 9.3 | ✅ |
| `tests/late-spain.test.ts` (и в check:ci) | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/late.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.3 | ✅ |
| `tests/magic-cast.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/magic-exact-rules.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.5 | ✅ |
| `tests/magic-exact.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 45.1 | ✅ |
| `tests/magic-mana.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.3 | ✅ |
| `tests/magic-moon.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.3 | ✅ |
| `tests/magic-nature.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/magic-oracle-mana.test.ts` | records, sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/magic-oracle-nature-soul.test.ts` | records, sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 1.0 | ✅ |
| `tests/magic-oracle-stars.test.ts` | records, sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/magic-oracle.test.ts` | records, sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.9 | ✅ |
| `tests/magic-pyramid.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.6 | ✅ |
| `tests/magic-soul.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.4 | ✅ |
| `tests/magic-stars.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.9 | ✅ |
| `tests/magic-sun.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.5 | ✅ |
| `tests/magic-vampire.test.ts` | sim (через lib/economy.ts, lib/magic.ts, lib/move.ts) | 0.8 | ✅ |
| `tests/manifests.test.ts` | manifest, oracle-states, work (через lib/oracle.ts) | 0.2 | ✅ |
| `tests/missions-app.test.ts` | app, sim | 1.8 | ✅ |
| `tests/missions-body.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/missions-coverage-doc.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/missions-daily.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.6 | ✅ |
| `tests/missions-dragon.test.ts` | sim, work (через lib/economy.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.6 | ✅ |
| `tests/missions-lab.test.ts` | sim, snapshot, work | 1.9 | ✅ |
| `tests/missions-machine.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 1.0 | ✅ |
| `tests/missions-oracle.test.ts` | sim, skipif, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/missions-province.test.ts` | records, sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.9 | ✅ |
| `tests/missions-records-province.test.ts` | records, sim, skipif, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/missions-records.test.ts` | records, sim, skipif, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/missions-spain.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/missions-windows-frames.test.ts` (и в check:ci) | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 2.8 | ✅ |
| `tests/missions-windows-layout.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/msgbar-frames.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.1 | ✅ |
| `tests/msgbar-lab.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.6 | ✅ |
| `tests/msgbar-session.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.4 | ✅ |
| `tests/msgbar.test.ts` | sim | 0.1 | ✅ |
| `tests/newgame-oracle.test.ts` | app, oracle-states, sim, work (через lib/newgame-oracle.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 18.5 | ✅ |
| `tests/newgame.test.ts` | oracle-states, sim, work (через lib/oracle.ts) | 1.0 | ✅ |
| `tests/oracle-fields.test.ts` | oracle-states, sim, work (через lib/oracle.ts) | 1.1 | ✅ |
| `tests/pages-build.test.ts` (и в check:ci) | manifest | 0.1 | ✅ |
| `tests/panels-a5-commands.test.ts` | app, sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 0.8 | ✅ |
| `tests/panels-a5-frames.test.ts` | sim, skipif, work (через lib/panel-cases.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, panels-frames.test.ts) | 3.4 | ✅ |
| `tests/panels-bld-classes.test.ts` | app, sim (через lib/side-rest.ts) | 0.8 | ✅ |
| `tests/panels-bld-frames.test.ts` | sim, skipif, work (через lib/bld-sets.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.9 | ✅ |
| `tests/panels-bld-other.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/panels-bld-targets.test.ts` (и в check:ci) | sim, skipif, work (через lib/bld-sets.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/panels-build.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/panels-building.test.ts` | app, sim (через lib/side-rest.ts) | 0.6 | ✅ |
| `tests/panels-buttons.test.ts` | app, sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 2.0 | ✅ |
| `tests/panels-commands.test.ts` | app, sim (через lib/side-rest.ts) | 1.3 | ✅ |
| `tests/panels-doc.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/panels-frames.test.ts` | sim, work (через lib/panel-cases.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.6 | ✅ |
| `tests/panels-group.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.2 | ✅ |
| `tests/panels-info-windows.test.ts` | app, sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.5 | ✅ |
| `tests/panels-info.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.1 | ✅ |
| `tests/panels-man.test.ts` | app, sim (через lib/side-rest.ts) | 0.5 | ✅ |
| `tests/panels-manifests.test.ts` | manifest, skipif, work | 0.6 | ✅ |
| `tests/panels-special-frames.test.ts` (и в check:ci) | manifest, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.8 | ✅ |
| `tests/panels-special.test.ts` | app, sim, skipif, work (через lib/economy.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.5 | ✅ |
| `tests/panels-targets.test.ts` | sim, work (через lib/panel-cases.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 4.9 | ✅ |
| `tests/panels-v1-frames.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/v1.ts) | 3.1 | ✅ |
| `tests/panels-v1.test.ts` | app, sim (через lib/side-rest.ts) | 3.2 | ✅ |
| `tests/panels-v2-ceremony.test.ts` | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/panels-v2-nm.test.ts` (и в check:ci) | sim, skipif, work (через lib/bld-sets.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/panels-v2-settings.test.ts` (и в check:ci) | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/trade-replay.ts) | 3.4 | ✅ |
| `tests/panels-v2-tent.test.ts` (и в check:ci) | manifest, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/panels-v2-trash.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/trade-replay.ts) | 1.2 | ✅ |
| `tests/params.test.ts` | sim | 0.1 | ✅ |
| `tests/perf72-states.test.ts` | data, sim, work (через lib/perf72.ts) | 26.5 | ✅ |
| `tests/perf72-units.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/placemen.test.ts` | app, oracle-states, sim, work (через lib/newgame-oracle.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-cases.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.7 | ✅ |
| `tests/platform/cloud-sync.test.ts` (и в check:ci) | skipif, work | 12.3 | ✅ |
| `tests/platform/music-formats.test.ts` (и в check:ci) | skipif | 0.1 | ✅ |
| `tests/platform/music-import.test.ts` (и в check:ci) | skipif | 3.3 | ✅ |
| `tests/platform/music-server.test.ts` (и в check:ci) | skipif | 0.8 | ✅ |
| `tests/platform/video/video61.test.ts` | skipif | 0.5 | ✅ |
| `tests/playthrough/c0-start.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 1.1 | ✅ |
| `tests/playthrough/c1-march.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.2 | ✅ |
| `tests/playthrough/c2-battle.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.4 | ✅ |
| `tests/playthrough/c3-spell.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.7 | ✅ |
| `tests/playthrough/c4-year.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.4 | ✅ |
| `tests/playthrough/c5-port-save.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.4 | ✅ |
| `tests/playthrough/c6-years.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.2 | ✅ |
| `tests/playthrough/p2-b32.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 20.0 | ✅ |
| `tests/playthrough/p2-c5-port-save.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.4 | ✅ |
| `tests/playthrough/p2-chain.test.ts` | app, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 5.3 | ✅ |
| `tests/playthrough/p2-chunks.test.ts` | app, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 2.7 | ✅ |
| `tests/playthrough/p2-fixes.test.ts` | app, oracle-states, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/side-rest.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.9 | ✅ |
| `tests/playthrough/p2-records.test.ts` (и в check:ci) | app, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 0.0 | ✅ |
| `tests/playthrough/p3-b32.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 20.2 | ✅ |
| `tests/playthrough/p3-c5-port-save.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.4 | ✅ |
| `tests/playthrough/p3-chain.test.ts` | app, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 3.0 | ✅ |
| `tests/playthrough/p3-chunks.test.ts` | app, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 2.7 | ✅ |
| `tests/playthrough/p3-enter.test.ts` | app, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.2 | ✅ |
| `tests/playthrough/p3-records.test.ts` (и в check:ci) | app, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, playthrough/lib/play.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 0.0 | ✅ |
| `tests/playthrough/play-chain.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/c0.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.1 | ✅ |
| `tests/playthrough/play-records.test.ts` (и в check:ci) | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.0 | ✅ |
| `tests/playthrough/soak-browser-known.test.ts` | app, oracle-states, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/side-rest.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 12.3 | ✅ |
| `tests/playthrough/soak-constants.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/playthrough/soak-dump.test.ts` | sim, skipif, work (через playthrough/lib/soak-gen.ts, playthrough/lib/soak-run.ts, playthrough/lib/soak-world.ts) | 0.0 | ✅ |
| `tests/playthrough/soak-known.test.ts` | manifest, sim, work (через playthrough/lib/soak-world.ts) | 0.8 | ✅ |
| `tests/playthrough/soak.test.ts` | sim (через playthrough/lib/soak-gen.ts, playthrough/lib/soak-run.ts, playthrough/lib/soak-world.ts) | 17.7 | ✅ |
| `tests/playthrough/win-path.test.ts` | app, oracle-states, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/late.ts, lib/oracle.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/side-rest.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.9 | ✅ |
| `tests/plugins.test.ts` | work | 0.9 | ✅ |
| `tests/port-saves.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.1 | ✅ |
| `tests/promote-46-oracle.test.ts` | sim, skipif, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.9 | ✅ |
| `tests/promote-46.test.ts` | sim, skipif, work (через lib/economy-oracle.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/province-fog.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/province-frame-pace.test.ts` | app, sim | 0.8 | ✅ |
| `tests/province-panel.test.ts` | sim, work (через lib/province-cases.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.6 | ✅ |
| `tests/province-radar.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 1.7 | ✅ |
| `tests/province-unit.test.ts` | app, sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 1.7 | ✅ |
| `tests/province-walk.test.ts` | records, sim, work (через lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/shell-frames.ts) | 6.6 | ✅ |
| `tests/punt-oracle.test.ts` | manifest, sim, skipif, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 3.8 | ✅ |
| `tests/punt.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/pyramid-priest-76-game.test.ts` | app, sim, work (через lib/economy.ts, lib/side-rest.ts) | 21.2 | ✅ |
| `tests/pyramid-priest-76-oracle.test.ts` | data, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/slaves-attack.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.3 | ✅ |
| `tests/pyramid-priest-76.test.ts` | sim (через lib/economy.ts) | 1.2 | ✅ |
| `tests/r51-frame.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/b41.ts, lib/economy.ts, lib/late.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.4 | ✅ |
| `tests/random.test.ts` (и в check:ci) | data, sim | 0.6 | ✅ |
| `tests/realm-app.test.ts` | sim | 0.1 | ✅ |
| `tests/realm-autobattle.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/realm-cargo.test.ts` | sim, skipif, work (через lib/economy.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/realm-commands.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/realm-diplomacy.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 0.2 | ✅ |
| `tests/realm-events.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 6.5 | ✅ |
| `tests/realm-lab.test.ts` | sim, work (через lib/realm-data.ts, lib/shell-frames.ts) | 0.6 | ✅ |
| `tests/realm-move.test.ts` | sim, work (через lib/economy.ts, lib/realm-data.ts, lib/realm.ts) | 0.6 | ✅ |
| `tests/realm-oracle-battles.test.ts` | records, sim, work (через lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.8 | ✅ |
| `tests/realm-oracle-diplomacy.test.ts` | records, sim, work (через lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/realm-oracle-routes.test.ts` | manifest, records, sim, work (через lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 2.3 | ✅ |
| `tests/realm-oracle-time.test.ts` | records, sim, work (через lib/economy.ts, lib/realm-oracle.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/realm-panels-frames.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts) | 4.4 | ✅ |
| `tests/realm-panels.test.ts` | app, sim, work (через lib/realm-data.ts) | 1.7 | ✅ |
| `tests/realm-states.test.ts` | sim (через lib/economy.ts, lib/realm.ts) | 1.6 | ✅ |
| `tests/realm-trade-flow.test.ts` | app, sim, skipif, work | 1.3 | ✅ |
| `tests/realm-trade-frames.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/shell-frames.ts, lib/trade-replay.ts) | 3.2 | ✅ |
| `tests/realm-trade-lab.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/trade-replay.ts) | 1.2 | ✅ |
| `tests/realm-trade.test.ts` (и в check:ci) | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/realm-unit-marks.test.ts` | records, sim, work (через lib/economy.ts, lib/realm-data.ts, lib/realm-oracle.ts, lib/realm.ts, lib/shell-frames.ts) | 1.0 | ✅ |
| `tests/realm-view.test.ts` | sim, work (через lib/realm-data.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/realm75-pace-state.test.ts` | sim | 0.6 | ✅ |
| `tests/realm75-pace.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/save-manifest.test.ts` (и в check:ci) | snapshot, work (через lib/save-manifest.ts) | 0.0 | ✅ |
| `tests/save-normalize.test.ts` | sim | 0.3 | ✅ |
| `tests/save-oracle.test.ts` | oracle-states, sim, work (через lib/oracle.ts) | 1.4 | ✅ |
| `tests/save.test.ts` | sim, skipif, snapshot, work (через lib/save-manifest.ts) | 12.9 | ✅ |
| `tests/saveload-view.test.ts` | app, sim, work (через lib/shell-frames.ts) | 2.6 | ✅ |
| `tests/scenario-oracle.test.ts` | oracle-states, sim, work (через lib/oracle.ts) | 3.1 | ✅ |
| `tests/seams.test.ts` | sim | 0.2 | ✅ |
| `tests/selbit.test.ts` | sim, work | 0.1 | ✅ |
| `tests/shell-manifests.test.ts` | manifest, work | 0.2 | ✅ |
| `tests/side-slide-frames.test.ts` | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.4 | ✅ |
| `tests/side-slide-lab.test.ts` | app, sim | 1.5 | ✅ |
| `tests/sim-set.test.ts` (и в check:ci) | manifest, oracle-states, records, snapshot, work (через sim-set.ts) | 4.3 | ✅ |
| `tests/slaves-attack-oracle.test.ts` | data, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/slaves-attack.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 11.4 | ✅ |
| `tests/slaves-attack-states.test.ts` | sim, work | 3.8 | ✅ |
| `tests/slaves-attack.test.ts` | data, records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, lib/slaves-attack.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 2.9 | ✅ |
| `tests/smooth-camera-sim.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 4.9 | ✅ |
| `tests/smooth-camera.test.ts` | app, sim | 2.1 | ✅ |
| `tests/sound/buildings.test.ts` | sim | 0.1 | ✅ |
| `tests/sound/channels.test.ts` | records (через sound/lib.ts) | 0.0 | ✅ |
| `tests/sound/dragon.test.ts` | sim, work | 1.0 | ✅ |
| `tests/sound/formulas.test.ts` (и в check:ci) | records, sim (через sound/lib.ts) | 0.0 | ✅ |
| `tests/sound/music-scenarios.test.ts` (и в check:ci) | records | 0.0 | ✅ |
| `tests/sound/music.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/sound/sound-40-lab.test.ts` | sim, work | 0.9 | ✅ |
| `tests/sound/webaudio.test.ts` | app, sim | 0.4 | ✅ |
| `tests/spell-blit.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/state.test.ts` | sim, work | 0.4 | ✅ |
| `tests/step.test.ts` | sim | 5.2 | ✅ |
| `tests/tails-74-lab.test.ts` | app, sim, skipif, snapshot, work | 1.3 | ✅ |
| `tests/tails-74-mitem.test.ts` | sim, skipif, work | 6.0 | ✅ |
| `tests/tails-74-priest.test.ts` (и в check:ci) | sim | 0.1 | ✅ |
| `tests/tails-saves.test.ts` | sim, skipif, work | 0.4 | ✅ |
| `tests/tails3-catalog.test.ts` | work | 0.8 | ✅ |
| `tests/tails3-far-spell.test.ts` | app, data, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts, lib/tails3.ts) | 4.2 | ✅ |
| `tests/tails3-lab.test.ts` | sim, snapshot | 0.7 | ✅ |
| `tests/tails3-men-scroll.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/tails3.ts) | 0.3 | ✅ |
| `tests/tails3-realm-help.test.ts` | app, work (через lib/tails3-realm.ts, lib/tails3.ts) | 0.8 | ✅ |
| `tests/tails3-realm-lab.test.ts` | sim | 1.3 | ✅ |
| `tests/tails3-realm-oracle.test.ts` (и в check:ci) | app, skipif, work (через lib/tails3-realm.ts, lib/tails3.ts) | 14.7 | ✅ |
| `tests/tails3-repeat.test.ts` (и в check:ci) | data | 0.0 | ✅ |
| `tests/tails3-stars3-oracle.test.ts` (и в check:ci) | app, sim, skipif, work (через lib/tails3-realm.ts, lib/tails3.ts) | 1.4 | ✅ |
| `tests/tails3-stars3.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/tails3-team.test.ts` (и в check:ci) | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/tails3.ts) | 1.6 | ✅ |
| `tests/tails3-trade-index.test.ts` | sim | 0.3 | ✅ |
| `tests/tails3-unitreq.test.ts` (и в check:ci) | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/tails3.ts) | 0.8 | ✅ |
| `tests/team-fight-oracle.test.ts` (и в check:ci) | app, manifest, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts, lib/team-trace.ts) | 4.6 | ✅ |
| `tests/team-frames.test.ts` (и в check:ci) | sim, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.8 | ✅ |
| `tests/team-help-oracle.test.ts` (и в check:ci) | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/team-lab.test.ts` | sim, snapshot | 1.1 | ✅ |
| `tests/team-oracle.test.ts` (и в check:ci) | app, manifest, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts, lib/team-trace.ts) | 5.4 | ✅ |
| `tests/team-window-oracle.test.ts` (и в check:ci) | app, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 36.5 | ✅ |
| `tests/team-window.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/shell-frames.ts, lib/side-rest.ts) | 8.5 | ✅ |
| `tests/team.test.ts` | app, oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.7 | ✅ |
| `tests/tent-frames.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.9 | ✅ |
| `tests/tent-hand.test.ts` | app, sim | 1.9 | ✅ |
| `tests/tent-lab.test.ts` | sim, skipif, work | 0.7 | ✅ |
| `tests/time.test.ts` (и в check:ci) | sim | 0.0 | ✅ |
| `tests/upload.test.ts` | sim | 1.1 | ✅ |
| `tests/verify-41a-annex.test.ts` | manifest, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/late.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.9 | ✅ |
| `tests/verify-41a.test.ts` | sim (через lib/economy.ts) | 0.1 | ✅ |
| `tests/verify-41d-lab.test.ts` | manifest, skipif, work | 0.7 | ✅ |
| `tests/verify-41d-units.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/d41.ts, lib/economy.ts, lib/late.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.5 | ✅ |
| `tests/verify-41d-wall.test.ts` (и в check:ci) | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/d41.ts, lib/economy.ts, lib/late.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.1 | ✅ |
| `tests/verify-41g-fog.test.ts` | records, sim, skipif, work (через lib/g41-fog.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/verify-41g-lab.test.ts` | manifest, sim, work | 0.4 | ✅ |
| `tests/verify-41g-m11.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.1 | ✅ |
| `tests/verify-41g-m3.test.ts` | records, sim, skipif, work (через lib/ai.ts, lib/economy.ts, lib/g41-fog.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.3 | ✅ |
| `tests/verify-41g-rclick-grid.test.ts` | app, oracle-states, records, sim, skipif, work (через lib/g41-fog.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 0.6 | ✅ |
| `tests/verify-41g-rclick.test.ts` | app, oracle-states, records, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 0.5 | ✅ |
| `tests/verify-41m-gate.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.1 | ✅ |
| `tests/verify-41m-realm.test.ts` | sim (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/realm.ts) | 0.3 | ✅ |
| `tests/verify-41m-view.test.ts` | sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.6 | ✅ |
| `tests/verify-41m.test.ts` | app, oracle-states, sim, work (через lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/missions.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/realm.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.6 | ✅ |
| `tests/verify-41v-jaguar.test.ts` | sim, work (через lib/economy-oracle.ts) | 0.0 | ✅ |
| `tests/verify-41v-lab.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/v41-magic.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 12.0 | ✅ |
| `tests/verify-41v-magic.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/v41-magic.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 25.8 | ✅ |
| `tests/verify-41v-records.test.ts` (и в check:ci) | records | 0.0 | ✅ |
| `tests/verify-41v-spellsel.test.ts` | records, sim, work (через lib/economy-oracle.ts) | 0.0 | ✅ |
| `tests/verify-51-merge52.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 1.1 | ✅ |
| `tests/verify-51-mut-app.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 0.7 | ✅ |
| `tests/verify-51-mut.test.ts` | sim, work (через lib/economy.ts, lib/move.ts, lib/province-frames.ts, lib/shell-frames.ts) | 0.8 | ✅ |
| `tests/verify-51-mut2.test.ts` | sim, work (через lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/missions.ts, lib/move.ts, lib/realm.ts) | 0.4 | ✅ |
| `tests/verify-51-mut3-app.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 2.1 | ✅ |
| `tests/verify-51-mut3.test.ts` | sim, work (через lib/ai.ts, lib/economy.ts, lib/missions.ts, lib/move.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts) | 0.5 | ✅ |
| `tests/verify-51-mut4.test.ts` | sim (через lib/economy.ts, lib/move.ts) | 0.2 | ✅ |
| `tests/verify-51e-emulate.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/e51.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.9 | ✅ |
| `tests/verify-51e-lab.test.ts` | manifest, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/e51.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.6 | ✅ |
| `tests/verify-51k-ghost.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.0 | ✅ |
| `tests/verify-51k-lab.test.ts` | manifest, sim, skipif, work | 0.9 | ✅ |
| `tests/verify-51k-wall.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/k51.ts, lib/late.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 5.7 | ✅ |
| `tests/verify-51t-fog.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/t51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.8 | ✅ |
| `tests/verify-51t-hover.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/t51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 3.1 | ✅ |
| `tests/verify-51t-lab.test.ts` | manifest, work | 1.5 | ✅ |
| `tests/verify-51t-livefog.test.ts` | sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 0.7 | ✅ |
| `tests/verify-51t-nodes.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/t51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 4.3 | ✅ |
| `tests/verify-51t-order.test.ts` | records, sim, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy.ts, lib/province-frames.ts, lib/realm.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 0.9 | ✅ |
| `tests/verify-51t-readers.test.ts` (и в check:ci) | sim (через lib/economy.ts, lib/realm.ts) | 0.0 | ✅ |
| `tests/verify-51ya-fog.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/missions.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/t51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 19.7 | ✅ |
| `tests/verify-51ya-jaguars.test.ts` | records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, lib/ya51.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 11.4 | ✅ |
| `tests/verify-51ya-lab.test.ts` | manifest, work | 0.3 | ✅ |
| `tests/video61-cues.test.ts` | sim | 0.0 | ✅ |
| `tests/video61-session.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 2.7 | ✅ |
| `tests/view-menu.test.ts` | manifest, work (через lib/shell-frames.ts) | 0.4 | ✅ |
| `tests/walk-shift.test.ts` (и в check:ci) | records, sim | 0.0 | ✅ |
| `tests/warn-frames.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 1.2 | ✅ |
| `tests/warn-session.test.ts` | app, sim, skipif, work (через lib/oracle-replay.ts, lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 3.8 | ✅ |
| `tests/web-mode.test.ts` | app, sim | 0.3 | ✅ |
| `tests/wide-pointer-lock.test.ts` | app | 0.5 | ✅ |
| `tests/wide-sim.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.8 | ✅ |
| `tests/windows-editrow.test.ts` | app, sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts) | 2.4 | ✅ |
| `tests/windows-exit.test.ts` | app, oracle-states, sim, skipif, work (через lib/oracle.ts, lib/panel-frames.ts, lib/port-saves.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts, lib/side-rest.ts, lib/windows.ts) | 3.5 | ✅ |
| `tests/wonderbow-lab.test.ts` | sim, snapshot, work | 1.4 | ✅ |
| `tests/wonderbow-oracle.test.ts` | manifest, sim, work (через lib/economy-oracle.ts, lib/wonderbow-oracle.ts) | 1.5 | ✅ |

### check:sim:all (57 файлов, сумма 32.3 мин) — список `SLOW`
| файл | признаки (почему в наборе) | время, с | итог прогона | почему в :all |
|---|---|---|---|---|
| `tests/ai-lab.test.ts` | sim, snapshot, work (через lib/ai.ts, lib/economy.ts, lib/realm.ts) | 5.7 | ✅ | вид лаборатории ИИ (снимки); ИИ ловят ai-*/ai-tactics-* в быстром наборе, 8 с |
| `tests/ai-tactics-lab.test.ts` | sim, work | 4.5 | ✅ | вид боя против ИИ в лаборатории (снимки); тактику ловят ai-tactics-* в быстром наборе, 6 с |
| `tests/anim-lab.test.ts` | sim, snapshot, work | 7.0 | ✅ | «живая карта»: анимации воды, птиц (вид), 7 с |
| `tests/app-frame-version.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 15.9 | ✅ | версия кадра AppSession (когда перерисовывать — вид), 15 с |
| `tests/combat-grid-cache.test.ts` | sim, work (через lib/economy.ts) | 230.2 | ✅ | кэш сетки = построенной заново (оптимизация, не правило), 244 с |
| `tests/combat-lab.test.ts` | app, sim, snapshot, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/shell-frames.ts) | 11.9 | ✅ | вид лаборатории боя на собранных состояниях (снимки); правила боя ловят combat-*/team-*/*-oracle в быстром наборе, 12 с |
| `tests/dragon-lab.test.ts` | sim, snapshot, work | 3.5 | ✅ | вид лаборатории дракона М6 (снимки), 5 с |
| `tests/economy-lab.test.ts` | sim, snapshot, work | 27.4 | ✅ | вид лаборатории экономики и снимки таблиц; правила ловят economy-* и сверки в быстром наборе, 26 с |
| `tests/feedback-69-circles-frames.test.ts` | data, sim, work (через lib/province-frames.ts, lib/shell-frames.ts) | 51.6 | ✅ | кадры кружков отряда против эталона (вид), 51 с |
| `tests/feedback-71-spells-fx-lab.test.ts` | sim, snapshot, work (через lib/economy-oracle.ts) | 5.2 | ✅ | вид заклинаний (частицы) в лаборатории; сверка — feedback-71-spells-fx-oracle в быстром наборе, 7 с |
| `tests/feedback-71-spells-men-lab.test.ts` | sim, snapshot, work (через lib/economy-oracle.ts) | 6.2 | ✅ | вид заклинаний на людях в лаборатории; сверка — feedback-71-spells-men-oracle в быстром наборе, 6 с |
| `tests/feedback-71-spells-s-lab.test.ts` | sim, snapshot, work | 7.5 | ✅ | вид заклинаний в лаборатории (кадры); сверка — feedback-71-*-oracle в быстром наборе, 10 с |
| `tests/feedback-71-stars1-lab.test.ts` | sim, skipif, snapshot, work | 3.1 | ✅ | вид Stars1 в лаборатории; сверка — feedback-71-stars1-oracle в быстром наборе, 4 с |
| `tests/hotkeys-69-keys.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 2.9 | ✅ | клавиши (ввод), 3 с |
| `tests/hotkeys-69-keys2.test.ts` | app, oracle-states, sim, work (через lib/economy.ts, lib/move.ts, lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 3.0 | ✅ | клавиши (ввод), 4 с |
| `tests/hotkeys-69-web.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 37.0 | ✅ | клавиши в классике и веб-режиме (ввод), 38 с |
| `tests/input-province.test.ts` | app, sim | 7.1 | ✅ | ввод провинции → камера и выделение (ввод), 7 с |
| `tests/lab-catalog.test.ts` | sim, work | 243.4 | ✅ | каталог состояний и сессия лаборатории по всем состояниям, 261 с |
| `tests/lab-frame-views.test.ts` | sim | 6.4 | ✅ | виды-кадры лаборатории на подставном canvas (вид), 7 с |
| `tests/lightning-lab.test.ts` | sim, snapshot, work | 3.2 | ✅ | вид лаборатории молнии (снимки); сверка — combat-lightning-oracle, 4 с |
| `tests/magic-exact-lab.test.ts` | manifest, records, sim, skipif, work (через lib/ai-oracle.ts, lib/ai-tactics.ts, lib/ai.ts, lib/economy-oracle.ts, lib/economy.ts, lib/magic-exact.ts, lib/province-frames.ts, lib/realm.ts, lib/rng-battles.ts, lib/shell-frames.ts, playthrough/lib/control.ts, playthrough/lib/play.ts) | 21.0 | ✅ | вид лаборатории «заклинание кадр в кадр»; сама сверка — magic-exact в быстром наборе, 24 с |
| `tests/magic-lab.test.ts` | app, oracle-states, sim, snapshot, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 11.0 | ✅ | вид лаборатории магии на собранных состояниях (снимки кадров); правила магии ловят magic-*/verify-*/*-oracle в быстром наборе, 12 с |
| `tests/panels-lab.test.ts` | app, sim, work | 151.6 | ✅ | матрица «вид панели × состояние каталога» (вид), 178 с |
| `tests/perf72-guard.test.ts` | sim, work (через lib/perf72.ts) | 63.6 | ✅ | счётчики операций на кадр (скорость, не правило), 60 с |
| `tests/platform/disc-real.test.ts` | manifest, skipif | 15.4 | ✅ | чтение настоящих образов диска (платформа), 19 с |
| `tests/playthrough-lab.test.ts` | sim, snapshot, work (через playthrough/lib/soak-world.ts) | 10.8 | ✅ | вид лаборатории play на состояниях партии (снимки), 15 с |
| `tests/playthrough/lab-smoke.test.ts` | work | 44.5 | ✅ | дымовой прогон каждого вида лаборатории, 53 с |
| `tests/playthrough/p2-sound.test.ts` | app, records, sim, skipif, work (через lib/economy-oracle.ts, lib/economy.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 27.9 | ✅ | журнал звуков и CD сквозной партии (слой звука), 28 с |
| `tests/playthrough/p3-sound.test.ts` | app, records, sim, skipif, work (через lib/economy-oracle.ts, lib/economy.ts, playthrough/lib/control.ts, playthrough/lib/p2-sound.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 31.6 | ✅ | журнал звуков и CD сквозной партии 3 (слой звука), 30 с |
| `tests/province-view.test.ts` | sim, work (через lib/province-cases.ts, lib/province-frames.ts, lib/shell-frames.ts) | 65.7 | ✅ | экран провинции против кадров эталона (вид), 72 с |
| `tests/punt-lab.test.ts` | sim, snapshot, work | 3.0 | ✅ | вид лаборатории лодки испанцев (снимки); сверка — punt-oracle в быстром наборе, 4 с |
| `tests/pyramid-priest-76-assign.test.ts` | sim (через lib/economy.ts) | 68.6 | ✅ | перебор назначений жрецов по таблице из кода оригинала, 85 с; правку ловят pyramid-priest-76-oracle/-game в быстром наборе |
| `tests/realm-panels-lab.test.ts` | sim, work (через lib/realm-panel-frames.ts, lib/shell-frames.ts) | 163.0 | ✅ | матрица «окно Realm × состояние каталога» (вид), 195 с |
| `tests/shell-lab-matrix.test.ts` | sim, work | 238.7 | ✅ | матрица «вид этапа 6 × состояние каталога» (вид), 269 с |
| `tests/smooth-scroll-mut53.test.ts` | app, sim | 4.5 | ✅ | плавная прокрутка веб-режима (вид/ввод), 6 с |
| `tests/sound/extract-sync.test.ts` | records (через sound/lib.ts) | 4.3 | ✅ | производные документы звука = генератору (слой звука), 6 с |
| `tests/sound/lab.test.ts` | sim, snapshot, work | 10.9 | ✅ | вид лаборатории звука (слой звука), 12 с |
| `tests/sound/module.test.ts` | records, sim (через sound/lib.ts) | 2.4 | ✅ | модуль звука (слой звука), 3 с |
| `tests/sound/music-app.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 2.8 | ✅ | музыка в приложении (слой звука), 3 с |
| `tests/sound/music-lab.test.ts` | sim, snapshot, work | 3.3 | ✅ | вид лаборатории музыки (слой звука), 4 с |
| `tests/sound/page-ui.test.ts` | app, oracle-states, sim, work (через lib/oracle.ts, lib/port-saves.ts, lib/shell-frames.ts, lib/side-rest.ts) | 2.8 | ✅ | звук на странице (слой звука), 4 с |
| `tests/sound/scenarios.test.ts` | app, records, sim, work (через lib/economy-oracle.ts, lib/economy.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 13.9 | ✅ | сценарии звука против эталона (слой звука), 14 с |
| `tests/sound/shell-sounds-40.test.ts` | app, records, sim, work (через lib/economy-oracle.ts, lib/economy.ts, sound/console.ts, sound/lib.ts, sound/replay.ts) | 3.0 | ✅ | звуки оболочки (слой звука), 4 с |
| `tests/terrain-cache.test.ts` | app, sim, work | 70.8 | ✅ | кэш земли = рисованию с нуля (оптимизация вида), 69 с |
| `tests/view-intro.test.ts` | work (через lib/shell-frames.ts) | 6.8 | ✅ | заставка Prophecy (вид), 8 с |
| `tests/wide-edges.test.ts` | app | 5.9 | ✅ | края экрана веб-режима (вид/ввод), 6 с |
| `tests/wide-layout.test.ts` | app, sim | 3.3 | ✅ | логический кадр веб-режима W×600 (вид), 4 с |
| `tests/wide-merge51.test.ts` | app, sim | 2.1 | ✅ | аудит слияния веб-режима с этапом 51 (вид), 2 с |
| `tests/wide-province.test.ts` | app, sim, work | 18.8 | ✅ | широкая провинция веб-режима (вид), 18 с |
| `tests/wide-realm-compose.test.ts` | app, sim, skipif, work (через lib/realm-replay.ts, lib/trade-replay.ts) | 28.5 | ✅ | перенос кадра широкого Realm (вид веб-режима), 34 с |
| `tests/wide-realm-fill.test.ts` | app | 5.9 | ✅ | заливка широкого Realm (вид веб-режима), 6 с |
| `tests/wide-realm-quilt.test.ts` | app | 2.2 | ✅ | сборка широкого Realm из кусков (вид веб-режима), 3 с |
| `tests/wide-realm-windows.test.ts` | app | 5.1 | ✅ | окна широкого Realm (вид веб-режима), 5 с |
| `tests/wide-screens.test.ts` | app, sim, work | 7.8 | ✅ | экраны веб-режима при двух ширинах (вид), 8 с |
| `tests/wide-slide-input.test.ts` | app | 7.5 | ✅ | ввод веб-режима: сдвиг карты (ввод), 8 с |
| `tests/windows-cursors.test.ts` | app, sim, skipif, work (через lib/realm-panel-frames.ts, lib/realm-replay.ts, lib/shell-frames.ts, lib/windows.ts) | 3.8 | ✅ | курсоры окон (вид/ввод), 5 с |
| `tests/windows-lab.test.ts` | sim, skipif, work (через lib/panel-frames.ts, lib/province-frames.ts, lib/realm-panel-frames.ts, lib/shell-frames.ts, lib/v1.ts) | 120.7 | ✅ | матрица «окно × состояние каталога» (вид), 148 с |

### Вне наборов (5) — признака сверки нет: записей, work/ и снимков не читают, модулей симуляции и AppSession не трогают, skipIf/runIf нет
| файл | почему вне (что проверяет) | время, с |
|---|---|---|
| `tests/feedback-63-31.test.ts` | прямоугольник ролика на экране (арифметика вида), симуляции нет | 0.0 |
| `tests/file-cache.test.ts` | локальная копия файлов «с сервера» на подставном fetch и хранилище в памяти (платформа) | 0.2 |
| `tests/platform/video/video-platform.test.ts` | манифест и очередь перекодирования роликов, импорт образа (платформа) | 0.3 |
| `tests/save-download.test.ts` | имя и байты скачиваемого слота сохранения из хранилища в памяти (приложение, без симуляции) | 0.0 |
| `tests/view-resources-inflight.test.ts` | загрузка ресурсов вида не дублируется (вид; файлы игры — только как источник байтов) | 0.1 |
<!-- sets:end -->
