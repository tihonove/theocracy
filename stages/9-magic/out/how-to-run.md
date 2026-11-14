# Как посмотреть магию (этап 9) — черновик куска Д

Всё — из `port/`. Установка и файлы игры — как в [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md).

```sh
cd port && npm run dev -- --port 5189   # дев-сервер ветки stage/9-magic; после приёмки — main, порт 5180 (окно play)
```

Коротко: (1) `/?view=magic&state=built/magic-sun&modules=combat=original,magic=original&cmd=enterProvince:province=25` —
жрец Sun у врагов: кнопка заклинания на панели, правая кнопка по врагу — заклинание летит, «▶ пуск»; (2)
`/?view=magic-pyramid&state=built/magic-sacrifice&modules=magic=original` — пирамида, кнопка Sacrifice, «шаг: сутки» —
мана растёт; (3) `/play.html` — то же в игре.

## 1. Вид `magic` — заклинание в провинции

Слева — кадр провинции (вид этапа 6: люди, снаряды и **анимации заклинаний** `.sp0`) с боковой панелью этапа 14: выделен
один жрец — панель человека с **панелью заклинаний** (4 кнопки, у верховного 6; нажата выбранная). Вверху — кувшины маны.
Справа: модули, кнопки вида, **кнопки заклинаний** выделенного жреца (имя, цена, тип цели), мана по сферам (`#mg-mana`),
живые заклинания (`#mg-spells`: номер, фаза, кадр, точка, урон), люди с полями магии (`#mg-men`: HP, XP, сфера, верховный,
сопротивления), журнал (`#mg-events`: `spellStarted`, `spellCast` — мана и опыт, `manHit` заклинанием, `spellEnded`, `warning`).

**Что нажимать** (как в оригинале): кнопка заклинания — на панели кадра или в `#mg-spellbar`. «Без цели» (Arms of the
Father, Shield of the Sky, Ring of Love, призывы) — жрец колдует сразу. Остальные — выбор, затем **правая кнопка** по
врагу / своему / клетке (на кадре). Левая — выделить. Дальше «▶ пуск» или «шаг: 1 такт». Команды — в адресе (`cmd=`).

Жрец колдует в автомате человека модуля боя, поэтому вид нужен с `modules=combat=original,magic=original` и входом в
провинцию. На заглушках вид открывается, показывает состояние и ссылку `#mg-real` на тот же адрес с настоящими боем и магией.
Остальные модули (экономика, Realm, ИИ, миссии) — заглушки.

`M = &modules=combat=original,magic=original&cmd=enterProvince:province=25`

| состояние | адрес | что видно, что нажать |
|---|---|---|
| `magic-sun` | `/?view=magic&state=built/magic-sun` + M | жрец Sun, 3 врага; кнопка 1 Sacred Fire, правая по врагу — огненный шар, `manHit` по трём |
| `magic-moon` | `/?view=magic&state=built/magic-moon` + M | жрец Moon; Anger of the Moon (9 клеток), Shield of the Sky — сразу |
| `magic-stars` | `/?view=magic&state=built/magic-stars` + M | жрец Stars; Charge of the Stars, Cloud of Sparks, Night Vortex, Dark Flower |
| `magic-nature` | `/?view=magic&state=built/magic-nature` + M | жрец Nature; Winged Eye (в клетку), Ring of Love (сразу), Help from Nature (по своему) |
| `magic-soul` | `/?view=magic&state=built/magic-soul` + M | жрец Soul; Daemon of Blood, Protecting Veil, Charge of Souls |
| `magic-high-sun` | `/?view=magic&state=built/magic-high-sun` + M | верховный Sun — 6 кнопок; Ring of Flame (кнопка 6) в клетку у врагов |
| `magic-no-mana` | `/?view=magic&state=built/magic-no-mana` + M | мана 0: приказ — предупреждение `warning_castmana`, заклинания нет |
| `magic-area` | `/?view=magic&state=built/magic-area` + M | 9 врагов сеткой; верховные Sun, Stars, Nature: Sun6, Stars3, Nature3 в центр сетки |
| `magic-group` | `/?view=magic&state=built/magic-group` + M | отряд (Comm1 + 4); жрецы Sun и Moon: Sun4 / Moon4 по командиру — на весь отряд |
| `magic-summon` | `/?view=magic&state=built/magic-summon` + M | верховные Moon, Nature, Stars: кнопка 6 — призыв (Grey/Yellow/Black Death) |
| `magic-convert` | `/?view=magic&state=built/magic-convert` + M | верховные Nature (кнопка 5 White Collar) и Soul (кнопка 6 Souls of Betrayal) |
| `magic-teleport` | `/?view=magic&state=built/magic-teleport` + M | верховный Soul и 3 мечника: кнопка 5 Mouth of the Void, правая по клетке |
| `magic-ring-of-love` | `/?view=magic&state=built/magic-ring-of-love` + M + `&play=1` | жрец Nature с сопротивлением −70 (как после Ring of Love); враг-жрец Moon бьёт по нему |

## 2. Вид `magic-pyramid` — пирамида

Кадр — панель выделенной пирамиды (cVOBldPyramid этапа 14) с кнопками **Ceremony** (только у High-пирамиды, пока у племени
нет верховного этой сферы; серая — нельзя) и **Sacrifice** (есть, когда есть кого принести в жертву). Справа — мана по сферам,
пирамиды провинции (`#py-pyramids`: сфера, High, секунд на +1 ману и накоплено, идёт ли жертва и очередь, кто внутри, рабов
учить, кандидат, нехватка драгоценностей, Ceremony), кнопки `sacrifice` / `ceremony`, журнал. Ход Realm («▶ пуск»,
«шаг: сутки») — приток маны. Нужна только `modules=magic=original`; на заглушке магии вид открывается, кнопки — поля todo.
Адрес `bld=<номер>` — какая пирамида (по умолчанию первая).

| состояние | адрес | что видно, что нажать |
|---|---|---|
| `magic-pyramid-small` | `/?view=magic-pyramid&state=built/magic-pyramid-small&modules=magic=original` | малая пирамида Sun: «шаг: сутки» ×2 — Sun +1 |
| `magic-pyramid-high` | `/?view=magic-pyramid&state=built/magic-pyramid-high&modules=magic=original` | High Sun: +1 в сутки; Ceremony серая (нет кандидата) |
| `magic-sacrifice` | `/?view=magic-pyramid&state=built/magic-sacrifice&modules=magic=original` | 10 рабов внутри: Sacrifice — умирают, очередь `25: 10×35`; по суткам мана +70, +105, +105, +70 (✅ эталон) |
| `magic-ceremony` | `/?view=magic-pyramid&state=built/magic-ceremony&modules=magic=original` | жрец-кандидат внутри: Ceremony — −200 драгоценностей, жрец верховный, кнопка пропала |

## 3. Игра `/play.html`

Набор модулей по умолчанию — с `magic=original`. Жрецов в начале Prophecy в провинции нет (их учат пирамиды). Тот же код,
что в лаборатории: кнопка панели заклинаний выделенного жреца — выбор (без цели — сразу приказ), правая кнопка по цели —
`cast` (курсор `spellcast`); кнопки Sacrifice / Ceremony панели пирамиды — команды `sacrifice` / `ceremony`.

## 4. Проверки
```sh
cd port
npx vitest run tests/magic-lab.test.ts                                   # виды × состояния в node, связки, снимки
E2E_PORT=5280 npx playwright test tests/e2e/magic-lab.spec.ts --project dev   # браузер
```
