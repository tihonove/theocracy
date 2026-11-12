# Этап 5 — где проверять

Указатель для проверки по критериям `STAGE.md`. Команды — из корня клона ветки `stage/5-core` (`cd port` — где указано).

## Что нужно на машине
- Node 25; `cd port && npm ci`; для `e2e` — `npx playwright install chromium`.
- Общие данные вне git (в основном каталоге `~/workspace/theocracy/`; другой путь — переменные `THEO_WORK`, `THEO_GAME_DIR`):
  - файлы игры: `work/0-oracle/chroot/usr/games/theocracy_base/data/` (этап 0: `stages/0-oracle/out/setup`);
  - сохранения эталона этапа 5: `work/5-core/saves/` — манифест [`manifest-saves.sha256`](manifest-saves.sha256),
    пересоздать: команды `recreate` в `port/states/oracle/*.json` (все вместе — `python3 -I stages/5-core/src/oracle.py all`,
    ~20 мин, живой эталон), затем `cd stages/5-core/src && node --import ./register.mjs catalog.ts` и
    `python3 -I stages/5-core/src/oracle.py manifest`;
  - файлы `work/` других этапов, которые читают тесты: [`manifest-inputs.sha256`](manifest-inputs.sha256)
    (пересоздают этапы 0 и 3).
- Проверить, что всё на месте: `cd port && npx vitest run tests/manifests.test.ts`.
- Живой эталон (только `check:full`): `stages/0-oracle/out/run` и `lock`; блокировку берёт `stages/5-core/src/oracle.py`.

## Общие команды
```sh
cd port
npm run check        # tsc + все тесты без эталона + покрытие (порог 90 % строк на модуль)
npm run check:full   # то же + tests/full/ (живой эталон, ~2 мин)
npm run e2e          # Playwright (порты 5199–5201; другие — E2E_PORT=…)
PORT=5181 npm run dev   # лаборатория: http://localhost:5181/
```

## По критериям
| № | что | где смотреть | чем проверить |
|---|---|---|---|
| 1 | формулы календаря, времени, ГСЧ | [`formulas.md`](formulas.md) — таблица «формула → источник → реализация → тест»; код `port/src/core/{calendar,time,step,random,x87}.ts` | `npx vitest run tests/calendar.test.ts tests/time.test.ts tests/step.test.ts tests/random.test.ts` |
| 2 | нет констант баланса | `port/tests/balance-constants.test.ts` (правило, исключения, тест «механика» на подложенный литерал); модуль параметров `port/src/core/params/`; исключения — [`assumptions.md`](assumptions.md) «Проверки» | `npx vitest run tests/balance-constants.test.ts`; подложить `const x = 200;` в `port/src/core/query.ts` — тест падает |
| 3 | ≥ 8 сценариев против эталона | [`scenarios.md`](scenarios.md) — С1–С10: состояние, действия, тест, запись (путь из манифеста), результат, расхождения | `npx vitest run tests/save-oracle.test.ts tests/scenario-oracle.test.ts tests/oracle-fields.test.ts`; С3, С10 — `npm run check:full` |
| 4 | лаборатория | [`how-to-run.md`](how-to-run.md) — адрес, виды, состояния; код `port/src/lab/` | `npx vitest run tests/lab-catalog.test.ts tests/lab-address.test.ts`; `npm run e2e` (проект `dev`); глазами: `PORT=5181 npm run dev` → `/` и `/?view=table&state=oracle/s6-year` |
| 5 | `check` зелёный, покрытие ≥ 90 % | порог — `port/vitest.config.ts`; исключения — [`how-to-run.md`](how-to-run.md) «Покрытие» | `cd port && rm -rf node_modules coverage && npm ci && npm run check` (таблица покрытия в конце вывода) |
| 6 | допущения полны | [`assumptions.md`](assumptions.md): «Что сверено с эталоном», разделы по темам, перечень «❓ в коде» | `npx vitest run tests/assumptions.test.ts`; `grep -rn "❓" port/src port/states` против последнего раздела |
| 7 | шов файлов игры, две сборки, Playwright | код `port/src/platform/` (`files.ts` — память/сервер, `node/disk.ts` — диск, `upload.ts`/`zip.ts`/`store.ts`/`idb.ts` — свои файлы); `VITE_GAME_FILES` — `port/package.json` (`build`, `build:user`) | `npx vitest run tests/files.test.ts tests/upload.test.ts tests/zip.test.ts tests/build.test.ts`; `npm run e2e` (проекты `build-server`, `build-user`) |
| 8 | параметры | `port/src/core/params/` (`table.gen.ts` из `stages/4-balance/out/balance/params.tsv`, `npm run gen:params`) | `npx vitest run tests/params.test.ts` (каждый параметр = `effective`, тип, умолчания) |
| 9 | сохранение без потерь | [`scenarios.md`](scenarios.md) С1, С2, С6, С7, «Заголовок 0x00–0x3f», «Д-1»; код `port/src/core/save/` | `npx vitest run tests/save.test.ts tests/save-oracle.test.ts tests/save-normalize.test.ts tests/scenario-oracle.test.ts` |
| 10 | именованные поля против эталона | числа эталона — поле `shown` в `port/states/oracle/*.json` (с кадров `work/5-core/saves/<s>/*-{realm,info,saved}.png`, OCR `stages/5-core/src/ocr.ts`); расчёт порта — `port/src/core/query.ts` (`provinceInfo`); [`scenarios.md`](scenarios.md) С8, С9 | `npx vitest run tests/oracle-fields.test.ts tests/save.test.ts` |
| 11 | детерминизм, часы — шов | `port/src/core/step.ts`, `clock.ts`; `port/src/platform/clock.ts` | `npx vitest run tests/step.test.ts -t "детерминизм"` |
| 12 | швы и заглушки | [`seams.md`](seams.md); `port/src/core/seams.ts`; таблица модулей `port/src/modules.ts` | `npx vitest run tests/seams.test.ts tests/boundaries.test.ts tests/command-augment.test.ts` |
| 13 | каталог состояний | `port/src/lab/catalog.ts`; `port/states/oracle/*.json` (описание, sha256, `recreate`), `port/states/built/index.ts`; [`manifest-saves.sha256`](manifest-saves.sha256) | `npx vitest run tests/lab-catalog.test.ts tests/manifests.test.ts` |
| 14 | `dev`, `check`, `check:full`, how-to-run | [`how-to-run.md`](how-to-run.md) | команды из «Общие команды» |

Скрипты этапа (пересоздание жирного): `stages/5-core/src/oracle.py` (эталон → `work/5-core/saves`, манифесты),
`catalog.ts` + `ocr.ts` (числа с кадров → `port/states/oracle/*.json`), `save-diff.ts` (разница двух сохранений по полям).
