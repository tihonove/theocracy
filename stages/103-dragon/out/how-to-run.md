# Как запустить и посмотреть (этап 103)

## Как посмотреть дракона (замечание 63)

Дев-сервер: `cd port && npx vite --port 5560 --strictPort`.

**Лаборатория** — `http://localhost:5560/?view=dragon&state=built/dragon-m6-over&modules=combat=original,missions=original&cmd=enterProvince:province=43&x=2624&y=1610&t=126`.
Меняйте `t`: 105 — дракон, 140 — шар, 158 — взрыв. Дракон — желтоватое полупрозрачное сияние, земля под ним видна.

**В игре:** открыть `/?view=play&state=built/dragon-m6-over`, «сохранить .tsg»; на `/play.html` загрузить файл, Load → слот 1, правый
щелчок по провинции 43. Дракон прилетает в кадр сам. `?classic` — классика, без него — веб-режим.

**Проверки** (из `port/`):
- `npx vitest run tests/dragon-blend-103.test.ts tests/dragon-lab.test.ts` — правило пикселя, 17 кадров эталона, снимки;
- `E2E_PORT=5564 npx playwright test -c playwright.dr103b.config.ts` — canvas в классике и веб-режиме.

**Из корня репозитория:**
- `python3 -I stages/103-dragon/src/oracle103.py all` — снять кадры эталона заново (~3 мин, сам берёт блокировку);
- `node --import ./stages/103-dragon/src/register.mjs stages/103-dragon/src/frames63.ts 126 146` — картинки порта «до» и «после».

## Замечание 62: как посмотреть

1. Дев-сервер: `cd port && npx vite --port 5560`, страница `http://localhost:5560/play.html?classic` (или `?web`).
2. «Свой .tsg в слот» → `~/workspace/theocracy/work/103-dragon/scenes/human/before.tsg` (партия человека за 2 суток до потери 43) →
   Load → слот 1 → кнопка Pause.
3. Через двое суток внизу — «You have lost the Forbidden Valley», ещё через 30 — ролик и окно «Rise of the Beast». Если по пути придёт
   письмо державы — Enter, затем снова Pause.

Проверки (из `port/`):
- `npx vitest run tests/dragon-order-62.test.ts --maxWorkers=1` — порядок и даты против записи эталона, обе страницы;
- `E2E_PORT=5560 npx playwright test -c playwright.dr103.config.ts` — путь человека в браузере.

Пересъёмка эталона (из корня worktree, около 3 минут):
`ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/103-dragon/src/oracle62.py human`,
затем `oracle62.py slice human` и `oracle62.py manifest`.
