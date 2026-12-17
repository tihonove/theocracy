# Этап 66 — как запустить и посмотреть

Все команды — из `port/`. Файлы игры — не в git; локально дев-сервер берёт их из `~/workspace/theocracy/raw`.
Разборы: [`research-32.md`](research-32.md), [`research-33.md`](research-33.md), [`research-34.md`](research-34.md).

## 32 — итоги боя без полос (веб-режим)
- `npx vite --port 5200`, `http://localhost:5200/play.html`: выиграть бой так, чтобы игра вышла в Realm (или загрузить
  сохранение из состояния `built/fb35-m1-won`) — окно Victory/Defeat по центру, вокруг чёрное; полос Realm и камня нет.
  `?classic` — как раньше.
- Тесты: `npx vitest run tests/feedback-60-27-screens.test.ts`;
  `npx playwright test -c playwright.fb66.config.ts` (порт 5200; веб 5 размеров окна и классика, победа и поражение,
  над провинцией и над Realm, меню, заставка, конец партии).
- Снимки до/после: `~/workspace/theocracy/work/66-feedback-14/{before,after}/`, манифест — `snapshots-32.manifest`.

## 33 — рабы отряда выходят из палатки
- В игре: в провинции лагерь (L), рабов — правым щелчком в палатку, Escape (получился отряд); в Realm отряду — Go There And
  Enter в свою провинцию; войти в неё: рабы стоят рядом с палаткой, не внутри.
- Лаборатория: состояния `built/fb66-slaves-unit`, `built/fb66-caravan-slaves`.
- Тест: `npx vitest run tests/feedback-66-33.test.ts` (запись эталона f66-33-slaves-tent — `tests/data/feedback-66-33.json`).

## 34 — ламы без погонщика не идут
- Лаборатория: `built/fb66-lamas-alone` (5 лам без погонщика: выделить рамкой, правый щелчок — стоят) и
  `built/fb66-lamas-driver` (те же ламы в отряде погонщика — идут).
- Тест: `npx vitest run tests/feedback-66-34.test.ts` (запись эталона x34-lamas — `tests/data/feedback-66-34.json`).

## Не сделано / допущения
- Приказ одной выделенной ламе отряда с погонщиком — только по коду (📖), `assumptions-34.md`.
- Номер новой палатки в сохранении отличается от эталона (не виден игроку), `assumptions-33.md`.
