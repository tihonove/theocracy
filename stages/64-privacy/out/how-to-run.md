# Этап 64 — privacy.html: как посмотреть и проверить

> С 2026-12-27 основной адрес сайта — https://theocracy.tihonove.dev/ (`stages/106-release-prep/out/cloudflare.md`); ниже — прежний, на GitHub Pages.

## Посмотреть
```bash
cd port
npm run dev -- --port 5188              # http://localhost:5188/privacy.html ; на /play.html под игрой — ссылка «privacy»
npm run build:pages && npm run preview:pages -- --port 5188   # http://localhost:5188/theocracy/privacy.html
```
На сайте после выкладки: https://tihonove.github.io/theocracy/privacy.html (ссылка «privacy» под игрой рядом со ссылкой на
репозиторий; «← back to the game / в игру» ведёт в корень сайта).

## Как устроено
- `port/privacy.html` — вход Vite без скриптов (`vite.config.ts`: вход `privacy` во всех сборках, на Pages тоже), CSS встроен.
- Ссылка «в игру» в исходнике — `play.html`; сборка для Pages (`src/platform/node/pages-plugin.ts`) меняет её на `./`.
- Ссылка с игры — `play.html`: `<a id="privacy-link" href="privacy.html">` (относительная: работает под `/` и `/theocracy/`).
- Текст сверен с кодом: `out/assumptions.md` (таблица «утверждение → файл:строка / план»).

## Проверки
```bash
cd port
npx tsc --noEmit
npx vitest run --maxWorkers=2 tests/privacy-page.test.ts tests/build.test.ts tests/pages-build.test.ts \
  tests/boundaries.test.ts tests/e2e-configs.test.ts tests/ci-set.test.ts
npx playwright test -c playwright.privacy64.config.ts                     # дев-сервер 5188: страница, 360 px, игра (веб и classic) ↔ privacy
npx playwright test -c playwright.pages58.config.ts -g privacy            # сайт под /theocracy/, три браузера
E2E_PORT=5188 npx playwright test -c playwright.config.ts -g privacy      # превью обеих обычных сборок + dev
```
`tests/privacy-page.test.ts` входит в CI-набор (`tests/ci-set.ts`): если в коде появится новое хранилище браузера (база
IndexedDB, ключ localStorage) или обращение к другому сайту — тест упадёт, пока страница не будет дополнена.
