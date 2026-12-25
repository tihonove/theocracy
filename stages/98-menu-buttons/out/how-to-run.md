# Этап 98 — как посмотреть

```
cd port && npx vite --port 5510 --strictPort
```
**В игре.** `http://localhost:5510/play.html` (классика — `?classic`): на стартовом экране **Help** (или Shift+H) → экран справки
(оглавление; разделы и страницы — как у Shift+F1 этапа 96) → Escape или Exit → снова стартовый экран. **Credits** → титры: 9 картинок, листать
Space или левой кнопкой; Escape, правая кнопка или Space на 9-й — снова стартовый экран; музыка меню не прерывается. **Intro** → ролик
`intro` средствами браузера (нужны ролики: импорт образа диска / папки игры, как у этапа 61), музыка на время ролика стоит; щелчок и
Space его не прерывают, Escape — снова стартовый экран, музыка меню (дорожка 3) — заново. Ролика нет — сразу стартовый экран. В
веб-режиме все три кнопки красные, как Prophecy и Load.

**В лаборатории** (`http://localhost:5510/?view=menu-buttons&state=init` плюс):

| Добавка | Что видно |
|---|---|
| — | меню (= кадр эталона M00) |
| `&do=down-help` (`down-credits`, `down-intro`) | пункт нажат (= M02) |
| `&do=help` | справка, открытая пунктом Help (= H01) |
| `&do=help-hotkeys` | справка из меню: GAMEPLAY → Hotkeys (= H03) |
| `&do=credits` | титры, открытые пунктом Credits: картинка 1 (= C01) |
| `&do=credits-9` | титры: картинка 9 (= C10) |
| `&do=intro` | щелчок Intro без ролика: меню как было (= M11) |
| `&do=intro-video` | щелчок Intro, ролик «есть»: в строке состояния `ролик: intro` (сам ролик лаборатория не играет) |
| `&mode=web` | меню веб-режима: Help, Credits, Intro красные |
| `&mode=web&do=credits` | титры из меню в широком кадре |
| `&mode=web&do=help&fw=1280` | справка из меню в широком кадре |

## Проверки
```
cd port
npx vitest run tests/menu-buttons-98.test.ts          # пункт → действие, пути меню → Help / Credits / Intro → назад (классика и веб), звук, музыка, нет файлов
npx vitest run tests/menu-buttons-98-oracle.test.ts   # 42 кадра против эталона до пикселя: меню, справка, титры, Intro без ролика (нет записи — пропуск)
npx vitest run tests/menu-buttons-98-lab.test.ts      # вид лаборатории menu-buttons (13 адресов, 9 — против эталона)
npx vitest run tests/feedback-60-28.test.ts tests/help-96-leak.test.ts tests/credits-98-leak.test.ts
E2E_PORT=5510 npx playwright test -c playwright.mb98.config.ts   # 9 тестов: Help, Credits, Intro (синтетика и без ролика) × классика, веб + настоящий intro
```

**Настоящий `intro.mpg` в браузере** (данные игры; нет `~/workspace/theocracy/raw/video/intro.mpg` — тест пропускается; другой каталог —
`VIDEO_DIR=…`). Входит в прогон выше, отдельно — под блокировкой:
```
ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock sh -c "cd port && E2E_PORT=5510 npx playwright test -c playwright.mb98.config.ts intro-perf"
```
`menu-buttons-98-intro-perf.spec.ts` (~45 с, из них ~17 с — перекодирование intro в браузере): `/play.html?classic&videos` (под Playwright
ролики с дев-сервера — только с `?videos`) → ждёт, что `intro` готов в библиотеке → перезагрузка: заставки ubi_logo → logo → intro, Escape
по одному → меню → щелчок **Intro**: `<video>` с `intro` 608×300, длина 49,75 с, время идёт; классика — 1:1 в пикселях кадра, веб — во
всю ширину окна; щелчок, Space, Enter и щелчок по пункту Intro не пропускают и второго запуска нет; CD — стоп; Escape → меню, дорожка 3
снова. Затем то же в веб-режиме (`?web`, окно 1920×1080). Снимки кадра ролика — `~/workspace/theocracy/work/98-menu-buttons/intro-{classic,web}.png`.
Руками: `npx vite --port 5510`, `http://localhost:5510/play.html?classic` (в обычном браузере `?videos` не нужен), подождать строку
«ролики: готово …», перезагрузить, Escape до меню, щёлкнуть Intro.
Снять эталон заново (из корня worktree, под блокировкой): `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/98-menu-buttons/src/oracle98.py run`
(~2 мин; `movies`, `movies2` — с роликами, проигрыватель эталона может зависнуть), затем `… oracle98.py manifest`.
