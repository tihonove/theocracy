# Этап 63 — как запустить и посмотреть

Все команды — из `port/`. Ролики и файлы игры — не в git; локально дев-сервер берёт их из `~/workspace/theocracy/raw`.

## Ролик в классике 1:1 (замечание 31)
- `npx vite --port 5188`, открыть `http://localhost:5188/play.html?classic`. При первом открытии ролики перекодируются фоном
  (строка над кадром «ролики: готово 10 из 10»), затем **перезагрузить страницу**: ubi_logo (480×360) и logo / intro
  (608×300) идут по центру кадра 800×600 в натуральную величину, вокруг — чёрное на весь кадр (раньше — растянуты ×1,25).
  Сузить окно меньше 800 — кадр сжимается, ролик вместе с ним.
- `http://localhost:5188/play.html` (веб) — как раньше: ролик вписан в окно.
- Тесты: `npx vitest run tests/feedback-63-31.test.ts tests/video61-cues.test.ts`;
  `E2E_PORT=5188 npx playwright test -c playwright.fb63.config.ts` (свой спек, `video61-game`, `feedback-62-29-game`,
  `feedback-62-30-game`; Chromium, свой дев-сервер на 5188). В общем `npm run e2e` спек `feedback-63-31-game` — в проекте `dev`.
- Снимки до/после: `stages/63-feedback-13/src/shots-31.sh before|after|manifest` → `~/workspace/theocracy/work/63-feedback-13/`,
  манифест — `out/shots-31.sha256`.
