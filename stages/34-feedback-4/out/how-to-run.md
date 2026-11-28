# Этап 34 — как посмотреть

Дев-сервер этапа: `cd port && npx vite --port 5188` → игра `http://localhost:5188/play.html`, лаборатория `http://localhost:5188/`.

## Строка 6 — значок отряда на Realm по составу
**В игре** (`/play.html`): Prophecy → Ok (провинция 25) → **L**, щелчок по земле (палатка) → рамкой выделить воинов →
правый клик по палатке → **Escape** → Realm. На своём отряде у 25 поверх фигурки — **корона** (в отряде воины).
Щелчок по отряду — под ним голубое кольцо выделения. Отряд из рабов — синий значок; жрецы — фиолетовая дуга; ламы —
золото; торговец — посох; несколько каст — несколько значков сразу. У чужих отрядов значков нет (так у оригинала).

**Лаборатория** (вид Realm, состояния собраны командами из новой партии):
- `/?view=realm&state=built/realm-marks-warriors` — 24 воина: корона;
- `/?view=realm&state=built/realm-marks-slaves` — 10 рабов: синий значок;
- `/?view=realm&state=built/realm-marks-mixed` — мечники, рабы, шпион: корона и синий;
- `/?view=realm&state=built/realm-marks-spies` — два шпиона: значка нет, только фигурка.

**Тесты:** `cd port && npx vitest run tests/realm-unit-marks.test.ts` (кадры эталона m2-sl-31, m3-l-22 — весь кадр;
выделение — unit-click1); `E2E_PORT=5188 npx playwright test tests/e2e/realm-icons-game.spec.ts --project=dev`.

## Строки 4, 5, 8 — клавиши (раскладка не важна)
**В игре** (`/play.html`), провинция 25 после Prophecy → Ok; раскладка любая (русская, macOS — тоже):
- **i** — Province Info (Escape — закрыть); в Realm **i**, затем щелчок по своей провинции;
- **Alt+f** — все бойцы-одиночки, **Alt+u** — рабы без работы, **Alt+w** — рабочие, **Alt+s** — все рабы, **Alt+p** — жрецы,
  **Alt+h** — герои, **Alt+l** — командиры, **Alt+m** — все бойцы, **Alt+a** — все; с **Shift** — добавить/убрать к выделению;
- группы: выделить → **Ctrl+1** (запомнить), **1** — выделить ровно группу 1, **Alt+1** — добавить её к выделению.
  Если браузер на Ctrl/Alt+цифру переключает вкладки — **Ctrl+Shift+1** и **Alt+Shift+1** (у игры — то же действие).
  Подсказка — «Клавиши» под экраном.

**Состояние `built/fb34-keys`** (новая партия, у людей 25 запомнены группа 1 — 42 бойца и группа 2 — рабы без работы):
- лаборатория: `/?view=play&state=built/fb34-keys&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original&cmd=enterProvince:province=25&play=1`
  — открытая 25; клавиши в лаборатории идут кодами в обход перевода событий браузера (сам изъян там не виден);
- как человек: файл `.tsg` — кнопкой сохранения лаборатории на `/?view=realm&state=built/fb34-keys` → в `/play.html` поле
  «свой .tsg в слот» под экраном → Load → правый клик по своей провинции → **1** — бойцы, **2** — рабы, **1** и **Alt+Shift+2** — все,
  **9** — никого, **Alt+f** / **Alt+u** — по касте, **i** — Province Info; при русской раскладке — то же.
Выбор по касте во всех наборах — состояния этапа 31 `built/keysel-*` (`/?view=msgbar&state=built/keysel-nospy&keysel=y`).

**Тесты:** `cd port && npx vitest run tests/keys-layout.test.ts tests/team.test.ts`;
`E2E_PORT=5188 npx playwright test tests/e2e/keys-layout-game.spec.ts --project=dev` (в журнале теста — по строке на проверку).


## Строка 3 — наместник выходит из дворца
**В игре** (`/play.html`): Prophecy → Ok (провинция 25) → щелчок по **дворцу** (большое здание справа) → в боковой панели
кнопка **Governor** (150 драгоценностей; на старте их 450). Сразу у лестницы дворца появляется наместник (у правого угла),
в панели дворца слота наместника нет — он снаружи. Так у оригинала (кадр эталона `work/0-oracle/runs/b34-gov/gov-t05.png`).

**Лаборатория:** `/?view=play&state=built/fb34-gov-bought&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original&cmd=enterProvince:province=25&play=1`
— наместник уже куплен, стоит у дворца. Купить на глазах: `state=built/new-game&…&cmd=enterProvince:province=25&cmd=1@buyGovernor:tribe=0,province=25,building=477&play=1`.

## Строка 7 — выход из провинции, пока войско идёт в лагерь
**В игре:** Prophecy → Ok → курсор на землю под войском, **L**, щелчок — лагерь → рамкой обвести воинов → правый клик по
лагерю и **сразу Escape**, не дожидаясь. В Realm у 25 — отряд из **всех 24** (ждать, пока войдут, не нужно — как у оригинала).
Так же: кто шёл в точку — после выхода оказывается в точке назначения (видно при следующем входе).

**Лаборатория** (от состояния `built/fb34-camp` — новая партия после выхода из 25):
`/?view=play&state=built/fb34-camp&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=25&cmd=1@build:tribe=0,province=25,building=52,x=39,y=80&cmd=2@manToBuilding:tribe=0,province=25,men=1609.775.759.778.761.779.791.790.780.1622.766.781.792.1624.773.772.1618.777.770.764.1619.769.789.1620.,building=629&cmd=7@leaveProvince&t=8`
— вход, лагерь, 24 бойца в лагерь, через 5 тактов выход: в Realm отряд 24.

**Тесты:** `cd port && npx vitest run tests/feedback-34b.test.ts`; `E2E_PORT=5188 npx playwright test tests/e2e/feedback-34b-game.spec.ts --project=dev`.
Воспроизведение со снимками: `cd port && node ../stages/34-feedback-4/src/repro-b.mjs gov|camp http://localhost:5188`.
