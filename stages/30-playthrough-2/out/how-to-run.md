# Как посмотреть и проверить спринт 4 (этап 30: сквозная партия 2)

Главный документ для приёмки спринта 4. Пометки: ✅ проверено запуском (тест или прогон), 📖 по коду.

## (а) Запуск

```sh
cd port && npm ci && PORT=5180 npm run dev    # дев-сервер; у человека — окно tmux play на main, порт 5180
```
- Игра: <http://localhost:5180/play.html> — Prophecy, все модули настоящие (экономика, бой, магия, Realm, ИИ, миссии, звук).
  Файлы игры дев-сервер находит сам (каталог эталона; иначе `THEO_GAME_DIR`), музыка — `work/22-music/` (нет — игра идёт без неё,
  строка «Музыки нет» под экраном).
- Звук и музыка включаются **первым щелчком или клавишей** (правило браузеров). `?mute` — без звука: `/play.html?mute`.
- Лаборатория: <http://localhost:5180/> — каталог «вид × состояние»; сохранения эталона (`late/*`, `battle/*`, `magic/*`)
  раздаёт только дев-сервер (он видит `work/`).

## (б) Сыграть партию от начала — та же, что снята с эталона

Шаги кусков c0–c2 партии эталона (`scenarios.md`, «Партия»); в браузере их же проходит `tests/e2e/landing-game.spec.ts` ✅.
1. Меню → **Prophecy** → **Ok** — провинция 25 (Halls of Freedom). *Слышно:* кнопки меню (button1); музыка меню — дорожка 3,
   заставка — 6 или 7, мирная провинция — 2 или 5; фон местности под камерой (петли ambient), постройки за работой.
2. **L** — лагерь «в руке»; щелчок по траве — палатка; рамкой выделить воинов, **правый клик по палатке** — воины в лагерь
   (отклик приказа parancs). Стройка (панель построек), рабы — на стройку, казарма — обучение (как c0 эталона).
3. **Escape** — Realm (музыка — дорожка 8). Щелчок по своему отряду → **правый клик по 32** (Axocopan) → окно команды отряду →
   **Attack**. Время после выхода из провинции стоит, как у оригинала: **Pause** (кнопка вверху, (277, 13)) или **Backspace** —
   пуск; **b / n / m** — скорость (m — быстро). Через 49 суток (1419/09/13 — тот же день, что у эталона c1 ✅) отряд у входа в 32.
4. **Правый клик по 32** — вход, бой (музыка — 6 или 7). Свои **~2 минуты стоят у входа, пока подходит армия Axocopan** — так у
   оригинала ✅ (b32: эталон 2358 кадров боя, порт 2369, оба — поражение 24 против 117; `scenarios.md`, «Бой в 32 без подмостков»).
   Стрелками — к своим у точки входа. Бой до конца → окно итогов → **Return** → Realm.
5. **Заклинание клавишей:** жрец в провинции выделен → Insert, Delete, Home, End, PgUp, PgDn — кнопки заклинаний 1–6
   (Delete — Sun2 у жреца Солнца, как c3 эталона ✅). *Слышно:* заклинание по фазам.
6. **Сохранение / Load:** Realm → диск (F5) → слот → имя → Ok; меню → **Load** → слот — та же партия (сохранение порта эталон
   грузит и идёт с ним побитово — c5 ✅). Окна Save/Load музыку не меняют.

Управление целиком — how-to-run этапов 6–32 (`stages/<N>/out/how-to-run.md`), лагерь — этап 20, окно построений `t` — этап 32.

## (в) Дойти до победы и титров (короткий путь)

От новой партии до победы — около 100 игровых лет, поэтому — с сохранения эталона перед 6-й высадкой испанцев (`late/win`,
этап 28). Путь целиком проходят `tests/e2e/win-game.spec.ts` (браузер: только кнопки, мышь, клавиши, выбор файла) и
`tests/playthrough/win-path.test.ts` (node) ✅.
1. Открыть <http://localhost:5180/?view=play&state=late/win&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original>,
   дождаться «открыто: late/win», нажать **«сохранить .tsg»** — скачается `late-win-t0.tsg`.
2. Открыть <http://localhost:5180/play.html>. Под экраном игры — строка **«свой .tsg в слот [первый пустой] [Выбрать файл]»**:
   выбрать `late-win-t0.tsg` → «late-win-t0.tsg → слот 1» (мостик порта, не часть оригинала; любой `.tsg`, в том числе снятый
   с эталона или открытый в лаборатории).
3. Меню → **Load** → слот 1 (1519/15/12) → Realm. Время после загрузки стоит — **Backspace** (или Pause).
4. Через ~0,5 с — 6-я высадка испанцев → окно **YOU WIN** (свиток «Victory!»; у эталона — те же сутки 554728 ✅).
5. **Ok** (кнопка внизу окна) → титры: 9 картинок, **Space** (или левая кнопка) — следующая, Escape (или правая) — сразу в меню;
   после 9-й — главное меню. Ролик `end.mpg` не играется (правило проекта); кадры титров = эталону побитово ✅
   (`tests/credits.test.ts`). Музыка во время титров не меняется.

Только титры, без партии: `/?view=mission-credits&state=built/missions-day1&modules=missions=original&page=1` (`page=1…9`).
Окно конца партии отдельно: `/?view=mission-gameend&state=init&code=2` (0 SPAIN, 1 AZTEC, 2 YOU WIN).

## (г) Лаборатория

Префикс `P = http://localhost:5180/?modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original`.
- **Вид `play`** («полная игра»: кадр Realm или боя + сводка: дата, исход, казна, провинции, модули): `P&view=play&state=late/win&t=8`
  — t=7 высадка → YOU WIN (сводка: исход won); `P&view=play&state=built/pt-gates&cmd=enterProvince:province=31&t=300&play=1&speed=4`
  — бой в 31; остальные `built/pt-*` — `stages/13-playthrough/out/how-to-run.md` §2.
- **Поздняя игра** (миссии 2–12, победа, поражения, испанцы) — 21 состояние `late/*`: `stages/28-verify-late/out/how-to-run.md` §1.
- **Титры:** `?view=mission-credits&state=built/missions-day1&modules=missions=original&page=9`.
- **Все виды реестра** (64) — по одному адресу на вид: таблица `port/tests/playthrough/lib/lab-smoke.ts` (`SMOKE_ADDRESS`;
  нет строки — `?view=<вид>&state=init`). Новые виды спринта 4: `sound`, `music`, `armoury`, `food`, `dragon`, `punt`,
  `lightning`, `battle-exact`, `magic-exact`, `panel-slide`, `far-orders`, `msgbar`, `info-help`, `panel-bldsel`, `teamhandler`,
  `tent-hand`, `anim-*`, `mission-credits` — что видно, в how-to-run этапов 21–32.
- Своих состояний этап 30 не добавляет: партия этапа — записи эталона (`work/30-playthrough-2/play/`), сверяются тестами `p2-*`.

## (д) Сквозная партия против эталона

Сверено (`scenarios.md`): партия эталона 1419/07/04 → 1424/09/16 (5 лет 2 мес.; лагерь, поход, бой, заклинание, Load сохранения
порта эталоном, брифинги миссий 1 и 2) — **состояние порта = эталону побитово** (20 вех, 483 суток); звук — 655 из 810 строк
строка в строку, музыка — 220 из 221 ioctl, расхождения З-1…З-11, М-1, Б-1 объяснены.
```sh
cd port
npx vitest run tests/playthrough/p2-        # p2-chunks, p2-chain, p2-c5-port-save, p2-b32, p2-sound, p2-records, p2-fixes (≈ 3 мин)
```
Пересъёмка эталона — `scenarios.md`, «Как пересоздать» (`play2_oracle.py`, под блокировкой, ≈ 12 мин).

## (е) Автопрогон

```sh
cd port
npx vitest run tests/playthrough/soak.test.ts                     # укороченный: 3 сида × 1500 тактов, входит в npm run check
THEO_FULL=1 SOAK_SEEDS=1,2,3 npx vitest run tests/full/soak-hour.test.ts   # час игры (43 200 тактов) на сид
SOAK_MS=3600000 SOAK_SEED=30 SOAK_OUT=<файл> E2E_PORT=5289 npx playwright test tests/e2e/soak-game.spec.ts --project dev   # час в браузере
```
Результаты, сиды, что гонялось — [`soak.md`](soak.md). Итог: Node — 3 сида × час, **0 падений** (К5); браузер — час после К6,
**0 ошибок страницы, 0 зависаний** (13 309 действий, 18 новых партий). В К5 час браузера дал одну ошибку (правый клик по
провинции 11 новой партии — исключение боевого ИИ); в К6 исправлено по оригиналу: правый клик по карте Realm входит только в
свою провинцию без осад или в провинцию «под атакой», по чужой — ничего (✅ эталон, `soak.md`).

## (ж) Проверки этапа

```sh
cd port
npx vitest run tests/playthrough/ tests/playthrough-lab.test.ts tests/playthrough-assumptions.test.ts tests/credits.test.ts
#   партия p2-*, путь до победы win-path, дым всех видов lab-smoke, автопрогон soak*, сводка формул formulas-all, допущения
E2E_PORT=5289 npx playwright test                                  # все e2e (три проекта: dev, build-server, build-user)
E2E_PORT=5289 npx playwright test tests/e2e/win-game.spec.ts tests/e2e/credits-lab.spec.ts tests/e2e/playthrough-lab.spec.ts --project dev
E2E_PORT=5289 npx playwright test tests/e2e/landing-game.spec.ts --project dev          # бой в 32 от новой партии (≈ 5 мин)
node stages/30-playthrough-2/src/gen-assumptions-all.ts           # из корня репозитория: пересобрать out/assumptions-all.md
```
Итог на дереве К5 (2026-11-27, журналы `work/30-playthrough-2/logs/`): `win-game` + `credits-lab` — 3/3 ✅ (`e2e-win.log`);
`landing-game` отдельно — ✅ 5,2 мин, бой 3466 кадров = 288,8 с, темп 100 % оригинала (`e2e-landing.log`); полный прогон e2e —
**99 из 101 за 12,8 мин** (2 воркера, `e2e-final.log`): `lab.spec:27` — переход на `built/punt-32` не кончился за 30 с
под нагрузкой (отдельно — ✅ 1,9 мин), дым всех видов — адрес `magic-exact` без записи эталона (исправлен адрес, отдельно ✅
4,7 мин); повтор `lab.spec` + `playthrough-lab.spec` — 10/10 ✅ (`e2e-rerun.log`). В полном прогоне `landing-game` — тоже ✅
(3465 кадров, 288,7 с, темп 100 %).

После К6 (2026-11-27): полный прогон e2e — **101 из 101 с первого раза за 12,6 мин** (2 воркера, `e2e-final-2.log`); `lab.spec:27`
ждёт открытия состояния 60 с и при зависании вкладки повторяет адрес в новой (замеры и причина — `assumptions.md`, К6), в этом
прогоне повторов не было.

Тяжёлое (Playwright, час автопрогона, полный `npm run check`) — по одному, под блокировкой эталона:
`ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock sh -c "cd port && <команда>"`.

## (з) Что нужно в `work/` для полного `npm run check`

Общий `work/` (`~/workspace/theocracy/work/` или `THEO_WORK`): записи партии `work/30-playthrough-2/play/`
([`manifest-play.sha256`](manifest-play.sha256)), кадры титров эталона ([`manifest-credits.sha256`](manifest-credits.sha256)),
сцены поздней игры `work/28-verify-late/scenes/` (`late/win` — путь до победы, вид `play` дыма) и записи прошлых этапов (манифесты
в их `out/`). Без `work/` тесты против эталона пропускаются (`skipIf`), а дым лаборатории на состояниях `late/*`, `battle/*`
падает с понятной ошибкой «нет файла … пересоздать: …».

## (и) Что не сделано

- Звуковые расхождения З-1, З-2, З-4, З-5, З-7, З-11 и хвост боя b32 (Б-1) — `scenarios.md`, «Расхождения»; предложены этапом
  (`sprints/sprint-4.md`, «Предложенные этапы»).
- Правило входа правым кликом (только своя провинция или «под атакой») на эталоне проверено для чужих 11, 22 и своей 25;
  ветки «своя при осаде» и «чужая под атакой» — по коду ❓ (`assumptions.md`, К6).
- Что в порте заметно отличается от оригинала или не сверено — [`assumptions-all.md`](assumptions-all.md), «Самое важное для
  играющего»; допущения этого этапа — [`assumptions.md`](assumptions.md).
