# Этап 58 — сайт на GitHub Pages: как работает, как проверить, как откатить

> С 2026-12-27 основной адрес сайта — https://theocracy.tihonove.dev/ (`stages/106-release-prep/out/cloudflare.md`); ниже — прежний, на GitHub Pages.

## Адрес
**https://tihonove.github.io/theocracy/** — сборка «принеси свои файлы» (`VITE_GAME_FILES=user`). Корень сайта — страница игры
(`play.html`, выдана как `index.html`); лаборатория не публикуется. Наверху — вводный блок для чужого человека
(`port/src/app/intro.ts`: что это, какие файлы нужны, что они остаются в браузере, ссылка на репозиторий), под ним — экран
загрузки файлов (`port/src/lab/boot.ts`). Ссылка «лаборатория» под игрой на сайте заменена ссылкой на репозиторий.

## Как выкладывается
`.github/workflows/pages.yml`, по push в `main`, вручную (`workflow_dispatch`), а также по push в `stage/**` и на pull request
(там — без выкладки):
| job | что делает |
|---|---|
| `check` | `npm ci`, `npm run check:ci` — tsc + CI-набор vitest (ниже) |
| `build` | `npm ci`, `npm run build:pages` (база `/theocracy/`) → `actions/upload-pages-artifact` (`port/dist-pages`) |
| `deploy` | `actions/deploy-pages`; `needs: [check, build]`, только `refs/heads/main` — красная проверка или сборка → выкладки нет |

Node 26 (как на машине разработки, см. assumptions.md). Время на раннере — около 30 с на job.
Настройка репозитория (включено менеджером этапа): Pages, источник — GitHub Actions.

## Проверка в CI (`npm run check:ci`) — что и почему
- **tsc** — все типы `port/` (src, tests, scripts, конфиги); файлов игры не требует.
- **vitest по CI-набору** — `port/tests/ci-set.ts` (явный список, `port/vitest.ci.config.ts` берёт ровно эти файлы).
  Почему список: на чистом checkout без файлов игры, `work/` и эталона из ~465 файлов тестов целиком проходят 83 (прогон в
  Actions 2026-12-12: 326 файлов падают с «Нет файлов игры…»/«нет work/…»/«живой эталон», ещё ~75 смешанные — часть тестов
  файла требует файлов игры). В набор входит только файл, который **целиком** идёт без файлов игры: границы импортов
  (`boundaries`), сторож констант баланса (`balance-constants`), сборки (`build` — обе прежние сборки без файлов игры;
  `pages-build` — сборка сайта), документы формул (`*-formulas-doc`, `layout-doc`, …), записи сквозных партий из git
  (`playthrough/*-records`), ввод, время, ГСЧ, музыка-платформа, конфиги e2e и др. — 86 файлов, ~620 тестов.
  ~140 тестов внутри этих файлов пропускаются их собственным `skipIf` (нет записей `work/`) — так же, как в `npm run check`
  без `work/`; это не новое поведение.
- **Не входит:** всё, что читает файлы игры, `work/`, эталон; покрытие (порог 90 % считан на полный набор); Playwright.
- Обычный `npm run check` не изменился: там по-прежнему все тесты, и тест без файлов игры падает с понятной ошибкой.
- Локально — те же условия: `cd port && npm run check:ci` (скрипт `scripts/check-ci.ts` прячет файлы игры: `THEO_GAME_DIR`,
  `THEO_CHROOT`, `THEO_WORK`, … → несуществующий каталог, `HOME` → пустой временный). Два воркера (`CI_WORKERS`), ~30 с.
- Обновить список: `node scripts/check-ci.ts --discover` — прогоняет все тесты в тех же условиях и печатает, что можно добавить
  в `tests/ci-set.ts` и что из него убрать (тяжёлый — все тесты; запускать, когда машина свободна).

## Собрать и посмотреть локально под `/theocracy/`
```bash
cd port
npm run build:pages                      # → dist-pages/ (VITE_BASE переопределяет базу, по умолчанию /theocracy/)
npm run preview:pages -- --port 5188     # http://localhost:5188/theocracy/  (корень / — 404, как на Pages)
```
Обычные сборки не изменились: `npm run build` / `npm run build:user` — база `/`, две страницы (лаборатория `index.html`,
игра `play.html`); `npm run dev` — как раньше.

## e2e сайта (`playwright.pages58.config.ts`, спек `tests/e2e/pages-site.spec.ts`)
```bash
cd port
npx playwright test -c playwright.pages58.config.ts                          # локально: сборка + превью на 5188, 3 браузера
PAGES_URL=https://tihonove.github.io/theocracy/ npx playwright test -c playwright.pages58.config.ts   # живой сайт (крит. 5)
```
- все браузеры (chromium, firefox, webkit): корень — страница игры, вводный блок и выбор файлов видны, ошибок консоли нет,
  ответов ≥ 400 нет, все запросы — под подпутём, `game-manifest.json` и `music-manifest.json` — 200 из-под подпути;
- локально: корень хоста `/` и `/game-manifest.json` — 404 (на живом сайте не проверяется: корень хоста чужой);
- только chromium: папка установленной игры (`PAGES_GAME_FOLDER`, по умолчанию `~/workspace/theocracy/raw/installed`) →
  «обязательные N из N совпали» → продолжить → главное меню → Prophecy → провинция → перезагрузка: меню без повторной
  загрузки (IndexedDB).
- Firefox и WebKit Playwright на машине: `npx playwright install firefox webkit` + системные библиотеки
  `sudo npx playwright install-deps firefox webkit` (поставлено 2026-12-12, см. журнал этапа).

## Откат
- **Вернуть прошлую версию сайта:** Actions → workflow `pages` → последний удачный прогон на `main` → «Re-run all jobs»
  (`gh run rerun <id>`) — выложит тот же артефакт заново; или `git revert` плохого коммита в `main` и push — выложится сам.
- **Остановить выкладку:** выключить workflow (`gh workflow disable pages`) — сайт остаётся как был.
- **Снять сайт:** `gh api -X DELETE repos/tihonove/theocracy/pages` (включить обратно:
  `gh api -X POST repos/tihonove/theocracy/pages -f build_type=workflow`).
