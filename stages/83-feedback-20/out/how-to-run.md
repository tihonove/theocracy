# Этап 83 — что запустить и посмотреть

## 54. «Два щелчка» при добавлении/удалении юнитов

- Посмотреть глазами: `/play.html`, веб или классика. Prophecy → Ok → рамкой выделить людей → пробел (боковая панель) →
  щёлкнуть «−» под значком касты. Слышен **один** щелчок (раньше было два подряд). Журнал звуков страницы:
  `__theo.soundLog()` в консоли — на щелчок одна строка `ev=play srv=1 … button1.wav`, строки `srv=0` нет.
- Тесты:
  - `cd port && npx vitest run tests/feedback-83-54.test.ts --maxWorkers=2` — список кнопок; Node классика и веб (W 1066):
    «−», удержание, значок касты, Stop; школа: «+» ×3, снос; пирамида: epm, emv.
  - e2e: `tests/e2e/feedback-83-54-game.spec.ts` (проект dev общего конфига: `/play.html?classic` и `/play.html?web`).
- Эталон (под блокировкой): `stages/83-feedback-20/src/men-drop-oracle.sh` → `work/83-feedback-20/runs/f83-54-drop-1/sound.log`.

## 53. Темп зажатых ▲/▼ «в режиме губернатора»

- Посмотреть глазами: `/play.html` (веб или `?classic`), Load сохранения с наместником (или купить наместника во дворце и
  включить его кнопкой в Province Info при школе) → провинция → `i` → зажать ▲ обучения: ~0,5 с — +14, 1 с — +270, 2 с —
  +930 в любой провинции (раньше в большой провинции 2 с давали +5, в малой +633). «+/−» людей в постройке — как было:
  12 в секунду после ~0,45 с.
- Тесты:
  - `cd port && npx vitest run tests/feedback-83-53.test.ts --maxWorkers=2` — таблицы «удержание → шагов» (классика и веб,
    такты 144/60/30/10 Гц и рваные);
  - e2e: `E2E_PORT=5361 npx playwright test -c playwright.fb83.config.ts` (свой спек `feedback-83-53-game` + `feedback-38b-game`;
    путь человека — если есть `work/human-saves/save01.tsg`);
  - замер (не проверка): `E2E_PORT=5360 FB83_MODE=web npx playwright test -c playwright.fb83t.config.ts --project=vsync`
    (env: `FB83_MODE`, `FB83_VP`, `FB83_THROTTLE`, `FB83_PROV`, `FB83_EDU`, `FB83_FROM=realm`, `FB83_FS`, `FB83_TAG`;
    проект `fast` — без предела частоты кадров) → `work/83-feedback-20/timing-*.json`.
