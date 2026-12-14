# Этап 60 — как посмотреть (замечания 26, 27, 28)

Дев-сервер: `cd port && npm run dev` (или окно `play` менеджера спринта, порт 5180). Адреса — от него.
Веб-режим — `/play.html`, классический (как оригинал) — `/play.html?classic`.

## 26. Ползунок времени без звука
`/play.html` → Prophecy → провинция → карта Realm → тянуть бегунок шкалы времени: тишина (раньше гудел `slider3.wav`).
То же в `/play.html?classic`. Кнопка Pause рядом по-прежнему щёлкает. У оригинала так же: запись эталона ✅ и причина в
коде 📖 — `out/research.md`, раздел 26.

## 27. Фон во всё окно на всех экранах
`/play.html` в широком окне (например 1920×1080):
- стартовое меню, заставка Prophecy, Load, Save (из Realm), Province Info, итоги боя, брифинги миссий, GAME OVER /
  YOU WIN, титры — бока заполнены тем же камнем, что у широкого Realm;
- переход Realm ↔ Save/Load ↔ меню: камень по бокам стоит на месте (раньше были чёрные поля, а камень самого экрана
  Save был на 5 строк ниже камня карты);
- `/play.html?realmfill=black` (или список под кадром) — чёрные поля везде, как было до этапа 57;
- `/play.html?classic` — кадр 800×600, без изменений.
Что видно на стыке экрана Save с боками и прочие отличия — `out/differences.md`.

## 28. Серые пункты стартового меню
`/play.html`: Tutorials, Chronicles, Multiplay, Help, Credits, Intro, Exit — серые, на наведение и щелчок не отзываются
(ни подсветки, ни звука). Prophecy и Load — красные, работают. `/play.html?classic` — все пункты красные, как у оригинала.
Exit серый — решено этапом, человек подтвердил 2026-12-13 («Exit пусть будет серым, ок»).

## Тесты
- Юнит: `cd port && npx vitest run tests/feedback-60-26.test.ts tests/feedback-60-27.test.ts tests/feedback-60-27-screens.test.ts tests/feedback-60-28.test.ts`
- e2e (веб и классика): `cd port && E2E_PORT=5188 npx playwright test --project=dev feedback-60`
- Запись эталона (26): `stages/60-feedback-11/src/slider-oracle.sh` (только под блокировкой эталона); манифест —
  `out/oracle-slider.sha256`.
