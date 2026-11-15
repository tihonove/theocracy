# Этап 19 — что посмотреть

Всё — из `port/` (установка и файлы игры — `stages/5-core/out/how-to-run.md`).

## 1. Глазами
```sh
npx vite --port 5195
```
<http://localhost:5195/play.html> → Prophecy → Ok → провинция 25. Выглядит так же, как раньше (этап ничего не меняет в
картинке), но экран перерисовывается только когда что-то изменилось: в провинции — ~12–14 раз в секунду (кадры провинции,
движение мыши), а не 60. Счётчик — в консоли браузера:
```js
let n = 0; const r = theo.render.bind(theo); theo.render = () => (n++, r()); setTimeout(() => console.log('render/с', n / 5), 5000);
```
На стартовом экране без движения мыши — 0 в секунду. После приёмки — то же на <http://localhost:5180/play.html>.

## 2. Замер темпа (до/после)
Числа и выводы — [timing.md](timing.md). Повторить (≈15 мин без ожидания тишины; ждёт load1 < 2 до 40 мин):
```sh
git worktree add --detach /tmp/before 763099b
cp port/tests/e2e/feedback-timing.spec.ts /tmp/before/port/tests/e2e/ && cp port/playwright.timing.config.ts /tmp/before/port/
ln -s $PWD/port/node_modules /tmp/before/port/node_modules
TIMING_OUT=$PWD/stages/19-frame-pacing/out/timing/after TIMING_RAW=$HOME/workspace/theocracy/work/19-frame-pacing/timing/after \
  stages/19-frame-pacing/src/timing-series.sh "before=/tmp/before/port=new after=$PWD/port=new"
python3 -I stages/19-frame-pacing/src/timing-table.py stages/19-frame-pacing/out/timing/after
```
Один прогон нового кода (сводка — во временную папку, чтобы не засорять `out/timing/`):
`cd port && TIMING_OUT=/tmp/timing TIMING_RAW=/tmp/timing/raw E2E_PORT=5340 TIMING_SEC=20 npx playwright test -c playwright.timing.config.ts`.
С профилем CPU: `TIMING_PROFILE=1` (в сводке — `profileTop`, сам профиль — `.cpuprofile` в `TIMING_RAW`).
Профиль такта без браузера: `npx vitest run --config ../stages/19-frame-pacing/src/vitest.profile.config.ts --silent=false`.

## 3. Тесты
```sh
npx vitest run tests/app-frame-version.test.ts   # сторож «та же версия — те же пиксели» и тест на каждый источник
npm run check                                    # всё: типы, границы, юнит, покрытие
E2E_PORT=5340 npm run e2e                         # браузер (снимки лаборатории, страница игры)
```
Список источников изменения кадра и где они в ключе — [frame-sources.md](frame-sources.md).

## 4. Последний прогон (реализатор, 2026-11-15, код `39f114e`)
- `npm run check` — зелёный: 201 файл, 3980 тестов; покрытие строк 98,48 % (`src/app` — 99,48 %).
- `E2E_PORT=5340 npm run e2e` — 56 из 57; упал `ai-tactics-lab.spec.ts` «ai-small — пуск» с «Target crashed» (вкладка браузера
  упала, load1 7–13 — рядом шёл другой этап); отдельным прогоном на том же коде — прошёл (39 с). Лабораторный вид боя версией
  кадра не пользуется (её зовёт только `main.ts`). Снимки и чужие тесты не менялись (`git diff 763099b -- port/tests` — только
  новый `app-frame-version.test.ts` и спек замера).
