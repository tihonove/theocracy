# Этап 52 — как запустить и увидеть разницу

- Игра: `cd port && npm run dev -- --port 5180` → `http://localhost:5180/play.html` — **веб-режим** (плавная прокрутка).
  Prophecy → Ok → провинция 25: стрелки или курсор у края экрана — карта едет плавно, каждый кадр монитора.
- Как было (оригинал): `http://localhost:5180/play.html?classic` — карта едет рывками 12 раз в секунду.
- Режим виден в `#state[data-mode]` и `window.__theo.mode()`; числа прокрутки — `window.__theo.scroll()`;
  настраиваются в `port/src/app/web-mode.ts`.
- Лаборатория (`/`) и все тесты — классический режим; e2e прежних этапов — классика через `VITE_PLAY_MODE=classic` в
  playwright-конфигах; новый e2e веб-режима — `tests/e2e/scroll-web-game.spec.ts` (`/play.html?web`, проект `dev`).
- Тесты этапа: `npx vitest run tests/smooth-camera.test.ts tests/smooth-camera-sim.test.ts tests/web-mode.test.ts tests/terrain-cache.test.ts`;
  мутации — `python3 stages/52-smooth-scroll/src/mutate.py` (из корня); замер — `out/research.md`, п. 6.
- Кэш земли (кусок 3) выключается для сравнения `TERRAIN_CACHE.on = false` (`port/src/view/province/terrain-cache.ts`);
  разница видна только во времени кадра: замер — research.md п. 6, профиль — `PROFILE_MODE=web node --import … profile-render.ts <метка>`.
