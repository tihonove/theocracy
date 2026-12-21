# Этап 86 — как запустить и посмотреть

Дев-сервер из worktree этапа (порт 5390):

    cd port && npx vite --port 5390 --strictPort

- **А. Province Info — провинция стоит.** http://localhost:5390/play.html (веб) или `?classic`: Prophecy → Ok → в провинции
  нажать `i` (или кнопку Info). Под окном люди не ходят, стройка и бой стоят (как у оригинала); ▲/▼ Storage Limit и
  обучения работают; закрыть окно — игра идёт дальше. Большая провинция человека: «открыть .tsg» → save01 → Load →
  правый щелчок по пр. 16 → `i`: окно откликается сразу (было 6–10 кадров/с).
- **Б. Звук.** В провинции: дворец → Governor — один звук (governor.wav), щелчка кнопки нет. Realm: Settings и Diplomacy
  на полосе — без щелчка, Info и Storage — со щелчком; в Settings флажки и радио тихие, Ok — со щелчком; Province Info:
  Exit и Limit — без щелчка.
- **В.** `cd port && E2E_PORT=5396 npx playwright test -c playwright.pp76.config.ts` (под блокировкой эталона).

Тесты (из `port/`):

    npx vitest run tests/panel-tails-86a.test.ts tests/feedback-86-b.test.ts
    E2E_PORT=5390 npx playwright test -c playwright.fb86a.config.ts        # А в браузере, 4 теста

Запись эталона: А — `python3 stages/86-panel-tails/src/oracle_a.py`, Б — `stages/86-panel-tails/src/b-sound-oracle.sh`
(оба — под блокировкой `stages/0-oracle/out/lock`). Замер А в Node — `stages/86-panel-tails/src/measure-a.ts`
(нужны сохранения человека `work/human-saves/`).
