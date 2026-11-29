# Как посмотреть строку 16 (реализатор Б)

## На странице игры (как играл человек)
1. `/play.html` → Prophecy → Ok (провинция Halls of Freedom).
2. Рамкой левой кнопкой обвести войско слева от дворца (≈ от (25, 185) до (310, 375) экрана) — 41 человек.
3. Правый щелчок **внутри** обведённого (например, по середине толпы) — все идут в одну точку; сразу **Escape**.
4. На карте Realm правый щелчок по своей провинции (25) — снова в провинции.
5. Видно: толпа стоит плотной кучей, каждый в своей клетке (как у оригинала, кадр эталона
   `work/0-oracle/runs/b36-inside-reenter/reenter-0.png`). До правки — все в одной точке, «один юнит».

То же с правым щелчком вниз-вправо (≈ (450, 470)): 11 человек, которым непроходима их клетка строя, идут в клетку щелчка (до
правки — стояли на месте); после выхода и входа — никто не стоит друг на друге.

## Лаборатория
Дев-сервер: `cd port && npx vite --port 5192` → игра `http://localhost:5192/play.html`, лаборатория `http://localhost:5192/`.
- `/?view=play&state=built/fb36-stacked&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&t=2`
  — Realm: 41 человек в одной клетке (как после выхода у оригинала).
- То же с `&cmd=enterProvince:province=25&t=1` — вход: люди расходятся (41 из 41 = b36-inside-reenter эталона).
- `state=built/fb36-stacked-pair` — двое в одной клетке: при входе 768 на месте, 1612 — рядом.

## Тесты
- `cd port && npx vitest run tests/feedback-36b.test.ts` — юниты, ввод через AppSession, сверка с записями эталона.
- `E2E_PORT=5192 npx playwright test tests/e2e/feedback-36b-game.spec.ts --project=dev --workers=1` — вводом на `/play.html`.
- Воспроизведение со снимками: `cd port && node ../stages/36-feedback-6/src/repro-b.mjs inside|march|march0|march2|near|small`
  (нужен дев-сервер на 5192) → `~/workspace/theocracy/work/36-feedback-6/b/repro-<вариант>/`.
