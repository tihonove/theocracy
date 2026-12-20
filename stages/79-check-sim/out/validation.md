Заход 1 — 2 из 5 (❌ 1; ⚠️ 2, 5; ✅ 3, 4); текст — в истории git (коммит перед `f8577eeb`).

# Этап 79 — валидация (заход 2)

Валидатор, свежий контекст, 2026-12-20. Дерево: `stage/79-check-sim`, `f8577eeb` (main влит). Все прогоны vitest — по
одному, под блокировкой эталона (`ORACLE_LOCK_TIMEOUT=10800 …/0-oracle/out/lock`). Рабочие файлы проверки —
`/tmp/claude-1000/s/415906850997/scratchpad/v2/`.

## Этап не менял код игры и сверки ✅
`git log --oneline --no-merges 9e93f4f2..HEAD -- port`: коммиты «Этап 79» (`a8ff5fdf`, `18f830bc`, `a351286e`, `71c449e2`)
трогают только `package.json` (+2 строки `check:sim`, `check:sim:all`), `scripts/check-sim.ts`, `vitest.sim.config.ts`,
`tests/sim-set.ts`, `tests/sim-set.test.ts`, `tests/ci-set.ts` (+1 строка — сторож). Остальные коммиты в `port/` — «Этап
80», «Этап 81» (пришли слиянием `main`). `git diff --stat f68cc2c8 HEAD -- port` — пусто.

## Критерий 1 — перечень по признаку ✅

- Набор вычисляется на лету по коду тестов (`tests/sim-set.ts`: лексер без комментариев, транзитивно по локальным
  библиотекам; признаки `work`, `records`, `manifest`, `oracle-states`, `data`, `snapshot`, `sim`, `app`, `skipif`), не по
  именам. Признак описан в `research.md` («Признак»).
- **Дыра захода 1 закрыта.** Файлы `CI_SET` с признаком теперь идут и в `check:sim` (`simSets()` больше не исключает
  `CI_SET`). Проверено: CI-набор в окружении `check-ci.ts` (THEO_* → пустой каталог, пустой `HOME`) с JSON-репортёром —
  `106 passed`, `969 passed | 150 skipped`; файлов с пропусками 30, **все 30 — в `check:sim -- --list`**. В моём прогоне
  `check:sim` (JSON) у этих файлов пропусков нет (кроме одного теста `help-panels`, см. ниже): напр. `late-missions` 26/26,
  `late-end` 20/20, `panels-special-frames` 23/23 пройдено.
- `--list` на HEAD: всего 552 файла (вне `tests/full/`); `check:sim` — 458, `check:sim:all` — 57, `check:ci` — 106 (из них
  74 и в check:sim(:all), 32 только в check:ci), вне наборов — 5. Разбиение полное, пересечений fast/slow нет.
- Пропуски `check:sim` (мой прогон, JSON): 4 теста — `help-panels` (нет записей `help_panels.py scan` в `work/`),
  `save.test.ts` ×2 (`SAVE_ALL=1`, `SAVE_MANIFEST=gen` — режимы по переменной), `playthrough/soak-dump` (выгрузка по
  переменной). Совпадает с `research.md`, причины верны; те же 4 пропуска — и в полном check (`11006 passed | 4 skipped`).
  Сверок, пропущенных из-за отсутствия файлов, нет.
- Свой grep (не сканером этапа) по 32 файлам «только check:ci» и 5 «вне наборов» на `records|work|oracle|snapshot|sha256|
  data/|refs|states/|THEO_|existsSync|skip|gameFile|diskFiles|AppSession|импорт модулей симуляции`: записей эталона,
  `work/`, снимков, состояний эталона никто не читает; `existsSync` в файлах check:ci — проверки документов/файлов репо
  (formulas-doc, layout-doc, ci-set). Файлы «вне наборов» открыты все пять: `feedback-63-31` (арифметика прямоугольника
  ролика), `file-cache` (подставной сервер), `save-download` (хранилище в памяти), `view-resources-inflight` (`diskFiles`
  только как источник байтов), `platform/video/video-platform` — причины в `research.md` верны. Мелочь: в `video-platform`
  есть сверка sha256 двух роликов из `raw/video` под `if (!existsSync) return` — это файлы игры, не эталон; в
  `research.md` о ней не сказано.
- Набор-шаблон sprint-8 (`git show 9e93f4f2:sprints/sprint-8.md`, своим `ls`-глобом): 172 файла, все в
  `check:ci ∪ check:sim ∪ check:sim:all`; не в check:sim(:all) только 4 (`*-formulas-doc`, `playthrough/formulas-all` —
  проверки документов, без пропусков в check:ci). Что шаблон пропускал — 288 файлов `check:sim(:all)` вне шаблона и CI.
- Таблица `research.md` («на 2026-12-20; актуальный — `--list`»): 551 файл / check:sim 457; `--list` — 552 / 458. Разница
  одна: `tests/battle-button-81.test.ts` (этап 81, пришёл из `main`; в `check:sim` есть, в таблице нет). Таблица честно
  помечена «на дату», расхождение объяснимо — некритично. Список `check:sim:all` (57) совпадает с `SLOW`.
- Файлы полного check вне check:ci и check:sim перечислены с причиной (5, таблица «Вне наборов»).

## Критерий 2 — тест-сторож ✅

- Сторож `tests/sim-set.test.ts` — в `CI_SET` (строка 87), идёт в `check:ci` (мой прогон `check:ci`: 106 файлов зелёные).
- Пробы (файлы созданы, прогнаны `node scripts/check-sim.ts [--all] --list` и `npx vitest run tests/sim-set.test.ts` под
  блокировкой, затем удалены; `tests/ci-set.ts` восстановлен `git checkout`):
  | проба | итог |
  |---|---|
  | a. новый файл читает `../../stages/9-magic/out/records/x.json` | сам в `check:sim --list` |
  | b. `it.skipIf(!existsSync(f))`, файл добавлен в `ci-set.ts` (проба захода 1) | **теперь** в `check:sim --list` — сверка не теряется |
  | e. новый файл с `toMatchSnapshot` | сам в `check:sim --list` |
  | f. динамический `await import('../src/economy/index.ts')` | сам в `check:sim --list` (признак `sim`) |
  | h. импорт `AppSession` | сам в `check:sim --list` |
  | d. `tests/data/zz-val2.json` читается по пути `'da' + 'ta'`, `'zz-' + 'val2.json'` | вне наборов; сторож **красный**: «запись tests/data/<файл> не читает ни один файл check:ci / check:sim … назвать файл записи строкой в коде теста или дополнить SIGNS», `["zz-val2.json"]` — понятно |
  | снимок `tests/__snapshots__/qq-orphan/` без владельца | сторож **красный**: «снимок tests/__snapshots__/<имя> без файла в check:ci / check:sim», `["qq-orphan"]` |
  | c. в `ci-set.ts`: путь `work/` по кускам (`'wo' + 'rk'`) и `if (!existsSync(p)) return` | «только check:ci», сторож зелёный — сверка в CI проходит пустой и теряется молча |
  | g. в `ci-set.ts`: путь от `process.env.THEO_WORK` без строки-запаса, `if (!existsSync) return` | то же — молча потеряна |
- Оставшиеся ограничения (c, g) описаны: `research.md` «Чего признак не видит» и `assumptions.md` (путь без признаковой
  строки/имени; обратная проверка — только для `tests/data` и снимков); пропуск в стиле `if (!existsSync) return` в
  `CI_SET` — там же, в разделе «Пропуски». Вариант g (`process.env.THEO_WORK` — идентификатор, не строка) явно не назван,
  но подпадает под ту же формулировку; в существующих тестах `THEO_WORK` без запаса `'workspace/theocracy/work'` не
  встречается (grep). Некритично.
- Мелочь: обратная проверка `tests/data`/снимков засчитывает «владельцем» и сам сторож — он через `sim-set.ts`/`ci-set.ts`
  несёт все их строки и признак `snapshot` (`entry('tests/sim-set.test.ts')` = manifest, oracle-states, records, snapshot,
  work). Снимок или запись, чьё имя совпадает с подстрокой имени файла из `CI_SET`/`SLOW`, сторож не поймает (так моя
  первая проба снимка `zz-val2` прошла зелёной из-за строк `tests/zz-val2-*.test.ts` в `ci-set.ts`). На практике редкость.

## Критерий 3 — время ✅

- Один процесс vitest: `ps` на 120-й секунде `check:sim` — `sh → node scripts/check-sim.ts → node …/vitest run --config
  vitest.sim.config.ts --maxWorkers=2` и два воркера; второго vitest от этапа нет (`spawnSync` один, tsc нет).
- Мой замер `npm run check:sim` (под блокировкой, JSON-репортёр): 17:15:01–17:29:10 UTC = **849 с (14,2 мин)**, vitest
  846 с; `457 passed | 1 skipped (458)`, `5186 passed | 4 skipped`, код 0. До: load 4,12, доступно 5221 МБ; после: load
  7,40, доступно 5228 МБ. Рядом с 17:20 шёл vitest этапа 81 **без блокировки** (`npx vitest run tests/ai-lab… *-lab`) —
  машина не была свободна, и всё равно ≤ 15 мин. Замеры этапа без соседей — 712–762 с; запас при чужой нагрузке мал
  (≈ 50 с) — замечание, не провал.
- `npm run check:sim:all` (один замер): 17:29:10–17:47:19 UTC = **1089 с (18,2 мин)**, `57 passed`, 5373 теста, пропусков
  нет, код 0 (тот же сосед; load 7,4 → 7,2, доступно 5227 → 4554 МБ). У этапа — 993 с. Порог 15 мин к долгой части не
  относится.
- Деление описано: `research.md` «Деление» и «Замеры» (что куда, почему, перечень с временами обоих частей), причина и
  время — у каждой строки `SLOW`. Замечание: в `SLOW` есть и сверки с эталоном вида (`province-view` — кадры эталона,
  `feedback-69-circles-frames`, `sound/scenarios`), т. е. перед досрочной сдачей они не идут; это осознанный выбор с
  причиной («вид»), но правка симуляции (позиции людей) может сдвинуть кадры провинции.

## Критерий 4 — зелёно на `main` ✅

- `npm run check:ci -- --maxWorkers=2` (под блокировкой): код 0 (tsc первым — иначе vitest не стартует), `106 passed`,
  `969 passed | 150 skipped`.
- `check:sim` зелёный (849 с, см. выше), `check:sim:all` зелёный. Красных сверок нет.
- Полный `npm run check` (сам не гонял, по поручению): лог `full-f68cc2c8.log` — первая строка `f68cc2c8…`, последняя
  `exit:0`; `tsc && vitest run --coverage --maxWorkers=2`; `551 passed | 1 skipped (552)` (= 552 файла текущего дерева),
  `11006 passed | 4 skipped`, 5602 с; покрытие Lines 99,04 %, ни одного FAIL и сообщения о пороге. `git diff --stat
  f68cc2c8 HEAD -- port` пусто — лог применим к HEAD. Состав полного check не изменён: `git diff 9e93f4f2 HEAD --
  port/vitest.config.ts` пусто; в `package.json` только `+check:sim`, `+check:sim:all`, `check` прежний (`tsc && vitest run
  --coverage`).

## Критерий 5 — документы ✅

- `sprints/sprint-8.md`, «Набор перед досрочной выкладкой»: старый `npx vitest run <шаблон>` заменён на `check:ci` +
  `check:sim` под блокировкой; формулировка точная: «все файлы тестов с признаком сверки …, в том числе файлы `check:ci`,
  где эти сверки без файлов игры пропускаются; кроме долгих (`SLOW`)», `:all` и полный check — перед валидатором, «вне
  обоих наборов — несколько тестов платформы и вида без признака». Согласовано с кодом.
- `stages/_template/STAGE.md` — абзац «Досрочная сдача правки … `npm run check:sim`» (с `check:ci` тоже, `SLOW` → `:all`).
- `sprints/stage-prompt-template.md` — блок «Человек ждёт исправления» с `check:sim` под блокировкой; готовый
  текст-образец для `stages/80-feedback-17/manager-prompt.md` — в `research.md` (файл этапа 80 не тронут, как велит
  `STAGE.md`; в промпте этапа 81 `check:sim` уже есть).
- `out/how-to-run.md` — команды совпадают с `package.json`/`scripts/check-sim.ts` (`--all`, `--list`, аргументы vitest,
  `SIM_WORKERS`); описано, что делает сторож и что числа он не сверяет. `assumptions.md` — ограничение признака.
- Неточности (некритично): `sprint-8.md` и `how-to-run.md` — `check:sim:all` «~15 мин» (замеры 16,6 и 18,2 мин);
  `how-to-run.md` — полный check «~1 ч» (лог: 5602 с ≈ 1,6 ч); таблица `research.md` без `battle-button-81` (помечена «на
  дату»).
- Мутационного тестирования нет.

## Итог: 5 из 5 (✅ 1, 2, 3, 4, 5) — этап можно принимать

Замечания (не блокируют):
1. `check:sim` под соседней нагрузкой — 14,2 мин, запас до 15 мин мал; при росте набора — переносить в `SLOW`.
2. Сверки с эталоном вида (`province-view`, `feedback-69-circles-frames`, `sound/scenarios`) — только в `:all`.
3. Признак не видит путь без признаковой строки (по кускам, от `process.env.THEO_WORK`); в `CI_SET` такая сверка с
   `if (!existsSync) return` теряется молча — описано как ограничение.
4. Обратная проверка `tests/data`/снимков засчитывает сам сторож «владельцем» имён из `ci-set.ts`/`sim-set.ts`.
5. Мелкие неточности времени в документах; таблица `research.md` на 1 файл отстаёт от `--list`.
