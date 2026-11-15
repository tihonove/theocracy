# Этап 12, кусок Г — как посмотреть окна миссий (черновик для how-to-run.md)

Всё — из `port/`. Установка и файлы игры — [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md).
```sh
PORT=5191 npm run dev     # лаборатория http://localhost:5191/ , игра http://localhost:5191/play.html
```

## Игра (`/play.html`, модули по умолчанию — все настоящие, в т. ч. `missions=original`)
Меню → **Prophecy** → Ok → провинция 25 → Escape → Realm.

| Где | Что сделать | Что видно |
|---|---|---|
| Realm | правый клик по провинции **11** (Violated Concordance) или **23** (Sons of Blood) | сначала окно миссии (свиток, Ok / Pause / Replay; партия стоит), Ok → провинция ✅ С7, С14 |
| провинция миссии | **m** или кнопка «mo» на верхней полосе (≈ 300, 13) — доступна только в провинции с миссией | окно целей «Mission Objectives»: имя миссии, цели с галками; OK / Return / Esc — закрыть |
| провинция миссии с чужими | Escape → «Escape» → Yes | сначала провал миссий провинции (`missionsFailAll`) — окно итога «Defeat!», потом бегство ✅ С2, С7 |
| Realm, сутки | ждать сроков (М1 — через 5 лет, М3 — после взятия 28, М9/М11 — 6/5 провинций, испанцы — 1519 год) | окно брифинга останавливает партию до Ok; после Ok время идёт дальше |
| Realm | М3: Ok брифинга | партия сама входит в провинцию 28 (вход по требованию миссии — модуль миссий, В2) — экран провинции |
| конец партии | нет провинций и отрядов / 6-я высадка испанцев отбита | окно GAME OVER (AZTEC)/(SPAIN) или Victory!; Ok → главное меню ✅ С16, С17 (ролик и титры не показываются — «Вне этапа») |

Быстрее — лаборатория (ниже): состояния-«кануны» доводят до окна за одни сутки.

## Лаборатория
Набор модулей в адресе — `modules=missions=original` (остальное — заглушки; окна от них не зависят). `t=14` — одни сутки
(1000 мс на сутки, такт 83 333 мкс, первый такт — `resume`).

| Вид | Адрес (пример) | Что видно |
|---|---|---|
| `missions` | `/?view=missions&state=built/missions-day1&modules=missions=original` | таблицы: 12 миссий (срок, флаги, finished/endDelay), 4 таймера (Spain — высадок осталось), испанские отряды Realm, списки миссий провинций; шаг «сутки» — меняются |
| `mission-info` | `/?view=mission-info&state=built/mw-m1-eve&modules=missions=original&t=14` | окно, открытое модулем за эти сутки (из журнала сессии): брифинг М1 |
| `mission-info` | `/?view=mission-info&state=init&text=mission11_info&scroll=120` | любое окно по ключу (`text=`), или `m=3&kind=s` (`info`/`s`/`e`/`f`/`i`, `early=1` — ветка «1»); `scroll` — пикс. свитка от начала |
| `mission-outcome` | `/?view=mission-outcome&state=init&m=5&result=1` | итог миссии: `result=1` успех (`text_e`), `2` провал (`text_f`) |
| `mission-objectives` | `/?view=mission-objectives&state=built/m5-enter&prov=23` | провинция 23 + окно целей М5 (2 цели); `prov=11` — М8, `prov=28` на `built/m3-eve` — М3 |
| `mission-landing` | `/?view=mission-landing&state=built/spain-first-eve&modules=missions=original&t=14` | Realm после первой высадки: отряд племени 6 у города провинции высадки; окно высадки — `view=mission-info` с тем же адресом (`missionSpain_info_1`) |
| `mission-gameend` | `/?view=mission-gameend&state=init&code=2` | окно конца партии: `code=0` SPAIN, `1` AZTEC, `2` YOU WIN |

### Состояния этапа (окна)
Свои (кусок Г, `port/states/built/mission-windows.ts`) — все «канун», на заглушках сутки идут:

| Состояние | Что будет | Вид |
|---|---|---|
| `built/mw-m1-eve` | сутки → брифинг М1 `mission01_info` | `mission-info&t=14` |
| `built/mw-m3-activate-eve` | сутки → окно активации М3 `mission03_info` (28 у игрока) | `mission-info&t=14` |
| `built/mw-m9-eve` | сутки → брифинг М9 `mission09_text_i0` | `mission-info&t=14` |
| `built/mw-dragon0-eve` | сутки → текст о Змее `mission06_info` (Dragon0) | `mission-info&t=14` |
| `built/mw-m3-fail-enter` | вход в 28 (`cmd=enterProvince:province=28`) → через 26 кадров итог «провал» `mission03_text_f0` | `mission-info&cmd=enterProvince:province=28&t=40` |

Куска В2 (`port/states/built/missions.ts`), для окон: `missions-day1` (М5, М8 активны — окна при входе в 23 и 11, цели),
`m3-eve` (брифинг М3 и вход в 28), `m11-eve` (брифинг М11), `spain-first-eve` (первая высадка), `spain-6th-eve` (сутки →
YOU WIN), `defeat-eve` (поражение AZTEC через 10 суток — нужен `realm=original`), `m5-enter`, `m1-enter` (окна при входе).
Конец партии «в первом кадре» в каталог не входит (на заглушках сутки бы не шли — сторож каталога): его собирает
`tests/missions-app.test.ts`, окно — вид `mission-gameend`.

## Проверки
```sh
npx vitest run tests/missions-windows-frames.test.ts tests/missions-windows-layout.test.ts tests/missions-app.test.ts \
  tests/missions-lab.test.ts tests/missions-layout-doc.test.ts
E2E_PORT=5300 npx playwright test tests/e2e/missions-lab.spec.ts --project dev
```
