# Этап 43 — мутации каркаса

Каждая правка поведения в `port/src` ловится тестом: правку откатывали/портили (скрипт мутаций — временный, в git не
кладётся; файл возвращался на место), запускали `npx vitest run tests/ai2 tests/ai-toy.test.ts tests/boundaries.test.ts
tests/balance-constants.test.ts`, для страницы — свой e2e (`tests/e2e/ai2-game.spec.ts`, дев-сервер на 5192). Все мутации таблицы (12 строк; 13 прогонов — мутация 8 проверена юнит-тестом и e2e)
— красные; после возврата — зелёные. 2026-11-30.

| № | Мутация | Где | Что упало |
|---|---|---|---|
| 1 | убрать `own` из реестра | `src/registry.ts` | `seam.test.ts` — реестр (own есть, describeModules), боевой ИИ, вход в 22 и 9, лаборатория `ai=own`, новая партия; `empty-5y.test.ts`; `arena.test.ts` — CLI `--ai own`; `ai-toy.test.ts` — список реализаций |
| 2а | `think` племён 0…5 — делегату (оригинальный `aiEmpireStep`) | `src/ai2/index.ts` | `seam.test.ts` — think (делегата не спрашивают), честность; `empty-5y.test.ts` (свои племена отдали команды, шаги автомата 1…5) |
| 2б | `provinceEnter` своей провинции — делегату (AISpawnArmy) | `src/ai2/index.ts` | `seam.test.ts` — вход/выход (шпион), вход в 22: людей Axocopan из числа > 100 |
| 2в | `provinceLeave` своей провинции — делегату (AIMenToArmy) | `src/ai2/index.ts` | `seam.test.ts` — вход/выход (шпион), выход из 22: событие `aiMenToArmy`, память изменилась |
| 2г | шов «армии числом» своих племён — делегату | `src/ai2/index.ts` | `seam.test.ts` — команды (`aiSpawnArmy` … у племён 1…5 не исполняются) |
| 3 | не делегировать племена 6, 7 (свой пустой think для всех) | `src/ai2/index.ts` | `seam.test.ts` — think 6, 7, лаборатория (шагов автомата 6, 7 нет); `empty-5y.test.ts` (шаги 6, 7 каждые сутки) |
| 4 | не надевать боевой ИИ (`own: () => ownAi(originalAi(…))`) | `src/registry.ts` | `seam.test.ts` — крючки боевого ИИ, вход в 9 + 20 кадров побайтно как `ai=original` (`battleAi` null) |
| 5 | число в чужом файле ai2 (`const FOOD = 200; // число: порог еды` в `province.ts`) | `src/ai2/province.ts` | `guards.test.ts` — «в остальных файлах src/ai2 чисел нет» (общий сторож пометку пропускает) |
| 6 | импорт `../ai/index.ts` из ai2 | `src/ai2/realm.ts` | `guards.test.ts` — импорты ai2; `boundaries.test.ts` — «все импорты разрешены» |
| 7а | переключатель не действует в сессии (`newGameModules` всегда набор страницы) | `src/app/session.ts` | `seam.test.ts` — новая партия с `aiForNewGame = own` |
| 7б | переключатель на странице не передаёт выбор (обработчик `change` без `app.aiForNewGame = …`) | `src/app/main.ts` | e2e `ai2-game.spec.ts` — «переключатель „свой“ → Prophecy»: ai `original` вместо `own` |
| 8 | по умолчанию `own` (`PLAY_MODULES` с `ai=own`) | `src/registry.ts` | `seam.test.ts` — умолчание original, вход в 22, новая партия; `arena.test.ts` — набор арены; e2e — оба теста (`#ai-select` = own) |
