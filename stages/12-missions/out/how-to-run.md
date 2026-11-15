# Этап 12 — как запустить и посмотреть (миссии Prophecy, испанцы, победа и поражение)

Всё — из `port/`. Установка и файлы игры — [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md).
```sh
cd port && npm run dev -- --port 5191     # лаборатория http://localhost:5191/ , игра http://localhost:5191/play.html
```

## Игра `/play.html`
Набор модулей по умолчанию теперь `economy, combat, magic, realm, ai, missions = original` (`src/registry.ts PLAY_MODULES`).
Меню → **Prophecy** → Ok → провинция 25 → Escape → Realm. Что теперь происходит:
- **Брифинги по срокам**: окно-свиток останавливает партию до Ok, потом время идёт дальше. М1 — через 5 лет от первого
  шага суток, М3 — сразу окно при взятии 28 и брифинг через 40 суток (Ok — партия сама входит в 28), М9/М11 — через 15 суток
  после 6/5 провинций, М2/М7/М6 и таймеры дракона — по взятию 32/15/43/42 (сроки — [coverage.md](coverage.md)).
- **Провинции миссий** (19, 26, 28, 23, 43, 5, 11, 38, 2): правый клик по провинции миссии → окно миссии → провинция с людьми
  `misiNNN.man`, героями и предметами; **m** или кнопка «mo» на верхней полосе — окно целей; исход — через 26 кадров окно
  итога («Victory!» / «Defeat!»), награды, смена владельца; выход без исхода — провал.
- **Испанцы**: с 1519/04/08 (или раньше — если у игрока почти все провинции) каждые 45 суток высадка 80/100 у провинции из
  {15, 25, 32, 5}; первая — с окном брифинга.
- **Конец партии**: YOU WIN на 6-й высадке при 0 испанских провинций, GAME OVER (AZTEC) — нет провинций и отрядов, (SPAIN) —
  то же, если испанцы взяли последнюю; Ok → главное меню (ролик и титры — вне этапа).

Ждать годы долго — быстрее лаборатория (ниже): состояния-«кануны» доводят до события за одни сутки.

## Лаборатория (`http://localhost:5191/?…`)
Модули в адресе: `modules=missions=original` (остальное — заглушки; окна и таблицы от них не зависят); `t=14` — одни сутки
(1000 мс на сутки, такт 83 333 мкс). Кнопки лаборатории — пуск/пауза, шаг, скорость.

| вид | адрес (пример) | что видно |
|---|---|---|
| `missions` | `view=missions&state=built/missions-day1&modules=missions=original` | таблицы: 12 миссий (срок, флаги, finished/endDelay), 4 таймера (Spain — высадок осталось), испанские отряды Realm, списки миссий провинций; «шаг: сутки» — меняются |
| `mission-info` | `view=mission-info&state=built/mw-m1-eve&modules=missions=original&t=14` | окно, открытое модулем за эти сутки: брифинг М1 |
| `mission-info` | `view=mission-info&state=init&text=mission11_info&scroll=120` | любое окно по ключу; или `m=3&kind=s` (`info`/`s`/`e`/`f`/`i`, `early=1` — ветка «1»); `scroll` — пикс. свитка |
| `mission-outcome` | `view=mission-outcome&state=init&m=5&result=1` | итог миссии: `result=1` успех, `2` провал |
| `mission-info` | `view=mission-info&state=built/mw-m3-fail-enter&modules=missions=original&cmd=enterProvince:province=28&t=40` | вход в 28 без людей → через 26 кадров итог «провал» М3 |
| `mission-objectives` | `view=mission-objectives&state=built/m5-enter&prov=23` | провинция 23 + окно целей М5 (2 цели); `prov=11` — М8; `prov=28` на `built/m3-eve` — М3 |
| `mission-landing` | `view=mission-landing&state=built/spain-first-eve&modules=missions=original&t=14` | Realm после первой высадки: отряд племени 6 у города; окно высадки — `view=mission-info` с тем же адресом |
| `mission-gameend` | `view=mission-gameend&state=init&code=2` | окно конца партии: `code=0` SPAIN, `1` AZTEC, `2` YOU WIN |
| `missions` | `view=missions&state=built/m5-enter&modules=missions=original&cmd=enterProvince:province=23&t=2` | вход в 23 командой адреса: М5 активна, люди `misi005` (20) поставлены — `.man` лаборатория теперь даёт (тест `missions-lab`) |

### Состояния этапа (17; описание и происхождение — в каталоге лаборатории `/`)
`port/states/built/missions.ts` (12) и `mission-windows.ts` (5); каждый вид открывается на каждом из них на заглушках
(тест `missions-lab` «каждый вид открывается на каждом состоянии этапа»).

| состояние | что будет (сутки = `t=14`) | смотреть |
|---|---|---|
| `missions-day1` | первые сутки: М1 срок 1424/07/04, М5/М8 активны, испанские таймеры | `missions` |
| `m1-enter` | отряд игрока в 19: вход — окно `s1`, 5 целей | `mission-objectives&prov=19` |
| `m3-eve` | сутки → брифинг М3 и автовход в 28 (39 человек) | `mission-info&t=14`, `mission-objectives&prov=28` |
| `m4-eve` | сутки → нападение 186 человек на 28 | `missions&t=14` |
| `m5-enter` | отряд в 23: вход — окно `s0`, `misi005`, король | `mission-objectives&prov=23` |
| `m8-rings` | половинки кольца в доме колец: вход в 11 → успех М8 | `missions&cmd=enterProvince:province=11&t=2` |
| `m10-eve` | сутки → `misi010` в 38 и автовход | `missions&t=14` |
| `m11-eve` | сутки → брифинг М11 | `mission-info&t=14` |
| `dragon1-eve` | сутки → Dragon1: 43 в руины, нейтралам | `missions&t=14` |
| `spain-first-eve` | сутки → первая высадка | `mission-landing&t=14` |
| `spain-6th-eve` | сутки → 6-я высадка, YOU WIN | `missions&t=14` |
| `defeat-eve` | 10 суток → GAME OVER (AZTEC); нужен `realm=original,economy=original` | `missions` |
| `mw-m1-eve` | сутки → брифинг М1 | `mission-info&t=14` |
| `mw-m3-activate-eve` | сутки → окно активации М3 | `mission-info&t=14` |
| `mw-m9-eve` | сутки → брифинг М9 | `mission-info&t=14` |
| `mw-dragon0-eve` | сутки → текст о Змее (Dragon0) | `mission-info&t=14` |
| `mw-m3-fail-enter` | вход в 28 → итог «провал» М3 | `mission-info&cmd=enterProvince:province=28&t=40` |

Конец партии «в первом кадре» (AZTEC/SPAIN) в каталог не входит (на заглушках сутки не шли бы): его собирает тест
`missions-app`, окно — вид `mission-gameend`.

## Проверки
```sh
npm run check                                         # типы, границы, все тесты, покрытие
npx vitest run tests/missions-*.test.ts               # модуль миссий: формулы, провинции, окна, сверка, сторожа документов
npx vitest run tests/missions-records.test.ts tests/missions-records-province.test.ts tests/missions-oracle.test.ts  # сверка с эталоном (записи)
npx vitest run tests/balance-constants.test.ts        # критерий 2: «нет констант баланса» (смотрит src/missions, src/view/missions, src/app/missions)
E2E_PORT=5300 npx playwright test tests/e2e/missions-lab.spec.ts --project dev   # виды этапа в браузере
```
- Сверка с эталоном — по срезам `out/records/` (в git) и сохранениям `~/workspace/theocracy/work/12-missions/scenarios/`
  (манифест `manifest-scenarios.sha256`; нет — тесты на них пропускаются); живой эталон не нужен. Таблица — [scenarios.md](scenarios.md),
  «Сверка порта». Правило → тест — [coverage.md](coverage.md) (сторож `missions-coverage-doc`); окна → тест — [layout.md](layout.md).
- Сторож чисел баланса (критерий 2): `tests/balance-constants.test.ts` — каждое число в `src/missions/**`, `src/view/missions/`,
  `src/app/missions/`, `states/built/missions.ts`, `mission-windows.ts` помечено «число: причина» или взято из `params`
  (тест «смотрит файлы этапа 12»).

### Итог повторного прогона (менеджер этапа, 2026-11-15, после 6c24df0, сосед прогон закончил)
- `npm run check` (07:53–08:19, 1522 с): **`Test Files 167 passed (167)`, `Tests 3447 passed (3447)`**, ошибок нет, код выхода 0.
  Покрытие строк: `src/missions` 100 %, `src/view/missions` 100 %, `src/app/missions` 97,54 %, всё вместе 98,02 %.
- `E2E_PORT=5300 npx playwright test tests/e2e/lab.spec.ts`: **7 passed** (2,0 мин); тест «каждая пара вид × состояние»
  — 1,7 мин при лимите 120 с (впритык: каталог вырос на 17 состояний этапа; запись во «Входящих» этапа 5).

### Итог прогона (кусок Д, 2026-11-15, ветка `stage/12-missions` после 7cebce3)
Машина под нагрузкой (рядом полный `check` и e2e этапа 16; load 3,5 на старте, 7–9 к концу; 7 ГБ без подкачки).
- `npm run check` (06:54–07:28, 2036 с): `tsc` — без ошибок; **`Test Files 166 passed (167)`, `Tests 3429 passed (3447)`,
  `Errors 1 error`** — единственная ошибка не тест: `Worker exited unexpectedly with signal SIGKILL … while running test file
  tests/economy-place.test.ts` (процесс-воркер убит при нехватке памяти — два полных прогона на 7 ГБ одновременно). Отдельно
  сразу после: `npx vitest run tests/economy-place.test.ts` — **`Tests 33 passed (33)`** (32 с). `tests/save.test.ts` («все .tsg из
  work/») в этом прогоне прошёл. Ни один тест не упал.
- Покрытие (строки, порог 90 % на каждый модуль — `vitest.config.ts`, нарушений порога нет): **`src/missions` 100 %**,
  `src/missions/descr` 95,87 %, `src/view/missions` 100 %, `src/app/missions` 97,54 %; остальные: `src/ai` 99,83, `src/app` 99,52,
  `src/combat` 94,23, `src/core` 99,67, `src/economy` 97,71, `src/lab` 100, `src/magic` 98,44, `src/platform` 98,44, `src/realm` 96,73,
  `src/view` 97,63; всё — 97,96 %.
- e2e: `E2E_PORT=5300 npm run e2e` (07:29–07:37, load 7–10) — **`47 passed`, `1 failed`**: `tests/e2e/lab.spec.ts:27`
  «каждая пара «вид × состояние» открывается без ошибок; шаг «сутки» меняет дату» — `Test timeout of 120000ms exceeded` на
  `?view=table&state=built/realm-march` (один тест обходит **все** состояния каталога за 120 с). Повтор только `lab.spec.ts` — то
  же (6 passed, 1 failed); с откатом `src/lab/world.ts` к main (без загрузки `.man`) — тоже падает, т. е. причина не в правке
  этапа, а в общем бюджете времени теста при нагрузке 8–10 (состояний в каталоге всё больше; этап 12 добавил 17) ❓ —
  перепроверить на спокойной машине. Тесты этапа (`missions-lab.spec.ts`) — зелёные.

## Не сделано
Подробно — [assumptions.md](assumptions.md) §2–3: дракон М6 (только событие), туман войны, стена как проходимость, надетые
предметы героев, сдвиг предметов (−2,−2), лодка `cPunt`, ролики и титры (вне этапа); запросы для боя (keepsBattle и др.) в бой
не подключены (этап 17). С эталоном не сверены: успех М2, М4, М6, М7, М8, М10, М11, срабатывание таймеров дракона, высадки 7–8.
