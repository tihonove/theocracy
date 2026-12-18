# Этап 73 — как запустить и посмотреть (замечание 44: рабы при нападении)

Все команды запускаются из `port/`. Файлы игры не лежат в git: дев-сервер берёт их из `~/workspace/theocracy/raw`.
Разбор — [`research.md`](research.md), сверка — [`scenarios.md`](scenarios.md).

## Лаборатория
`npx vite --port 5260`, затем адрес
`http://localhost:5260/?view=play&state=built/<id>&modules=<PLAY_MODULES>&cmd=enterProvince:province=25`,
где `<PLAY_MODULES>` — строка `PLAY_MODULES` из `src/registry.ts`.

| состояние | что видно |
|---|---|
| `sa73-peace` | мир: рабы стройки School1, фермы 474 и каменоломни 476 носят |
| `sa73-swords-edge` | 3 мечника у края: тревога, носильщики бросают груз и идут к стройке, внутри остаются, новых нет |
| `sa73-swords-store` | 3 мечника у склада 468 (на пути носильщиков) — то же |
| `sa73-spain` | испанцы (3 мушкетёра и 2 всадника) |
| `sa73-spain-far` | испанцы в дальнем углу: тревога долгая, боя рядом нет |
| `sa73-one-sword` | 1 мечник сдаётся в первом кадре: тревога на кадр, затем работа идёт |
| `sa73-dead-foe` | мёртвый чужой: тревоги нет |
| `sa73-free-slaves` | рабы без работы при враге стоят, в здания не идут |
| `sa73-farm-inside` | рабы внутри фермы при тревоге остаются внутри |
| `sa73-farm-captured` | ферма с рабами захвачена племенем 1: рабы выходят и остаются своими |
| `sa73-site-16` | 16 рабов на стройке: внутри остаётся квота, остальные идут к ней |

## В игре
`http://localhost:5260/play.html`: в своей провинции назначить рабов на стройку или в здание («+»). Дождаться, когда
войдёт враг (набег испанцев или ИИ). С началом тревоги носильщики без груза идут к месту работы, новые не выходят.

## Тесты
- `npx vitest run tests/slaves-attack.test.ts` — юнит-тесты правки.
- `npx vitest run tests/slaves-attack-states.test.ts` — состояния каталога.
- `npx vitest run tests/slaves-attack-oracle.test.ts` — сценарии A1, V1, V2, K1, H1 против эталона (выжимка `tests/data/slaves-attack-73.json`; H1 — при наличии `~/workspace/theocracy/work/human-saves/save01.tsg`).
  Записи порта: `SA73_DUMP=../stages/73-slaves-attack/out/records npx vitest run tests/slaves-attack-oracle.test.ts`.
- Эталон (из корня, под блокировкой): `~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/73-slaves-attack/src/oracle73.py run <сцена> [имя]`.
  Сцены: `a` (`a-newgame`; `a a-visits` — два захода), `k` (захват стройки), `h` (испанцы на `save01.tsg` человека),
  `c` (ИИ на `arr.tsg` — не получилась, щелчки мимо).
  Выжимка: `python3 -I stages/73-slaves-attack/src/digest73.py`. Манифест: `… oracle73.py manifest` → `out/manifest-oracle.sha256`.
