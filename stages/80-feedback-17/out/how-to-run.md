# Этап 80 — как посмотреть

## Замечание 50: люди каравана в Transportation Panel

- **Игра:** `cd port && npx vite --port 5330` → `http://localhost:5330/play.html` (веб-режим) или `…/play.html?classic`.
  Своё сохранение (или «Открыть .tsg» под игрой) → Load → щелчок по своему отряду на карте Realm (выделить), второй щелчок —
  Transportation Panel. Внизу окна — портреты людей по кастам, над ними ползунок. Если каст больше 11 (не помещаются
  в 0x1fc пикс.), бегунок короче дорожки: нажать на него и тянуть вправо — портреты поедут. В веб-режиме работает ещё колесо
  мыши над портретами (портрет за щелчок). В классике колесо, щелчок по дорожке и клавиши ничего не делают, как в оригинале.
  Если каст 11 или меньше, бегунок занимает всю дорожку и не двигается — у оригинала так же.
- **Без своего сохранения:** лаборатория
  `http://localhost:5330/?view=play&state=built/fb80-caravan-scroll&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`
  → «сохранить .tsg» → на `/play.html` «Открыть .tsg» → Load → щелчок по отряду у города 25 (Halls of Freedom), ещё щелчок.
- **Лаборатория, кадр прокрученного списка:** `/?view=realm-trade&state=built/fb80-caravan-scroll&tscroll=99,76`
  (значение прокрутки, затем место бегунка; бегунок 388 пикс., ход 0…117, значение 0…153; 76 → 99 по GetXX · Notify).
- **Тесты:** `cd port && npx vitest run tests/feedback-80-50.test.ts tests/feedback-80-50-oracle.test.ts`; e2e —
  `E2E_PORT=5331 npx playwright test -c playwright.fb80.config.ts` (классика и веб; сохранение человека save02 — если есть
  в `~/workspace/theocracy/work/human-saves/`).
- **Воспроизведение (до правки / после):** `stages/80-feedback-17/src/repro50.spec.ts` (как запускать — в шапке файла).
- **Эталон:** `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/80-feedback-17/src/oracle50.py run`
  → кадры `~/workspace/theocracy/work/80-feedback-17/oracle50/`. Перед запуском нужен `.tsg` состояния
  (`work/80-feedback-17/fb80-caravan-scroll.tsg` — «сохранить .tsg» в лаборатории built/fb80-caravan-scroll).
