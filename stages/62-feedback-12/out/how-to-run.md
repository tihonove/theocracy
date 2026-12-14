# Этап 62 — как запустить и посмотреть

Все команды — из `port/`. Ролики и файлы игры — не в git; локально дев-сервер берёт их из `~/workspace/theocracy/raw`.

## Замечание 29 — чёрный экран между роликами
- `npx vite --port 5188`, `http://localhost:5188/play.html` (веб) и `http://localhost:5188/play.html?classic`. При первом
  открытии ролики перекодируются фоном (строка над кадром «ролики: готово 10 из 10»), затем **перезагрузить страницу**:
  ubi_logo → logo → intro идут подряд, между ними — чёрный экран, меню не мелькает; то же при пропуске (отпустить Escape).
- Тесты: `npx vitest run tests/feedback-62-29.test.ts`;
  `E2E_PORT=5188 npx playwright test tests/e2e/feedback-62-29-game.spec.ts tests/e2e/video61-game.spec.ts --project=dev`
  (покадрово, rAF: классика и веб; конец сам, Escape, нет ролика, битый ролик).

## Замечание 30 — фон во всё окно только на Realm, Save и Load

Посмотреть глазами:
- `cd port && npx vite --port 5188`, открыть `http://localhost:5188/play.html?web`, окно 1920×1080 или шире.
- Главное меню и заставка Prophecy — с чёрными полями.
- Prophecy → Ok → Escape (Realm) → кнопка Save: камень по бокам, стыка с картинкой не видно. Escape — Realm, бока на месте.
- Load из меню — как Save.
- `?classic` — кадр 800×600, как оригинал. `?realmfill=black` — чёрные поля везде.

Снимки (не в git; манифест — `out/shots-30.sha256`), каталог `~/workspace/theocracy/work/62-feedback-12/`:
- `after/` и `before/` — для окон 1920×1080 и 2560×1080:
  - `<окно>-{menu,intro,realm,save,load,briefing}.png`;
  - вырезки стыка ×4 `crop-<окно>-<экран>-{left,right}.png`;
  - пары «до | после» `after/pair-*.png`;
  - мера стыка `seam-<окно>.json`;
- `seam-node.json` — мера стыка в Node (Realm / до / после).

Пересоздать снимки:
```
stages/62-feedback-12/src/shots-30.sh after      # текущий код; E2E_PORT (по умолчанию 5188)
stages/62-feedback-12/src/shots-30.sh before     # код до этапа (коммит a19e191d) во временном worktree
stages/62-feedback-12/src/shots-30.sh manifest   # out/shots-30.sha256
```

Тесты (из `port/`):
```
npx vitest run tests/feedback-62-30.test.ts tests/feedback-60-27.test.ts tests/feedback-60-27-screens.test.ts tests/wide-realm-fill.test.ts tests/wide-realm-windows.test.ts --maxWorkers=2
E2E_PORT=5188 npx playwright test tests/e2e/feedback-62-30-game.spec.ts tests/e2e/feedback-60-27-game.spec.ts --project=dev
E2E_PORT=5189 npx playwright test -c playwright.wide53.config.ts tests/e2e/wide-realm.spec.ts tests/e2e/wide-present.spec.ts tests/e2e/wide-matrix.spec.ts
```
