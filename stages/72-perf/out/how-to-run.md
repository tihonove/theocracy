# Этап 72 — что запустить и посмотреть

Замечание человека 42: «в провинции с тысячами юнитов, когда приходит враг, игра тормозит». Починено ускорением такта
симуляции (экономика носильщиков, сетка и поиск пути боя, туман, сутки Realm) без изменения поведения. Числа — `perf.md`,
разбор — `research.md`, перечень правок — `differences.md`.

## Поиграть (человек)

- `/play.html` (порт 5180 — окно `play`, `main`): Load → своё сохранение (save01/02/06/07) → правый щелчок по White Peaks
  (провинция 16, ~1 000 людей). Спокойно и в бою страница больше не дёргается каждые 83 мс; на карте Realm наибольшая
  скорость (клавиша `m`) в Node считается в 1,8 раза быстрее (сутки 27–30 → 15 мс), но в браузере темп почти тот же (≈ 20–23 суток/с
  вместо 100): упор не в симуляции, см. «Остаток» в `STAGE.md`.

## Лаборатория: состояния «тысячи юнитов» (собраны кодом, без файлов человека)

Состояния `built/perf72-crowd-500|1000|2000` (толпа в 25 + враги племени 1 — бой, тревога) и `built/perf72-calm-500|1000|2000`
(та же толпа без врагов — носильщики ходят). Вид `play` со входом в 25 (`M` — модули игры
`economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`):

- <http://localhost:5180/?view=play&state=built/perf72-crowd-1000&modules=M&cmd=enterProvince:province=25&t=120>
- <http://localhost:5180/?view=play&state=built/perf72-calm-2000&modules=M&cmd=enterProvince:province=25&t=120&play=1>

(на своём дев-сервере этапа — порт 5250…5257 вместо 5180).

## Замеры (из корня worktree)

```sh
# Node: Realm (шкалы 1/12/100), провинции 16 и 19 — спокойно и с испанцами, classic и web; файлы человека — work/human-saves.
ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock \
  node --import ./stages/72-perf/src/alias.ts stages/72-perf/src/bench.ts --prov 16,19 --tag after
# Браузер (/play.html, Chromium): провинция classic/web и Realm на наибольшей шкале
cd port && E2E_PORT=5250 PERF_TAG=after PERF_MS=10000 npx playwright test -c playwright.perf72.config.ts
```

## Поведение не изменилось

```sh
# сцена человека: журнал хэшей (состояние, .tsg, кадр) против базы «до» (port/src main 7877d1e0)
node --import ./stages/72-perf/src/alias.ts stages/72-perf/src/golden.ts --tag now --cmp before-main73
# состояния каталога и стражи сложности (счётчики, не время)
cd port && npx vitest run tests/perf72-states.test.ts tests/perf72-guard.test.ts tests/perf72-units.test.ts --maxWorkers=2
```
