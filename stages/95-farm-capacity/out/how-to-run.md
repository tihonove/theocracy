# Этап 95 — как запустить и что посмотреть

Разбор — `research.md`, допущения — `assumptions.md`.

## В игре
Новых экранов нет. Заметная разница одна: после голода умершие больше не занимают места в постройках.

## Тесты (`cd port`, нужны файлы игры и `work/`)
- `npx vitest run tests/capacity-95.test.ts` — вместимость после загрузки, входа и выхода = память эталона.
- `npx vitest run tests/ruin-93-oracle.test.ts` — сцены этапа 93, теперь с `capacity`.
- `npx vitest run tests/bld-fields-95-oracle.test.ts` — все поля всех построек по 286 сохранениям (около 45 с).
- `npx vitest run tests/economy-sim.test.ts tests/combat-capture.test.ts tests/realm-autobattle.test.ts` — смерть внутри постройки.

## Пересъёмка записи (эталон, под блокировкой)
```
cd stages/95-farm-capacity/src && node --no-deprecation --import ./register.mjs mk-start.ts
ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I oracle95.py load
python3 -I oracle95.py manifest
```
