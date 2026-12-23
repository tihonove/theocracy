# Этап 91 — что запустить и посмотреть

Все команды — из корня репозитория; файлы игры и записи эталона — в `~/workspace/theocracy/work/`. Длинные прогоны — под
блокировкой эталона `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock sh -c "…"`.

## А. Миссия 4
- Сверки (побитово, списка известных расхождений больше нет):
  `cd port && npx vitest run tests/late-missions.test.ts tests/b41-missions.test.ts tests/missions-province.test.ts --maxWorkers=2`
  — сцены `m4`, `b-m4` (в том числе против новой записи `work/91-tails/m4`), пустой отряд племени 5, сообщение на следующие сутки, `.tsg` без потерь.
- В игре (`/play.html`, Prophecy, миссия 4 — «Scroll lost», провинция 28 у игрока): после нападения, на следующие сутки
  Realm, в полосе сообщений — «One of your caravans has died of starvation» ✅ как в журнале эталона.
- Повторить съёмку эталона: `stages/0-oracle/out/lock python3 -I stages/91-tails/src/m4_probe.py`, разбор —
  `python3 -I stages/91-tails/src/m4_probe_report.py`; манифест записи — `out/manifest-m4.sha256`.
- Разбор — `out/research.md`, раздел «А»; что не сверено — `out/assumptions.md`.

## Б. Шаткие e2e
- Одиночно: `cd port && E2E_PORT=5440 npx playwright test -c playwright.fb81.config.ts` и `-c playwright.pp76.config.ts`.
- Серия под нагрузкой (vitest по кругу), под блокировкой:
  `S54_FRAMES=1 stages/91-tails/src/e2e-load.sh <имя> 3 -c playwright.fb81.config.ts --repeat-each=10` (так же `pp76`);
  логи — `work/91-tails/e2e/<имя>.{log,load.log,uptime.log}`. Редкие кадры страницы (воспроизведение падения) — `src/e2e-slow-raf.py`.
- Причины и итоги серий — `out/research.md`, раздел «Б».

## В. Документы
- Таблица «было — стало — откуда число» — `out/research.md`, раздел «В»; записи — во «Входящих» `STAGE.md` этапов 28, 30, 49, 50, 51, 12, 88, 81, 76.

## Общие проверки (дерево `b8afee67`, слитый `main`; логи — `work/91-tails/logs/`)
- `cd port && npx tsc --noEmit`; `npm run check:ci -- --maxWorkers=2` — 108 файлов / 994.
- `npm run check:sim` — 489 / 5575; `npm run check:sim:all` — 57 / 5677.
- `npm run check -- --maxWorkers=2` — 583 файла (1 пропущен) / 11706, покрытие строк 99,14 % (`src/missions` 100 %, `src/core` 99,9 %).
- `E2E_PORT=5440 npm run e2e -- --workers=1` — 315 прошли, 6 пропущены, 0 упало.
