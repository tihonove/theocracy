# Этап 69 — как запустить и посмотреть

```sh
cd port && PORT=5188 npm run dev        # дев-сервер (любой свободный порт; 5180 — окно play менеджера спринта)
```

- Игра: <http://localhost:5188/play.html> (веб-режим) и <http://localhost:5188/play.html?classic> (классика 800×600).
- Своё состояние в игру: лаборатория `…/?view=play&state=built/<id>&$ALL` → кнопка «сохранить .tsg» → на `/play.html`
  «свой .tsg в слот» (первый пустой — слот 1) → Load → слот 1 → правой кнопкой по своей провинции (Halls of Freedom) на карте Realm.
  `$ALL = modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original`.

## G и u (замечание 36)

1. Новая игра (Prophecy) → сразу после входа в провинцию боковая панель **скрыта**: рамкой выделить героя и несколько
   бойцов → **g** — они в отряде героя (панель так и не показалась; так и у оригинала ✅). Пробел — панель; щелчок по
   герою — панель одного, **u** — отряд распущен.
2. По состояниям: `built/g69-singles` (1 → g → 2 → u), `built/g69-members` (1 → g: копейщик уходит из чужого отряда к герою;
   2 — два командира → u — оба распущены), `built/g69-limit` (1 → g: 11-я лама к погонщику не идёт — предел 10).

## Кружки отряда (замечание 37)

- В игре: выделить командира с отрядом (после g) — у членов тусклые кружки (смешение с фоном), у командира — яркий.
- Лаборатория (кадр без игры): <http://localhost:5188/?view=province&state=built/fb69-squad&selmen=f8> (командир с отрядом),
  `built/fb69-two-squads` (два отряда, оба командира), `built/fb69-alone` (командир без отряда — только его кружок),
  `built/fb69-member` (выделен член — только его яркий кружок); дальний вид — `&v=1` (ветки отряда нет и у оригинала).

## Клавиши (все — и в классике, и в веб-режиме)

| Группа | Где смотреть | Что видно |
|---|---|---|
| F9…F12, `=`, `-` | `built/hk69-formation`: 1 (панель может быть скрыта) → F10 / F11 / F12 / F9, `=` / `-` | строй героя меняется / поворачивается |
| Tab, Ctrl+Tab, Return | `built/hk69-tab`: 1 → Tab (первый выделенный, дальше по кругу), Return (к текущему), Ctrl+Tab (назад; браузер Ctrl+Tab не отдаёт — `differences.md`) | камера едет к очередному выделенному |
| f | `built/hk69-focus`: 1 → f (к середине четверых); щелчок по постройке → f (к постройке) | камера |
| h | `built/hk69-hold`: 1 (раб, кнопки нет) → h; 2 (группа) → h | «держать позицию» без кнопки |
| x | `built/hk69-spread`: 1 → x (6 копейщиков рассыпаются на 5 клеток); `built/hk69-spread-squad`: 1 → x (и невыделенные лучники героя) | люди расходятся от середины |
| Backspace | `built/hk69-pause` или любая партия в провинции: Backspace — окно паузы по центру; Backspace / Return / Resume — закрыть | время стоит, пока окно открыто |
| w | `built/hk69-battle`: в 25 свой мечник бьётся с чужим — справа вверху мигает кнопка боя; стрелками увести камеру → w | камера к месту боя |
| F5, F8 | в провинции: F5 — Scroll Type (1 → 2 → 0); F8 — скачивается `scr0000.png` | — |
| Ctrl / Shift + правый щелчок | выделить командира с отрядом → правой с Ctrl (приказ без «forced»), с левым Shift (подчинённые не идут) | — |
| Diplomacy | Realm → d → Escape закрывает; в окнах Yes/OK — Return, No/Cancel — Escape | — |
| g / u при скрытой панели, s, p, заклинания | после входа (панель скрыта) — клавиши кнопок работают | — |

Не сделано (предложено отдельными этапами — `proposed-stages.md`): Shift+F1 и Help (П1), c — Character Info (П2), остаток
флагов правого щелчка (П3), Shift+F8 и подсказка кнопки боя (П4).

## Состояния каталога этапа (15)

`g69-singles`, `g69-members`, `g69-limit` (G — `states/built/group-g.ts`); `fb69-squad`, `fb69-two-squads`, `fb69-alone`,
`fb69-member` (кружки — `states/built/feedback-69.ts`); `hk69-formation`, `hk69-tab`, `hk69-focus`, `hk69-hold`, `hk69-spread`,
`hk69-spread-squad`, `hk69-pause`, `hk69-battle` (клавиши — `states/built/hotkeys-69.ts`).

## Тесты

```sh
cd port
npx vitest run tests/group-g.test.ts tests/group-g-oracle.test.ts tests/hotkeys-69-keys.test.ts tests/hotkeys-69-keys2.test.ts \
  tests/hotkeys-69-web.test.ts tests/hotkeys-69-tab-oracle.test.ts tests/hotkeys-69-spread-oracle.test.ts \
  tests/hotkeys-69-pause-frame.test.ts tests/feedback-69-circles.test.ts tests/feedback-69-circles-frames.test.ts --maxWorkers=2
# *-oracle, *-frame, circles-frames — против записей эталона (кадры — в ~/workspace/theocracy/work/69-hotkeys/, sha256 — out/manifest-*.sha256)
# e2e — по одному конфигу (свой дев-сервер на своём порту)
E2E_PORT=5188 npx playwright test -c playwright.hk69.config.ts    # g / u, классика и веб
E2E_PORT=5190 npx playwright test -c playwright.hk69k.config.ts   # пачка 1: скрытая панель + g, строй, Tab, f
E2E_PORT=5191 npx playwright test -c playwright.hk69x.config.ts   # пачка 2: x, Backspace
E2E_PORT=5189 npx playwright test -c playwright.fb69c.config.ts   # кружки отряда, классика и веб
```

Эталон (под блокировкой `stages/0-oracle/out/lock`, данные — `~/workspace/theocracy/work/69-hotkeys/`):
`python3 -I stages/69-hotkeys/src/g_oracle.py` (G; сохранения — `cd port && node ../stages/69-hotkeys/src/g_saves.ts`),
`python3 -I stages/69-hotkeys/src/circles_oracle.py run|digest|manifest`, `python3 -I stages/69-hotkeys/src/x69_oracle.py run|digest`
(доснимает кадры кружков two / alone / lead-far, x, Tab / Return / f, окно паузы).
