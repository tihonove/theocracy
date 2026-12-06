# Этап 54 — как запустить и посмотреть

Игра не менялась: смотреть нечего, кроме тестов. Всё — из `port/`.

- **Один спек под нагрузкой, 20 раз** (один дев-сервер, порт 5188, классический режим):
  `../stages/54-e2e-stable/src/under-load.sh sh -c "E2E_PORT=5188 npx playwright test -c playwright.s54.config.ts tests/e2e/feedback-38b-game.spec.ts --repeat-each=20 --workers=1"`
  Скрипт на время команды запускает 4 цикла `node` (по одному на ядро) и гасит их сам.
- **Сколько кадров заняло каждое ожидание** (запас пределов): добавить `S54_FRAMES=1` перед `npx playwright …`.
- **Полный e2e** (под блокировкой эталона, два воркера):
  `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock sh -c "cd port && E2E_PORT=5185 npx playwright test --workers=2"`
  (нужны три свободных порта подряд; 5190 бывает занят чужим сервером — поэтому 5185–5187).
- **Тесты этапа в check:** `npx vitest run tests/e2e-configs.test.ts tests/view-resources-inflight.test.ts`.
- **Новый спек:** ждать не `waitForTimeout`, а помощниками `tests/e2e/helpers/wait.ts`: `settled(page)` перед щелчком по
  слоту Load, `entered(page, i)` после входа в провинцию, `untilFrames`/`pollFrames` вместо пауз и пределов в секундах,
  `slid(page)` после открытия боковой панели.

Мышью: `http://localhost:5180/play.html` → Prophecy — игра та же, что до этапа. Лаборатория (`http://localhost:5180/`, вид
`play`, «пуск») под нагрузкой больше не шлёт тысячи повторных запросов ресурсов (вкладка «Сеть» браузера).
