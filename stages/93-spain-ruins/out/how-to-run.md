# Этап 93 — как запустить и что посмотреть

Испанцы теперь разрушают постройки и на глазах у игрока. Разбор — `research.md`, допущения — `assumptions.md`.

## Лаборатория
`cd port && npx vite --port 5460`, затем адреса вида `http://localhost:5460/?view=play&state=built/<состояние>&modules=realm=original,economy=original,ai=original,missions=original,combat=original,magic=original&cmd=<команда>&t=1`:

| Состояние | Команда | Что видно |
|---|---|---|
| `r93-enter` | `enterProvince:province=41` | все постройки — развалины; у фермы с 30 % цены «осталось» прежнее |
| `r93-enter-men` | `enterProvince:province=41` | рабы испанцев из построек погибли, шестеро снаружи без работы |
| `r93-mines` | `enterProvince:province=41` | каменоломня и две шахты целы |
| `r93-capture` | `enterProvince:province=25`, `t=3000` | бой проигран, Halls of Freedom у испанцев, постройки — развалины |
| `r93-ruined` | `enterProvince:province=41` | отбитая провинция: «осталось» 70 % цены |
| `r93-realm` | `provinceChangeOwner:province=25,tribe=6` | то же на карте Realm, без входа |

## Тесты (`cd port`)
- `npx vitest run tests/ruin-93.test.ts` — юнит на каждый случай и состояния лаборатории.
- `npx vitest run tests/ruin-93-oracle.test.ts` — порт против пяти записей и сцен `lose-spain`, `m6` этапа 28 (около 30 с; нужны файлы `work/`).

## Записи эталона (только для пересъёмки, под блокировкой)
- `cd stages/93-spain-ruins/src && node --no-deprecation --import ./register.mjs mk-start.ts <сцена>` — старт.
- `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/93-spain-ruins/src/oracle93.py <сцена>…` —
  съёмка; `manifest` вместо сцены — манифест.

## Оговорка (валидатор, 2026-12-24)
В лаборатории `r93-enter` и `r93-mines` открываются камерой на пустом месте карты — к развалинам нужно прокрутить; `r93-capture`
на такте 3000 уже показывает Realm (захват случился раньше) — смотреть на меньшем такте. Содержимое состояний подтверждают тесты
`tests/ruin-93.test.ts`.
