# Этап 51 — как посмотреть

Запуск: `cd port && npm ci && PORT=5180 npm run dev` (или `npm run dev -- --port 5188` из worktree этапа) → игра
**http://localhost:5180/play.html**, лаборатория **http://localhost:5180/** (после приёмки — окно `play`). Ниже адреса — от
`http://localhost:5180`. Этап проверяется в **классическом режиме** (кадр 800×600, как оригинал): игру открывать как
`/play.html?classic` (без параметра — веб-режим этапа 52 с плавной прокруткой; правила игры те же). Лаборатория (`/`) и
все тесты, включая e2e (`VITE_PLAY_MODE=classic` в `playwright.config.ts`), — в классическом режиме.

`<все>` в адресах — `economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original`;
`<все без ai>` — то же без `ai=original` (ИИ — заглушка).

Состояния `r51/*`, `t51/*`, `k51/k-wall`, `e51/*`, `ya51/m2` — сохранения эталона: открываются, если у дев-сервера есть
`~/workspace/theocracy/work/` (сцены этапов 41 и 51; пересоздание — внизу). `built/k51-ghost` собран кодом.

**Своё состояние в игре:** открыть `/?view=play&state=<состояние>&modules=<все>` → кнопка «сохранить .tsg» → `/play.html` →
«открыть .tsg» (под экраном) → **Load** → слот 1 → Realm.

## Адреса лаборатории (по одному на пункт)

| кр. | что | адрес |
|---|---|---|
| 9 | М8: вход в 11 без рамки, misi008 60 из 60 | `/?view=play&state=r51/b-m8-frame&modules=<все>` (М7 — `state=r51/b-m7-frame`; правило 0x2b, М6 в 43 — `state=r51/r-m6`) |
| 10 | М11: носитель у ключа, стена рушится | `/?view=play&state=k51/k-wall&modules=<все>&cmd=enterProvince:province=2&t=1` |
| 11 | Emulate изнутри 25 (победа) | `/?view=play&state=e51/e-win&modules=<все без ai>&cmd=enterProvince:province=25&cmd=1@provinceEmulate:tribe=0,province=25&t=2` (поражение — `state=e51/e-lose`) |
| 12 | жрец идёт мимо двух чужих Mstore вплотную | `/?view=play&state=t51/fogwalk&cmd=enterProvince:province=25&t=3` (так же `fogwalk2`, `fogwalk3`) |
| 13 | читатели видимости | `/?view=play&state=t51/<имя>&cmd=enterProvince:province=25&t=3`, `<имя>`: `nature4-fog`, `soul6-fog`, `stars2-forest`, `stars2-open`, `sun2-forest`, `sun2-open`, `hover` |
| 14 | Store1 / Farm1 в руке | `/?view=tent-hand&state=built/k51-ghost&type=1&at=240,460` (Store1, годно); `&type=1&at=400,300` (Store1, нельзя); `&type=0&at=400,300` (Farm1) |
| 15 | вход в 26 после М2: 30 хозяев ягуаров с отрядами | `/?view=play&state=ya51/m2&cmd=enterProvince:province=26&t=3` |

## Шаги мышью на `/play.html`

**1. Рамка края мира (кр. 9).** Состояние `r51/b-m8-frame` → Load → правый щелчок по городу 11 (≈ 226, 253) → **Ok** окна →
внутри стрелками влево и вверх: у края карты тёмной полосы «рамки» (16 клеток) нет, там стоят отряды misi008 (у (73,81),
(41,138), рабы у (40,148)); бой идёт сразу со входа. М7: `r51/b-m7-frame` → правый щелчок по городу 5 (≈ 318, 200) → Ok → свои
люди у левого края (41,192) стоят на своих местах, не сдвинуты внутрь.

**2. Обрушение стены М11 (кр. 10).** `k51/k-wall` → Load → правый щелчок по городу 2 (≈ 196, 139) → Ok окон М11 → стрелками к
круглой площадке со знаками (ключ) → рамкой выделить копейщика слева от площадки (у него Symbol of Power), правый щелчок по центру
площадки → стрелками вправо-вверх к скалам над площадкой. Когда копейщик встанет на площадку, звучит обвал и скала рассыпается
облаком пыли (≈ 2,7 с, 32 кадра); на 11-м кадре под пылью уже проход.

**3. Призрак постройки в руке (кр. 14).** `/play.html` → Prophecy → Ok → `b` (панель построек) → кнопка «склад» (Store1, вторая
строка слева) → курсор над площадью у города: полупрозрачный **готовый** склад 3×2 в цветах племени (годно) или в «красной»
палитре (нельзя). Кнопка «ферма» (Farm1, верхняя строка в середине) → ферма 4×3. До этапа «в руке» была картинка недостроенной
постройки.

**4. Emulate (кр. 11).** `e51/e-win` → Load → правый щелчок по Halls of Freedom (25, ≈ 421, 352) → внутри свои 15 мечников и чужие
(4 мечника, фермеры, рабы, погонщики, торговец, наместник, лама) → **Escape** → окно выхода → **Emulate** → **Yes** → Realm: 25 —
ваша; войдя снова, бывшие фермеры, погонщики, торговец и наместник врага — ваши **рабы**, лама — лама. С `e51/e-lose` — 25 уходит
племени 1, ваши не-бойцы — его рабы.

**5. Подсказка над человеком в тумане (кр. 13).** `t51/hover` → Load → правый щелчок по 25. Чужих мечников в сохранении нет (у
эталона они из консоли): в e2e их поднимают правкой .tsg, поэтому вживую — свой сейв с чужими рядом в лесу/тумане. Курсор на
чужого в тумане или в засаде в лесу — подсказка внизу «карта провинции», щелчок его не выделяет; на виду — «swordsman». То же в
дальнем виде (**F2**). Настоящий ИИ может увести чужих мечников (см. `assumptions.md`).

**6. Свечение Nature4 / Soul6, Stars2 / Sun2 (кр. 13).** Смотреть в лаборатории (`t51/nature4-fog`, `t51/soul6-fog`,
`t51/stars2-forest`, `t51/sun2-forest` и `-open`; ползунок такта): Nature4/Soul6 — огоньки летят от жреца к жертвам, светятся
только у видимых жертв (в тумане — не видно); Stars2/Sun2 — жрец в лесу (в засаде) — облака/пламени не видно, на траве — видно.
Вживую: верховный жрец Природы / Душ / Звёзд / Солнца → пробел (боковая панель) → кнопка заклинания.

**7. Ягуары идут за хозяином (кр. 15).** `ya51/m2` → Load → правый щелчок по городу 26 (≈ 499, 357) → щелчок по ягуару рядом с
хозяином ягуаров (выделен один) → **F2** → правый щелчок по земле далеко вниз → ягуар бежит, но, отбежав на 15 клеток,
поворачивает к хозяину. Щелчок по хозяину → правый щелчок далеко → хозяин идёт, ягуары следом. Входя в лес, ягуар сразу «прячется»
(флажок вместо фигуры) — в том же шаге, как у оригинала.

**8. Туман по событиям (кр. 12)** глазом не отличить — сверен сценами; в лаборатории `t51/fogwalk` видно, как постройки 1000 и
1001 у прохода жреца светлеют/темнеют.

## Тесты

```
cd port
npx vitest run tests/r51-frame.test.ts tests/verify-51*.test.ts --maxWorkers=2
npx vitest run tests/b41-missions.test.ts tests/verify-41*.test.ts tests/sound --maxWorkers=2   # соседи, задетые правками
npm run check                                                                                   # всё (в два воркера — критерий 5)
```

e2e (Playwright сам поднимает дев-сервер на `E2E_PORT` и сборки на двух следующих портах; `work/` нужен):

```
cd port
E2E_PORT=5188 npx playwright test tests/e2e/verify-51r-frame-game.spec.ts tests/e2e/verify-51k-wall-game.spec.ts \
  tests/e2e/verify-51k-ghost-game.spec.ts tests/e2e/verify-51e-emulate-game.spec.ts tests/e2e/verify-51t-hover-game.spec.ts \
  tests/e2e/verify-51ya-jaguars-game.spec.ts --project=dev --workers=1
```

Мутации кусков (правка строки → vitest → возврат): `cd port && python3 ../stages/51-verify-tails-2/src/r_mutate.py [M…]`,
`python3 -I ../stages/51-verify-tails-2/src/k_mutate.py [K…]`, `python3 ../stages/51-verify-tails-2/src/e_mutate.py [E…]`; из корня
worktree — `python3 -I stages/51-verify-tails-2/src/ya_mutate.py [Y…]`. Т — вручную (таблица в `part-t-fog.md`).

## Пересоздание записей эталона

Эталон — только через блокировку `~/workspace/theocracy/stages/0-oracle/out/lock` (один запуск за раз). Из корня worktree:

| кусок | съёмка | срез, состояния, манифест |
|---|---|---|
| Р | сцены этапа 41: `python3 -I stages/41-verify-tails/src/b_oracle.py b-m8 b-m7` («под блокировкой этапа 0» — шапка скрипта) | `python3 -I stages/51-verify-tails-2/src/r_records.py` → `out/records-r/`, `manifest-part-r.sha256` |
| Т | `python3 -I stages/51-verify-tails-2/src/t_oracle.py run <сцена>…` (блокировку берёт сам, на сцену; `list` — список) | `t_oracle.py slice` → `out/records-t/t51.json`; `states` → `port/states/battles/t51-*.json`; `manifest`; `check` |
| К | `ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/k_wall.py k-wall`; `… k_ghost.py shoot` | `k_wall.py slice` → `out/records-k/k-wall.json`; `lab` → `port/states/battles/k51-k-wall.json`; `manifest` → `manifest-part-k.sha256` |
| Э | `~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/e_oracle.py run e-win,e-lose` | `e_oracle.py slice` → `out/records-e/`; `(cd stages/51-verify-tails-2/src && node --import ./register.mjs e-lab.ts)` → `port/states/battles/e51-*.json`; `e_oracle.py manifest` |
| Я | `python3 -I stages/51-verify-tails-2/src/ya_oracle.py run` (блокировку берёт сам, ~1,5 мин) | `ya_oracle.py slice` → `out/records-ya/ya51.json`; `states` → `port/states/battles/ya51-m2.json`; `manifest` |

Жирное — `~/workspace/theocracy/work/51-verify-tails-2/{t,k,e,ya}/` (Р — `work/41-verify-tails/b/scenes/`). Сверки с эталоном —
`scenarios.md`; допущения — `assumptions.md`.
