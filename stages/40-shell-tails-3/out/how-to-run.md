# Этап 40 — как посмотреть

Запуск: `cd port && npm ci && PORT=5180 npm run dev` → игра **http://localhost:5180/play.html**, лаборатория
**http://localhost:5180/** (после приёмки это окно `play`). Ниже адреса — от `http://localhost:5180`.

Своё состояние в игре: открыть адрес лаборатории `/?view=play&state=built/<id>` → «сохранить .tsg» → `/play.html` → «свой .tsg» →
**Load** → слот 1 → Realm. Звук включается первым щелчком по странице.

## Звуки (критерии 9, 10)
На `/play.html`: Prophecy → Ok → провинция 25.
1. **L** — два щелчка (кнопка лагеря и кнопка вида), палатка «в руке». Правый щелчок по карте — палатка снята, щелчок кнопки вида.
2. **L**, левый щелчок по траве — палатка стоит. Щелчок по палатке (постройке) — щелчок выбора; по пустой земле — тот же
   щелчок; по своему человеку — двойной.
3. **B** — сетка построек: два щелчка (кнопка build и кнопка вида).
4. **Казарма**: отправить 2 рабов учиться в казарму — у казармы петля `barmuk2` (даже без счётчика обучения).
5. **Брифинг**: состояние `built/mw-m1-eve` (адрес `/?view=play&state=built/mw-m1-eve`) → .tsg → Load → в Realm щелчок по кнопке
   паузы (277, 13) — время пошло; на следующих сутках окно брифинга: щелчок кнопки паузы при открытии, **Ok** мышью — щелчок кнопки.
6. **«You have attacked»**: отряд, отправленный атаковать (Attack в окне команды), при приходе — звук `tamadas`.

Лаборатория, вид «звук» (каналы и журнал звуков): `/?view=sound&state=built/t40-snd-barracks&t=40` (петля barmuk2),
`…t40-snd-sun2…` (Sun2: su2fly в фазе 4, стоп при выходе раньше фона), `…t40-snd-attacked…` (tamadas), `…t40-snd-shell…` (L,
постройка, свой человек, начало боя).

## Подсказки Realm и торговли, подсветка (критерии 11, 15)
1. `/play.html`: Prophecy → Ok → 25. **L**, щелчок по траве (≈ 250, 450) — палатка; рамкой обвести воинов; правый щелчок по
   палатке; **Escape** — Realm, у города 25 отряд.
2. Курсор на соседнюю провинцию (Mirror of Kauni, юго-восточнее 25) — она мерцает серым (пульс 0,5 с), в нижней полосе — её имя.
   Курсор на кнопки верхней полосы, кувшины маны, драгоценности, шкалу времени — их подсказки («Save Game (F5)», «Pause», …).
3. Щелчок по отряду, ещё щелчок — окно торговли: над числами дней еды — «Number of days you have corn for your llamas» и т. д.;
   над людьми — «Members of the caravan»; курсор вне окна — в полосе застывшее имя провинции.
4. Exit окна; отряд выделен — правый щелчок по Mirror of Kauni — окно команды; провинция подсвечена под окном; курсор на
   **Attack** — «Attack» в полосе.

Лаборатория, вид `realm-help`: `/?view=realm-help&state=init&at=455,385` (горит 32, «Mirror of Kauni»), `…&at=91,12` («Exit from
game»); `/?view=realm-help&state=built/t40-realm-army&trade=0&at=192,206` (окно торговли Tharm0, «Number of days you have corn for your llamas»),
`/?view=realm-help&state=built/t40-realm-caravan&trade=0&at=365,171` (ящик груза Tharm1),
`/?view=realm-help&state=built/t40-realm-route&trade=0&dest=31&at=365,169` (Tharm2).

**Stars3** (второй спрайт вихря, сверен с кадрами эталона): в начале партии жреца звёзд нет — смотреть сцену этапа 27
`/?view=magic-exact&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original&game=pause&cmd=enterProvince:province=25&state=magic/stars3&t=470`
— у бродящего вихря поверх тёмной воронки (stars3b) светлое сложение (stars3s).

## Прокрутки и автоповтор (критерии 12, 13, 16)
1. **Список отрядов**: состояние `built/t40-units-six` → Load → щелчок по отрядам у 25 — список из 6; тянуть бегунок справа
   вниз — строки 1…5 → 2…6, бегунок прыгает по строкам. (То же — `built/trade-seven`.)
2. **TeamHandler**: `built/t40-team-commanders` → Load → правый щелчок по 25 → **t** → тянуть бегунок у правого края окна лидеров
   вниз — список едет; `built/t40-team-lonely` — то же у окна «одиноких».
3. **«−» касты**: `built/t40-slaves-many` → 25 → **Alt+s** (все рабы; если боковой панели нет — пробел) → зажать «−» под значком
   раба: первое снятие сразу, пауза ≈ 0,4 с, затем ≈ 12 в секунду.
4. **epm «выгнать»**: `built/t40-pyramid-slaves` → 25 → щелчок по пирамиде → кнопка людей постройки → зажать «−» под рабом.
5. **Trash и обучение**: `built/t40-edu-governor` → 25 → **i** → зажать ▲ у Trash или у строки обучения — значение разгоняется
   (скорость — по кадру браузера, ответа человека нет).
6. **Ползунок каст**: в провинции выделить рамкой 4+ каст — над значками ползунок, первая каста за левым краем (так у оригинала);
   3 касты — ползунка нет.

Лаборатория: `/?view=realm-unitreq&state=built/t40-units-six&scroll=1`, `/?view=teamhandler&state=built/t40-team-commanders&ldry=160`,
`/?view=teamhandler&state=built/t40-team-lonely&ldry=160&lonelyy=400`; в игровом виде —
`/?view=play&state=built/t40-slaves-many&cmd=enterProvince:province=25`, так же `t40-pyramid-slaves`, `t40-edu-governor`.

## Заклинание правой кнопкой в дальнем виде (критерий 14)
1. Состояние `built/t40-far-moon` → .tsg → Load → правый щелчок по 25.
2. **F2** (дальний вид), щелчок по жрецу Луны (фигура слева от трёх врагов).
3. **Insert** (Anger of the Moon), курсор на врага, **правый щелчок** — отклик, жрец колдует, мана Луны убывает (до этапа 40 в
   дальнем виде жрец просто шёл).
4. **Home** (White Wind), правый щелчок по земле — заклинание в клетку; **End** (Skin of Stone) и правый по земле — жрец идёт.
5. То же в ближнем виде (**F1**); `built/t40-far-group` — два выделенных жреца колдуют оба.

Лаборатория: `/?view=far-orders&state=built/t40-far-moon&spell=0&order=<x>,<y>` (строка «приказ: manMove/cast; заклинание: …»),
`/?view=far-orders&state=built/t40-far-group&spell=0&order=<x>,<y>`.

## Все состояния этапа (15, каталог «собрано кодом»)
| Состояние | Что | Адрес |
|---|---|---|
| `t40-snd-barracks` | казарма с 2 рабами — петля barmuk2 | `/?view=sound&state=built/t40-snd-barracks&t=40` |
| `t40-snd-sun2` | фазы Sun2 и выход из провинции | `/?view=sound&state=built/t40-snd-sun2&t=40` |
| `t40-snd-attacked` | сообщение 1 Realm с племенем отряда — tamadas | `/?view=sound&state=built/t40-snd-attacked&t=40` |
| `t40-snd-shell` | L, постройка, свой человек, начало боя | `/?view=sound&state=built/t40-snd-shell&t=40` |
| `t40-realm-army` | отряд 24 воинов у 25: подсветка, окно команды, Tharm0 | `/?view=realm-help&state=built/t40-realm-army&trade=0&at=192,206` |
| `t40-realm-caravan` | караван лам: Tharm1 | `/?view=realm-help&state=built/t40-realm-caravan&trade=0&at=365,171` |
| `t40-realm-route` | торговец с маршрутом 25 ↔ 31: Tharm2 | `/?view=realm-help&state=built/t40-realm-route&trade=0&dest=31&at=365,169` |
| `t40-units-six` | 6 отрядов у 25 | `/?view=realm-unitreq&state=built/t40-units-six&scroll=1` |
| `t40-slaves-many` | +40 рабов в 25 | `/?view=play&state=built/t40-slaves-many&cmd=enterProvince:province=25` |
| `t40-pyramid-slaves` | пирамида, 6 рабов, камера на ней | `/?view=play&state=built/t40-pyramid-slaves&cmd=enterProvince:province=25` |
| `t40-team-commanders` | 13 командиров | `/?view=teamhandler&state=built/t40-team-commanders&ldry=160` |
| `t40-team-lonely` | +150 копейщиков | `/?view=teamhandler&state=built/t40-team-lonely&lonelyy=400` |
| `t40-edu-governor` | наместник, улучшенный храм — ящик обучения | `/?view=play&state=built/t40-edu-governor&cmd=enterProvince:province=25` |
| `t40-far-moon` | жрец Луны у трёх мечников, дальний вид | `/?view=far-orders&state=built/t40-far-moon&spell=0` |
| `t40-far-group` | жрецы Sun и Moon выделены | `/?view=far-orders&state=built/t40-far-group&spell=0` |

## Тесты
`cd port && npx vitest run tests/tails3-*.test.ts tests/sound/*40*.test.ts tests/playthrough/p2-sound.test.ts --maxWorkers=2`;
e2e (дев-сервер на своём порту, например 5192): `E2E_PORT=5192 npx playwright test tests/e2e/tails3-sound-game.spec.ts
tests/e2e/tails3-realm-game.spec.ts tests/e2e/tails3-scroll-game.spec.ts tests/e2e/tails3-far-spell-game.spec.ts --project=dev --workers=1`.
Сверки с эталоном — `scenarios.md`; допущения — `assumptions.md`.
