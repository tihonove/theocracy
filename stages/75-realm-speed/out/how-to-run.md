# Этап 75 — что запустить и посмотреть

## Глазами
`cd port && npx vite --port 5280` → `http://localhost:5280/play.html` (или `?classic`). Load → сохранение → в Realm кнопка
Pause (пуск) → клавиша `m` (шкала 100): дата бежит ≈ 100 суток/с на лёгкой партии (новая Prophecy), на тяжёлой (save02
человека) — сколько успевает машина, кадр не замирает. `n` — 50/с, `b` — 1/с. На save02 через ≈ +390 суток игра сама
ставит паузу (нападение на провинцию 8) — как оригинал.

## Тесты
- `cd port && npx vitest run tests/realm75-pace.test.ts` — страж шага (подставные часы; в CI-наборе).
- `cd port && npx vitest run tests/realm75-pace-state.test.ts` — нарезка не меняет состояние (init.dat; нужны файлы игры).
- `node --import ./stages/75-realm-speed/src/alias.ts stages/75-realm-speed/src/golden75.ts` — то же на save02/save07 через
  страницу целиком (сохранения человека — `work/human-saves`, не в git).
- `node --import ./stages/72-perf/src/alias.ts stages/72-perf/src/golden.ts --tag X --only realm02,realm07,init --cmp s75-base` —
  путь без шага (тесты, лаборатория) не изменился.

## Замеры
- Браузер: `cd port && E2E_PORT=5280 PERF_TAG=after PERF_MS=5000 PERF_ORDER=m100,n50,b1,save PERF_RESUME=1 npx playwright test -c playwright.perf75.config.ts`
  (сводка — `work/75-realm-speed/browser-<тег>.json`; `PERF_EXPECT=1` — проверка ≥ 12 отрисовок/с). Мерить без чужих
  тяжёлых прогонов (под блокировкой эталона).
- Node: `node --import ./stages/75-realm-speed/src/alias.ts stages/75-realm-speed/src/realm-run.ts --scale 100 --pace 1`.
- Эталон: `stages/75-realm-speed/src/oracle-speed.sh new` и `… save02 m` (берёт блокировку сам; журнал кадров `--soundlog`).
