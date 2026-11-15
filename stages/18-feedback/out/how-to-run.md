# Этап 18 — что посмотреть

Всё — из `port/` (установка и файлы игры — `stages/5-core/out/how-to-run.md`).

## 1. Глазами: люди идут плавно
```sh
PORT=5193 npm run dev
```
- **Игра:** <http://localhost:5193/play.html> → Prophecy → Ok → провинция. Выделить своего человека (левый клик), правый
  клик по земле в стороне — он идёт. Теперь спрайт едет между клетками на 2–5 пикс. каждый кадр (12 кадров в секунду, как
  у оригинала), а не стоит и прыгает на клетку. Рамка выделения едет вместе с ним.
- **Лаборатория, бой:** <http://localhost:5193/?view=combat&state=built/fight-5v5&modules=combat=original&cmd=enterProvince:province=25&play=1&speed=1>
  — идущие бойцы; `speed=1` — настоящий темп. Состояния `built/move-*` — одиночные маршруты.
- После приёмки этапа то же будет на <http://localhost:5180/play.html> (окно `play`).

Чего ждать: 12 кадров в секунду — это темп оригинала, «кино» не будет; но рывков на целую клетку быть не должно.

## 2. Запись оригинала
- [original.md](original.md) — таблицы по 4 маршрутам: кадр → время → клетка → сдвиг спрайта → кадр анимации; формула
  `FUN_080997e0`; темп кадров эталона. Срезы — `records/*.json`; кадры и трассы — `~/workspace/theocracy/work/18-feedback/`
  (манифест `manifest-records.sha256`), пересоздание — команда в конце `original.md`.

## 3. Тесты
```sh
npx vitest run tests/walk-shift.test.ts tests/province-walk.test.ts tests/province-frame-pace.test.ts
```
- `walk-shift` — формула сдвига; `province-walk` — порт рисует спрайт там же, где эталон (313 кадров записи), и сквозные
  «приказ идти → точка рисования меняется не больше чем на 6 пикс. за кадр»; `province-frame-pace` — кадр провинции ровно
  через 5 вызовов при 60 Гц с дрожанием, камера и люди в одном вызове, при `dt = 83 333` — как раньше.
- До правки были красные — во временной копии, рабочую не трогая (из корня репозитория):
  `git worktree add --detach /tmp/t18 0fe554a && ln -s "$PWD/port/node_modules" /tmp/t18/port/node_modules &&
  (cd /tmp/t18/port && npx vitest run tests/province-walk.test.ts)` — 8 из 9 падают; то же с `1e652d5` и
  `tests/province-frame-pace.test.ts` — 4 из 7; убрать — `git worktree remove --force /tmp/t18`.

## 4. Замер ровности кадров в браузере
```sh
TIMING_TAG=my- TIMING_RUNS=3 E2E_PORT=5320 npx playwright test -c playwright.timing.config.ts
node ../stages/18-feedback/src/port-timing-replay.ts
```
35 с открытой провинции с идущим человеком, спокойно и под CPU ×4; числа и таблицы «до / после» — [port-timing.md](port-timing.md).
Замер шумит от нагрузки машины; в общий `npm run e2e` не входит (порог зависел бы от машины).

## Что не сделано
- Экран по-прежнему рисуется в каждом вызове браузера (в `putImageData` идёт только изменившийся кадр): на слабой машине
  это даёт пропуски кадров монитора и остаток неровности. Вынесено в этап 19-frame-pacing (`stages/19-frame-pacing/STAGE.md`).
- Не сверено с эталоном — [assumptions.md](assumptions.md).
