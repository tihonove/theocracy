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
